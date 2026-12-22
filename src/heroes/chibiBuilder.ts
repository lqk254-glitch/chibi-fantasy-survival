import * as THREE from 'three';
import type { HeroConfig } from '../core/types';
import {
  createAnimeHeroFaceTexture,
  createGroundShadow,
  createOutlinedMesh,
  createToonMaterial,
} from '../core/toonMaterials';

export interface ChibiAnimState {
  isMoving: boolean;
  speedRatio: number;
  attackProgress: number; // 0 = idle, (0..1] = swing/flurry animation
  isUltimate?: boolean;
  ultimateProgress?: number; // [0..1] = ultimate dash/slam animation
  overrideActionSprite?: string | null; // Active Taijutsu skill or Morning Peacock stage sprite!
  overrideActionScale?: number; // Extra visual pop for Beast Mode / Sky Breaker / Explosion!
  overrideActionOffsetY?: number; // Vertical lift for aerial kicks (Dynamic Lv5, Rising Lv5/Lv6!)
  gateLevel?: number; // 1..8 unlocked Gate tier -> drives continuous persistent anime aura intensity!
  gateSpritePath?: string | null;
  gateAuraColor?: string | null;
  gateBodyShake?: boolean;
  gateDeathBurst?: boolean;
  gateAfterimageRun?: boolean;
  isDead: boolean;
  deathProgress: number;
  camera?: THREE.Camera;
  facingX?: number;
}

export interface ChibiRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  cape: THREE.Group;
  weaponPivot: THREE.Group;
  hairLeft: THREE.Group;
  hairRight: THREE.Group;
  toonMaterials: THREE.MeshToonMaterial[];
  originalEmissives: THREE.Color[];
  isBillboardSprite?: boolean;
  updateAnimation: (dt: number, state: ChibiAnimState) => void;
  setHitFlash: (active: boolean) => void;
}

const spriteTextureCache = new Map<string, THREE.Texture>();
let cachedAnimeAuraFrames: THREE.CanvasTexture[] | null = null;
let cachedFrontWispFrames: THREE.CanvasTexture[] | null = null;

/**
 * Generates a 6-frame animated Anime Chakra / Flame Aura texture sequence (white + alpha)
 * so it can be tinted in real time to ANY Gate color (Mint, Sky-Blue, Red, Emerald, Royal Blue, Crimson Fire)
 * and stays 100% continuously alive behind & around Kaito during EVERY animation frame!
 */
function getAnimatedAuraFrames(): THREE.CanvasTexture[] {
  if (cachedAnimeAuraFrames) return cachedAnimeAuraFrames;
  const frames: THREE.CanvasTexture[] = [];
  const frameCount = 6;

  for (let f = 0; f < frameCount; f++) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const phase = (f / frameCount) * Math.PI * 2;

    // 1. Soft glowing core aura halo behind character silhouette
    const coreGrad = ctx.createRadialGradient(128, 148, 14, 128, 140, 108);
    coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    coreGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.56)');
    coreGrad.addColorStop(0.76, 'rgba(255, 255, 255, 0.22)');
    coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.ellipse(128, 142, 92, 106, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Dynamic rising anime flame tongues (14 flickering tongues around body!)
    for (let i = 0; i < 14; i++) {
      const t = i / 14;
      const baseAngle = -Math.PI * 0.92 + t * Math.PI * 0.84; // Wraps left -> top -> right
      const sway = Math.sin(phase + i * 1.35) * 14;
      const stretch = 1 + Math.sin(phase * 2 + i * 1.9) * 0.24;
      const baseX = 128 + Math.cos(baseAngle) * 58;
      const baseY = 186 + Math.sin(baseAngle) * 44;
      const tipX = 128 + Math.cos(baseAngle) * (88 * stretch) + sway;
      const tipY = baseY - (74 + (i % 3) * 18) * stretch;

      const flameGrad = ctx.createLinearGradient(baseX, baseY, tipX, tipY);
      flameGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
      flameGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.55)');
      flameGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = flameGrad;

      const w = 15 + (i % 3) * 5;
      ctx.beginPath();
      ctx.moveTo(baseX - w, baseY);
      ctx.quadraticCurveTo(baseX - w * 0.5 + sway * 0.6, (baseY + tipY) * 0.5, tipX, tipY);
      ctx.quadraticCurveTo(baseX + w * 0.5 + sway * 0.3, (baseY + tipY) * 0.5, baseX + w, baseY);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Rising chakra sparks & energy embers
    for (let s = 0; s < 16; s++) {
      const seed = (s * 47 + 13) % 100;
      const rise = ((s / 16 + f / frameCount) % 1.0);
      const sx = 46 + (seed / 100) * 164 + Math.sin(phase + s) * 8;
      const sy = 228 - rise * 188;
      const alpha = Math.sin(rise * Math.PI) * 0.92;
      const sr = 2.6 + (s % 3) * 1.4;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 0.75, sr * 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    frames.push(tex);
  }

  cachedAnimeAuraFrames = frames;
  return frames;
}

/**
 * Generates a 6-frame lightweight Front Chakra Wisp overlay (swirling rings + edge sparks)
 * placed slightly in front of the sprite so the Gate aura visibly wraps AROUND the character!
 */
