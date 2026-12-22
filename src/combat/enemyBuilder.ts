import * as THREE from 'three';
import type { EnemyConfig } from '../core/types';
import {
  createGroundShadow,
  createOutlinedMesh,
  createSlimeFaceTexture,
  createToonMaterial,
  createWolfFaceTexture,
} from '../core/toonMaterials';
import { buildGlbEnemyRig, getCachedEnemyGlb } from './enemyGlbLoader';

export type EnemyAnimState = 'idle' | 'walk' | 'attack' | 'hit' | 'death';

export interface EnemyMeshRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  toonMaterials: THREE.MeshToonMaterial[];
  originalEmissives: THREE.Color[];
  telegraphRing?: THREE.Mesh;
  isBillboardSprite?: boolean;
  updateAnimation: (
    dt: number,
    speedRatio: number,
    chilled: boolean,
    camera?: THREE.Camera,
    facingX?: number,
  ) => void;
  setHitFlash: (active: boolean) => void;
  updateHpBar?: (ratio: number, camera: THREE.Camera) => void;
  setAnimState?: (state: EnemyAnimState) => void;
}

function attachMicroHpBar(root: THREE.Group, yOffset: number): (ratio: number, camera: THREE.Camera) => void {
  const barGroup = new THREE.Group();
  barGroup.position.set(0, yOffset, 0);
  barGroup.visible = false;

  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.14),
    new THREE.MeshBasicMaterial({ color: '#1F1521', side: THREE.DoubleSide }),
  );
  const fillMat = new THREE.MeshBasicMaterial({ color: '#FF4757', side: THREE.DoubleSide });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.085), fillMat);
  fill.position.z = 0.01;
  barGroup.add(bg, fill);
  root.add(barGroup);

  return (ratio: number, camera: THREE.Camera) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    barGroup.visible = clamped < 0.999 && clamped > 0;
    if (!barGroup.visible) return;
    barGroup.quaternion.copy(camera.quaternion);
    fill.scale.x = Math.max(0.01, clamped);
    fill.position.x = -(1 - clamped) * 0.42;
  };
}

const enemySpriteTexCache = new Map<string, THREE.Texture>();

function buildSpriteEnemyRig(config: EnemyConfig): EnemyMeshRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  root.add(createGroundShadow(config.radius * 1.15, 0.34));

  const path = config.spritePath!;
  let tex = enemySpriteTexCache.get(path);
  if (!tex) {
    tex = new THREE.TextureLoader().load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    enemySpriteTexCache.set(path, tex);
  }

  const h = 2.05 * config.scale;
  const w = h * 0.86;
  const spriteMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color('#FFFFFF'),
    transparent: true,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), spriteMat);
  plane.position.set(0, h * 0.46, 0);
  bodyPivot.add(plane);

  const updateHpBar = attachMicroHpBar(root, h + 0.32);

  let phase = Math.random() * Math.PI * 2;
  let state: EnemyAnimState = 'walk';
  let deathTimer = 0;
  let flash = false;
  let facingSign = 1;
  const normalCol = new THREE.Color('#FFFFFF');
  const chillCol = new THREE.Color('#B5ECFF');

  return {
    root,
    bodyPivot,
    toonMaterials: [],
    originalEmissives: [],
    isBillboardSprite: true,
    updateHpBar,
    setAnimState: (next) => {
      if (state === 'death' && next !== 'death') return;
      state = next;
    },
    updateAnimation: (dt, speedRatio, chilled, camera, facingX) => {
      if (camera) {
        bodyPivot.quaternion.copy(camera.quaternion);
      }
      if (typeof facingX === 'number' && Math.abs(facingX) > 0.15) {
        facingSign = facingX < 0 ? -1 : 1;
      }

      if (state === 'death') {
        deathTimer += dt;
        const t = Math.min(1, deathTimer / 0.4);
        const s = Math.max(0.05, 1 - t);
        plane.scale.set(s * facingSign, s, 1);
        bodyPivot.position.y = t * 0.45;
        spriteMat.opacity = 1 - t;
        return;
      }

      phase += dt * (state === 'idle' ? 3.5 : 10.5 * Math.max(0.45, speedRatio));
      const hop = state === 'idle' ? Math.sin(phase) * 0.04 : Math.abs(Math.sin(phase)) * 0.18;
      bodyPivot.position.y = hop;
      const tilt = state === 'attack' ? 0.22 * facingSign : Math.sin(phase) * 0.08;
      plane.rotation.z = tilt;
      const sx = (state === 'attack' ? 1.12 : 1.0) * facingSign;
      const sy = state === 'hit' ? 0.88 : 1.0;
      plane.scale.set(sx, sy, 1);
      spriteMat.color.copy(flash ? normalCol : chilled ? chillCol : normalCol);
    },
    setHitFlash: (active) => {
      flash = active;
      spriteMat.color.set(active ? '#FFF8B8' : '#FFFFFF');
    },
  };
}

