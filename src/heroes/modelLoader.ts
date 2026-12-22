import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createGroundShadow, createSyncedToonOutlineMaterial } from '../core/toonMaterials';
import type { HeroConfig } from '../core/types';
import { buildProceduralChibiHero, type ChibiRig } from './chibiBuilder';

const gltfLoader = new GLTFLoader();
const heroGlbCache = new Map<string, GLTF>();
const heroGlbInflight = new Map<string, Promise<GLTF | null>>();

/**
 * KayKit Adventurers pack includes all optional weapons/shields inside each GLB.
 * Hide duplicate weapon meshes per hero so each character carries only their signature gear!
 */
const HIDDEN_WEAPON_NODES: Record<string, string[]> = {
  aria_starblade: [
    '1H_Sword_Offhand',
    '2H_Sword',
    'Badge_Shield',
    'Rectangle_Shield',
    'Spike_Shield',
  ],
  lina_frostmage: ['1H_Wand', 'Spellbook'],
  kael_flameblade: ['1H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug'],
  miko_sunpriest: ['Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable'],
};

function loadHeroGlbCached(path: string): Promise<GLTF | null> {
  const hit = heroGlbCache.get(path);
  if (hit) return Promise.resolve(hit);
  const pending = heroGlbInflight.get(path);
  if (pending) return pending;

  const p = gltfLoader
    .loadAsync(path)
    .then((gltf) => {
      heroGlbCache.set(path, gltf);
      heroGlbInflight.delete(path);
      return gltf;
    })
    .catch(() => {
      heroGlbInflight.delete(path);
      return null;
    });
  heroGlbInflight.set(path, p);
  return p;
}

export function preloadHeroGlbs(paths: string[]): void {
  for (const p of paths) {
    if (p) void loadHeroGlbCached(p);
  }
}

/**
 * Unified Hero Model Loader:
 * 1. If hero.spritePath is set (e.g., Kaito custom anime chibi artwork), uses Billboard Sprite rig.
 * 2. If useGlb && hero.modelPath is set (KayKit CC0 Adventurers), loads rigged 3D .glb with
 *    3-step MeshToonMaterial + Fresnel Outline + full Idle/Run/Attack/Death AnimationMixer!
 * 3. Falls back seamlessly to Modular Procedural 3D Anime Chibi Builder.
 */
export async function loadHeroModel(hero: HeroConfig, useGlb = true): Promise<ChibiRig> {
  if (hero.spritePath) {
    return buildProceduralChibiHero(hero);
  }

  if (useGlb && hero.modelPath) {
    const gltf = await loadHeroGlbCached(hero.modelPath);
    if (gltf) {
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);
      root.add(createGroundShadow(1.05, 0.34));

      const cloned = SkeletonUtils.clone(gltf.scene);
      const hiddenNames = new Set(HIDDEN_WEAPON_NODES[hero.id] ?? []);
      const toonMaterials: THREE.MeshToonMaterial[] = [];
      const originalEmissives: THREE.Color[] = [];

      cloned.traverse((obj) => {
        if (hiddenNames.has(obj.name)) {
          obj.visible = false;
          return;
        }
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;

        const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const stdMat = srcMat as THREE.MeshStandardMaterial | undefined;
        const baseColor = stdMat?.color ? stdMat.color.clone() : new THREE.Color('#FFFFFF');

        const toonMat = createSyncedToonOutlineMaterial(
          baseColor,
          stdMat?.map ?? null,
          hero.appearance.outlineColor,
        );
        mesh.material = toonMat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        toonMaterials.push(toonMat);
        originalEmissives.push(toonMat.emissive.clone());
      });

      // Normalize KayKit height to match our chibi world scale (~2.15u tall) & ground at y = 0
      cloned.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(cloned);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const targetHeight = 2.95;
      const normScale = targetHeight / Math.max(size.y, 0.4);
      cloned.scale.multiplyScalar(normScale);
      cloned.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
      bodyPivot.add(cloned);

      // AnimationMixer wired to KayKit's embedded clips!
      const mixer = new THREE.AnimationMixer(cloned);
      const findClip = (name: string) => gltf.animations.find((a) => a.name === name);
      const idleClip = findClip('Idle') ?? gltf.animations[0];
      const runClip = findClip('Running_A') ?? findClip('Walking_A') ?? idleClip;
      const attackClipName =
        hero.attackStyle === 'ranged_frost' || hero.attackStyle === 'ranged_heal'
          ? 'Spellcast_Shoot'
          : hero.attackStyle === 'melee_fire'
            ? '2H_Melee_Attack_Slice'
            : '1H_Melee_Attack_Slice_Horizontal';
      const attackClip = findClip(attackClipName) ?? findClip('1H_Melee_Attack_Chop') ?? idleClip;
      const deathClip = findClip('Death_A') ?? idleClip;

      const idleAction = mixer.clipAction(idleClip);
      const runAction = mixer.clipAction(runClip);
      const attackAction = mixer.clipAction(attackClip);
      const deathAction = mixer.clipAction(deathClip);

      attackAction.setLoop(THREE.LoopOnce, 1);
      attackAction.clampWhenFinished = true;
      deathAction.setLoop(THREE.LoopOnce, 1);
      deathAction.clampWhenFinished = true;

      let currentMode: 'idle' | 'run' | 'attack' | 'death' = 'idle';
      let activeAction: THREE.AnimationAction = idleAction;
      activeAction.play();

      const switchTo = (next: 'idle' | 'run' | 'attack' | 'death', action: THREE.AnimationAction) => {
        if (currentMode === 'death' && next !== 'death') return;
        if (currentMode === next && next !== 'attack') return;
        activeAction.fadeOut(0.1);
        action.reset().fadeIn(0.1).play();
        activeAction = action;
        currentMode = next;
      };

      const dummy = new THREE.Group();
      let prevAttackProgress = 0;

      return {
        root,
        bodyPivot,
        headGroup: dummy,
        leftArm: dummy,
        rightArm: dummy,
        leftLeg: dummy,
        rightLeg: dummy,
        cape: dummy,
        weaponPivot: dummy,
        hairLeft: dummy,
        hairRight: dummy,
        toonMaterials,
        originalEmissives,
        updateAnimation: (dt, state) => {
          if (state.isDead) {
            switchTo('death', deathAction);
          } else if (state.attackProgress > 0 && state.attackProgress < 0.85) {
            if (prevAttackProgress === 0 || state.attackProgress < prevAttackProgress) {
              switchTo('attack', attackAction);
            }
          } else if (state.isMoving) {
            switchTo('run', runAction);
          } else {
            switchTo('idle', idleAction);
          }
          prevAttackProgress = state.attackProgress;
          const rate = currentMode === 'attack' ? 1.85 : currentMode === 'run' ? Math.max(0.8, state.speedRatio) * 1.1 : 1.0;
          mixer.update(dt * rate);
        },
        setHitFlash: (active) => {
          for (let i = 0; i < toonMaterials.length; i++) {
            if (active) {
              toonMaterials[i].emissive.set('#FFFFFF');
              toonMaterials[i].emissiveIntensity = 0.95;
            } else {
              toonMaterials[i].emissive.copy(originalEmissives[i]);
              toonMaterials[i].emissiveIntensity = 0.35;
            }
          }
        },
      };
    }
  }

  return buildProceduralChibiHero(hero);
}