function getFrontWispFrames(): THREE.CanvasTexture[] {
  if (cachedFrontWispFrames) return cachedFrontWispFrames;
  const frames: THREE.CanvasTexture[] = [];
  const frameCount = 6;

  for (let f = 0; f < frameCount; f++) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const phase = (f / frameCount) * Math.PI * 2;

    ctx.lineCap = 'round';
    for (let a = 0; a < 3; a++) {
      const yBase = 196 - a * 42 + Math.sin(phase + a * 2) * 8;
      const grad = ctx.createLinearGradient(36, yBase, 220, yBase);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.25, 'rgba(255,255,255,0.62)');
      grad.addColorStop(0.75, 'rgba(255,255,255,0.62)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4.5 - a * 0.8;
      ctx.beginPath();
      ctx.moveTo(42, yBase + Math.sin(phase + a) * 10);
      ctx.quadraticCurveTo(128, yBase + 22 * Math.cos(phase + a), 214, yBase - Math.sin(phase + a) * 10);
      ctx.stroke();
    }

    // Outer edge sparks
    for (let s = 0; s < 10; s++) {
      const ang = phase + (s / 10) * Math.PI * 2;
      const rx = 74 + (s % 2) * 16;
      const ry = 84 + (s % 3) * 10;
      const px = 128 + Math.cos(ang) * rx;
      const py = 140 + Math.sin(ang) * ry;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    frames.push(tex);
  }
  cachedFrontWispFrames = frames;
  return frames;
}

function getSpriteTexture(path: string): THREE.Texture {
  const cached = spriteTextureCache.get(path);
  if (cached) return cached;
  const loader = new THREE.TextureLoader();
  const tex = loader.load(path);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  spriteTextureCache.set(path, tex);
  return tex;
}

/**
 * 3D Billboard Sprite Hero Rig (Approach A for high-detail character artwork like Kaito):
 * Faces camera cleanly, bobs on idle, tilts & flips left/right when running,
 * shakes & lunges on attack, flashes white on hit, and dissolves on death.
 */