export function buildEnemyMesh(config: EnemyConfig, useGlb = true): EnemyMeshRig {
  if (useGlb && config.spritePath) {
    return buildSpriteEnemyRig(config);
  }
  const cachedGlb = useGlb ? getCachedEnemyGlb(config.modelPath) : null;
  if (cachedGlb) {
    return buildGlbEnemyRig(config, cachedGlb);
  }

  let rig: EnemyMeshRig;
  if (config.archetype === 'wolf' || config.archetype === 'wolf_boss') {
    rig = buildChibiWolf(config, config.archetype === 'wolf_boss');
  } else if (config.archetype === 'mushroom') {
    rig = buildChibiMushroom(config);
  } else if (config.archetype === 'golem' || config.archetype === 'golem_boss') {
    rig = buildChibiGolem(config, config.archetype === 'golem_boss');
  } else {
    rig = buildChibiSlime(config, config.archetype === 'slime_boss');
  }

  if (!config.isBoss) {
    rig.updateHpBar = attachMicroHpBar(rig.root, 1.42);
  }
  return rig;
}

function attachBossVisuals(
  root: THREE.Group,
  config: EnemyConfig,
): THREE.Mesh {
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 32),
    new THREE.MeshBasicMaterial({
      color: '#FFD166',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.04;
  root.add(auraRing);

  const slamRadius = config.bossAbilities?.slamRadius ?? 4.2;
  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(0.15, slamRadius / config.scale, 36),
    new THREE.MeshBasicMaterial({
      color: '#FF5E7E',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }),
  );
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.05;
  telegraphRing.visible = false;
  root.add(telegraphRing);
  return telegraphRing;
}

function buildChibiSlime(config: EnemyConfig, isBoss: boolean): EnemyMeshRig {
  const a = config.appearance;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const toonMaterials: THREE.MeshToonMaterial[] = [];
  const registerMat = (mat: THREE.MeshToonMaterial) => {
    toonMaterials.push(mat);
    return mat;
  };

  root.add(createGroundShadow(config.radius * 1.15, isBoss ? 0.38 : 0.26));

  const bodyMat = registerMat(createToonMaterial({ color: a.bodyColor }));
  const accentMat = registerMat(
    createToonMaterial({
      color: a.accentColor,
      emissive: isBoss ? a.accentColor : undefined,
      emissiveIntensity: isBoss ? 0.35 : 0.2,
    }),
  );

  const blob = createOutlinedMesh(
    new THREE.SphereGeometry(0.55, 18, 14),
    bodyMat,
    a.outlineColor,
    isBoss ? 0.045 : 0.06,
  );
  blob.scale.set(1.14, 0.9, 1.12);
  blob.position.y = 0.46;
  bodyPivot.add(blob);

  const shine = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 }),
  );
  shine.scale.set(1.3, 0.7, 0.5);
  shine.position.set(-0.26, 0.78, 0.34);
  bodyPivot.add(shine);

  const faceTex = createSlimeFaceTexture(a.eyeColor, isBoss);
  const faceMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.568, 16, 14, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.28, Math.PI * 0.48),
    new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }),
  );
  faceMesh.scale.set(1.14, 0.9, 1.12);
  faceMesh.position.y = 0.46;
  bodyPivot.add(faceMesh);

  let telegraphRing: THREE.Mesh | undefined;
  if (isBoss) {
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.96, 0);
    crownGroup.add(
      createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.26, 0.22, 12), accentMat, a.outlineColor, 0.05),
    );
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const prong = createOutlinedMesh(new THREE.ConeGeometry(0.085, 0.24, 6), accentMat, a.outlineColor, 0.04, false);
      prong.position.set(Math.cos(ang) * 0.25, 0.19, Math.sin(ang) * 0.25);
      crownGroup.add(prong);
    }
    bodyPivot.add(crownGroup);
    telegraphRing = attachBossVisuals(root, config);
  } else {
    const stem = createOutlinedMesh(new THREE.CylinderGeometry(0.03, 0.035, 0.2, 6), accentMat, a.outlineColor, 0.05, false);
    stem.position.set(0, 1.0, 0);
    bodyPivot.add(stem);
    for (const dir of [-1, 1]) {
      const leaf = createOutlinedMesh(new THREE.SphereGeometry(0.12, 8, 8), accentMat, a.outlineColor, 0.05, false);
      leaf.scale.set(1.3, 0.45, 0.7);
      leaf.position.set(dir * 0.13, 1.11, 0);
      leaf.rotation.z = dir * 0.45;
      bodyPivot.add(leaf);
    }
  }

  root.scale.setScalar(config.scale);
  const originalEmissives = toonMaterials.map((m) => m.emissive.clone());
  let clock = Math.random() * Math.PI * 2;

  return {
    root,
    bodyPivot,
    toonMaterials,
    originalEmissives,
    telegraphRing,
    updateAnimation: (dt, speedRatio, chilled) => {
      clock += dt * (isBoss ? 4.4 : 6.2) * Math.max(0.45, speedRatio);
      const hop = Math.abs(Math.sin(clock));
      const squash = Math.cos(clock * 2) * 0.12;
      bodyPivot.position.y = hop * (isBoss ? 0.26 : 0.34);
      bodyPivot.scale.set(1 - squash * 0.7, 1 + squash, 1 - squash * 0.7);
      bodyMat.color.set(chilled ? '#A8E8FF' : a.bodyColor);
    },
    setHitFlash: (active) => {
      for (let i = 0; i < toonMaterials.length; i++) {
        toonMaterials[i].emissive.copy(active ? new THREE.Color('#FFFFFF') : originalEmissives[i]);
        toonMaterials[i].emissiveIntensity = active ? 0.9 : 0.35;
      }
    },
  };
}

