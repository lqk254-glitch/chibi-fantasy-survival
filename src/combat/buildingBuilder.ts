import * as THREE from 'three';
import type { BuildingTypeId } from '../core/types';
import { createGroundShadow, createOutlinedMesh, createToonMaterial } from '../core/toonMaterials';
import {
  buildGlbBuildingBody,
  getCachedBuildingGlb,
  loadBuildingGlbAsync,
} from './buildingGlbLoader';

export interface BuildingVisual {
  root: THREE.Group;
  animatedPart?: THREE.Object3D;
}

/**
 * Soft glowing pastel magic rune pad marking an empty buildable slot around Nhà Chính.
 */
export function buildEmptyPadMesh(slotIndex: number): THREE.Group {
  const group = new THREE.Group();
  group.userData.buildSlotIndex = slotIndex;

  const padMat = new THREE.MeshBasicMaterial({
    color: '#FFFDF5',
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const pad = new THREE.Mesh(new THREE.CircleGeometry(1.18, 28), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.03;
  pad.userData.buildSlotIndex = slotIndex;
  group.add(pad);

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.06, 1.22, 32),
    new THREE.MeshBasicMaterial({
      color: '#F5D08A',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.04;
  outerRing.userData.buildSlotIndex = slotIndex;
  group.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.76, 24),
    new THREE.MeshBasicMaterial({
      color: '#B8F2D6',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.045;
  innerRing.userData.buildSlotIndex = slotIndex;
  group.add(innerRing);

  // Subtle pastel diamond rune mark in center
  const diamond = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.26, 4),
    new THREE.MeshBasicMaterial({
      color: '#E5A952',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  diamond.rotation.x = -Math.PI / 2;
  diamond.position.y = 0.05;
  diamond.userData.buildSlotIndex = slotIndex;
  group.add(diamond);

  return group;
}

/**
 * Stylized 2.5D Isometric Building Art specs (matching castle_base.png fairytale aesthetic)
 */
const BUILDING_ART_SPECS: Record<
  BuildingTypeId,
  {
    path: string;
    width: number;
    height: number;
    offsetY: number;
    crystalY: number;
    crystalZ: number;
    crystalColor: string;
    crystalEmissive: string;
  }
> = {
  main_hall: {
    path: '/assets/art/castle_base.png',
    width: 6.35,
    height: 5.9,
    offsetY: 2.2,
    crystalY: 4.95,
    crystalZ: -1.2,
    crystalColor: '#FFE066',
    crystalEmissive: '#FFD166',
  },
  gold_mine: {
    path: '/assets/art/gold_mine.png',
    width: 3.9,
    height: 3.9,
    offsetY: 1.48,
    crystalY: 3.35,
    crystalZ: -0.75,
    crystalColor: '#FFE066',
    crystalEmissive: '#FFBE3B',
  },
  magic_tower: {
    path: '/assets/art/magic_tower.png',
    width: 3.85,
    height: 4.2,
    offsetY: 1.65,
    crystalY: 3.72,
    crystalZ: -0.82,
    crystalColor: '#9CE3F8',
    crystalEmissive: '#38BDF8',
  },
  chibi_barracks: {
    path: '/assets/art/chibi_barracks.png',
    width: 3.95,
    height: 3.95,
    offsetY: 1.48,
    crystalY: 3.35,
    crystalZ: -0.75,
    crystalColor: '#FFB8D2',
    crystalEmissive: '#F472B6',
  },
};

const cachedBuildingSpriteTex = new Map<BuildingTypeId, THREE.Texture>();
function getBuildingSpriteTex(type: BuildingTypeId): THREE.Texture {
  const existing = cachedBuildingSpriteTex.get(type);
  if (existing) return existing;
  const tex = new THREE.TextureLoader().load(BUILDING_ART_SPECS[type].path);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  cachedBuildingSpriteTex.set(type, tex);
  return tex;
}

export function buildBuildingMesh(
  type: BuildingTypeId,
  level: number,
  slotIndex: number,
  useGlb = true,
  useArtSprite = false,
): BuildingVisual {
  const root = new THREE.Group();
  root.userData.buildSlotIndex = slotIndex;
  const outline = '#4F3C5C';
  const scaleBoost = 1 + (level - 1) * 0.08;

  root.add(createGroundShadow(type === 'main_hall' ? 2.55 : 1.55, 0.36));

  const body = new THREE.Group();
  body.scale.setScalar(scaleBoost);
  root.add(body);

  let animatedPart: THREE.Object3D | undefined;

  // High-detail Isometric 2.5D Fairytale Stylized Art for ALL 4 buildings in combat!
  if (useGlb && useArtSprite) {
    const spec = BUILDING_ART_SPECS[type];
    const tex = getBuildingSpriteTex(type);
    const spriteMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(spec.width, spec.height), spriteMat);
    // Tilt gently toward our 49° top-down combat camera so the isometric building stands tall & crisp!
    plane.rotation.x = -0.66;
    plane.position.set(0, spec.offsetY, 0);
    plane.userData.buildSlotIndex = slotIndex;
    body.add(plane);

    const crystal = createOutlinedMesh(
      new THREE.OctahedronGeometry(type === 'main_hall' ? 0.32 : 0.22, 0),
      createToonMaterial({
        color: spec.crystalColor,
        emissive: spec.crystalEmissive,
        emissiveIntensity: 0.65,
      }),
      '#5C3D52',
      0.035,
      false,
    );
    crystal.position.set(0, spec.crystalY, spec.crystalZ);
    body.add(crystal);

    root.traverse((obj) => {
      obj.userData.buildSlotIndex = slotIndex;
    });
    return { root, animatedPart: crystal };
  }

  if (useGlb) {
    const cached = getCachedBuildingGlb(type);
    if (cached) {
      const built = buildGlbBuildingBody(type, cached, slotIndex);
      body.add(built.group);
      return { root, animatedPart: built.animatedPart };
    }
  }

  const proceduralBody = new THREE.Group();
  body.add(proceduralBody);

  if (type === 'main_hall') {
    const wallMat = createToonMaterial({ color: '#FFF7F0' });
    const roofMat = createToonMaterial({ color: '#FF9EC9' });
    const goldMat = createToonMaterial({ color: '#FFD166', emissive: '#FFD166', emissiveIntensity: 0.4 });
    const doorMat = createToonMaterial({ color: '#B08968' });

    const base = createOutlinedMesh(new THREE.CylinderGeometry(1.65, 1.85, 0.35, 16), createToonMaterial({ color: '#E8DFF5' }), outline, 0.035);
    base.position.y = 0.18;
    proceduralBody.add(base);

    const keep = createOutlinedMesh(new THREE.CylinderGeometry(1.25, 1.38, 1.55, 12), wallMat, outline, 0.04);
    keep.position.y = 1.1;
    proceduralBody.add(keep);

    const roof = createOutlinedMesh(new THREE.ConeGeometry(1.62, 1.25, 12), roofMat, outline, 0.04);
    roof.position.y = 2.48;
    proceduralBody.add(roof);

    const door = createOutlinedMesh(new THREE.BoxGeometry(0.56, 0.76, 0.2), doorMat, outline, 0.04, false);
    door.position.set(0, 0.72, 1.3);
    proceduralBody.add(door);

    const crystal = createOutlinedMesh(new THREE.OctahedronGeometry(0.32, 0), goldMat, outline, 0.04, false);
    crystal.position.y = 3.42;
    proceduralBody.add(crystal);
    animatedPart = crystal;
  } else if (type === 'gold_mine') {
    const rockMat = createToonMaterial({ color: '#DCD4E8' });
    const woodMat = createToonMaterial({ color: '#D4A373' });
    const goldMat = createToonMaterial({ color: '#FFD65A', emissive: '#FFBE3B', emissiveIntensity: 0.55 });

    const mound = createOutlinedMesh(new THREE.DodecahedronGeometry(0.95, 0), rockMat, outline, 0.045);
    mound.scale.set(1.1, 0.85, 1.0);
    mound.position.y = 0.58;
    proceduralBody.add(mound);

    const arch = createOutlinedMesh(new THREE.BoxGeometry(0.85, 0.72, 0.25), woodMat, outline, 0.045);
    arch.position.set(0, 0.45, 0.75);
    proceduralBody.add(arch);

    const nuggetGroup = new THREE.Group();
    nuggetGroup.position.set(0, 1.58, 0);
    const bigGold = createOutlinedMesh(new THREE.OctahedronGeometry(0.35, 0), goldMat, outline, 0.045, false);
    nuggetGroup.add(bigGold);
    proceduralBody.add(nuggetGroup);
    animatedPart = nuggetGroup;
  } else if (type === 'magic_tower') {
    const stoneMat = createToonMaterial({ color: '#EFE8FA' });
    const trimMat = createToonMaterial({ color: '#A5B4FC' });
    const orbMat = createToonMaterial({ color: '#9CE3F8', emissive: '#5BC0EB', emissiveIntensity: 0.75 });

    const tower = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.82, 2.05, 10), stoneMat, outline, 0.045);
    tower.position.y = 1.05;
    proceduralBody.add(tower);

    const balcony = createOutlinedMesh(new THREE.CylinderGeometry(0.76, 0.62, 0.28, 10), trimMat, outline, 0.045);
    balcony.position.y = 2.08;
    proceduralBody.add(balcony);

    const orb = createOutlinedMesh(new THREE.OctahedronGeometry(0.38, 1), orbMat, outline, 0.04, false);
    orb.position.y = 2.75;
    proceduralBody.add(orb);
    animatedPart = orb;
  } else {
    const tentMat = createToonMaterial({ color: '#FFB8D2' });
    const stripeMat = createToonMaterial({ color: '#FFF6EA' });
    const flagMat = createToonMaterial({ color: '#FFD166', emissive: '#FFD166', emissiveIntensity: 0.35 });

    const tent = createOutlinedMesh(new THREE.ConeGeometry(1.12, 1.55, 8), tentMat, outline, 0.045);
    tent.position.y = 0.8;
    proceduralBody.add(tent);

    const trim = createOutlinedMesh(new THREE.CylinderGeometry(1.12, 1.15, 0.25, 8), stripeMat, outline, 0.04);
    trim.position.y = 0.14;
    proceduralBody.add(trim);

    const pennant = createOutlinedMesh(new THREE.OctahedronGeometry(0.24, 0), flagMat, outline, 0.04, false);
    pennant.position.y = 1.85;
    proceduralBody.add(pennant);
    animatedPart = pennant;
  }

  root.traverse((obj) => {
    obj.userData.buildSlotIndex = slotIndex;
  });

  const handle: BuildingVisual = { root, animatedPart };

  // Hot-swap in the real Quaternius 3D .glb building as soon as async preload completes!
  if (useGlb) {
    void loadBuildingGlbAsync(type).then((gltf) => {
      if (!gltf) return;
      body.remove(proceduralBody);
      const built = buildGlbBuildingBody(type, gltf, slotIndex);
      body.add(built.group);
      handle.animatedPart = built.animatedPart;
    });
  }

  return handle;
}
