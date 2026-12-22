import * as THREE from 'three';

let sharedThreeStepGradient: THREE.DataTexture | null = null;
let sharedShadowTexture: THREE.CanvasTexture | null = null;

/**
 * 3-step toon gradient ramp for bright pastel anime cel-shading.
 */
export function getThreeStepGradientMap(): THREE.DataTexture {
  if (sharedThreeStepGradient) return sharedThreeStepGradient;

  // Three crisp pastel-friendly luminance steps: shadow -> midtone -> lit highlight
  const data = new Uint8Array([
    155, 155, 155, 255,
    218, 218, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedThreeStepGradient = tex;
  return tex;
}

export interface ToonMaterialOptions {
  color: string | number;
  emissive?: string | number;
  emissiveIntensity?: number;
  map?: THREE.Texture;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

export function createToonMaterial(options: ToonMaterialOptions): THREE.MeshToonMaterial {
  const baseColor = new THREE.Color(options.color);
  // Subtle pastel lift via soft emissive tint so shadows never turn muddy
  const defaultEmissive = baseColor.clone().multiplyScalar(0.14);

  return new THREE.MeshToonMaterial({
    color: baseColor,
    gradientMap: getThreeStepGradientMap(),
    map: options.map,
    emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : defaultEmissive,
    emissiveIntensity: options.emissiveIntensity ?? 0.35,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
  });
}

export function createOutlineMaterial(color: string | number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    side: THREE.BackSide,
  });
}

/**
 * Shared 3-step MeshToonMaterial + warm rim-light + scale-invariant Fresnel dark outline
 * used across all GLB assets (Heroes, Buildings, Enemies) so everything blends seamlessly.
 */
export function createSyncedToonOutlineMaterial(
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
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimColor, rimBand * 0.26);
        float outlineMask = smoothstep(0.72, 0.84, fresnel);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uOutlineColor, outlineMask * 0.88);
        #include <dithering_fragment>
        `,
      );
  };
  mat.customProgramCacheKey = () => `synced-toon-fresnel-v2-${outlineHex}`;
  return mat;
}

/**
 * Creates a toon-shaded mesh paired with a subtle inverted-hull outline.
 */
export function createOutlinedMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  outlineColor: string | number,
  outlineThickness = 0.055,
  castShadow = true,
): THREE.Group {
  const group = new THREE.Group();

  const mainMesh = new THREE.Mesh(geometry, material);
  mainMesh.castShadow = castShadow;
  mainMesh.receiveShadow = true;
  mainMesh.userData.isToonSurface = true;
  group.add(mainMesh);

  if (outlineThickness > 0) {
    const outlineMat = createOutlineMaterial(outlineColor);
    const outlineMesh = new THREE.Mesh(geometry, outlineMat);
    const s = 1 + outlineThickness;
    outlineMesh.scale.set(s, s, s);
    outlineMesh.castShadow = false;
    outlineMesh.receiveShadow = false;
    group.add(outlineMesh);
  }

  return group;
}

/**
 * Generates a soft radial ground contact shadow disc.
 */
export function createGroundShadow(radius = 0.65, opacity = 0.28): THREE.Mesh {
  if (!sharedShadowTexture) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(65, 50, 90, 0.72)');
    grad.addColorStop(0.55, 'rgba(65, 50, 90, 0.32)');
    grad.addColorStop(1, 'rgba(65, 50, 90, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    sharedShadowTexture = new THREE.CanvasTexture(canvas);
  }

  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: sharedShadowTexture,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

/**
 * Draws a cute high-res anime chibi hero face with glossy eyes, starlight highlights, blush & smile.
 */
export function createAnimeHeroFaceTexture(eyeColor: string, skinColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 256);

  const drawEye = (cx: number, cy: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, cy);

    // Soft white sclera oval
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 2, 27, 31, 0, 0, Math.PI * 2);
    ctx.fill();

    // Multi-tone iris gradient
    const irisGrad = ctx.createLinearGradient(0, -24, 0, 28);
    irisGrad.addColorStop(0, '#33234F');
    irisGrad.addColorStop(0.45, eyeColor);
    irisGrad.addColorStop(1, '#FFD6F3');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(0, 3, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner pupil
    ctx.fillStyle = '#261742';
    ctx.beginPath();
    ctx.ellipse(0, 2, 10, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lower luminous crescent
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 16, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big primary anime highlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-7 * flip, -9, 7.5, 9, -0.25 * flip, 0, Math.PI * 2);
    ctx.fill();

    // Small secondary sparkle dot
    ctx.beginPath();
    ctx.arc(8 * flip, 8, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Cute thick upper eyelash arch
    ctx.strokeStyle = '#3B2340';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 5, 27, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Eyebrow
    ctx.strokeStyle = '#734B6D';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -18, 22, Math.PI * 1.25, Math.PI * 1.75);
    ctx.stroke();

    ctx.restore();
  };

  drawEye(76, 128, 1);
  drawEye(180, 128, -1);

  // Rosy pastel cheek blush
  const drawBlush = (bx: number, by: number) => {
    const blushGrad = ctx.createRadialGradient(bx, by, 2, bx, by, 22);
    blushGrad.addColorStop(0, 'rgba(255, 138, 178, 0.72)');
    blushGrad.addColorStop(1, 'rgba(255, 138, 178, 0)');
    ctx.fillStyle = blushGrad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(48, 162);
  drawBlush(208, 162);

  // Tiny cute nose dot
  ctx.fillStyle = skinColor;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(128, 152, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Sweet cheerful smile
  ctx.strokeStyle = '#7A3E53';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 167, 13, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Draws cute chibi anime face for Slimes and Slime Mini-Boss.
 */
export function createSlimeFaceTexture(eyeColor: string, isBoss = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const drawEye = (cx: number, cy: number) => {
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 7, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 6, cy + 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
  };

  drawEye(82, 130);
  drawEye(174, 130);

  if (isBoss) {
    // Determined cute boss eyebrows
    ctx.strokeStyle = eyeColor;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(54, 96);
    ctx.lineTo(104, 112);
    ctx.moveTo(202, 96);
    ctx.lineTo(152, 112);
    ctx.stroke();
  }

  // Blush cheeks
  ctx.fillStyle = 'rgba(255, 130, 165, 0.65)';
  ctx.beginPath();
  ctx.ellipse(50, 158, 18, 11, 0, 0, Math.PI * 2);
  ctx.ellipse(206, 158, 18, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute w-mouth (:3) or confident boss grin
  ctx.strokeStyle = eyeColor;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (isBoss) {
    ctx.arc(128, 160, 18, 0.15 * Math.PI, 0.85 * Math.PI);
  } else {
    ctx.arc(118, 158, 10, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.arc(138, 158, 10, 0.1 * Math.PI, 0.9 * Math.PI);
  }
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Draws cute chibi anime face for Forest Wolf.
 */
export function createWolfFaceTexture(eyeColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const drawEye = (cx: number, cy: number, tilt: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    ctx.fillStyle = '#2B1E3D';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 23, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.ellipse(0, 3, 15, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#231633';
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-5, -7, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(5, 6, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  drawEye(78, 128, 0.14);
  drawEye(178, 128, -0.14);

  // Cute brow tufts
  ctx.strokeStyle = '#3E2C5E';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(56, 102);
  ctx.lineTo(96, 110);
  ctx.moveTo(200, 102);
  ctx.lineTo(160, 110);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
