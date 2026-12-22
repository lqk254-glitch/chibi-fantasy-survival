import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getThreeStepGradientMap } from '../core/toonMaterials';

export type NaturePropId = 'tree' | 'bush' | 'flower' | 'rock';

const NATURE_PATHS: Record<NaturePropId, string> = {
  tree: '/assets/models/nature/CommonTree_3.gltf',
  bush: '/assets/models/nature/Bush_Common_Flowers.gltf',
  flower: '/assets/models/nature/Flower_3_Group.gltf',
  rock: '/assets/models/nature/Rock_Medium_1.gltf',
};

const loader = new GLTFLoader();
const cache = new Map<NaturePropId, GLTF>();
const inflight = new Map<NaturePropId, Promise<GLTF | null>>();

export function loadNaturePropAsync(id: NaturePropId): Promise<GLTF | null> {
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(id);
  if (pending) return pending;

  const p = loader
    .loadAsync(NATURE_PATHS[id])
    .then((gltf) => {
      cache.set(id, gltf);
      inflight.delete(id);
      return gltf;
    })
    .catch(() => {
      inflight.delete(id);
      return null;
    });
  inflight.set(id, p);
  return p;
}

export function preloadNatureProps(): void {
  (Object.keys(NATURE_PATHS) as NaturePropId[]).forEach((id) => {
    void loadNaturePropAsync(id);
  });
}

export function instantiateNatureProp(
  id: NaturePropId,
  gltf: GLTF,
  targetHeight: number,
  pastelLeafTint: string,
): THREE.Group {
  const wrap = new THREE.Group();
  const cloned = gltf.scene.clone(true);
  const leafTint = new THREE.Color(pastelLeafTint);
  const creamTint = new THREE.Color('#FFF6E8');

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const stdMat = srcMat as THREE.MeshStandardMaterial | undefined;
    const matName = (stdMat?.name ?? mesh.name ?? '').toLowerCase();
    const isFoliage =
      matName.includes('leaf') ||
      matName.includes('leaves') ||
      matName.includes('flower') ||
      matName.includes('bush') ||
      id === 'flower';

    const baseCol = stdMat?.color ? stdMat.color.clone() : new THREE.Color('#FFFFFF');
    if (isFoliage) {
      baseCol.lerp(leafTint, id === 'flower' ? 0.25 : 0.45);
    } else {
      baseCol.lerp(creamTint, 0.28);
    }

    const toonMat = new THREE.MeshToonMaterial({
      color: baseCol,
      map: stdMat?.map ?? null,
      gradientMap: getThreeStepGradientMap(),
      emissive: baseCol.clone().multiplyScalar(0.16),
      emissiveIntensity: 0.42,
      alphaTest: stdMat?.map && isFoliage ? 0.42 : 0,
      side: isFoliage ? THREE.DoubleSide : THREE.FrontSide,
    });

    mesh.material = toonMat;
    mesh.castShadow = id === 'tree' || id === 'rock';
    mesh.receiveShadow = true;
  });

  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = targetHeight / Math.max(size.y, 0.2);
  cloned.scale.multiplyScalar(scale);
  cloned.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  wrap.add(cloned);
  return wrap;
}
