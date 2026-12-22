import * as THREE from 'three';
import { createOutlinedMesh, createToonMaterial } from '../core/toonMaterials';
import type { PetConfig } from '../core/types';

export interface PetRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wingsOrTail: THREE.Object3D[];
  updateAnimation: (dt: number, attackRecoil: number) => void;
}

/**
 * Modular Procedural 3D Anime Chibi Pet Builder:
 * Hovering pastel companions (Star Slime, Mini Ember Dragon, Frost Owl, Cloud Fox)
 * rendered with the exact same 3-step MeshToonMaterial + dark outline as Chibi Heroes.
 */
export function buildChibiPetMesh(config: PetConfig): PetRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = createToonMaterial({ color: config.palette.body });
  const accentMat = createToonMaterial({
    color: config.palette.accent,
    emissive: config.palette.glow,
    emissiveIntensity: 0.35,
  });
  const eyeMat = createToonMaterial({ color: '#2B1F32' });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const outline = config.palette.outline;
  const wingsOrTail: THREE.Object3D[] = [];

  // Main cute round chibi body
  const bodyMesh = createOutlinedMesh(
    new THREE.SphereGeometry(0.36, 14, 14),
    bodyMat,
    outline,
    0.04,
  );
  bodyMesh.scale.set(1.06, 0.94, 1.0);
  bodyGroup.add(bodyMesh);

  // Big anime eyes + specular highlight dots
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
    eye.position.set(side * 0.14, 0.05, 0.31);
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), whiteMat);
    sparkle.position.set(side * 0.16, 0.08, 0.365);
    bodyGroup.add(eye, sparkle);
  }

  // Archetype-specific cute features
  if (config.archetype === 'star_slime') {
    const crown = createOutlinedMesh(
      new THREE.OctahedronGeometry(0.14, 0),
      accentMat,
      outline,
      0.03,
      false,
    );
    crown.position.set(0, 0.44, 0);
    bodyGroup.add(crown);
    wingsOrTail.push(crown);
  } else if (config.archetype === 'ember_dragon') {
    // Little golden horns + flapping dragon wings
    for (const side of [-1, 1]) {
      const horn = createOutlinedMesh(
        new THREE.ConeGeometry(0.06, 0.18, 6),
        accentMat,
        outline,
        0.02,
        false,
      );
      horn.position.set(side * 0.16, 0.34, 0.04);
      horn.rotation.z = -side * 0.28;
      bodyGroup.add(horn);

      const wing = createOutlinedMesh(
        new THREE.BoxGeometry(0.32, 0.05, 0.22),
        accentMat,
        outline,
        0.02,
        false,
      );
      wing.position.set(side * 0.4, 0.08, -0.08);
      bodyGroup.add(wing);
      wingsOrTail.push(wing);
    }
  } else if (config.archetype === 'frost_owl') {
    // Little beak + snowy flapping wings + ear tufts
    const beak = createOutlinedMesh(
      new THREE.ConeGeometry(0.06, 0.14, 5),
      createToonMaterial({ color: '#FFB74D' }),
      outline,
      0.02,
      false,
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.02, 0.38);
    bodyGroup.add(beak);

    for (const side of [-1, 1]) {
      const tuft = createOutlinedMesh(
        new THREE.ConeGeometry(0.07, 0.16, 5),
        accentMat,
        outline,
        0.02,
        false,
      );
      tuft.position.set(side * 0.2, 0.32, 0.06);
      tuft.rotation.z = -side * 0.35;
      bodyGroup.add(tuft);

      const wing = createOutlinedMesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        accentMat,
        outline,
        0.02,
        false,
      );
      wing.scale.set(1.2, 0.4, 0.9);
      wing.position.set(side * 0.38, 0.02, -0.02);
      bodyGroup.add(wing);
      wingsOrTail.push(wing);
    }
  } else {
    // Cloud Fox: fluffy fox ears + glowing puff tail
    for (const side of [-1, 1]) {
      const ear = createOutlinedMesh(
        new THREE.ConeGeometry(0.1, 0.24, 6),
        accentMat,
        outline,
        0.02,
        false,
      );
      ear.position.set(side * 0.18, 0.36, 0.02);
      ear.rotation.z = -side * 0.25;
      bodyGroup.add(ear);
    }
    const tail = createOutlinedMesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      accentMat,
      outline,
      0.03,
      false,
    );
    tail.scale.set(0.85, 0.85, 1.35);
    tail.position.set(0, 0.08, -0.42);
    bodyGroup.add(tail);
    wingsOrTail.push(tail);
  }

  // Soft glowing aura ring underneath pet
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.38, 20),
    new THREE.MeshBasicMaterial({
      color: config.palette.glow,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = -0.45;
  bodyGroup.add(aura);

  let phase = Math.random() * Math.PI * 2;
  return {
    root,
    bodyGroup,
    wingsOrTail,
    updateAnimation(dt: number, attackRecoil: number) {
      phase += dt * 5.2;
      bodyGroup.position.y = 1.18 + Math.sin(phase) * 0.16 + attackRecoil * 0.22;
      const scalePop = 1 + attackRecoil * 0.18;
      bodyGroup.scale.set(scalePop, scalePop, scalePop);
      wingsOrTail.forEach((part, idx) => {
        if (config.archetype === 'star_slime') {
          part.rotation.y += dt * 3.0;
        } else if (config.archetype === 'cloud_fox') {
          part.rotation.y = Math.sin(phase * 1.4) * 0.35;
        } else {
          const side = idx === 0 ? -1 : 1;
          part.rotation.z = side * (0.25 + Math.sin(phase * 2.2) * 0.45);
        }
      });
    },
  };
}