export function buildSpriteChibiHero(hero: HeroConfig): ChibiRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Soft warm ground contact shadow (CombatEngine renders the soft rotating magic ring)
  root.add(createGroundShadow(1.05, 0.36));

  const hasAnimFrames = Boolean(hero.spriteAnims && hero.spriteAnims.idle.length > 0);
  const animTextures = hasAnimFrames
    ? {
        idle: hero.spriteAnims!.idle.map((p) => getSpriteTexture(p)),
        run: hero.spriteAnims!.run.map((p) => getSpriteTexture(p)),
        attack: hero.spriteAnims!.attack.map((p) => getSpriteTexture(p)),
        ultimate: hero.spriteAnims!.ultimate.map((p) => getSpriteTexture(p)),
      }
    : null;

  const tex = animTextures ? animTextures.idle[0] : getSpriteTexture(hero.spritePath!);
  // Square 1:1 sprite sheets (e.g. Kaito 384x384 frames) render on a square plane for crisp proportions
  const spriteHeight = hasAnimFrames ? 3.25 : 3.25;
  const spriteWidth = hasAnimFrames ? 3.25 : 2.88;

  // Persistent Animated Anime Gate Aura BACK plane (NEVER disappears during Run, Kick, Spin, or Ultimate!)
  const backAuraFrames = getAnimatedAuraFrames();
  const frontWispFrames = getFrontWispFrames();
  const auraBackMat = new THREE.MeshBasicMaterial({
    map: backAuraFrames[0],
    color: new THREE.Color('#6EE7B7'),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auraBackPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spriteWidth * 1.48, spriteHeight * 1.56),
    auraBackMat,
  );
  auraBackPlane.position.set(0, spriteHeight * 0.48, -0.09);
  bodyPivot.add(auraBackPlane);

  // Subtle warm rim glow layer hugging exact sprite silhouette
  const glowMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color('#FFE699'),
    transparent: true,
    opacity: 0.28,
    alphaTest: 0.14,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(spriteWidth * 1.07, spriteHeight * 1.07), glowMat);
  glowPlane.position.set(0, spriteHeight * (hasAnimFrames ? 0.45 : 0.48), -0.04);
  bodyPivot.add(glowPlane);

  // Main crisp sprite plane (alphaTest: 0.15 keeps edges razor-sharp with ZERO dark border!)
  const spriteMat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color('#FFFFFF'),
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide,
  });
  const spritePlane = new THREE.Mesh(new THREE.PlaneGeometry(spriteWidth, spriteHeight), spriteMat);
  spritePlane.position.set(0, spriteHeight * (hasAnimFrames ? 0.45 : 0.48), 0);
  bodyPivot.add(spritePlane);

  // Translucent Front Chakra Wisps wrapping around the hero during ALL animations!
  const auraFrontMat = new THREE.MeshBasicMaterial({
    map: frontWispFrames[0],
    color: new THREE.Color('#6EE7B7'),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auraFrontPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spriteWidth * 1.24, spriteHeight * 1.28),
    auraFrontMat,
  );
  auraFrontPlane.position.set(0, spriteHeight * 0.46, 0.04);
  bodyPivot.add(auraFrontPlane);

  const dummy = new THREE.Group();
  let animClock = 0;
  let facingSign = 1;
  let flashActive = false;
  let activeTex: THREE.Texture = tex;
  let lastAuraFrameIdx = -1;

  const setActiveTexture = (nextTex: THREE.Texture) => {
    if (nextTex === activeTex) return;
    activeTex = nextTex;
    spriteMat.map = nextTex;
    glowMat.map = nextTex;
    spriteMat.needsUpdate = true;
    glowMat.needsUpdate = true;
  };

  const updateAnimation = (dt: number, state: ChibiAnimState) => {
    animClock += dt;

    if (typeof state.facingX === 'number' && Math.abs(state.facingX) > 0.12) {
      facingSign = state.facingX < 0 ? -1 : 1;
    }

    // Orient billboard smoothly toward camera pitch/yaw
    if (state.camera) {
      bodyPivot.quaternion.copy(state.camera.quaternion);
    }

    if (state.isDead) {
      const p = Math.min(1, state.deathProgress);
      const s = Math.max(0.01, 1 - p);
      spritePlane.scale.set(s * facingSign, s, 1);
      glowPlane.scale.set(s * facingSign, s, 1);
      auraBackMat.opacity = 0;
      auraFrontMat.opacity = 0;
      bodyPivot.position.y = p * 0.5;
      spriteMat.opacity = 1 - p;
      return;
    }

    spriteMat.opacity = 1;

    // Multi-frame sprite animation selector:
    // Priority: Active Taijutsu / Morning Peacock Action Sprite > Ultimate > Attack Flurry > Run / Afterimage > Active Gate Idle!
    if (state.overrideActionSprite) {
      setActiveTexture(getSpriteTexture(state.overrideActionSprite));
    } else if (state.gateDeathBurst && state.gateSpritePath && state.attackProgress <= 0 && !state.isMoving && !state.isUltimate) {
      setActiveTexture(getSpriteTexture(state.gateSpritePath));
    } else if (animTextures) {
      if (state.isUltimate && animTextures.ultimate.length > 0) {
        const up = THREE.MathUtils.clamp(state.ultimateProgress ?? 0, 0, 0.999);
        const idx = Math.min(animTextures.ultimate.length - 1, Math.floor(up * animTextures.ultimate.length));
        setActiveTexture(animTextures.ultimate[idx]);
      } else if (state.attackProgress > 0 && animTextures.attack.length > 0) {
        const ap = THREE.MathUtils.clamp(state.attackProgress, 0, 0.999);
        const idx = Math.min(animTextures.attack.length - 1, Math.floor(ap * animTextures.attack.length));
        setActiveTexture(animTextures.attack[idx]);
      } else if (state.isMoving && animTextures.run.length > 0) {
        const idx = Math.floor(animClock * 10.5 * Math.max(0.8, state.speedRatio)) % animTextures.run.length;
        // Gate 5+ (Đỗ Môn): flash afterimage sprint pose every 4th beat!
        if (state.gateAfterimageRun && idx === 3) {
          setActiveTexture(getSpriteTexture('/assets/heroes/kaito_gates/gate_5_limit.png'));
        } else {
          setActiveTexture(animTextures.run[idx]);
        }
      } else if (state.gateSpritePath) {
        setActiveTexture(getSpriteTexture(state.gateSpritePath));
      } else if (animTextures.idle.length > 0) {
        const idx = Math.floor(animClock * 3.0) % animTextures.idle.length;
        setActiveTexture(animTextures.idle[idx]);
      }
    }

    let sx = state.overrideActionScale ?? 1;
    let sy = state.overrideActionScale ?? 1;
    let bobY = state.overrideActionOffsetY ?? 0;
    let tiltZ = 0;
    let shakeX = 0;

    if (state.overrideActionSprite) {
      // Dynamic Taijutsu skill / Morning Peacock pose bounce
      bobY += Math.sin(animClock * 18) * 0.05;
    } else if (state.isUltimate) {
      const up = THREE.MathUtils.clamp(state.ultimateProgress ?? 0, 0, 1);
      const pop = 1.12 + Math.sin(up * Math.PI) * 0.1;
      sx = pop;
      sy = pop;
      bobY = Math.sin(up * Math.PI) * 0.34;
    } else if (state.isMoving) {
      const freq = 13.5 * Math.max(0.8, state.speedRatio);
      const bounce = Math.abs(Math.sin(animClock * freq));
      bobY = bounce * (hasAnimFrames ? 0.09 : 0.18);
      tiltZ = Math.sin(animClock * freq) * (hasAnimFrames ? 0.035 : 0.085);
      sx = 1 + bounce * (hasAnimFrames ? 0.02 : 0.04);
      sy = 1 - bounce * (hasAnimFrames ? 0.02 : 0.04);
    } else {
      const breath = Math.sin(animClock * 3.8);
      bobY = breath * (hasAnimFrames ? 0.035 : 0.05);
      sx = 1 - breath * (hasAnimFrames ? 0.018 : 0.025);
      sy = 1 + breath * (hasAnimFrames ? 0.018 : 0.025);
    }

    // Gate 4+ (Thương Môn): subtle high-energy chakra tremor!
    if (state.gateBodyShake && !state.isUltimate) {
      shakeX += Math.sin(animClock * 44) * 0.035;
    }

    // Gate 8 (Tử Môn): blazing crimson power surge scale!
    if (state.gateDeathBurst) {
      const surge = 1.1 + Math.sin(animClock * 16) * 0.03;
      sx *= surge;
      sy *= surge;
    }

    if (!state.overrideActionSprite && !state.isUltimate && state.attackProgress > 0) {
      const p = state.attackProgress;
      const pulse = Math.sin(p * Math.PI * 4);
      shakeX += pulse * (hasAnimFrames ? 0.09 : 0.16);
      sx *= 1 + Math.abs(pulse) * (hasAnimFrames ? 0.05 : 0.08);
      sy *= 1 - Math.abs(pulse) * (hasAnimFrames ? 0.03 : 0.05);
      tiltZ += -facingSign * Math.sin(p * Math.PI) * (hasAnimFrames ? 0.06 : 0.12);
    }

    bodyPivot.position.set(shakeX, bobY, 0);
    spritePlane.scale.set(sx * facingSign, sy, 1);
    glowPlane.scale.set(sx * facingSign * 1.06, sy * 1.06, 1);
    spritePlane.rotation.z = tiltZ;
    glowPlane.rotation.z = tiltZ;

    // Update PERSISTENT Animated Gate Aura Layer (stays blazing across ALL animations!)
    const gLvl = state.gateLevel ?? 0;
    const auraColorHex = state.gateDeathBurst ? '#EF4444' : state.gateAuraColor;
    if (auraColorHex && gLvl > 0) {
      const fps = state.gateDeathBurst ? 18 : gLvl >= 6 ? 15 : gLvl >= 3 ? 12 : 9;
      const fIdx = Math.floor(animClock * fps) % backAuraFrames.length;
      if (fIdx !== lastAuraFrameIdx) {
        lastAuraFrameIdx = fIdx;
        auraBackMat.map = backAuraFrames[fIdx];
        auraFrontMat.map = frontWispFrames[fIdx];
        auraBackMat.needsUpdate = true;
        auraFrontMat.needsUpdate = true;
      }
      auraBackMat.color.set(auraColorHex);
      auraFrontMat.color.set(auraColorHex);

      const tierScale = state.gateDeathBurst
        ? 1.24
        : gLvl >= 6
          ? 1.1
          : gLvl >= 3
            ? 0.98
            : 0.88;
      const pulseScale = tierScale + Math.sin(animClock * 11) * 0.05;
      auraBackPlane.scale.set(pulseScale, pulseScale * 1.04, 1);
      auraFrontPlane.scale.set(pulseScale * 0.95, pulseScale * 0.98, 1);

      const baseOpacity = state.gateDeathBurst
        ? 0.95
        : gLvl >= 6
          ? 0.84
          : gLvl >= 3
            ? 0.72
            : 0.56;
      auraBackMat.opacity = baseOpacity + Math.sin(animClock * 9) * 0.08;
      auraFrontMat.opacity = (gLvl >= 2 || state.gateDeathBurst ? 0.36 : 0.18) + Math.sin(animClock * 10) * 0.06;
    } else {
      auraBackMat.opacity = 0;
      auraFrontMat.opacity = 0;
    }

    if (flashActive) {
      spriteMat.color.set('#FFFFFF');
      glowMat.opacity = 0.88;
    } else if (state.gateDeathBurst) {
      spriteMat.color.set('#FFE4E1');
      glowMat.color.set('#EF4444');
      glowMat.opacity = 0.72 + Math.sin(animClock * 14) * 0.16;
    } else if (state.isUltimate || state.overrideActionSprite) {
      spriteMat.color.set('#FFFFFF');
      glowMat.color.set(auraColorHex ?? '#69F0AE');
      glowMat.opacity = 0.62;
    } else {
      // Gate 3 (Sinh Môn) gives subtle warm flush tint even during run/kick!
      spriteMat.color.set(gLvl === 3 ? '#FFEAE6' : '#FFFFFF');
      glowMat.color.set(auraColorHex ?? '#FFE699');
      glowMat.opacity = (auraColorHex ? 0.46 : 0.3) + Math.sin(animClock * 4.5) * 0.1;
    }
  };

  const setHitFlash = (active: boolean) => {
    flashActive = active;
    if (active) {
      spriteMat.color.set('#FFD8D8');
      glowMat.color.set('#FFFFFF');
      glowMat.opacity = 0.9;
    } else {
      spriteMat.color.set('#FFFFFF');
      glowMat.color.set('#FFE082');
      glowMat.opacity = 0.36;
    }
  };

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
    toonMaterials: [],
    originalEmissives: [],
    isBillboardSprite: true,
    updateAnimation,
    setHitFlash,
  };
}

