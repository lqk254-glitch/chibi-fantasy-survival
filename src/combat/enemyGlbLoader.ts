import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  createGroundShadow,
  createOutlinedMesh,
  createToonMaterial,
  getThreeStepGradientMap,
} from '../core/toonMaterials';
import type { EnemyConfig } from '../core/types';
import type { EnemyAnimState, EnemyMeshRig } from './enemyBuilder';

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();
const gltfCache = new Map<string, GLTF>();
const inflightCache = new Map<string, Promise<GLTF | null>>();
const skinTexCache = new Map<string, THREE.Texture>();

const UAL2_ANIM_PATH = '/assets/models/animations/ual2_combat.glb';
let sharedHumanoidClips: THREE.AnimationClip[] | null = null;
let sharedHumanoidLoading = false;

/**
 * Loads Universal Animation Library 2 (Quaternius) combat clips once and filters to
 * rotation (.quaternion) tracks so they retarget cleanly onto both tall Imps & stubby Puglins
 * with ZERO T-pose and ZERO limb stretching!
 */
export function preloadSharedHumanoidAnims(): void {
  if (sharedHumanoidClips || sharedHumanoidLoading) return;
  sharedHumanoidLoading = true;
  loader
    .loadAsync(UAL2_ANIM_PATH)
    .then((gltf) => {
      sharedHumanoidClips = (gltf.animations || []).map((clip) => {
        const rotTracks = clip.tracks.filter((tr) => tr.name.endsWith('.quaternion'));
        return new THREE.AnimationClip(clip.name, clip.duration, rotTracks);
      });
      sharedHumanoidLoading = false;
    })
    .catch(() => {
      sharedHumanoidLoading = false;
    });
}

function getOrLoadSkinTexture(path?: string | null): THREE.Texture | null {
  if (!path) return null;
  const cached = skinTexCache.get(path);
  if (cached) return cached;
  const tex = texLoader.load(path);
  tex.flipY = false; // glTF UV convention
  tex.colorSpace = THREE.SRGBColorSpace;
  skinTexCache.set(path, tex);
  return tex;
}

export function preloadEnemyGlbs(paths: string[]): void {
  preloadSharedHumanoidAnims();
  for (const path of paths) {
    if (!path || gltfCache.has(path) || inflightCache.has(path)) continue;
    const p = loader
      .loadAsync(path)
      .then((gltf) => {
        gltfCache.set(path, gltf);
        inflightCache.delete(path);
        return gltf;
      })
      .catch(() => {
        inflightCache.delete(path);
        return null;
      });
    inflightCache.set(path, p);
  }
}

export function getCachedEnemyGlb(path?: string | null): GLTF | null {
  if (!path) return null;
  return gltfCache.get(path) ?? null;
}

/**
 * 3-step MeshToonMaterial synced with procedural heroes:
 * - Identical 3-step gradient ramp
 * - Soft warm rim-light band right inside the silhouette edge
 * - Scale-invariant Fresnel dark outline (zero bone-scale inflation!)
 */
function createSyncedToonOutlineMaterial(
  color: THREE.Color,
  map: THREE.Texture | null,
  outlineHex: string,
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getThreeStepGradientMap(),
    emissive: color.clone().multiplyScalar(0.14),
    emissiveIntensity: 0.35,
  });

  const outlineColor = new THREE.Color(outlineHex);
  const rimColor = new THREE.Color('#FFF3D6');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineColor = { value: outlineColor };
    shader.uniforms.uRimColor = { value: rimColor };
    shader.fragmentShader =
      `uniform vec3 uOutlineColor;\nuniform vec3 uRimColor;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 nView = normalize(vNormal);
        vec3 vDir = normalize(vViewPosition);
        float fresnel = 1.0 - max(dot(nView, vDir), 0.0);
        float rimBand = smoothstep(0.46, 0.66, fresnel) * (1.0 - smoothstep(0.68, 0.78, fresnel));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimBand * 0.28);
        float outlineMask = smoothstep(0.70, 0.82, fresnel);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uOutlineColor, outlineMask * 0.92);
        #include <dithering_fragment>
        `,
      );
  };
  mat.customProgramCacheKey = () => `synced-toon-fresnel-${outlineHex}`;
  return mat;
}