function buildChibiWolf(config: EnemyConfig, isBoss: boolean): EnemyMeshRig {
  const a = config.appearance;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const toonMaterials: THREE.MeshToonMaterial[] = [];
  const registerMat = (mat: THREE.MeshToonMaterial) => {
    toonMaterials.push(mat);
    return mat;
  };

  root.add(createGroundShadow(config.radius * 1.15, isBoss ? 0.38 : 0.28));

  const furMat = registerMat(createToonMaterial({ color: a.bodyColor }));
  const bellyMat = registerMat(createToonMaterial({ color: a.bellyColor }));
  const earInnerMat = registerMat(createToonMaterial({ color: '#FFB8D0' }));
  const accentMat = registerMat(
    createToonMaterial({ color: a.accentColor, emissive: isBoss ? a.accentColor : undefined, emissiveIntensity: 0.45 }),
  );

  const torso = createOutlinedMesh(new THREE.CapsuleGeometry(0.28, 0.34, 8, 12), furMat, a.outlineColor, 0.055);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.44, -0.05);
  bodyPivot.add(torso);

  const chest = createOutlinedMesh(new THREE.SphereGeometry(0.27, 10, 10), bellyMat, a.outlineColor, 0.05);
  chest.position.set(0, 0.48, 0.22);
  bodyPivot.add(chest);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.84, 0.26);
  bodyPivot.add(headGroup);

  const head = createOutlinedMesh(new THREE.SphereGeometry(0.42, 16, 14), furMat, a.outlineColor, 0.05);
  head.scale.set(1.06, 0.94, 1.0);
  headGroup.add(head);

  const snout = createOutlinedMesh(new THREE.SphereGeometry(0.18, 10, 10), bellyMat, a.outlineColor, 0.05);
  snout.scale.set(1.15, 0.78, 1.15);
  snout.position.set(0, -0.1, 0.36);
  headGroup.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: '#3B2340' }));
  nose.position.set(0, -0.04, 0.53);
  headGroup.add(nose);

  const faceTex = createWolfFaceTexture(a.eyeColor);
  const faceMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.432, 16, 14, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.26, Math.PI * 0.44),
    new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }),
  );
  faceMesh.scale.set(1.06, 0.94, 1.0);
  headGroup.add(faceMesh);

  for (const dir of [-1, 1]) {
    const ear = createOutlinedMesh(new THREE.ConeGeometry(0.16, 0.4, 8), furMat, a.outlineColor, 0.05);
    ear.position.set(dir * 0.26, 0.42, -0.02);
    ear.rotation.z = -dir * 0.28;
    headGroup.add(ear);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.25, 6), earInnerMat);
    inner.position.set(dir * 0.26, 0.4, 0.05);
    inner.rotation.z = -dir * 0.28;
    headGroup.add(inner);
  }

  if (isBoss) {
    // Glowing moon crest above boss wolf's head
    const crest = createOutlinedMesh(new THREE.TorusGeometry(0.24, 0.05, 8, 18, Math.PI * 1.3), accentMat, a.outlineColor, 0.04, false);
    crest.position.set(0, 0.65, 0.05);
    crest.rotation.z = -0.5;
    headGroup.add(crest);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.52, -0.38);
  const tailMesh = createOutlinedMesh(new THREE.ConeGeometry(0.16, 0.52, 10), accentMat, a.outlineColor, 0.05);
  tailMesh.position.set(0, 0.16, -0.18);
  tailMesh.rotation.x = -0.85;
  tail.add(tailMesh);
  bodyPivot.add(tail);

  const paws: THREE.Group[] = [];
  for (const [px, py, pz] of [
    [-0.19, 0.24, 0.16],
    [0.19, 0.24, 0.16],
    [-0.19, 0.24, -0.24],
    [0.19, 0.24, -0.24],
  ]) {
    const pawGroup = new THREE.Group();
    pawGroup.position.set(px, py, pz);
    const paw = createOutlinedMesh(new THREE.CapsuleGeometry(0.085, 0.14, 6, 8), bellyMat, a.outlineColor, 0.06);
    paw.position.y = -0.1;
    pawGroup.add(paw);
    bodyPivot.add(pawGroup);
    paws.push(pawGroup);
  }

  const telegraphRing = isBoss ? attachBossVisuals(root, config) : undefined;
  root.scale.setScalar(config.scale);
  const originalEmissives = toonMaterials.map((m) => m.emissive.clone());
  let clock = Math.random() * Math.PI * 2;

  return {
    root,
    bodyPivot,
    toonMaterials,
    originalEmissives,
    telegraphRing,
    updateAnimation: (dt, speedRatio, chilled) => {
      clock += dt * 11 * Math.max(0.45, speedRatio);
      const wave = Math.sin(clock);
      bodyPivot.position.y = Math.abs(wave) * 0.12;
      headGroup.rotation.z = wave * 0.07;
      tail.rotation.y = Math.sin(clock * 1.4) * 0.45;
      paws[0].rotation.x = wave * 0.7;
      paws[1].rotation.x = -wave * 0.7;
      paws[2].rotation.x = -wave * 0.7;
      paws[3].rotation.x = wave * 0.7;
      furMat.color.set(chilled ? '#AEE7FF' : a.bodyColor);
    },
    setHitFlash: (active) => {
      for (let i = 0; i < toonMaterials.length; i++) {
        toonMaterials[i].emissive.copy(active ? new THREE.Color('#FFFFFF') : originalEmissives[i]);
        toonMaterials[i].emissiveIntensity = active ? 0.9 : 0.35;
      }
    },
  };
}

