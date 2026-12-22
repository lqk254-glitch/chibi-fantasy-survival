import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BuildingTypeId } from '../core/types';
import {
  createOutlinedMesh,
  createSyncedToonOutlineMaterial,
  createToonMaterial,
} from '../core/toonMaterials';

const loader = new GLTFLoader();
const glbCache = new Map<BuildingTypeId, GLTF>();
const inflight = new Map<BuildingTypeId, Promise<GLTF | null>>();

export const BUILDING_GLB_PATHS: Record<BuildingTypeId, string> = {
  main_hall: '/assets/models/buildings/main_hall.glb',
  gold_mine: '/assets/models/buildings/gold_mine.glb',
  magic_tower: '/assets/models/buildings/magic_tower.glb',
  chibi_barracks: '/assets/models/buildings/chibi_barracks.glb',
};

export function loadBuildingGlbAsync(type: BuildingTypeId): Promise<GLTF | null> {
  const cached = glbCache.get(type);
  if (cached) return Promise.resolve(cached);
  const existing = inflight.get(type);
  if (existing) return existing;

  const p = loader
    .loadAsync(BUILDING_GLB_PATHS[type])
    .then((gltf) => {
      glbCache.set(type, gltf);
      inflight.delete(type);
      return gltf;
    })
    .catch(() => {
      inflight.delete(type);
      return null;
    });
  inflight.set(type, p);
  return p;
}

export function preloadBuildingGlbs(): void {
  (Object.keys(BUILDING_GLB_PATHS) as BuildingTypeId[]).forEach((t) => {
    void loadBuildingGlbAsync(t);
  });
}

export function getCachedBuildingGlb(type: BuildingTypeId): GLTF | null {
  return glbCache.get(type) ?? null;
}

const BUILDING_STYLE: Record<
  BuildingTypeId,
  {
    targetHeight: number;
    wallTint: string;
    roofTint: string;
    crystalColor: string;
    flagColor: string;
    outline: string;
  }
> = {
  main_hall: {
    targetHeight: 3.45,
    wallTint: '#FFF6E8',
    roofTint: '#FF9BB8',
    crystalColor: '#FFE066',
    flagColor: '#FF85A2',
    outline: '#5C3D52',
  },
  gold_mine: {
    targetHeight: 2.0,
    wallTint: '#FFF4D4',
    roofTint: '#FFD166',
    crystalColor: '#FFE066',
    flagColor: '#F5B041',
    outline: '#5E4427',
  },
  magic_tower: {
    targetHeight: 3.35,
    wallTint: '#F4F0FF',
    roofTint: '#93C5FD',
    crystalColor: '#8BE9FD',
    flagColor: '#A78BFA',
    outline: '#3B426B',
  },
  chibi_barracks: {
    targetHeight: 2.35,
    wallTint: '#FFF1E6',
    roofTint: '#FFA8B8',
    crystalColor: '#A7F3D0',
    flagColor: '#FF9E8A',
    outline: '#5C3A45',
  },
};

export function buildGlbBuildingBody(
  type: BuildingTypeId,
  gltf: GLTF,
  slotIndex: number,
): { group: THREE.Group; animatedPart: THREE.Object3D } {
  const style = BUILDING_STYLE[type];
  const group = new THREE.Group();
  const cloned = gltf.scene.clone(true);
  const wallTint = new THREE.Color(style.wallTint);
  const roofTint = new THREE.Color(style.roofTint);

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const stdMat = srcMat as THREE.MeshStandardMaterial | undefined;
    const matName = (stdMat?.name ?? mesh.name ?? '').toLowerCase();
    const baseCol = stdMat?.color ? stdMat.color.clone() : new THREE.Color('#EFE6DC');

    // Transform drab grey/brown stone into bright fairytale pastel walls & colorful pastel roofs!
    const isRoofOrAccent =
      matName.includes('roof') ||
      matName.includes('red') ||
      matName.includes('blue') ||
      matName.includes('wood') ||
      matName.includes('team') ||
      baseCol.r > baseCol.b + 0.08 ||
      baseCol.b > baseCol.r + 0.08;

    if (isRoofOrAccent) {
      baseCol.lerp(roofTint, 0.62);
    } else {
      baseCol.lerp(wallTint, 0.58);
    }

    mesh.material = createSyncedToonOutlineMaterial(
      baseCol,
      stdMat?.map ?? null,
      style.outline,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });

  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const normScale = style.targetHeight / Math.max(size.y, 0.3);
  cloned.scale.multiplyScalar(normScale);
  cloned.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
  group.add(cloned);

  // Warm wooden-gold trim base plinth so every building pops cleanly off the pastel meadow
  const plinth = createOutlinedMesh(
    new THREE.CylinderGeometry(
      type === 'main_hall' ? 2.15 : 1.28,
      type === 'main_hall' ? 2.3 : 1.38,
      0.16,
      16,
    ),
    createToonMaterial({ color: '#F5DFBA' }),
    style.outline,
    0.03,
    false,
  );
  plinth.position.y = 0.08;
  group.add(plinth);

  // Cute fairytale extras on Nhà Chính: fluttering pastel pennant flag + 2 warm golden gate lanterns!
  if (type === 'main_hall') {
    const poleMat = createToonMaterial({ color: '#E8C58E' });
    const flagMat = createToonMaterial({
      color: style.flagColor,
      emissive: style.flagColor,
      emissiveIntensity: 0.22,
    });
    const pole = createOutlinedMesh(
      new THREE.CylinderGeometry(0.05, 0.06, 1.35, 6),
      poleMat,
      style.outline,
      0.03,
      false,
    );
    pole.position.set(0.65, style.targetHeight + 0.2, 0.25);
    const flag = createOutlinedMesh(
      new THREE.BoxGeometry(0.68, 0.38, 0.06),
      flagMat,
      style.outline,
      0.03,
      false,
    );
    flag.position.set(1.0, style.targetHeight + 0.62, 0.25);
    group.add(pole, flag);

    // Pair of warm golden lanterns flanking the entrance
    const lanternMat = createToonMaterial({
      color: '#FFF2A6',
      emissive: '#FFB703',
      emissiveIntensity: 0.95,
    });
    for (const side of [-1, 1]) {
      const post = createOutlinedMesh(
        new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6),
        poleMat,
        style.outline,
        0.03,
        false,
      );
      post.position.set(side * 1.42, 0.45, 1.55);
      const lamp = createOutlinedMesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        lanternMat,
        style.outline,
        0.03,
        false,
      );
      lamp.position.set(side * 1.42, 0.96, 1.55);
      group.add(post, lamp);
    }
  }

  // Floating spinning magical gem emblem above the roof
  const crystalMat = createToonMaterial({
    color: style.crystalColor,
    emissive: style.crystalColor,
    emissiveIntensity: 0.55,
  });
  const crystal = createOutlinedMesh(
    new THREE.OctahedronGeometry(type === 'main_hall' ? 0.34 : 0.28, 0),
    crystalMat,
    style.outline,
    0.035,
    false,
  );
  crystal.position.set(0, style.targetHeight + 0.55, 0);
  group.add(crystal);

  group.traverse((obj) => {
    obj.userData.buildSlotIndex = slotIndex;
  });

  return { group, animatedPart: crystal };
}