/**
 * Modular Procedural 3D Anime Chibi Builder (~2.2 heads tall).
 * If hero.spritePath is configured, returns the 3D billboard sprite rig automatically.
 */
export function buildProceduralChibiHero(hero: HeroConfig): ChibiRig {
  if (hero.spritePath) {
    return buildSpriteChibiHero(hero);
  }
  const a = hero.appearance;
  const outline = a.outlineColor;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const toonMaterials: THREE.MeshToonMaterial[] = [];
  const registerMat = (mat: THREE.MeshToonMaterial) => {
    toonMaterials.push(mat);
    return mat;
  };

  root.add(createGroundShadow(0.75, 0.32));

  const skinMat = registerMat(createToonMaterial({ color: a.skinColor }));
  const hairMat = registerMat(createToonMaterial({ color: a.hairColor }));
  const primaryMat = registerMat(createToonMaterial({ color: a.outfitPrimary }));
  const secondaryMat = registerMat(createToonMaterial({ color: a.outfitSecondary }));
  const trimMat = registerMat(
    createToonMaterial({ color: a.armorTrim, emissive: a.armorTrim, emissiveIntensity: 0.28 }),
  );
  const capeMat = registerMat(createToonMaterial({ color: a.capeColor, side: THREE.DoubleSide }));
  const bootMat = registerMat(createToonMaterial({ color: a.bootColor }));
  const bladeMat = registerMat(
    createToonMaterial({
      color: a.weaponBladeColor,
      emissive: a.weaponGlowColor,
      emissiveIntensity: 0.72,
    }),
  );

  // 1. LEGS & FANTASY BOOTS
  const buildLeg = (xOffset: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.46, 0);

    const thigh = createOutlinedMesh(
      new THREE.CapsuleGeometry(0.105, 0.14, 6, 10),
      skinMat,
      outline,
      0.06,
    );
    thigh.position.y = -0.12;
    legGroup.add(thigh);

    const boot = createOutlinedMesh(
      new THREE.CylinderGeometry(0.12, 0.145, 0.24, 12),
      bootMat,
      outline,
      0.06,
    );
    boot.position.y = -0.32;
    legGroup.add(boot);

    const cuff = createOutlinedMesh(
      new THREE.TorusGeometry(0.12, 0.032, 8, 14),
      trimMat,
      outline,
      0.04,
      false,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.21;
    legGroup.add(cuff);

    const toe = createOutlinedMesh(
      new THREE.SphereGeometry(0.115, 10, 10),
      bootMat,
      outline,
      0.06,
    );
    toe.scale.set(1, 0.72, 1.25);
    toe.position.set(0, -0.39, 0.06);
    legGroup.add(toe);

    return legGroup;
  };

  const leftLeg = buildLeg(-0.16);
  const rightLeg = buildLeg(0.16);
  bodyPivot.add(leftLeg, rightLeg);

  // 2. TORSO, LAYERED DRESS & ARMOR
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.76;
  bodyPivot.add(torsoGroup);

  const bodice = createOutlinedMesh(
    new THREE.CylinderGeometry(0.24, 0.3, 0.44, 14),
    primaryMat,
    outline,
    0.055,
  );
  bodice.position.y = 0.08;
  torsoGroup.add(bodice);

  const chestArmor = createOutlinedMesh(
    new THREE.CylinderGeometry(0.255, 0.27, 0.24, 12),
    secondaryMat,
    outline,
    0.05,
  );
  chestArmor.position.y = 0.14;
  torsoGroup.add(chestArmor);

  const brooch = createOutlinedMesh(
    new THREE.OctahedronGeometry(0.085, 0),
    trimMat,
    outline,
    0.04,
    false,
  );
  brooch.scale.set(1, 1, 0.45);
  brooch.position.set(0, 0.17, 0.26);
  torsoGroup.add(brooch);

  const skirtOuter = createOutlinedMesh(
    new THREE.ConeGeometry(0.5, 0.44, 16, 1, false),
    secondaryMat,
    outline,
    0.05,
  );
  skirtOuter.position.y = -0.18;
  torsoGroup.add(skirtOuter);

  const skirtUnder = createOutlinedMesh(
    new THREE.ConeGeometry(0.54, 0.34, 16, 1, false),
    primaryMat,
    outline,
    0.04,
  );
  skirtUnder.position.y = -0.25;
  torsoGroup.add(skirtUnder);

  const belt = createOutlinedMesh(
    new THREE.TorusGeometry(0.28, 0.042, 8, 18),
    trimMat,
    outline,
    0.04,
    false,
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = -0.02;
  torsoGroup.add(belt);

  for (const dir of [-1, 1]) {
    const pad = createOutlinedMesh(
      new THREE.SphereGeometry(0.145, 10, 10),
      trimMat,
      outline,
      0.05,
    );
    pad.scale.set(1.1, 0.72, 1.0);
    pad.position.set(dir * 0.31, 0.23, 0);
    torsoGroup.add(pad);
  }

  const cape = new THREE.Group();
  cape.position.set(0, 0.26, -0.22);
  const capeMesh = createOutlinedMesh(
    new THREE.CylinderGeometry(0.22, 0.46, 0.68, 10, 1, false, Math.PI * 0.68, Math.PI * 0.64),
    capeMat,
    outline,
    0.04,
  );
  capeMesh.position.set(0, -0.34, -0.04);
  capeMesh.rotation.x = 0.24;
  cape.add(capeMesh);
  torsoGroup.add(cape);

  // 3. ARMS & GLOWING WEAPON
  const buildArm = (xOffset: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xOffset, 0.96, 0);

    const sleeve = createOutlinedMesh(
      new THREE.SphereGeometry(0.125, 10, 10),
      primaryMat,
      outline,
      0.055,
    );
    sleeve.position.y = -0.06;
    armGroup.add(sleeve);

    const forearm = createOutlinedMesh(
      new THREE.CapsuleGeometry(0.072, 0.16, 6, 8),
      skinMat,
      outline,
      0.06,
    );
    forearm.position.y = -0.22;
    armGroup.add(forearm);

    const hand = createOutlinedMesh(
      new THREE.SphereGeometry(0.082, 8, 8),
      skinMat,
      outline,
      0.06,
    );
    hand.position.y = -0.35;
    armGroup.add(hand);

    return armGroup;
  };

  const leftArm = buildArm(-0.34);
  const rightArm = buildArm(0.34);
  leftArm.rotation.z = 0.22;
  rightArm.rotation.z = -0.22;
  bodyPivot.add(leftArm, rightArm);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.35, 0.08);
  weaponPivot.rotation.x = Math.PI * 0.42;
  rightArm.add(weaponPivot);

  if (hero.weaponType === 'staff') {
    const shaft = createOutlinedMesh(
      new THREE.CylinderGeometry(0.036, 0.042, 1.4, 8),
      trimMat,
      outline,
      0.05,
    );
    shaft.position.y = 0.35;
    weaponPivot.add(shaft);

    const orb = createOutlinedMesh(
      new THREE.OctahedronGeometry(0.22, 1),
      bladeMat,
      outline,
      0.04,
    );
    orb.position.y = 1.16;
    weaponPivot.add(orb);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.03, 8, 16),
      trimMat,
    );
    ring.position.y = 1.16;
    weaponPivot.add(ring);
  } else if (hero.weaponType === 'bell') {
    const shaft = createOutlinedMesh(
      new THREE.CylinderGeometry(0.036, 0.042, 1.2, 8),
      trimMat,
      outline,
      0.05,
    );
    shaft.position.y = 0.3;
    weaponPivot.add(shaft);

    const bell = createOutlinedMesh(
      new THREE.ConeGeometry(0.22, 0.34, 12),
      bladeMat,
      outline,
      0.045,
    );
    bell.position.y = 0.98;
    weaponPivot.add(bell);

    const ribbon = createOutlinedMesh(
      new THREE.BoxGeometry(0.36, 0.1, 0.08),
      capeMat,
      outline,
      0.04,
      false,
    );
    ribbon.position.y = 0.78;
    weaponPivot.add(ribbon);
  } else {
    const isGreat = hero.weaponType === 'greatsword';
    const hilt = createOutlinedMesh(
      new THREE.CylinderGeometry(0.038, 0.042, 0.28, 8),
      bootMat,
      outline,
      0.05,
    );
    hilt.position.y = 0.02;
    weaponPivot.add(hilt);

    const pommel = createOutlinedMesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      trimMat,
      outline,
      0.04,
      false,
    );
    pommel.position.y = -0.14;
    weaponPivot.add(pommel);

    const guard = createOutlinedMesh(
      new THREE.BoxGeometry(isGreat ? 0.48 : 0.36, 0.085, 0.1),
      trimMat,
      outline,
      0.05,
    );
    guard.position.y = 0.18;
    weaponPivot.add(guard);

    const bladeGeo = new THREE.BoxGeometry(isGreat ? 0.24 : 0.145, isGreat ? 1.18 : 0.96, 0.055);
    const blade = createOutlinedMesh(bladeGeo, bladeMat, outline, 0.045);
    blade.position.y = isGreat ? 0.8 : 0.68;
    weaponPivot.add(blade);

    const tip = createOutlinedMesh(
      new THREE.ConeGeometry(isGreat ? 0.16 : 0.105, 0.3, 4),
      bladeMat,
      outline,
      0.045,
    );
    tip.rotation.y = Math.PI / 4;
    tip.position.y = isGreat ? 1.52 : 1.29;
    weaponPivot.add(tip);

    const auraMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(a.weaponGlowColor),
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const aura = new THREE.Mesh(
      new THREE.BoxGeometry(isGreat ? 0.34 : 0.24, isGreat ? 1.38 : 1.18, 0.14),
      auraMat,
    );
    aura.position.y = isGreat ? 0.86 : 0.74;
    weaponPivot.add(aura);
  }

  // 4. BIG ANIME CHIBI HEAD (~2.2 heads total height)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0);
  bodyPivot.add(headGroup);

  const headRadius = 0.56;
  const headSphere = createOutlinedMesh(
    new THREE.SphereGeometry(headRadius, 22, 18),
    skinMat,
    outline,
    0.042,
  );
  headSphere.scale.set(1.06, 0.96, 1.0);
  headGroup.add(headSphere);

  const faceTex = createAnimeHeroFaceTexture(a.eyeColor, a.skinColor);
  const faceMat = new THREE.MeshBasicMaterial({
    map: faceTex,
    transparent: true,
    depthWrite: false,
  });
  const faceGeo = new THREE.SphereGeometry(
    headRadius * 1.018,
    20,
    16,
    Math.PI * 0.22,
    Math.PI * 0.56,
    Math.PI * 0.26,
    Math.PI * 0.52,
  );
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.scale.set(1.06, 0.96, 1.0);
  headGroup.add(faceMesh);

  // 5. HAIR & HEADWEAR
  const hairCap = createOutlinedMesh(
    new THREE.SphereGeometry(headRadius * 1.07, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
    outline,
    0.04,
  );
  hairCap.scale.set(1.07, 0.98, 1.05);
  hairCap.position.set(0, 0.04, -0.04);
  hairCap.rotation.x = -0.25;
  headGroup.add(hairCap);

  const backHair = createOutlinedMesh(
    new THREE.SphereGeometry(headRadius * 0.98, 16, 14),
    hairMat,
    outline,
    0.04,
  );
  backHair.scale.set(1.05, 0.95, 0.72);
  backHair.position.set(0, -0.06, -0.26);
  headGroup.add(backHair);

  // Front bangs framing above eyes cleanly
  const bangConfigs = [
    { x: 0, y: 0.36, z: 0.49, sx: 0.22, sy: 0.14, rz: 0 },
    { x: -0.24, y: 0.31, z: 0.46, sx: 0.19, sy: 0.17, rz: 0.3 },
    { x: 0.24, y: 0.31, z: 0.46, sx: 0.19, sy: 0.17, rz: -0.3 },
  ];
  for (const b of bangConfigs) {
    const tuft = createOutlinedMesh(
      new THREE.ConeGeometry(b.sx, b.sy * 1.8, 8),
      hairMat,
      outline,
      0.045,
      false,
    );
    tuft.rotation.z = Math.PI + b.rz;
    tuft.rotation.x = -0.25;
    tuft.position.set(b.x, b.y, b.z);
    headGroup.add(tuft);
  }

  for (const dir of [-1, 1]) {
    const sideLock = createOutlinedMesh(
      new THREE.ConeGeometry(0.14, 0.54, 8),
      hairMat,
      outline,
      0.045,
      false,
    );
    sideLock.rotation.z = Math.PI + dir * 0.14;
    sideLock.position.set(dir * 0.5, -0.1, 0.24);
    headGroup.add(sideLock);
  }

  const hairLeft = new THREE.Group();
  const hairRight = new THREE.Group();
  hairLeft.position.set(-0.56, 0.18, -0.12);
  hairRight.position.set(0.56, 0.18, -0.12);
  headGroup.add(hairLeft, hairRight);

  if (a.hairStyle === 'twintails') {
    const buildTwintail = (dir: number, target: THREE.Group) => {
      const tie = createOutlinedMesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        trimMat,
        outline,
        0.045,
        false,
      );
      target.add(tie);
      const upper = createOutlinedMesh(
        new THREE.CapsuleGeometry(0.14, 0.24, 6, 10),
        hairMat,
        outline,
        0.045,
      );
      upper.position.set(dir * 0.16, -0.22, -0.05);
      upper.rotation.z = dir * 0.38;
      target.add(upper);
      const lower = createOutlinedMesh(
        new THREE.ConeGeometry(0.15, 0.52, 10),
        hairMat,
        outline,
        0.045,
      );
      lower.position.set(dir * 0.26, -0.58, -0.08);
      lower.rotation.z = Math.PI + dir * 0.18;
      target.add(lower);
    };
    buildTwintail(-1, hairLeft);
    buildTwintail(1, hairRight);
  } else if (a.hairStyle === 'ponytail') {
    const tail = createOutlinedMesh(
      new THREE.ConeGeometry(0.22, 0.72, 10),
      hairMat,
      outline,
      0.045,
    );
    tail.position.set(0, -0.04, -0.66);
    tail.rotation.x = 0.65;
    headGroup.add(tail);
  } else if (a.hairStyle === 'spiky') {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spike = createOutlinedMesh(
        new THREE.ConeGeometry(0.16, 0.42, 7),
        hairMat,
        outline,
        0.045,
        false,
      );
      spike.position.set(Math.cos(ang) * 0.42, 0.46, Math.sin(ang) * 0.42 - 0.05);
      spike.rotation.z = -Math.cos(ang) * 0.55;
      spike.rotation.x = Math.sin(ang) * 0.55;
      headGroup.add(spike);
    }
  } else if (a.hairStyle === 'bob') {
    const bobFluff = createOutlinedMesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.46, 14, 1, false, Math.PI * 0.55, Math.PI * 1.9),
      hairMat,
      outline,
      0.04,
    );
    bobFluff.position.set(0, -0.18, -0.04);
    headGroup.add(bobFluff);
  }

  const ahoge = createOutlinedMesh(
    new THREE.ConeGeometry(0.06, 0.26, 6),
    hairMat,
    outline,
    0.05,
    false,
  );
  ahoge.position.set(0.05, 0.62, 0.04);
  ahoge.rotation.z = -0.35;
  headGroup.add(ahoge);

  if (a.hatType === 'tiara') {
    const band = createOutlinedMesh(
      new THREE.TorusGeometry(0.36, 0.036, 8, 18, Math.PI),
      trimMat,
      outline,
      0.04,
      false,
    );
    band.position.set(0, 0.44, 0.24);
    band.rotation.x = -0.38;
    headGroup.add(band);

    const starGem = createOutlinedMesh(
      new THREE.OctahedronGeometry(0.12, 0),
      bladeMat,
      outline,
      0.045,
      false,
    );
    starGem.scale.set(1, 1.25, 0.5);
    starGem.position.set(0, 0.59, 0.36);
    headGroup.add(starGem);
  } else if (a.hatType === 'witch') {
    const brim = createOutlinedMesh(
      new THREE.CylinderGeometry(0.82, 0.86, 0.06, 18),
      secondaryMat,
      outline,
      0.04,
    );
    brim.position.set(0, 0.48, -0.02);
    headGroup.add(brim);

    const hatCone = createOutlinedMesh(
      new THREE.ConeGeometry(0.45, 0.8, 14),
      secondaryMat,
      outline,
      0.04,
    );
    hatCone.position.set(0, 0.86, -0.08);
    hatCone.rotation.x = -0.18;
    headGroup.add(hatCone);
  } else if (a.hatType === 'crown') {
    const crownBase = createOutlinedMesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.2, 12),
      trimMat,
      outline,
      0.045,
    );
    crownBase.position.set(0, 0.56, 0);
    headGroup.add(crownBase);
  } else if (a.hatType === 'ribbon') {
    for (const dir of [-1, 1]) {
      const bow = createOutlinedMesh(
        new THREE.ConeGeometry(0.16, 0.32, 8),
        trimMat,
        outline,
        0.045,
        false,
      );
      bow.position.set(dir * 0.22, 0.54, 0.1);
      bow.rotation.z = dir * 1.1;
      headGroup.add(bow);
    }
  }

  const originalEmissives = toonMaterials.map((m) => m.emissive.clone());
  let animClock = 0;

  const updateAnimation = (dt: number, state: ChibiAnimState) => {
    animClock += dt;
    if (state.isDead) {
      const p = Math.min(1, state.deathProgress);
      bodyPivot.scale.setScalar(Math.max(0.01, 1 - p));
      bodyPivot.rotation.y += dt * 10;
      bodyPivot.position.y = p * 0.5;
      return;
    }

    bodyPivot.scale.setScalar(1);

    if (state.isMoving) {
      const freq = 12.5 * Math.max(0.75, state.speedRatio);
      const wave = Math.sin(animClock * freq);
      const bounce = Math.abs(Math.cos(animClock * freq));

      bodyPivot.position.y = bounce * 0.14;
      bodyPivot.rotation.x = 0.12;
      bodyPivot.rotation.z = wave * 0.05;

      leftLeg.rotation.x = wave * 0.65;
      rightLeg.rotation.x = -wave * 0.65;
      leftArm.rotation.x = -wave * 0.55;

      headGroup.rotation.z = -wave * 0.06;
      headGroup.rotation.x = -0.06;

      cape.rotation.x = 0.35 + bounce * 0.25;
      hairLeft.rotation.z = 0.14 + bounce * 0.14;
      hairRight.rotation.z = -(0.14 + bounce * 0.14);
    } else {
      const breath = Math.sin(animClock * 3.4);
      bodyPivot.position.y = breath * 0.045;
      bodyPivot.rotation.x = 0;
      bodyPivot.rotation.z = 0;

      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, Math.min(1, dt * 12));
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, Math.min(1, dt * 12));
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, Math.min(1, dt * 12));

      headGroup.rotation.z = Math.sin(animClock * 1.9) * 0.05;
      headGroup.rotation.x = breath * 0.03;

      cape.rotation.x = 0.12 + breath * 0.06;
      hairLeft.rotation.z = 0.06 + breath * 0.04;
      hairRight.rotation.z = -(0.06 + breath * 0.04);
    }

    if (state.attackProgress > 0) {
      const p = state.attackProgress;
      if (p < 0.22) {
        const t = p / 0.22;
        rightArm.rotation.x = THREE.MathUtils.lerp(-0.2, -1.6, t);
        rightArm.rotation.y = THREE.MathUtils.lerp(0, -0.8, t);
        bodyPivot.rotation.y = THREE.MathUtils.lerp(0, -0.35, t);
      } else if (p < 0.68) {
        const t = (p - 0.22) / 0.46;
        rightArm.rotation.x = THREE.MathUtils.lerp(-1.6, 0.75, t);
        rightArm.rotation.y = THREE.MathUtils.lerp(-0.8, 1.15, t);
        bodyPivot.rotation.y = THREE.MathUtils.lerp(-0.35, 0.45, t);
      } else {
        const t = (p - 0.68) / 0.32;
        rightArm.rotation.x = THREE.MathUtils.lerp(0.75, 0, t);
        rightArm.rotation.y = THREE.MathUtils.lerp(1.15, 0, t);
        bodyPivot.rotation.y = THREE.MathUtils.lerp(0.45, 0, t);
      }
    } else {
      const idleSwing = state.isMoving ? Math.sin(animClock * 12.5) * 0.45 : 0;
      rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, idleSwing, Math.min(1, dt * 14));
      rightArm.rotation.y = THREE.MathUtils.lerp(rightArm.rotation.y, 0, Math.min(1, dt * 14));
      bodyPivot.rotation.y = THREE.MathUtils.lerp(bodyPivot.rotation.y, 0, Math.min(1, dt * 14));
    }
  };

  const setHitFlash = (active: boolean) => {
    for (let i = 0; i < toonMaterials.length; i++) {
      if (active) {
        toonMaterials[i].emissive.set('#FFFFFF');
        toonMaterials[i].emissiveIntensity = 0.85;
      } else {
        toonMaterials[i].emissive.copy(originalEmissives[i]);
        toonMaterials[i].emissiveIntensity = 0.35;
      }
    }
  };

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    cape,
    weaponPivot,
    hairLeft,
    hairRight,
    toonMaterials,
    originalEmissives,
    updateAnimation,
    setHitFlash,
  };
}