function buildChibiMushroom(config: EnemyConfig): EnemyMeshRig {
  const a = config.appearance;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const toonMaterials: THREE.MeshToonMaterial[] = [];
  const registerMat = (mat: THREE.MeshToonMaterial) => {
    toonMaterials.push(mat);
    return mat;
  };

  root.add(createGroundShadow(config.radius * 1.15, 0.28));
  const capMat = registerMat(createToonMaterial({ color: a.bodyColor }));
  const stemMat = registerMat(createToonMaterial({ color: a.bellyColor }));
  const spotMat = registerMat(createToonMaterial({ color: a.accentColor, emissive: a.accentColor, emissiveIntensity: 0.4 }));

  const stem = createOutlinedMesh(new THREE.CylinderGeometry(0.28, 0.34, 0.56, 12), stemMat, a.outlineColor, 0.06);
  stem.position.y = 0.32;
  bodyPivot.add(stem);

  const cap = createOutlinedMesh(
    new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    capMat,
    a.outlineColor,
    0.05,
  );
  cap.position.y = 0.55;
  bodyPivot.add(cap);

  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), spotMat);
    spot.position.set(Math.cos(ang) * 0.44, 0.88, Math.sin(ang) * 0.44);
    bodyPivot.add(spot);
  }

  const faceTex = createSlimeFaceTexture(a.eyeColor, false);
  const faceMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.34, 0.36, 12, 1, true, -0.7, 1.4),
    new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false }),
  );
  faceMesh.position.y = 0.34;
  bodyPivot.add(faceMesh);

  root.scale.setScalar(config.scale);
  const originalEmissives = toonMaterials.map((m) => m.emissive.clone());
  let clock = Math.random() * Math.PI * 2;

  return {
    root,
    bodyPivot,
    toonMaterials,
    originalEmissives,
    updateAnimation: (dt, speedRatio, chilled) => {
      clock += dt * 7.5 * Math.max(0.45, speedRatio);
      bodyPivot.position.y = Math.abs(Math.sin(clock)) * 0.22;
      bodyPivot.rotation.z = Math.sin(clock) * 0.12;
      capMat.color.set(chilled ? '#A8E8FF' : a.bodyColor);
    },
    setHitFlash: (active) => {
      for (let i = 0; i < toonMaterials.length; i++) {
        toonMaterials[i].emissive.copy(active ? new THREE.Color('#FFFFFF') : originalEmissives[i]);
        toonMaterials[i].emissiveIntensity = active ? 0.9 : 0.35;
      }
    },
  };
}

