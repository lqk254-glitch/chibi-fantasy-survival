import * as THREE from 'three';

interface TransientEffect {
  object: THREE.Object3D;
  age: number;
  lifetime: number;
  update: (dt: number, progress: number) => void;
  cleanup: () => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  lifetime: number;
  startScale: number;
}

const sharedParticleGeo = new THREE.OctahedronGeometry(0.14, 0);

function disposeObjectMaterials(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh | THREE.Line | THREE.Sprite;
    if (mesh.geometry && mesh.geometry !== sharedParticleGeo) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      const spriteMat = mat as THREE.SpriteMaterial;
      if (spriteMat.map) spriteMat.map.dispose();
      mat.dispose();
    }
  });
}

export class VfxSystem {
  private scene: THREE.Scene;
  private effects: TransientEffect[] = [];
  private particles: BurstParticle[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /**
   * Glowing pastel arc sword slash VFX in front of hero.
   */
  spawnSwordSlash(
    origin: THREE.Vector3,
    facingAngle: number,
    range: number,
    color = '#FFF2A6',
    accentColor = '#FFAEDB',
  ): void {
    const group = new THREE.Group();
    group.position.set(origin.x, 0.95, origin.z);
    group.rotation.y = facingAngle;

    // Soft radiant pastel crescent arc (gentle glow, never blinding white)
    const outerGeo = new THREE.RingGeometry(
      range * 0.56,
      range * 0.94,
      24,
      1,
      -Math.PI * 0.38,
      Math.PI * 0.76,
    );
    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.rotation.z = Math.PI / 2;
    group.add(outerMesh);

    // Delicate inner pastel energy ribbon
    const innerGeo = new THREE.RingGeometry(
      range * 0.42,
      range * 0.62,
      18,
      1,
      -Math.PI * 0.32,
      Math.PI * 0.64,
    );
    const innerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.rotation.z = Math.PI / 2;
    innerMesh.position.y = 0.04;
    group.add(innerMesh);

    this.scene.add(group);
    this.effects.push({
      object: group,
      age: 0,
      lifetime: 0.22,
      update: (_dt, p) => {
        const s = 0.82 + p * 0.28;
        group.scale.set(s, 1, s);
        group.rotation.y = facingAngle + (p - 0.5) * 0.42;
        outerMat.opacity = (1 - p) * 0.62;
        innerMat.opacity = (1 - p) * 0.48;
      },
      cleanup: () => {
        this.scene.remove(group);
        disposeObjectMaterials(group);
      },
    });
  }

  /**
   * Kaito Liên Hoàn Quyền punch flurry & golden-wind qi impact waves!
   */
  spawnPunchFlurry(
    origin: THREE.Vector3,
    facingAngle: number,
    range: number,
  ): void {
    const dirX = Math.sin(facingAngle);
    const dirZ = Math.cos(facingAngle);

    for (let i = 0; i < 3; i++) {
      const lateral = (i - 1) * 0.55;
      const perpX = Math.cos(facingAngle) * lateral;
      const perpZ = -Math.sin(facingAngle) * lateral;
      const start = new THREE.Vector3(
        origin.x + dirX * (0.9 + i * 0.35) + perpX,
        0.95 + (i % 2) * 0.25,
        origin.z + dirZ * (0.9 + i * 0.35) + perpZ,
      );

      const ringGeo = new THREE.RingGeometry(0.18, 0.58, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: i === 2 ? '#FFE082' : '#FF9800',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.position.copy(start);
      mesh.rotation.y = facingAngle;
      this.scene.add(mesh);

      const travel = range * 0.65;
      this.effects.push({
        object: mesh,
        age: 0,
        lifetime: 0.22 + i * 0.05,
        update: (dt, p) => {
          mesh.position.x += dirX * travel * dt * 4.5;
          mesh.position.z += dirZ * travel * dt * 4.5;
          const s = 0.7 + p * 1.4;
          mesh.scale.set(s, s, s);
          ringMat.opacity = (1 - p) * 0.92;
        },
        cleanup: () => {
          this.scene.remove(mesh);
          disposeObjectMaterials(mesh);
        },
      });
    }
  }

  /**
   * Expanding shockwave ring (used for Fireball AoE, Boss Slam, Bộ Pháp Phong Lôi, Level-Up burst).
   */
  spawnRingBurst(
    pos: THREE.Vector3,
    maxRadius: number,
    color: string,
    lifetime = 0.36,
    yHeight = 0.14,
  ): void {
    const geo = new THREE.RingGeometry(0.68, 1.0, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, yHeight, pos.z);
    this.scene.add(mesh);

    this.effects.push({
      object: mesh,
      age: 0,
      lifetime,
      update: (_dt, p) => {
        const ease = 1 - Math.pow(1 - p, 2);
        const r = Math.max(0.2, maxRadius * ease);
        mesh.scale.set(r, r, 1);
        mat.opacity = (1 - p) * 0.88;
      },
      cleanup: () => {
        this.scene.remove(mesh);
        disposeObjectMaterials(mesh);
      },
    });
  }

  /**
   * Jagged chain lightning bolt connecting an ordered array of world positions.
   */
  spawnLightningChain(points: THREE.Vector3[]): void {
    if (points.length < 2) return;

    const jagged: THREE.Vector3[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const segments = 5;
      for (let s = 0; s < segments; s++) {
        const t = s / segments;
        const pt = new THREE.Vector3().lerpVectors(a, b, t);
        if (s > 0) {
          pt.x += (Math.random() - 0.5) * 0.48;
          pt.y += 0.25 + (Math.random() - 0.5) * 0.35;
          pt.z += (Math.random() - 0.5) * 0.48;
        }
        jagged.push(pt);
      }
    }
    jagged.push(points[points.length - 1].clone());

    const geo = new THREE.BufferGeometry().setFromPoints(jagged);
    const mat = new THREE.LineBasicMaterial({
      color: '#FFF48F',
      transparent: true,
      opacity: 1,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);

    this.effects.push({
      object: line,
      age: 0,
      lifetime: 0.22,
      update: (_dt, p) => {
        mat.opacity = 1 - p;
      },
      cleanup: () => {
        this.scene.remove(line);
        disposeObjectMaterials(line);
      },
    });
  }

  /**
   * Pastel hit / death dissolve particle burst.
   */
  spawnParticles(
    pos: THREE.Vector3,
    color: string,
    count = 8,
    speed = 4.2,
    scale = 1.0,
  ): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(sharedParticleGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.5, pos.z);
      const s = scale * (0.65 + Math.random() * 0.7);
      mesh.scale.setScalar(s);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        2.2 + Math.random() * 3.0,
        Math.sin(angle) * spd,
      );

      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        age: 0,
        lifetime: 0.35 + Math.random() * 0.25,
        startScale: s,
      });
    }
  }

  /**
   * Bold Duck-Survival style outlined damage / heal popup sprite (auto-formats >=1000 as 1.07K).
   */
  spawnFloatingText(
    pos: THREE.Vector3,
    text: string,
    color = '#FFFFFF',
    isCrit = false,
  ): void {
    const numeric = Number(text);
    const displayText =
      !Number.isNaN(numeric) && Math.abs(numeric) >= 1000
        ? `${(numeric / 1000).toFixed(2)}K`
        : text;

    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 72;
    const ctx = canvas.getContext('2d')!;

    ctx.font = isCrit
      ? '900 42px "Trebuchet MS", system-ui, sans-serif'
      : '900 34px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1F110A';
    ctx.strokeText(displayText, 100, 38);

    ctx.fillStyle = color;
    ctx.fillText(displayText, 100, 38);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.65,
      pos.y + 1.68,
      pos.z + (Math.random() - 0.5) * 0.35,
    );
    const baseW = isCrit ? 2.25 : 1.72;
    const baseH = isCrit ? 0.84 : 0.64;
    sprite.scale.set(baseW, baseH, 1);
    sprite.renderOrder = 10;

    this.scene.add(sprite);
    this.effects.push({
      object: sprite,
      age: 0,
      lifetime: 0.62,
      update: (dt, p) => {
        sprite.position.y += dt * (2.0 * (1 - p * 0.55));
        const pop = p < 0.18 ? 0.78 + (p / 0.18) * 0.44 : 1.22 - (p - 0.18) * 0.3;
        sprite.scale.set(baseW * pop, baseH * pop, 1);
        mat.opacity = p > 0.55 ? 1 - (p - 0.55) / 0.45 : 1;
      },
      cleanup: () => {
        this.scene.remove(sprite);
        disposeObjectMaterials(sprite);
      },
    });
  }

  update(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.lifetime);
      fx.update(dt, p);
      if (fx.age >= fx.lifetime) {
        fx.cleanup();
        this.effects.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      const p = Math.min(1, pt.age / pt.lifetime);
      pt.vel.y -= 11.5 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      if (pt.mesh.position.y < 0.1) pt.mesh.position.y = 0.1;
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.rotation.y += dt * 9;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.startScale * (1 - p)));
      const mat = pt.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 1 - p;

      if (pt.age >= pt.lifetime) {
        this.scene.remove(pt.mesh);
        mat.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  clear(): void {
    for (const fx of this.effects) fx.cleanup();
    this.effects = [];
    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
      (pt.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
  }
}
