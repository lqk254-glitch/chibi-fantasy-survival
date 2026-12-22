import * as THREE from 'three';
import type { StageConfig } from '../core/types';
import { createOutlinedMesh, createToonMaterial } from './toonMaterials';
import {
  instantiateNatureProp,
  loadNaturePropAsync,
  preloadNatureProps,
  type NaturePropId,
} from '../combat/natureGlbLoader';

export interface ArenaHandle {
  group: THREE.Group;
  update: (dt: number) => void;
}

/**
 * Hand-painted bright Pastel Fantasy Meadow ground texture:
 * - Soft mint & sunlit buttercup grass (NO dark asphalt or murky checkerboards!)
 * - Organic cream-sand fairytale trail running North Portal -> South Base Plaza
 * - Scattered pastel wildflowers, clover tufts & warm rounded stepping pebbles
 */
function createPastelMeadowGroundTexture(stage: StageConfig): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const themes = {
    pastel_meadow: {
      grassLight: '#A8E89A',
      grassMid: '#8FD986',
      grassSun: '#C8F29A',
      pathOuter: '#DFC08E',
      pathInner: '#F6E0B8',
      pebble: '#FFF4DC',
      flowers: ['#FF9EC4', '#FFE875', '#96D9FF', '#FFFFFF', '#FFB885'],
    },
    pastel_forest: {
      grassLight: '#BEECE2',
      grassMid: '#A6DFD8',
      grassSun: '#D8F5EA',
      pathOuter: '#D5C7E8',
      pathInner: '#F0E8FA',
      pebble: '#FAF6FF',
      flowers: ['#E0BBE4', '#9CE3F8', '#FFB3D9', '#FFF4B8', '#FFFFFF'],
    },
    pastel_ruins: {
      grassLight: '#F4E3C1',
      grassMid: '#E9D3AD',
      grassSun: '#FCF0D2',
      pathOuter: '#D9BC96',
      pathInner: '#FAF0DC',
      pebble: '#FFF9ED',
      flowers: ['#FFB3C6', '#FFE699', '#B8EBD0', '#FFFFFF', '#FFD0A8'],
    },
  };
  const pal = themes[stage.theme] ?? themes.pastel_meadow;

  // Base sunlit grass fill
  const baseGrad = ctx.createLinearGradient(0, 0, 1024, 1024);
  baseGrad.addColorStop(0, pal.grassLight);
  baseGrad.addColorStop(0.5, pal.grassMid);
  baseGrad.addColorStop(1, pal.grassLight);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  let seed = stage.chapter * 251 + 77;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Soft painterly sunlit grass patches
  for (let i = 0; i < 60; i++) {
    const px = rand() * 1024;
    const py = rand() * 1024;
    const rx = 55 + rand() * 110;
    const ry = 40 + rand() * 85;
    const g = ctx.createRadialGradient(px, py, 8, px, py, rx);
    g.addColorStop(0, i % 2 === 0 ? pal.grassSun : pal.grassLight);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Gentle organic cream-sand dirt footpath (North Portal -> South Nhà Chính Plaza)
  const drawPathRibbon = (halfWidth: number, color: string, alpha: number) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let y = 0; y <= 1024; y += 32) {
      const sway = Math.sin((y / 1024) * Math.PI * 2) * 20;
      const w = halfWidth + Math.sin(y * 0.025) * 10;
      if (y === 0) ctx.moveTo(512 + sway - w, y);
      else ctx.lineTo(512 + sway - w, y);
    }
    for (let y = 1024; y >= 0; y -= 32) {
      const sway = Math.sin((y / 1024) * Math.PI * 2) * 20;
      const w = halfWidth + Math.sin(y * 0.025) * 10;
      ctx.lineTo(512 + sway + w, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  drawPathRibbon(112, pal.pathOuter, 0.72);
  drawPathRibbon(92, pal.pathInner, 0.94);

  // Warm South Base Plaza stone clearing around Nhà Chính (bottom ~72% of plane)
  const plazaGrad = ctx.createRadialGradient(512, 745, 25, 512, 745, 195);
  plazaGrad.addColorStop(0, '#FFF8E8');
  plazaGrad.addColorStop(0.68, pal.pathInner);
  plazaGrad.addColorStop(1, 'rgba(249, 235, 208, 0)');
  ctx.fillStyle = plazaGrad;
  ctx.beginPath();
  ctx.arc(512, 745, 195, 0, Math.PI * 2);
  ctx.fill();

  // Cute rounded cream stepping stones along the footpath
  for (let y = 40; y < 980; y += 54) {
    const sway = Math.sin((y / 1024) * Math.PI * 2) * 20;
    const ox = (rand() - 0.5) * 78;
    ctx.fillStyle = pal.pebble;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.ellipse(512 + sway + ox, y, 16 + rand() * 14, 10 + rand() * 8, rand() * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Tiny soft grass blade strokes & pastel meadow wildflowers
  for (let i = 0; i < 240; i++) {
    const fx = rand() * 1024;
    const fy = rand() * 1024;
    const distFromPath = Math.abs(fx - (512 + Math.sin((fy / 1024) * Math.PI * 2) * 20));
    if (distFromPath < 96) continue; // Keep flowers along the grass & path borders

    if (i % 3 === 0) {
      // Cute 5-petal pastel daisy
      const col = pal.flowers[Math.floor(rand() * pal.flowers.length)];
      ctx.fillStyle = col;
      const r = 3.2 + rand() * 2.6;
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * r, fy + Math.sin(a) * r, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(fx, fy, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Soft clover / grass tuft stroke
      ctx.strokeStyle = '#8AD18A';
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx - 3, fy - 7);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 3, fy - 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Mounts a Stylized Nature MegaKit 3D prop (Tree, Flower Bush, Flowers, Rock)
 * with instant pastel procedural fallback while async load completes.
 */
function placeStylizedNatureProp(
  parent: THREE.Group,
  id: NaturePropId,
  x: number,
  z: number,
  targetHeight: number,
  leafColor: string,
  rotY = 0,
): void {
  const anchor = new THREE.Group();
  anchor.position.set(x, 0, z);
  anchor.rotation.y = rotY;
  parent.add(anchor);

  const fallback = new THREE.Group();
  const outline = '#5D4B66';
  if (id === 'tree') {
    const trunk = createOutlinedMesh(
      new THREE.CylinderGeometry(0.22, 0.34, targetHeight * 0.42, 8),
      createToonMaterial({ color: '#C69C72' }),
      outline,
      0.04,
    );
    trunk.position.y = targetHeight * 0.21;
    const crown = createOutlinedMesh(
      new THREE.SphereGeometry(targetHeight * 0.36, 12, 10),
      createToonMaterial({ color: leafColor }),
      outline,
      0.035,
    );
    crown.position.y = targetHeight * 0.64;
    fallback.add(trunk, crown);
  } else if (id === 'bush' || id === 'flower') {
    const puff = createOutlinedMesh(
      new THREE.SphereGeometry(targetHeight * 0.52, 10, 8),
      createToonMaterial({ color: leafColor }),
      outline,
      0.035,
      false,
    );
    puff.scale.set(1.2, 0.72, 1.2);
    puff.position.y = targetHeight * 0.32;
    fallback.add(puff);
  } else {
    const rock = createOutlinedMesh(
      new THREE.DodecahedronGeometry(targetHeight * 0.55, 0),
      createToonMaterial({ color: '#EAE2F3' }),
      outline,
      0.04,
    );
    rock.position.y = targetHeight * 0.35;
    fallback.add(rock);
  }
  anchor.add(fallback);

  void loadNaturePropAsync(id).then((gltf) => {
    if (!gltf) return;
    anchor.remove(fallback);
    const prop = instantiateNatureProp(id, gltf, targetHeight, leafColor);
    anchor.add(prop);
  });
}

interface PastelButterfly {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  orbitR: number;
}

/**
 * Sunny Pastel Fantasy Defense Meadow:
 * - TOP END (z = -19.5): Dreamy Fairy Rune Archway where waves spawn in arcs
 * - CENTER TRAIL: Cream-sand meadow footpath lined with Stylized Nature trees, flower bushes & rune pillars
 * - BOTTOM END (z = +11.6): Sunlit Flower Plaza for Nhà Chính + 6 spread magic pads
 */
export function buildPastelArena(stage: StageConfig): ArenaHandle {
  preloadNatureProps();
  const group = new THREE.Group();
  const pal = stage.palette;

  // Seamless wide meadow ground skirt outside the main painted map
  const skirtColors = {
    pastel_meadow: '#7CB55B',
    pastel_forest: '#589C8E',
    pastel_ruins: '#D9BE89',
  };
  const skirtMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 78),
    new THREE.MeshLambertMaterial({ color: skirtColors[stage.theme] ?? '#7CB55B' }),
  );
  skirtMesh.rotation.x = -Math.PI / 2;
  skirtMesh.position.set(0, -0.02, 0);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

  // High-detail stylized hand-painted game map texture per chapter (matching Clash-of-Clans stylized road + circular plaza at z = +11.6!)
  const mapPaths: Record<StageConfig['theme'], string> = {
    pastel_meadow: '/assets/art/map_meadow.jpg',
    pastel_forest: '/assets/art/map_forest.jpg',
    pastel_ruins: '/assets/art/map_ruins.jpg',
  };
  const mapLoader = new THREE.TextureLoader();
  const fallbackTex = createPastelMeadowGroundTexture(stage);
  const groundMat = new THREE.MeshLambertMaterial({
    map: fallbackTex,
    color: new THREE.Color('#FFFFFF'),
  });
  mapLoader.load(mapPaths[stage.theme] ?? '/assets/art/map_meadow.jpg', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    groundMat.map = tex;
    groundMat.needsUpdate = true;
  });

  // Exact alignment: 25 x 44.4 plane centered at z = +0.6 places the cobblestone plaza (~74.8% from top) right at z = +11.6!
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(25, 44.4), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0.005, 0.6);
  ground.receiveShadow = true;
  group.add(ground);

  // Soft pastel flower-petal rune ring framing Nhà Chính plaza (NO harsh debug lines!)
  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(2.65, 2.95, 40),
    new THREE.MeshBasicMaterial({
      color: '#FFE6A3',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(0, 0.02, 11.6);
  group.add(plazaRing);

  const stoneMat = createToonMaterial({
    color: stage.theme === 'pastel_ruins' ? '#F3E3CA' : '#F2ECF8',
  });
  const runeGlowMat = createToonMaterial({
    color: '#FFF2A6',
    emissive: '#FFD166',
    emissiveIntensity: 0.72,
  });
  const outline = '#6A5678';

  // TOP END (z = -19.5): Pastel Fairy Stone Portal Archway
  const portalGroup = new THREE.Group();
  portalGroup.position.set(0, 0, -19.5);
  for (const dir of [-1, 1]) {
    const pillar = createOutlinedMesh(
      new THREE.CylinderGeometry(0.62, 0.78, 4.1, 10),
      stoneMat,
      outline,
      0.035,
    );
    pillar.position.set(dir * 5.2, 2.05, 0);
    const orb = createOutlinedMesh(
      new THREE.OctahedronGeometry(0.42, 0),
      runeGlowMat,
      outline,
      0.035,
      false,
    );
    orb.position.set(dir * 5.2, 4.5, 0);
    portalGroup.add(pillar, orb);
  }
  const archBeam = createOutlinedMesh(
    new THREE.BoxGeometry(11.6, 0.78, 1.05),
    stoneMat,
    outline,
    0.03,
  );
  archBeam.position.set(0, 4.2, 0);
  portalGroup.add(archBeam);

  const portalGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(9.4, 3.5),
    new THREE.MeshBasicMaterial({
      color: stage.theme === 'pastel_ruins' ? '#FFD08A' : '#B8A6FF',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  portalGlow.position.set(0, 1.85, 0);
  portalGroup.add(portalGlow);
  group.add(portalGroup);

  // Lush Flanking Stylized Nature Trees, Blooming Flower Bushes & Glowing Pastel Rune Pillars
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = -17.5 + i * 4.6;
      const leafCol = pal.treeColors[(i + (side > 0 ? 2 : 0)) % pal.treeColors.length];

      // Outer forest treeline pulled cleanly into portrait frame borders (Stylized Nature CommonTree_3)
      placeStylizedNatureProp(
        group,
        'tree',
        side * (8.8 + (i % 2) * 1.1),
        z,
        4.4 + (i % 3) * 0.65,
        leafCol,
        i * 1.1 + side,
      );

      // Mid-edge blooming bushes & glowing fairy stone lanterns
      if (i % 2 === 0) {
        const pillarGroup = new THREE.Group();
        pillarGroup.position.set(side * 8.9, 0, z + 1.2);
        const base = createOutlinedMesh(
          new THREE.CylinderGeometry(0.55, 0.68, 0.45, 8),
          stoneMat,
          outline,
          0.035,
        );
        base.position.y = 0.22;
        const col = createOutlinedMesh(
          new THREE.CylinderGeometry(0.32, 0.4, 1.85, 8),
          stoneMat,
          outline,
          0.035,
        );
        col.position.y = 1.25;
        const crystal = createOutlinedMesh(
          new THREE.OctahedronGeometry(0.32, 0),
          runeGlowMat,
          outline,
          0.035,
          false,
        );
        crystal.position.y = 2.55;
        pillarGroup.add(base, col, crystal);
        group.add(pillarGroup);
      } else {
        placeStylizedNatureProp(
          group,
          'bush',
          side * 8.7,
          z + 0.8,
          1.45,
          leafCol,
          i * 0.9,
        );
      }

      // Cute flower clusters & tiny stylized pebbles framing the meadow edge
      placeStylizedNatureProp(
        group,
        i % 3 === 0 ? 'rock' : 'flower',
        side * (7.4 + (i % 2) * 0.8),
        z - 0.6,
        i % 3 === 0 ? 0.95 : 0.72,
        pal.treeColors[(i + 1) % pal.treeColors.length],
        i * 1.7,
      );
    }
  }

  // Soft sunlit floating sparkles / pastel motes
  const sparkleCount = 42;
  const sparklePositions = new Float32Array(sparkleCount * 3);
  const sparkleBaseY = new Float32Array(sparkleCount);
  const sparklePhases = new Float32Array(sparkleCount);

  for (let i = 0; i < sparkleCount; i++) {
    sparklePositions[i * 3] = (Math.random() - 0.5) * 18;
    const y = 0.8 + Math.random() * 2.8;
    sparklePositions[i * 3 + 1] = y;
    sparklePositions[i * 3 + 2] = -15 + Math.random() * 30;
    sparkleBaseY[i] = y;
    sparklePhases[i] = Math.random() * Math.PI * 2;
  }

  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
  const sparkles = new THREE.Points(
    sparkleGeo,
    new THREE.PointsMaterial({
      color: '#FFF6B8',
      size: 0.22,
      transparent: true,
      opacity: 0.75,
    }),
  );
  group.add(sparkles);

  // 6 Cute Pastel Butterflies fluttering gently over the meadow
  const butterflies: PastelButterfly[] = [];
  const bfColors = ['#FFB7D5', '#B8E8FF', '#FFF099', '#D6C4FF', '#FFC4A3', '#A8F5D0'];
  const wingGeo = new THREE.PlaneGeometry(0.28, 0.22);

  for (let i = 0; i < 6; i++) {
    const bfGroup = new THREE.Group();
    const wingMat = new THREE.MeshBasicMaterial({
      color: bfColors[i % bfColors.length],
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.x = -0.14;
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.x = 0.14;
    bfGroup.add(leftWing, rightWing);

    const baseX = (i % 2 === 0 ? -1 : 1) * (3.2 + (i % 3) * 2.2);
    const baseY = 1.6 + (i % 3) * 0.45;
    const baseZ = -8 + i * 4.2;
    bfGroup.position.set(baseX, baseY, baseZ);
    group.add(bfGroup);

    butterflies.push({
      group: bfGroup,
      leftWing,
      rightWing,
      baseX,
      baseY,
      baseZ,
      phase: i * 1.15,
      orbitR: 1.4 + (i % 2) * 0.9,
    });
  }

  let clock = 0;
  return {
    group,
    update: (dt: number) => {
      clock += dt;
      portalGlow.material.opacity = 0.24 + Math.sin(clock * 2.8) * 0.08;
      plazaRing.rotation.z += dt * 0.18;

      const pos = sparkleGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sparkleCount; i++) {
        pos.setY(i, sparkleBaseY[i] + Math.sin(clock * 1.3 + sparklePhases[i]) * 0.3);
      }
      pos.needsUpdate = true;

      for (const bf of butterflies) {
        const t = clock * 0.75 + bf.phase;
        const nx = bf.baseX + Math.cos(t) * bf.orbitR;
        const nz = bf.baseZ + Math.sin(t * 0.8) * bf.orbitR;
        bf.group.position.set(nx, bf.baseY + Math.sin(t * 2.4) * 0.28, nz);
        bf.group.rotation.y = -t + Math.PI / 2;
        const flap = Math.sin(clock * 14 + bf.phase) * 0.72;
        bf.leftWing.rotation.y = flap;
        bf.rightWing.rotation.y = -flap;
      }
    },
  };
}
