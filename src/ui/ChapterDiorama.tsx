import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createOutlinedMesh, createToonMaterial } from '../core/toonMaterials';
import { buildBuildingMesh } from '../combat/buildingBuilder';
import type { StageConfig } from '../core/types';

interface ChapterDioramaProps {
  stage: StageConfig;
}

/**
 * Live 3D Isometric Miniature Chapter Diorama Island on a sleek dark slate pedestal
 * inspired by Duck Survival's iconic Home Adventure centerpiece!
 */
export const ChapterDiorama: React.FC<ChapterDioramaProps> = ({ stage }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const w = host.clientWidth || 320;
    const h = host.clientHeight || 220;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 60);
    camera.position.set(0, 5.4, 8.6);
    camera.lookAt(0, 0.75, 0);

    scene.add(new THREE.HemisphereLight('#FFFDF7', '#E6B87A', 1.35));
    const sun = new THREE.DirectionalLight('#FFF6E5', 1.35);
    sun.position.set(6, 10, 8);
    scene.add(sun);

    const island = new THREE.Group();
    scene.add(island);

    const outline = '#231A26';
    const pal = stage.palette;

    // Sleek dark navy-slate diorama pedestal base (like Screenshot 1)
    const baseDark = createOutlinedMesh(
      new THREE.BoxGeometry(4.6, 0.95, 4.2),
      createToonMaterial({ color: '#2F3D52' }),
      outline,
      0.03,
      false,
    );
    baseDark.position.y = -0.58;
    island.add(baseDark);

    const baseRim = createOutlinedMesh(
      new THREE.BoxGeometry(4.85, 0.24, 4.45),
      createToonMaterial({ color: '#465873' }),
      outline,
      0.025,
      false,
    );
    baseRim.position.y = -0.05;
    island.add(baseRim);

    // Top turf / stone slab
    const topSlab = createOutlinedMesh(
      new THREE.BoxGeometry(4.45, 0.36, 4.05),
      createToonMaterial({ color: pal.grassA }),
      outline,
      0.03,
      false,
    );
    topSlab.position.y = 0.24;
    island.add(topSlab);

    // Path stripe across diorama
    const path = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.04, 4.02),
      createToonMaterial({ color: stage.theme === 'pastel_ruins' ? '#D6B88D' : '#FFF1D0' }),
    );
    path.position.set(0, 0.43, 0);
    island.add(path);

    // Miniature Pastel Castle Keep (left-back)
    const keep = buildBuildingMesh('main_hall', 2, 0);
    keep.root.scale.setScalar(0.55);
    keep.root.position.set(-0.95, 0.42, -0.65);
    island.add(keep.root);

    // Miniature Magic Tower (right-back)
    const tower = buildBuildingMesh('magic_tower', 1, 1);
    tower.root.scale.setScalar(0.52);
    tower.root.position.set(1.25, 0.42, -0.75);
    island.add(tower.root);

    // Miniature Gold Mine (right-front)
    const mine = buildBuildingMesh('gold_mine', 1, 2);
    mine.root.scale.setScalar(0.46);
    mine.root.position.set(1.25, 0.42, 0.95);
    island.add(mine.root);

    // Miniature Pastel Puff-Trees / Crystals on left-front
    const trunkMat = createToonMaterial({ color: '#B07D56' });
    for (let i = 0; i < 3; i++) {
      const tree = new THREE.Group();
      const tx = -1.55 + i * 0.48;
      const tz = 0.85 + (i % 2) * 0.45;
      tree.position.set(tx, 0.42, tz);
      const trunk = createOutlinedMesh(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 7), trunkMat, outline, 0.05, false);
      trunk.position.y = 0.28;
      const leaf = createOutlinedMesh(
        new THREE.SphereGeometry(0.42, 12, 10),
        createToonMaterial({ color: pal.treeColors[i % pal.treeColors.length] }),
        outline,
        0.045,
        false,
      );
      leaf.position.y = 0.72;
      tree.add(trunk, leaf);
      island.add(tree);
    }

    let raf = 0;
    let clock = 0;
    let last = performance.now();

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;

      island.rotation.y = Math.sin(clock * 0.55) * 0.24 - 0.12;
      island.position.y = Math.sin(clock * 1.4) * 0.08;
      if (keep.animatedPart) keep.animatedPart.rotation.y += dt * 1.6;
      if (tower.animatedPart) tower.animatedPart.rotation.y += dt * 1.8;
      if (mine.animatedPart) mine.animatedPart.rotation.y += dt * 2.0;

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    const onResize = () => {
      if (!host) return;
      const rw = host.clientWidth || 320;
      const rh = host.clientHeight || 220;
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, [stage]);

  return <div ref={hostRef} className="diorama-canvas-box" />;
};