function buildChibiGolem(config: EnemyConfig, isBoss: boolean): EnemyMeshRig {
  const a = config.appearance;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const toonMaterials: THREE.MeshToonMaterial[] = [];
  const registerMat = (mat: THREE.MeshToonMaterial) => {
    toonMaterials.push(mat);
    return mat;
  };

  root.add(createGroundShadow(config.radius * 1.15, isBoss ? 0.4 : 0.3));
  const stoneMat = registerMat(createToonMaterial({ color: a.bodyColor }));
  const coreMat = registerMat(
    createToonMaterial({ color: a.accentColor, emissive: a.accentColor, emissiveIntensity: 0.72 }),
  );

  const body = createOutlinedMesh(new THREE.BoxGeometry(0.76, 0.72, 0.62), stoneMat, a.outlineColor, 0.05);
  body.position.y = 0.56;
  bodyPivot.add(body);

  const core = createOutlinedMesh(new THREE.OctahedronGeometry(0.2, 0), coreMat, a.outlineColor, 0.04, false);
  core.position.set(0, 0.58, 0.34);
  bodyPivot.add(core);

  const head = createOutlinedMesh(new THREE.BoxGeometry(0.56, 0.44, 0.52), stoneMat, a.outlineColor, 0.05);
  head.position.y = 1.12;
  bodyPivot.add(head);

  const eyeMat = new THREE.MeshBasicMaterial({ color: a.eyeColor });
  for (const dir of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.04), eyeMat);
    eye.position.set(dir * 0.14, 1.14, 0.27);
    bodyPivot.add(eye);

    const arm = createOutlinedMesh(new THREE.BoxGeometry(0.24, 0.56, 0.24), stoneMat, a.outlineColor, 0.05);
    arm.position.set(dir * 0.56, 0.54, 0.06);
    bodyPivot.add(arm);
  }

  if (isBoss) {
    const halo = createOutlinedMesh(new THREE.TorusGeometry(0.45, 0.055, 8, 22), coreMat, a.outlineColor, 0.04, false);
    halo.position.set(0, 1.48, -0.05);
    halo.rotation.x = Math.PI * 0.35;
    bodyPivot.add(halo);
  }

  const telegraphRing = isBoss ? attachBossVisuals(root, config) : undefined;
  root.scale.setScalar(config.scale);
  const originalEmissives = toonMaterials.map((m) => m.emissive.clone());
  let clock = Math.random() * Math.PI * 2;

  return {
    root,
    bodyPivot,
    toonMaterials,
    originalEmissives,
    telegraphRing,
    updateAnimation: (dt, speedRatio, chilled) => {
      clock += dt * 4.8 * Math.max(0.45, speedRatio);
      bodyPivot.position.y = Math.abs(Math.sin(clock)) * 0.1;
      bodyPivot.rotation.z = Math.sin(clock) * 0.07;
      core.rotation.y += dt * 2.5;
      stoneMat.color.set(chilled ? '#AEE7FF' : a.bodyColor);
    },
    setHitFlash: (active) => {
      for (let i = 0; i < toonMaterials.length; i++) {
        toonMaterials[i].emissive.copy(active ? new THREE.Color('#FFFFFF') : originalEmissives[i]);
        toonMaterials[i].emissiveIntensity = active ? 0.9 : 0.35;
      }
    },
  };
}