/**
 * Cute miniature Chibi Soldier spawned by Trại Lính Chibi!
 */
export function buildMiniChibiSoldier(color = '#FFB3D9'): THREE.Group {
  const root = new THREE.Group();
  const outline = '#4E344D';
  root.add(createGroundShadow(0.45, 0.26));

  const bodyMat = createToonMaterial({ color });
  const skinMat = createToonMaterial({ color: '#FFE6D5' });
  const goldMat = createToonMaterial({ color: '#FFD166', emissive: '#FFD166', emissiveIntensity: 0.35 });

  const body = createOutlinedMesh(new THREE.ConeGeometry(0.28, 0.45, 10), bodyMat, outline, 0.06);
  body.position.y = 0.32;
  root.add(body);

  const head = createOutlinedMesh(new THREE.SphereGeometry(0.3, 12, 10), skinMat, outline, 0.055);
  head.position.y = 0.78;
  root.add(head);

  const helm = createOutlinedMesh(
    new THREE.SphereGeometry(0.33, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    bodyMat,
    outline,
    0.05,
  );
  helm.position.y = 0.82;
  root.add(helm);

  const plume = createOutlinedMesh(new THREE.ConeGeometry(0.08, 0.26, 6), goldMat, outline, 0.05, false);
  plume.position.set(0, 1.18, -0.05);
  root.add(plume);

  const sword = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.55, 0.04), goldMat, outline, 0.05, false);
  sword.position.set(0.32, 0.52, 0.16);
  sword.rotation.x = 0.65;
  root.add(sword);

  return root;
}