export function buildGlbEnemyRig(config: EnemyConfig, gltf: GLTF): EnemyMeshRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  root.add(createGroundShadow(config.radius * 1.15, config.isBoss ? 0.42 : 0.28));

  const cloned = SkeletonUtils.clone(gltf.scene);
  const toonMaterials: THREE.MeshToonMaterial[] = [];
  const baseColors: THREE.Color[] = [];
  const originalEmissives: THREE.Color[] = [];
  const outlineColor = config.appearance.outlineColor;
  const tintColor = new THREE.Color(config.appearance.bodyColor);
  const overrideSkinTex = getOrLoadSkinTexture(config.skinTexturePath);

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const stdMat = srcMat as THREE.MeshStandardMaterial | undefined;
    const srcColor = stdMat?.color ? stdMat.color.clone() : tintColor.clone();
    const activeMap = overrideSkinTex ?? stdMat?.map ?? null;

    if (!activeMap) {
      srcColor.lerp(tintColor, config.isBoss ? 0.58 : 0.42);
    } else {
      // Gently brighten textured GLB monsters into crisp pastel tones against the sunny meadow
      srcColor.lerp(new THREE.Color('#FFF9F0'), 0.12);
    }

    const toonMat = createSyncedToonOutlineMaterial(
      srcColor,
      activeMap,
      outlineColor,
    );

    mesh.material = toonMat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    toonMaterials.push(toonMat);
    baseColors.push(srcColor.clone());
    originalEmissives.push(toonMat.emissive.clone());
  });

  // Calibrated chibi scale relative to Hero (~2.2u tall) & strict y = 0 foot grounding
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const desiredHeight =
    config.archetype === 'slime_boss'
      ? 3.35
      : config.archetype === 'wolf_boss'
        ? 3.15
        : config.archetype === 'imp'
          ? 1.78
          : config.archetype === 'puglin'
            ? 1.62
            : config.archetype === 'wolf'
              ? 1.68
              : config.archetype === 'wasp'
                ? 1.48
                : config.archetype === 'spider'
                  ? 1.38
                  : config.archetype === 'frog'
                    ? 1.34
                    : config.archetype === 'mushroom'
                      ? 1.48
                      : 1.35;

  const maxDim = Math.max(size.y, 0.2);
  const normScale = desiredHeight / maxDim;
  cloned.scale.multiplyScalar(normScale);
  cloned.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
  bodyPivot.add(cloned);

  // Boss distinctive visuals: Crown (Slime King) / Crescent Moon Crest (Moon Wolf) + Aura + Slam Ring
  let telegraphRing: THREE.Mesh | undefined;
  if (config.isBoss) {
    if (config.archetype === 'wolf_boss') {
      const moonMat = createToonMaterial({
        color: '#7CE8FF',
        emissive: '#5BC0EB',
        emissiveIntensity: 0.65,
      });
      const crest = createOutlinedMesh(
        new THREE.TorusGeometry(0.42, 0.085, 8, 20, Math.PI * 1.35),
        moonMat,
        outlineColor,
        0.045,
        false,
      );
      crest.position.set(0, desiredHeight + 0.35, 0.2);
      crest.rotation.z = -0.5;
      bodyPivot.add(crest);
    } else {
      const goldMat = createToonMaterial({
        color: '#FFD166',
        emissive: '#FFD166',
        emissiveIntensity: 0.45,
      });
      const crownGroup = new THREE.Group();
      crownGroup.position.y = desiredHeight + 0.14;
      crownGroup.add(
        createOutlinedMesh(new THREE.CylinderGeometry(0.46, 0.38, 0.3, 12), goldMat, outlineColor, 0.045, false),
      );
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const prong = createOutlinedMesh(new THREE.ConeGeometry(0.11, 0.32, 6), goldMat, outlineColor, 0.04, false);
        prong.position.set(Math.cos(ang) * 0.36, 0.25, Math.sin(ang) * 0.36);
        crownGroup.add(prong);
      }
      bodyPivot.add(crownGroup);
    }

    const auraRing = new THREE.Mesh(
      new THREE.RingGeometry(config.radius * 0.9, config.radius * 1.15, 32),
      new THREE.MeshBasicMaterial({
        color: config.archetype === 'wolf_boss' ? '#A78BFA' : '#FFD166',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.62,
      }),
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.04;
    root.add(auraRing);

    const slamRadius = config.bossAbilities?.slamRadius ?? 4.2;
    telegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(0.25, slamRadius, 36),
      new THREE.MeshBasicMaterial({
        color: '#FF5E7E',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.05;
    telegraphRing.visible = false;
    root.add(telegraphRing);
  }

  // 5-State Animation State Machine (Native GLB clips OR Universal Animation Library 2 retarget!)
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Partial<Record<EnemyAnimState, THREE.AnimationAction>> = {};
  let currentState: EnemyAnimState = 'walk';
  let activeAction: THREE.AnimationAction | null = null;

  const clipPool =
    gltf.animations && gltf.animations.length > 0
      ? gltf.animations
      : config.useSharedHumanoidAnims && sharedHumanoidClips && sharedHumanoidClips.length > 0
        ? sharedHumanoidClips
        : [];

  if (clipPool.length > 0) {
    mixer = new THREE.AnimationMixer(cloned);
    const pick = (regex: RegExp) => clipPool.find((a) => regex.test(a.name));

    const idleClip = pick(/zombie_idle|idle(?!_hit)/i) ?? clipPool[0];
    const walkClip =
      pick(/zombie_walk|flying|gallop(?!_jump)|walk|jump(?!_idle|_land)/i) ?? idleClip;
    const attackClip = pick(/zombie_scratch|melee_hook|attack|bite/i) ?? walkClip;
    const hitClip = pick(/hit_knockback|hitrecieve|hitreact|hit/i) ?? idleClip;
    const deathClip = pick(/death|hit_knockback/i) ?? hitClip;

    actions.idle = mixer.clipAction(idleClip);
    actions.walk = mixer.clipAction(walkClip);
    actions.attack = mixer.clipAction(attackClip);
    actions.hit = mixer.clipAction(hitClip);
    actions.death = mixer.clipAction(deathClip);

    actions.attack.setLoop(THREE.LoopOnce, 1);
    actions.attack.clampWhenFinished = true;
    actions.hit.setLoop(THREE.LoopOnce, 1);
    actions.hit.clampWhenFinished = true;
    actions.death.setLoop(THREE.LoopOnce, 1);
    actions.death.clampWhenFinished = true;

    activeAction = actions.walk;
    activeAction.time = Math.random() * Math.max(0.1, walkClip.duration);
    activeAction.play();
  }

  let procPhase = Math.random() * Math.PI * 2;
  let procDeathTimer = 0;

  const setAnimState = (next: EnemyAnimState) => {
    if (currentState === 'death' && next !== 'death') return;
    if (!mixer) {
      currentState = next;
      return;
    }
    const nextAction = actions[next];
    if (!nextAction) return;
    if (next === currentState && (next === 'idle' || next === 'walk')) return;

    if (activeAction && activeAction !== nextAction) {
      activeAction.fadeOut(0.1);
    }
    nextAction.reset().fadeIn(0.1).play();
    activeAction = nextAction;
    currentState = next;
  };

  // Clean pastel overhead micro HP bar for non-boss enemies
  let updateHpBar: ((ratio: number, camera: THREE.Camera) => void) | undefined;
  if (!config.isBoss) {
    const barGroup = new THREE.Group();
    barGroup.position.set(0, desiredHeight + 0.45, 0);
    barGroup.visible = false;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.16),
      new THREE.MeshBasicMaterial({ color: '#5A3E4A', side: THREE.DoubleSide }),
    );
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.1),
      new THREE.MeshBasicMaterial({ color: '#FF758F', side: THREE.DoubleSide }),
    );
    fill.position.z = 0.01;
    barGroup.add(bg, fill);
    root.add(barGroup);
    updateHpBar = (ratio, camera) => {
      const clamped = Math.max(0, Math.min(1, ratio));
      barGroup.visible = clamped < 0.999 && clamped > 0;
      if (!barGroup.visible) return;
      barGroup.quaternion.copy(camera.quaternion);
      fill.scale.x = Math.max(0.01, clamped);
      fill.position.x = -(1 - clamped) * 0.49;
    };
  }

  const chillTint = new THREE.Color('#9CE3F8');

  return {
    root,
    bodyPivot,
    toonMaterials,
    originalEmissives,
    telegraphRing,
    updateHpBar,
    setAnimState,
    updateAnimation: (dt, speedRatio, chilled) => {
      if (mixer) {
        const rate = currentState === 'death' ? 1.45 : Math.max(0.4, speedRatio) * 1.15;
        mixer.update(dt * rate);
      } else {
        // Lively procedural hop-waddle, lunge & dissolve for static-pose GLB monsters (Imp / Puglin)
        if (currentState === 'death') {
          procDeathTimer += dt;
          const t = Math.min(1, procDeathTimer / 0.4);
          bodyPivot.scale.setScalar(Math.max(0.05, 1 - t));
          bodyPivot.rotation.y += dt * 10;
          bodyPivot.position.y = t * 0.45;
        } else {
          procPhase += dt * (currentState === 'idle' ? 4.0 : 9.5 * Math.max(0.45, speedRatio));
          const hop = currentState === 'idle' ? Math.sin(procPhase) * 0.04 : Math.abs(Math.sin(procPhase)) * 0.16;
          bodyPivot.position.y = hop;
          bodyPivot.rotation.z = currentState === 'idle' ? 0 : Math.sin(procPhase) * 0.13;
          bodyPivot.rotation.x = currentState === 'attack' ? 0.32 : currentState === 'hit' ? -0.22 : 0.04;
          const squash = currentState === 'hit' ? 0.88 : 1.0;
          bodyPivot.scale.set(1 / squash, squash, 1 / squash);
        }
      }
      for (let i = 0; i < toonMaterials.length; i++) {
        toonMaterials[i].color.copy(chilled ? chillTint : baseColors[i]);
      }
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
