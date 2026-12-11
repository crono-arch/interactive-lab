import * as THREE from 'three';

export type CyberpunkVariant = 'panel' | 'floor' | 'machinery';

export interface CyberpunkTexturePack {
  panelMat: THREE.MeshStandardMaterial;
  floorMat: THREE.MeshStandardMaterial;
  machineryMat: THREE.MeshStandardMaterial;
}

const BASE_HEX = '#0F172A';
const ACCENT_HEX = '#FDCC0D';
const NEON_HEX = '#38BDF8';

let cachedPack: CyberpunkTexturePack | null = null;

function drawNeonPoint(
  dCtx: CanvasRenderingContext2D,
  eCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) {
  // Soft cyan glow on emissive map
  const glow = eCtx.createRadialGradient(x, y, 0, x, y, r * 3.4);
  glow.addColorStop(0, '#E0F2FE');
  glow.addColorStop(0.35, NEON_HEX);
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  eCtx.fillStyle = glow;
  eCtx.beginPath();
  eCtx.arc(x, y, r * 3.4, 0, Math.PI * 2);
  eCtx.fill();

  // Sharp neon point core
  eCtx.fillStyle = '#FFFFFF';
  eCtx.beginPath();
  eCtx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  eCtx.fill();

  dCtx.fillStyle = NEON_HEX;
  dCtx.beginPath();
  dCtx.arc(x, y, r * 1.15, 0, Math.PI * 2);
  dCtx.fill();
  dCtx.fillStyle = '#E0F2FE';
  dCtx.beginPath();
  dCtx.arc(x, y, r * 0.55, 0, Math.PI * 2);
  dCtx.fill();
}

function buildVariantMaterial(variant: CyberpunkVariant, repeatX: number, repeatY: number): THREE.MeshStandardMaterial {
  const size = 512;

  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = size;
  diffuseCanvas.height = size;
  const dCtx = diffuseCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Fill base surfaces
  dCtx.fillStyle = BASE_HEX;
  dCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = variant === 'machinery' ? '#707070' : '#9E9E9E';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#B8B8B8';
  bCtx.fillRect(0, 0, size, size);

  // Subtle metallic micro-grain on base #0F172A
  for (let i = 0; i < 650; i++) {
    const gx = Math.random() * size;
    const gy = Math.random() * size;
    const gw = 1 + Math.random() * 2.5;
    dCtx.fillStyle = Math.random() > 0.5 ? 'rgba(30, 41, 59, 0.45)' : 'rgba(7, 11, 20, 0.45)';
    dCtx.fillRect(gx, gy, gw, 1.5);
  }

  if (variant === 'panel') {
    // Structural armor grid seams (2x2 sub-panels)
    const cells = [0, 256];
    for (const cx of cells) {
      for (const cy of cells) {
        // Recessed bevel groove
        dCtx.strokeStyle = '#070B14';
        dCtx.lineWidth = 6;
        dCtx.strokeRect(cx + 3, cy + 3, 250, 250);

        bCtx.strokeStyle = '#2A2A2A';
        bCtx.lineWidth = 6;
        bCtx.strokeRect(cx + 3, cy + 3, 250, 250);

        // Subtle inner slate rim
        dCtx.strokeStyle = '#1E293B';
        dCtx.lineWidth = 2;
        dCtx.strokeRect(cx + 12, cy + 12, 232, 232);

        // #FDCC0D Cyberpunk Corner Accent Brackets
        dCtx.fillStyle = ACCENT_HEX;
        rCtx.fillStyle = '#484848';
        // Top-left & bottom-right L-brackets
        dCtx.fillRect(cx + 18, cy + 18, 36, 5);
        dCtx.fillRect(cx + 18, cy + 18, 5, 36);
        dCtx.fillRect(cx + 202, cy + 233, 36, 5);
        dCtx.fillRect(cx + 233, cy + 202, 5, 36);

        rCtx.fillRect(cx + 18, cy + 18, 36, 5);
        rCtx.fillRect(cx + 18, cy + 18, 5, 36);
        rCtx.fillRect(cx + 202, cy + 233, 36, 5);
        rCtx.fillRect(cx + 233, cy + 202, 5, 36);

        // Diagonal #FDCC0D accent stripe tag
        dCtx.beginPath();
        dCtx.moveTo(cx + 180, cy + 22);
        dCtx.lineTo(cx + 228, cy + 22);
        dCtx.lineTo(cx + 216, cy + 34);
        dCtx.lineTo(cx + 168, cy + 34);
        dCtx.closePath();
        dCtx.fill();

        // Thin #38BDF8 hairline circuit trace leading to neon nodes
        dCtx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        dCtx.lineWidth = 1.8;
        dCtx.beginPath();
        dCtx.moveTo(cx + 36, cy + 216);
        dCtx.lineTo(cx + 96, cy + 216);
        dCtx.lineTo(cx + 114, cy + 198);
        dCtx.lineTo(cx + 158, cy + 198);
        dCtx.stroke();

        eCtx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        eCtx.lineWidth = 1.5;
        eCtx.beginPath();
        eCtx.moveTo(cx + 36, cy + 216);
        eCtx.lineTo(cx + 96, cy + 216);
        eCtx.lineTo(cx + 114, cy + 198);
        eCtx.lineTo(cx + 158, cy + 198);
        eCtx.stroke();

        // #38BDF8 Neon points (corners + circuit endpoints)
        drawNeonPoint(dCtx, eCtx, cx + 36, cy + 216, 4.2);
        drawNeonPoint(dCtx, eCtx, cx + 158, cy + 198, 3.6);
        drawNeonPoint(dCtx, eCtx, cx + 224, cy + 48, 3.5);
        drawNeonPoint(dCtx, eCtx, cx + 224, cy + 62, 2.5);
      }
    }
  } else if (variant === 'floor') {
    // Industrial deck tiles (4x4 grid)
    const step = 128;
    for (let x = 0; x < size; x += step) {
      for (let y = 0; y < size; y += step) {
        dCtx.strokeStyle = '#060A12';
        dCtx.lineWidth = 5;
        dCtx.strokeRect(x + 2, y + 2, step - 4, step - 4);

        bCtx.strokeStyle = '#202020';
        bCtx.lineWidth = 5;
        bCtx.strokeRect(x + 2, y + 2, step - 4, step - 4);

        // Subtle dark cross-tread
        dCtx.strokeStyle = '#18243E';
        dCtx.lineWidth = 1.5;
        dCtx.strokeRect(x + 14, y + 14, step - 28, step - 28);

        // #FDCC0D yellow corner guide ticks on alternating deck plates
        if ((x / step + y / step) % 2 === 0) {
          dCtx.fillStyle = ACCENT_HEX;
          dCtx.fillRect(x + 12, y + 12, 20, 4);
          dCtx.fillRect(x + 12, y + 12, 4, 20);
          dCtx.fillRect(x + step - 32, y + step - 16, 20, 4);
          dCtx.fillRect(x + step - 16, y + step - 32, 4, 20);
        }

        // #38BDF8 neon corner pips at deck joints
        drawNeonPoint(dCtx, eCtx, x + 16, y + step - 16, 3.2);
        drawNeonPoint(dCtx, eCtx, x + step - 16, y + 16, 3.2);
      }
    }

    // Center #FDCC0D hazard lane strip along bottom edge
    dCtx.fillStyle = ACCENT_HEX;
    for (let hx = 16; hx < size; hx += 64) {
      dCtx.fillRect(hx, size - 14, 34, 6);
    }
  } else {
    // Machinery / Hardware / Pedestal / Desk / Doors: sleek #0F172A + bold #FDCC0D trim + #38BDF8 neon points
    dCtx.strokeStyle = '#070B14';
    dCtx.lineWidth = 8;
    dCtx.strokeRect(4, 4, size - 8, size - 8);

    bCtx.strokeStyle = '#242424';
    bCtx.lineWidth = 8;
    bCtx.strokeRect(4, 4, size - 8, size - 8);

    // #FDCC0D top & bottom cyber-industrial hazard stripe accent bands
    dCtx.fillStyle = ACCENT_HEX;
    rCtx.fillStyle = '#404040';
    for (let sx = 0; sx < size; sx += 48) {
      dCtx.beginPath();
      dCtx.moveTo(sx, 20);
      dCtx.lineTo(sx + 24, 20);
      dCtx.lineTo(sx + 10, 42);
      dCtx.lineTo(sx - 14, 42);
      dCtx.closePath();
      dCtx.fill();

      dCtx.beginPath();
      dCtx.moveTo(sx, size - 42);
      dCtx.lineTo(sx + 24, size - 42);
      dCtx.lineTo(sx + 10, size - 20);
      dCtx.lineTo(sx - 14, size - 20);
      dCtx.closePath();
      dCtx.fill();
    }

    // Mid accent divider bar
    dCtx.fillStyle = ACCENT_HEX;
    dCtx.fillRect(28, 250, 140, 8);
    dCtx.fillRect(344, 250, 140, 8);

    // #38BDF8 neon indicator points & circuit bus nodes
    const pinYs = [110, 140, 372, 402];
    for (const py of pinYs) {
      dCtx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      dCtx.lineWidth = 2;
      dCtx.beginPath();
      dCtx.moveTo(42, py);
      dCtx.lineTo(220, py);
      dCtx.stroke();

      drawNeonPoint(dCtx, eCtx, 42, py, 4.5);
      drawNeonPoint(dCtx, eCtx, 130, py, 3.2);
      drawNeonPoint(dCtx, eCtx, 220, py, 4.5);
    }

    // Corner telemetry neon dots
    drawNeonPoint(dCtx, eCtx, 448, 96, 5.0);
    drawNeonPoint(dCtx, eCtx, 448, 122, 3.5);
    drawNeonPoint(dCtx, eCtx, 448, 416, 5.0);
    drawNeonPoint(dCtx, eCtx, 448, 390, 3.5);
  }

  const setupTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  const map = setupTex(diffuseCanvas, true);
  const emissiveMap = setupTex(emissiveCanvas, true);
  const roughnessMap = setupTex(roughCanvas, false);
  const bumpMap = setupTex(bumpCanvas, false);

  return new THREE.MeshStandardMaterial({
    map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap,
    emissiveIntensity: 1.35,
    roughnessMap,
    roughness: variant === 'machinery' ? 0.42 : 0.62,
    metalness: variant === 'machinery' ? 0.68 : 0.48,
    bumpMap,
    bumpScale: 0.035,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });
}

export function getCyberpunkMaterials(wireframe: boolean): CyberpunkTexturePack {
  if (!cachedPack) {
    cachedPack = {
      panelMat: buildVariantMaterial('panel', 2.5, 2.5),
      floorMat: buildVariantMaterial('floor', 4, 4),
      machineryMat: buildVariantMaterial('machinery', 1.5, 1.5),
    };
  }
  cachedPack.panelMat.wireframe = wireframe;
  cachedPack.floorMat.wireframe = wireframe;
  cachedPack.machineryMat.wireframe = wireframe;
  return cachedPack;
}

export function resolveCyberpunkMaterialForMesh(
  mesh: THREE.Mesh,
  pack: CyberpunkTexturePack
): THREE.MeshStandardMaterial {
  const lower = (mesh.name || '').toLowerCase();
  if (lower.includes('floor') || lower.includes('ground') || lower.includes('plane')) {
    return pack.floorMat;
  }
  if (
    lower.includes('desk') ||
    lower.includes('pedestal') ||
    lower.includes('door') ||
    lower.includes('rail') ||
    lower.includes('pulli') ||
    lower.includes('dummy') ||
    lower.includes('target') ||
    lower.includes('bot') ||
    lower.includes('drone')
  ) {
    return pack.machineryMat;
  }
  return pack.panelMat;
}

export interface AnimatedPropMaterialHandle {
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  timeUniform: { value: number };
  textures: THREE.Texture[];
}

/**
 * Builds an armored high-voltage sci-fi power conduit material with 3D-procedural
 * corrugated titanium collars, diagonal carbon-kevlar weave, and animated flowing
 * electric-cyan / indigo energy pulses (DoubleSide-safe for negatively scaled GLB cables).
 */
export function createCyberpunkCableMaterial(): THREE.MeshStandardMaterial {
  const timeUniform = { value: 0 };

  const mat = new THREE.MeshStandardMaterial({
    name: 'CyberpunkCableMat',
    color: new THREE.Color('#182235'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.45,
    metalness: 0.55,
    envMapIntensity: 1.55,
    side: THREE.DoubleSide,
  });

  mat.userData.timeUniform = timeUniform;
  mat.customProgramCacheKey = () => 'cyberpunk-armored-cable-v4';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCableWorldPos;
        varying vec3 vCableLocalPos;
        varying vec3 vCableWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCableLocalPos = position;
        vCableWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vCableWorldNormal = normalize(mat3(modelMatrix) * normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vCableWorldPos;
        varying vec3 vCableLocalPos;
        varying vec3 vCableWorldNormal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // Continuous flow coordinate in world meters (immune to stretched/tiled cable UVs)
          float cableFlow = vCableWorldPos.y * 1.15 - vCableWorldPos.x * 0.62 + vCableWorldPos.z * 0.48;
          float cableAzimuth = atan(vCableWorldNormal.z, vCableWorldNormal.x);

          // Fine diagonal carbon-kevlar braided weave
          float braidA = sin(cableFlow * 48.0 + cableAzimuth * 4.0);
          float braidB = sin(cableFlow * 48.0 - cableAzimuth * 4.0);
          float braidPattern = 0.5 + 0.5 * braidA * braidB;

          // Corrugated flexible armor ribs + periodic heavy machined titanium clamps
          float fineRibs = smoothstep(-0.2, 0.7, sin(cableFlow * 26.0));
          float clampPhase = fract(cableFlow * 0.82);
          float collarMask = smoothstep(0.06, 0.11, clampPhase) * (1.0 - smoothstep(0.24, 0.29, clampPhase));
          float collarTrim = smoothstep(0.22, 0.25, clampPhase) * (1.0 - smoothstep(0.27, 0.30, clampPhase));

          // Dual recessed energy-conduit channels running along the sheath
          float channelWave = abs(sin(cableAzimuth * 2.0 + cableFlow * 1.65));
          float energyChannel = smoothstep(0.86, 0.965, channelWave) * (1.0 - collarMask * 0.85);

          vec3 obsidianSheath = mix(vec3(0.032, 0.052, 0.095), vec3(0.095, 0.145, 0.235), braidPattern * 0.65 + fineRibs * 0.35);
          vec3 titaniumCollar = mix(vec3(0.18, 0.24, 0.34), vec3(0.46, 0.56, 0.69), 0.5 + 0.5 * sin(clampPhase * 34.0));
          vec3 goldTrim = vec3(0.88, 0.68, 0.14);

          vec3 baseCol = mix(obsidianSheath, titaniumCollar, collarMask);
          baseCol = mix(baseCol, goldTrim, collarTrim * 0.85);
          baseCol = mix(baseCol, vec3(0.06, 0.24, 0.40), energyChannel);
          diffuseColor.rgb = baseCol;
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float rFlow = vCableWorldPos.y * 1.15 - vCableWorldPos.x * 0.62 + vCableWorldPos.z * 0.48;
          float rClamp = fract(rFlow * 0.82);
          float rCollar = smoothstep(0.06, 0.11, rClamp) * (1.0 - smoothstep(0.24, 0.29, rClamp));
          float rRibs = 0.5 + 0.5 * sin(rFlow * 26.0);
          roughnessFactor = mix(0.64 - rRibs * 0.16, 0.22, rCollar);
        }`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        {
          float mFlow = vCableWorldPos.y * 1.15 - vCableWorldPos.x * 0.62 + vCableWorldPos.z * 0.48;
          float mClamp = fract(mFlow * 0.82);
          float mCollar = smoothstep(0.06, 0.11, mClamp) * (1.0 - smoothstep(0.24, 0.29, mClamp));
          metalnessFactor = mix(0.32, 0.90, mCollar);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float eFlow = vCableWorldPos.y * 1.15 - vCableWorldPos.x * 0.62 + vCableWorldPos.z * 0.48;
          float eAzimuth = atan(vCableWorldNormal.z, vCableWorldNormal.x);
          float eClamp = fract(eFlow * 0.82);
          float eCollar = smoothstep(0.06, 0.11, eClamp) * (1.0 - smoothstep(0.24, 0.29, eClamp));

          // Dual helical plasma conduit strips
          float eChanWave = abs(sin(eAzimuth * 2.0 + eFlow * 1.65));
          float eChannel = smoothstep(0.85, 0.96, eChanWave) * (1.0 - eCollar * 0.88);
          float eChannelCore = smoothstep(0.935, 0.992, eChanWave) * (1.0 - eCollar * 0.88);

          // Collar LED micro-slits
          float eCollarSlit = smoothstep(0.145, 0.165, eClamp) * (1.0 - smoothstep(0.175, 0.195, eClamp));

          // Traveling high-voltage plasma surges + secondary indigo data packets
          float surgeA = pow(0.5 + 0.5 * sin(eFlow * 2.1 - uTime * 3.8), 6.0);
          float surgeB = pow(0.5 + 0.5 * sin(eFlow * 4.4 - uTime * 6.5 + 1.8), 10.0);
          float collarPulse = 0.45 + 0.55 * sin(eFlow * 1.6 - uTime * 3.2);

          vec3 cyanPlasma = vec3(0.22, 0.74, 0.97);
          vec3 indigoData = vec3(0.45, 0.42, 0.98);
          vec3 hotWhite = vec3(0.88, 0.96, 1.0);

          vec3 veinGlow = mix(cyanPlasma * 0.65, indigoData * 1.15, surgeB * 0.65);
          veinGlow += cyanPlasma * (1.45 * surgeA) + hotWhite * (1.35 * surgeA * eChannelCore);

          vec3 normW = normalize(vCableWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 viewW = normalize(cameraPosition - vCableWorldPos);
          float cableRim = pow(1.0 - max(dot(normW, viewW), 0.0), 3.0);

          totalEmissiveRadiance += veinGlow * eChannel * 1.45;
          totalEmissiveRadiance += cyanPlasma * eCollarSlit * (0.45 + 0.95 * collarPulse);
          totalEmissiveRadiance += cyanPlasma * cableRim * (0.12 + 0.18 * surgeA);
        }`
      );
  };

  return mat;
}

/**
 * Intact sci-fi lava lamp shader for node "lava lamp" (local Y bounds: -5.95 .. +1.68).
 * - Lower pedestal (y <= -4.84) & upper canopy (y >= +0.35): brushed dark anodized titanium + cyan LED collar rings
 * - Glass body (-4.84 .. +0.35): glossy clearcoat glass with Fresnel rim and 3D rising incandescent magenta/coral/gold metaball lava suspended in deep cyber-sapphire liquid.
 */
export function createIntactLavaLampMaterial(): AnimatedPropMaterialHandle {
  const timeUniform = { value: 0 };

  const material = new THREE.MeshPhysicalMaterial({
    name: 'IntactLavaLampMat',
    color: new THREE.Color('#18263d'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.14,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.85,
    side: THREE.DoubleSide,
  });

  material.userData.timeUniform = timeUniform;
  material.customProgramCacheKey = () => 'intact-lava-lamp-v2';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLampLocalPos;
        varying vec3 vLampWorldPos;
        varying vec3 vLampWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLampLocalPos = position;
        vLampWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vLampWorldNormal = normalize(mat3(modelMatrix) * normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vLampLocalPos;
        varying vec3 vLampWorldPos;
        varying vec3 vLampWorldNormal;

        // Returns vec2(metaballField, heatGradient) inside the lava lamp glass chamber
        vec2 evalIntactLavaField(vec3 p, float t) {
          // Normalized height inside glass chamber: y in [-4.84, +0.35] -> [0, 1]
          float h = clamp((p.y + 4.84) / 5.19, 0.0, 1.0);
          vec3 q = vec3(p.x / 1.38, h * 2.55, p.z / 1.38);

          // Gentle organic fluid drift
          q.x += sin(q.y * 2.6 + t * 0.65) * 0.12;
          q.z += cos(q.y * 2.3 - t * 0.55) * 0.12;

          float field = 0.0;

          // 7 rising / sinking volumetric metaball blobs with distinct cycles
          for (int i = 0; i < 7; i++) {
            float fi = float(i);
            float speed = 0.22 + 0.055 * mod(fi * 1.73, 3.0);
            float phase = fi * 1.37 + 0.4;
            float cy = 0.25 + 2.05 * (0.5 + 0.5 * sin(t * speed + phase));
            float angle = t * (0.28 + 0.06 * fi) + fi * 2.15;
            float orbit = 0.22 + 0.34 * sin(fi * 2.4 + t * 0.21);
            vec3 center = vec3(cos(angle) * orbit, cy, sin(angle) * orbit);

            // Slightly elongated vertical teardrop stretch
            vec3 d = q - center;
            d.y *= 0.78;
            float rad = 0.34 + 0.12 * sin(fi * 1.9 + t * 0.45);
            field += (rad * rad) / (dot(d, d) + 0.032);
          }

          // Molten wax reservoir at the heated bottom & small cooling cap at the top
          float bottomPool = 0.92 * smoothstep(0.32, 0.0, h) + 0.22 * sin(p.x * 2.8 + t * 0.9) * smoothstep(0.28, 0.0, h);
          float topCap = 0.58 * smoothstep(0.82, 1.0, h);
          field += bottomPool + topCap;

          // Hotter near bottom heater & blob centers
          float heat = clamp(1.0 - h * 0.72 + 0.15 * sin(t * 0.8 + h * 4.0), 0.0, 1.0);
          return vec2(field, heat);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float y = vLampLocalPos.y;
          float lowerMetal = 1.0 - smoothstep(-4.87, -4.80, y);
          float upperMetal = smoothstep(0.32, 0.39, y);
          float metalMask = clamp(lowerMetal + upperMetal, 0.0, 1.0);

          // Lathe-machined brushed champagne-titanium & chrome for base & cap (clearly distinct from dark lab walls)
          float lathe = 0.5 + 0.5 * sin(y * 46.0);
          float chromeBand =
            exp(-pow((y + 5.03) * 14.0, 2.0)) +
            exp(-pow((y - 0.90) * 14.0, 2.0));
          vec3 metalCol = mix(vec3(0.24, 0.30, 0.40), vec3(0.46, 0.54, 0.66), lathe * 0.62);
          metalCol = mix(metalCol, vec3(0.76, 0.84, 0.94), clamp(chromeBand, 0.0, 1.0) * 0.90);

          // Deep glowing sapphire-cyan glass liquid + molten lava diffuse base
          float h = clamp((y + 4.84) / 5.19, 0.0, 1.0);
          vec2 lavaData = evalIntactLavaField(vLampLocalPos, uTime);
          float blobMask = smoothstep(1.22, 1.62, lavaData.x);
          vec3 liquidCol = mix(vec3(0.08, 0.24, 0.48), vec3(0.04, 0.14, 0.30), h);
          vec3 waxCol = mix(vec3(0.92, 0.18, 0.64), vec3(1.0, 0.48, 0.24), lavaData.y);
          vec3 glassCol = mix(liquidCol, waxCol, blobMask);

          diffuseColor.rgb = mix(glassCol, metalCol, metalMask);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float ry = vLampLocalPos.y;
          float rMetal = clamp((1.0 - smoothstep(-4.87, -4.80, ry)) + smoothstep(0.32, 0.39, ry), 0.0, 1.0);
          float rLathe = 0.5 + 0.5 * sin(ry * 46.0);
          roughnessFactor = mix(0.08, 0.22 + rLathe * 0.10, rMetal);
        }`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        {
          float my = vLampLocalPos.y;
          float mMetal = clamp((1.0 - smoothstep(-4.87, -4.80, my)) + smoothstep(0.32, 0.39, my), 0.0, 1.0);
          metalnessFactor = mix(0.06, 0.92, mMetal);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float ey = vLampLocalPos.y;
          float eLowerMetal = 1.0 - smoothstep(-4.87, -4.80, ey);
          float eUpperMetal = smoothstep(0.32, 0.39, ey);
          float eMetal = clamp(eLowerMetal + eUpperMetal, 0.0, 1.0);
          float eGlass = 1.0 - eMetal;

          float eh = clamp((ey + 4.84) / 5.19, 0.0, 1.0);
          vec2 eLava = evalIntactLavaField(vLampLocalPos, uTime);
          float eBlob = smoothstep(1.18, 1.56, eLava.x);
          float eCore = smoothstep(1.56, 2.35, eLava.x);
          float eHalo = smoothstep(0.75, 1.25, eLava.x) * (1.0 - eBlob);

          vec3 normW = normalize(vLampWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 viewW = normalize(cameraPosition - vLampWorldPos);
          float fresnel = pow(1.0 - max(dot(normW, viewW), 0.0), 2.8);

          // Luminous sapphire fluid + bottom heater underglow
          vec3 cyanFluid = mix(vec3(0.06, 0.42, 0.72), vec3(0.03, 0.16, 0.36), eh);
          float heaterGlow = smoothstep(0.35, 0.0, eh) * (0.85 + 0.15 * sin(uTime * 2.1));

          // Incandescent magenta -> coral-orange -> warm golden core lava
          vec3 lavaOuter = mix(vec3(0.86, 0.14, 0.68), vec3(1.0, 0.32, 0.42), eLava.y);
          vec3 lavaInner = mix(vec3(1.0, 0.45, 0.25), vec3(1.0, 0.85, 0.38), eLava.y);
          vec3 lavaCol = mix(lavaOuter, lavaInner, eCore);

          // Subtle violet-cyan scatter halo around blobs + crisp icy glass Fresnel rim
          vec3 glassRadiance =
            cyanFluid * 0.95 +
            vec3(0.24, 0.78, 0.98) * (heaterGlow * 0.85 + fresnel * 1.35) +
            vec3(0.74, 0.34, 0.98) * (eHalo * 1.15) +
            lavaCol * (eBlob * 2.55 + eCore * 0.95);

          // Twin cyan LED collar rings at lower & upper glass joints
          float ringLower = exp(-pow((ey + 4.84) * 18.0, 2.0));
          float ringUpper = exp(-pow((ey - 0.35) * 18.0, 2.0));
          float collarPulse = 0.8 + 0.2 * sin(uTime * 1.8);
          vec3 ringRadiance = vec3(0.22, 0.78, 0.98) * (ringLower + ringUpper) * 1.95 * collarPulse;

          totalEmissiveRadiance += glassRadiance * eGlass + ringRadiance;
        }`
      );
  };

  return { material, timeUniform, textures: [] };
}

export interface BrokenLavaLampMaterialHandle extends AnimatedPropMaterialHandle {
  capMaterial: THREE.MeshPhysicalMaterial;
}

/**
 * Damaged / shattered sci-fi lava lamp materials for node "broken lava lamp"
 * (lying horizontally on the lab floor, rotated 90° around Z at y ≈ 1.70m):
 * - `material` (glass primitive, local Y: -2.77 .. +2.45): real translucent clearcoat glass
 *   with seamless 3D Voronoi shatter cracks, frosted broken mouth rim, crisp Fresnel
 *   reflections, and gravity-pooled residual magenta/coral/amber wax + sapphire fluid
 *   resting along the lower inner wall facing the floor.
 * - `capMaterial` (base.005 primitive, local Y: -3.87 .. -2.77): opaque lathe-machined
 *   brushed titanium end cap with chrome trim and muted LED collar matching the intact lamp.
 */
export function createBrokenLavaLampMaterial(): BrokenLavaLampMaterialHandle {
  const timeUniform = { value: 0 };

  const material = new THREE.MeshPhysicalMaterial({
    name: 'BrokenLavaLampGlassMat',
    color: new THREE.Color('#0d2444'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.08,
    metalness: 0.0,
    ior: 1.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.15,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  material.userData.timeUniform = timeUniform;
  material.customProgramCacheKey = () => 'broken-lava-lamp-glass-v3';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBrokenLocalPos;
        varying vec3 vBrokenWorldPos;
        varying vec3 vBrokenWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBrokenLocalPos = position;
        vBrokenWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vBrokenWorldNormal = normalize(mat3(modelMatrix) * normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vBrokenLocalPos;
        varying vec3 vBrokenWorldPos;
        varying vec3 vBrokenWorldNormal;

        vec3 brokenHash3(vec3 p) {
          p = vec3(
            dot(p, vec3(127.1, 311.7, 74.7)),
            dot(p, vec3(269.5, 183.3, 246.1)),
            dot(p, vec3(113.5, 271.9, 124.6))
          );
          return fract(sin(p) * 43758.5453123);
        }

        // Seamless 3D Voronoi cell edge distance (zero cylindrical atan seam)
        float voronoiEdge3D(vec3 p) {
          vec3 n = floor(p);
          vec3 f = fract(p);
          float d1 = 8.0;
          float d2 = 8.0;
          for (int k = -1; k <= 1; k++) {
            for (int j = -1; j <= 1; j++) {
              for (int i = -1; i <= 1; i++) {
                vec3 g = vec3(float(i), float(j), float(k));
                vec3 o = brokenHash3(n + g);
                vec3 r = g + o - f;
                float d = dot(r, r);
                if (d < d1) {
                  d2 = d1;
                  d1 = d;
                } else if (d < d2) {
                  d2 = d;
                }
              }
            }
          }
          return sqrt(d2) - sqrt(d1);
        }

        // Returns vec2(crispCrackLine, frostedCrackHalo) completely seamless in 3D local space
        vec2 evalBrokenGlassCracks(vec3 p) {
          // Slight organic warp so fracture webs look like real stressed borosilicate glass
          vec3 warp = vec3(
            sin(p.y * 2.3 + p.z * 1.9),
            cos(p.x * 2.1 - p.z * 2.4),
            sin(p.x * 1.8 + p.y * 2.1)
          ) * 0.14;

          float ePrimary = voronoiEdge3D((p + warp) * 1.55);
          float eMicro = voronoiEdge3D((p - warp * 0.6) * 3.45);

          // Concentrate primary web near mid-body impact & broken open mouth (y -> +2.45)
          float impactZone = smoothstep(3.2, 0.3, abs(p.y - 0.55));
          float mouthZone = smoothstep(1.35, 2.38, p.y);
          float baseCollarZone = smoothstep(-1.9, -2.75, p.y);
          float crackDensity = clamp(0.32 + impactZone * 0.75 + mouthZone * 0.95 + baseCollarZone * 0.35, 0.25, 1.0);

          float primaryLine = (1.0 - smoothstep(0.012, 0.052, ePrimary)) * crackDensity;
          float microLine = (1.0 - smoothstep(0.010, 0.048, eMicro)) * (mouthZone * 0.85 + impactZone * 0.35);
          float rimChip = smoothstep(2.22, 2.44, p.y);

          float crispLine = clamp(max(primaryLine, microLine * 0.85) + rimChip * 0.72, 0.0, 1.0);
          float frostHalo = clamp(
            (1.0 - smoothstep(0.04, 0.16, ePrimary)) * crackDensity * 0.42 +
            rimChip * 0.85,
            0.0,
            1.0
          );
          return vec2(crispLine, frostHalo);
        }

        // Returns vec3(poolMask, waxBlobMask, heatGradient) for gravity-settled residual lava inside the tube
        vec3 evalResidualLava(vec3 lp, vec3 wp, float t) {
          // Horizontal tube world Y spans roughly 0.00m (floor contact) to ~3.35m (top wall)
          float wave =
            0.10 * sin(lp.y * 1.85 + t * 0.42) +
            0.06 * cos(lp.z * 2.4 - t * 0.32) +
            0.05 * sin((lp.y + lp.z) * 3.1 + t * 0.28);

          // Deeper pool near the intact cap end (-2.7..+1.0), tapering into a wet spill ribbon toward open mouth (+2.4)
          float poolDepth = mix(0.92, 0.52, smoothstep(-1.6, 2.25, lp.y));
          float poolMask = 1.0 - smoothstep(poolDepth - 0.34, poolDepth + 0.18, wp.y + wave);

          // Clinging residual wax blobs & slow streaks along the lower inner glass wall
          vec3 q = vec3(lp.x * 1.4, lp.y * 0.95, lp.z * 1.4);
          float swirl =
            sin(q.y * 2.6 + t * 0.35 + sin(q.z * 2.2 - t * 0.24) * 1.2) * 0.5 + 0.5;
          float blobs =
            sin(q.y * 4.4 - t * 0.28 + cos(q.x * 3.2 + q.z * 2.8) * 1.4) * 0.5 + 0.5;
          float clingHeight = 1.0 - smoothstep(0.55, 1.48, wp.y + wave * 1.4);
          float clingStreaks = smoothstep(0.62, 0.86, swirl * 0.55 + blobs * 0.58) * clingHeight * 0.72;

          float combinedFluid = clamp(max(poolMask, clingStreaks), 0.0, 1.0);
          float waxMask = clamp(
            poolMask * smoothstep(0.28, 0.72, swirl * 0.62 + blobs * 0.48) +
            clingStreaks * 0.85,
            0.0,
            1.0
          );
          float heat = clamp(
            (1.0 - smoothstep(0.08, 0.85, wp.y)) * 0.78 +
            blobs * 0.32,
            0.0,
            1.0
          );

          return vec3(combinedFluid, waxMask, heat);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 cracks = evalBrokenGlassCracks(vBrokenLocalPos);
          vec3 lava = evalResidualLava(vBrokenLocalPos, vBrokenWorldPos, uTime);

          vec3 normW = normalize(vBrokenWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 viewW = normalize(cameraPosition - vBrokenWorldPos);
          float fresnel = pow(1.0 - max(dot(normW, viewW), 0.0), 2.5);

          // Clean borosilicate glass tint + subtle residual sapphire carrier + intact magenta/coral/amber wax
          vec3 cleanGlassTint = vec3(0.08, 0.20, 0.36);
          vec3 sapphireCarrier = vec3(0.06, 0.26, 0.54);
          vec3 magentaWax = vec3(0.92, 0.18, 0.64);
          vec3 amberCore = vec3(1.0, 0.52, 0.20);

          vec3 fluidCol = mix(sapphireCarrier, mix(magentaWax, amberCore, lava.z), lava.y);
          vec3 col = mix(cleanGlassTint, fluidCol, lava.x * 0.92);

          // Frosted micro-chipped glass and crisp whitish-cyan shatter fractures
          col = mix(col, vec3(0.76, 0.90, 0.98), cracks.y * 0.48);
          col = mix(col, vec3(0.92, 0.97, 1.0), cracks.x * 0.86);

          diffuseColor.rgb = col;

          // Translucent glass alpha: clear on upper faces, stronger on Fresnel rim, cracks, and thick pooled wax
          float baseGlassAlpha = mix(0.16, 0.62, fresnel);
          float crackAlpha = cracks.x * 0.76 + cracks.y * 0.32;
          float fluidAlpha = lava.x * mix(0.58, 0.88, lava.y);
          diffuseColor.a = clamp(max(baseGlassAlpha, max(crackAlpha, fluidAlpha)), 0.16, 0.94);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          vec2 rCracks = evalBrokenGlassCracks(vBrokenLocalPos);
          vec3 rLava = evalResidualLava(vBrokenLocalPos, vBrokenWorldPos, uTime);
          float glassRough = mix(0.06, 0.16, rLava.x);
          roughnessFactor = clamp(mix(glassRough, 0.58, max(rCracks.x, rCracks.y * 0.7)), 0.05, 0.72);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec2 eCracks = evalBrokenGlassCracks(vBrokenLocalPos);
          vec3 eLava = evalResidualLava(vBrokenLocalPos, vBrokenWorldPos, uTime);

          vec3 normW = normalize(vBrokenWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 viewW = normalize(cameraPosition - vBrokenWorldPos);
          float fresnel = pow(1.0 - max(dot(normW, viewW), 0.0), 2.8);

          // Gentle organic thermal breath (matching intact lava lamp palette, no harsh strobe)
          float breath = 0.84 + 0.16 * sin(uTime * 1.45 + vBrokenLocalPos.y * 0.9);
          float hotCore = smoothstep(0.42, 0.92, eLava.y * eLava.z);

          vec3 sapphireGlow = vec3(0.05, 0.34, 0.64) * eLava.x * (1.0 - eLava.y * 0.65) * 0.68;
          vec3 waxOuter = mix(vec3(0.90, 0.15, 0.66), vec3(1.0, 0.34, 0.32), eLava.z);
          vec3 waxInner = mix(vec3(1.0, 0.48, 0.22), vec3(1.0, 0.82, 0.34), eLava.z);
          vec3 waxGlow = mix(waxOuter, waxInner, hotCore) * (eLava.y * 1.55 + hotCore * 0.85) * breath;

          // Subtle internal light-piping along fractured glass edges & crisp icy Fresnel catchlight
          vec3 crackCatch = mix(vec3(0.45, 0.84, 1.0), vec3(1.0, 0.52, 0.78), eLava.x * 0.55) * eCracks.x * 0.42;
          vec3 glassRim = vec3(0.28, 0.76, 0.98) * fresnel * 0.52;

          totalEmissiveRadiance += sapphireGlow + waxGlow + crackCatch + glassRim;
        }`
      );
  };

  // Dedicated opaque brushed titanium cap for the "base.005" primitive of "broken lava lamp"
  const capMaterial = new THREE.MeshPhysicalMaterial({
    name: 'BrokenLavaLampCapMat',
    color: new THREE.Color('#202b3d'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.26,
    metalness: 0.90,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.65,
    side: THREE.FrontSide,
  });

  capMaterial.userData.timeUniform = timeUniform;
  capMaterial.customProgramCacheKey = () => 'broken-lava-lamp-cap-v3';

  capMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCapLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCapLocalPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vCapLocalPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float cy = vCapLocalPos.y;
          float lathe = 0.5 + 0.5 * sin(cy * 46.0);
          float chromeBand = exp(-pow((cy + 3.28) * 14.0, 2.0));
          float collarWear = smoothstep(-2.96, -2.76, cy);

          // Same brushed champagne-titanium & chrome as intact lamp, with subtle scuffing near glass joint
          vec3 metalCol = mix(vec3(0.24, 0.30, 0.40), vec3(0.46, 0.54, 0.66), lathe * 0.62);
          metalCol = mix(metalCol, vec3(0.76, 0.84, 0.94), chromeBand * 0.88);
          metalCol = mix(metalCol, vec3(0.14, 0.13, 0.15), collarWear * 0.45);
          diffuseColor.rgb = metalCol;
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float rLathe = 0.5 + 0.5 * sin(vCapLocalPos.y * 46.0);
          float rWear = smoothstep(-2.96, -2.76, vCapLocalPos.y);
          roughnessFactor = 0.22 + rLathe * 0.10 + rWear * 0.16;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float ey = vCapLocalPos.y;
          float collarRing = exp(-pow((ey + 2.77) * 18.0, 2.0));
          float dimPulse = 0.68 + 0.22 * sin(uTime * 1.6);
          totalEmissiveRadiance += vec3(0.22, 0.78, 0.98) * collarRing * 0.72 * dimPulse;
        }`
      );
  };

  return { material, capMaterial, timeUniform, textures: [] };
}

/**
 * Detached metallic base shader for node "lava lamp base"
 * (local Y bounds: +0.36 .. +1.68, rotated 180° around Z so local y = +0.36 is the exposed top socket!).
 */
export function createLavaLampBaseMaterial(): AnimatedPropMaterialHandle {
  const timeUniform = { value: 0 };

  const material = new THREE.MeshPhysicalMaterial({
    name: 'LavaLampBaseMat',
    color: new THREE.Color('#1c2536'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.25,
    metalness: 0.90,
    clearcoat: 0.35,
    clearcoatRoughness: 0.26,
    envMapIntensity: 1.65,
    side: THREE.DoubleSide,
  });

  material.userData.timeUniform = timeUniform;
  material.customProgramCacheKey = () => 'lava-lamp-base-v3';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBaseLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBaseLocalPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vBaseLocalPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float cy = vBaseLocalPos.y;
          float lathe = 0.5 + 0.5 * sin(cy * 46.0);
          float chromeBand = exp(-pow((cy - 0.90) * 14.0, 2.0));
          float socketRecess = 1.0 - smoothstep(0.36, 0.54, cy);

          vec3 bodyCol = mix(vec3(0.24, 0.30, 0.40), vec3(0.46, 0.54, 0.66), lathe * 0.62);
          bodyCol = mix(bodyCol, vec3(0.76, 0.84, 0.94), chromeBand * 0.88);
          bodyCol = mix(bodyCol, vec3(0.09, 0.07, 0.09), socketRecess * 0.72);
          diffuseColor.rgb = bodyCol;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float ey = vBaseLocalPos.y;
          float r = length(vBaseLocalPos.xz);
          float breath = 0.76 + 0.24 * sin(uTime * 1.8);

          // Residual warm amber-magenta heater coil in the exposed socket (y ~ 0.36..0.54)
          float socketMask = 1.0 - smoothstep(0.36, 0.56, ey);
          float coilRings = 0.5 + 0.5 * sin(r * 22.0 - uTime * 1.4);
          vec3 coilGlow = mix(vec3(1.0, 0.54, 0.20), vec3(0.88, 0.18, 0.62), smoothstep(0.32, 0.68, r));

          // Subtle cyan LED status seam matching intact lamp collar
          float statusRing = exp(-pow((ey - 0.90) * 18.0, 2.0));

          totalEmissiveRadiance += coilGlow * socketMask * (0.55 + 0.65 * coilRings) * breath * 1.15;
          totalEmissiveRadiance += vec3(0.22, 0.78, 0.98) * statusRing * 0.85 * breath;
        }`
      );
  };

  return { material, timeUniform, textures: [] };
}

/**
 * Builds a high-visibility, UV-free 3D local-space backlit keycap material for the desk's
 * arrow-shaped left-button & right-button meshes so they NEVER stretch across Blender cube UVs
 * and stand out crisply against the dark steel desk.
 */
export function createDeskDirectionButtonMaterial(direction: 'left' | 'right'): {
  material: THREE.MeshPhysicalMaterial;
  textures: THREE.Texture[];
} {
  const isLeft = direction === 'left';
  const material = new THREE.MeshPhysicalMaterial({
    name: `DeskButtonMat_${direction}`,
    color: new THREE.Color(isLeft ? '#fbbf24' : '#f59e0b'),
    emissive: new THREE.Color(isLeft ? '#f59e0b' : '#ea580c'),
    emissiveIntensity: 0.95,
    roughness: 0.22,
    metalness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.5,
  });
  material.userData.preservePropMaterial = true;
  material.customProgramCacheKey = () => `desk-arrow-btn-3d-${direction}-v2`;

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBtnLocalPos;
        varying vec3 vBtnLocalNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBtnLocalPos = position;
        vBtnLocalNormal = normalize(normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBtnLocalPos;
        varying vec3 vBtnLocalNormal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // Local Y spans [-1.0 .. +1.0]: lower skirt is anodized gunmetal, upper arrow cap is backlit amber
          float y = vBtnLocalPos.y;
          float capMask = smoothstep(0.05, 0.28, y);
          float topFace = smoothstep(0.55, 0.92, vBtnLocalNormal.y);
          // Uniform 3D micro-brushed tactile grain (zero UV stretching)
          float grain = 0.5 + 0.5 * sin(vBtnLocalPos.x * 38.0 + sin(vBtnLocalPos.z * 14.0) * 0.4);
          // Crisp bright chamfer highlight near the top shoulder of the 3D arrow
          float shoulderGlow = smoothstep(0.68, 0.98, y) * (1.0 - topFace * 0.65);

          vec3 skirtCol = mix(vec3(0.11, 0.15, 0.22), vec3(0.20, 0.26, 0.36), grain * 0.45);
          vec3 amberCap = mix(vec3(0.95, 0.56, 0.04), vec3(1.0, 0.80, 0.18), topFace * 0.55 + grain * 0.18);
          amberCap += vec3(0.22, 0.18, 0.06) * shoulderGlow;

          diffuseColor.rgb = mix(skirtCol, amberCap, capMask);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float capMask = smoothstep(0.05, 0.28, vBtnLocalPos.y);
          roughnessFactor = mix(0.36, 0.18, capMask);
        }`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        {
          float capMask = smoothstep(0.05, 0.28, vBtnLocalPos.y);
          metalnessFactor = mix(0.82, 0.12, capMask);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float y = vBtnLocalPos.y;
          float capMask = smoothstep(0.08, 0.34, y);
          float topFace = smoothstep(0.55, 0.92, vBtnLocalNormal.y);
          // Center of the arrow face glows slightly brighter like a real backlit polycarbonate switch
          float centerHot = 1.0 - smoothstep(0.2, 2.2, length(vBtnLocalPos.xz * vec2(0.75, 0.85)));
          float glowWeight = capMask * (0.48 + 0.38 * topFace + 0.34 * centerHot);
          totalEmissiveRadiance *= glowWeight;
        }`
      );
  };

  return { material, textures: [] };
}

export interface FanPropMaterialsHandle {
  housingMat: THREE.MeshStandardMaterial;
  ductBackMat: THREE.MeshStandardMaterial;
  bladeMat: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

/**
 * Builds 3 distinct, UV-free 3D local-space procedural PBR materials for the wall exhaust fans
 * (`fan`, `fan.001`, `fan blade`, `fan blade.001`) — immune to degenerate 1D backplate UVs,
 * zero coplanar overlap, and clearly readable against the dark grimy lab wall.
 */
export function createFanPropMaterials(): FanPropMaterialsHandle {
  // 1. Circular machined titanium-steel shroud + center hub (local XZ radius 0.082..1.0, local Y -1..+1)
  const housingMat = new THREE.MeshStandardMaterial({
    name: 'ExhaustFanHousingMat',
    color: new THREE.Color('#94a3b8'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.34,
    metalness: 0.78,
    envMapIntensity: 1.6,
    side: THREE.FrontSide,
  });
  housingMat.userData.preservePropMaterial = true;
  housingMat.customProgramCacheKey = () => 'exhaust-fan-housing-3d-v2';
  housingMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vFanLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFanLocalPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vFanLocalPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float r = length(vFanLocalPos.xz);
          float ang = atan(vFanLocalPos.z, vFanLocalPos.x);
          float y = vFanLocalPos.y;

          // Circular brushed lathe sheen on titanium shroud & motor hub
          float lathe = 0.5 + 0.5 * sin(r * 58.0 + y * 14.0);
          vec3 shroudSteel = mix(vec3(0.32, 0.39, 0.49), vec3(0.56, 0.64, 0.74), lathe * 0.55);

          // Crisp machined outer caution-amber trim ring on the front face of the circular shroud
          float frontFace = smoothstep(0.62, 0.94, y);
          float amberRing = smoothstep(0.905, 0.925, r) * (1.0 - smoothstep(0.965, 0.982, r)) * frontFace;

          // Subtle mounting bolts around outer flange (8 rivets)
          float boltWave = pow(max(0.0, cos(ang * 4.0)), 18.0);
          float boltMask = boltWave * smoothstep(0.92, 0.94, r) * (1.0 - smoothstep(0.96, 0.98, r)) * frontFace;

          // Center motor hub darker anodized titanium
          float hubMask = 1.0 - smoothstep(0.24, 0.34, r);
          vec3 hubSteel = mix(vec3(0.16, 0.21, 0.28), vec3(0.30, 0.37, 0.46), lathe * 0.45);

          vec3 col = mix(shroudSteel, hubSteel, hubMask);
          col = mix(col, vec3(0.94, 0.64, 0.08), amberRing * 0.85);
          col = mix(col, vec3(0.84, 0.90, 0.96), boltMask * 0.75);
          diffuseColor.rgb = col;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float r = length(vFanLocalPos.xz);
          float y = vFanLocalPos.y;
          float frontFace = smoothstep(0.62, 0.94, y);
          // Subtle warm-amber rim visibility & tiny cyan hub power ring
          float amberRing = smoothstep(0.905, 0.925, r) * (1.0 - smoothstep(0.965, 0.982, r)) * frontFace;
          float hubLed = exp(-pow((r - 0.16) * 28.0, 2.0)) * smoothstep(0.15, 0.32, y);
          totalEmissiveRadiance += vec3(0.95, 0.62, 0.08) * amberRing * 0.38;
          totalEmissiveRadiance += vec3(0.22, 0.78, 0.98) * hubLed * 0.85;
        }`
      );
  };

  // 2. Recessed circular exhaust shaft cavity behind blades (100% radial local XZ, zero UV dependence!)
  const ductBackMat = new THREE.MeshStandardMaterial({
    name: 'ExhaustFanDuctBackMat',
    color: new THREE.Color('#0c2238'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.55,
    metalness: 0.35,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  ductBackMat.userData.preservePropMaterial = true;
  ductBackMat.customProgramCacheKey = () => 'exhaust-fan-duct-3d-v2';
  ductBackMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDuctLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vDuctLocalPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDuctLocalPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float r = length(vDuctLocalPos.xz);
          float ang = atan(vDuctLocalPos.z, vDuctLocalPos.x);
          // Concentric turbine vent louvers + 4 clean structural cross-struts
          float ringSlats = smoothstep(0.25, 0.72, 0.5 + 0.5 * sin(r * 38.0));
          float struts = smoothstep(0.96, 0.992, abs(cos(ang * 2.0)));
          float cavityFade = 1.0 - smoothstep(0.18, 0.88, r);

          vec3 deepDuct = vec3(0.03, 0.06, 0.11);
          vec3 litDuct = vec3(0.08, 0.26, 0.42);
          vec3 col = mix(deepDuct, litDuct, cavityFade * ringSlats);
          col = mix(col, vec3(0.06, 0.08, 0.12), struts * 0.88);
          diffuseColor.rgb = col;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float r = length(vDuctLocalPos.xz);
          float ang = atan(vDuctLocalPos.z, vDuctLocalPos.x);
          float ringSlats = smoothstep(0.32, 0.78, 0.5 + 0.5 * sin(r * 38.0));
          float struts = smoothstep(0.955, 0.992, abs(cos(ang * 2.0)));
          float innerGlow = (1.0 - smoothstep(0.16, 0.84, r)) * (1.0 - struts * 0.9);
          // Soft cyan ventilation shaft glow behind the blades so spinning blades silhouette cleanly
          totalEmissiveRadiance += vec3(0.14, 0.62, 0.88) * innerGlow * (0.35 + 0.65 * ringSlats) * 0.95;
        }`
      );
  };

  // 3. High-contrast machined aluminum turbine blades with painted caution-amber tips (radial local XY!)
  const bladeMat = new THREE.MeshStandardMaterial({
    name: 'ExhaustFanBladeMat',
    color: new THREE.Color('#dbe4f0'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.26,
    metalness: 0.78,
    envMapIntensity: 1.75,
    side: THREE.FrontSide,
  });
  bladeMat.userData.preservePropMaterial = true;
  bladeMat.customProgramCacheKey = () => 'exhaust-fan-blade-3d-v2';
  bladeMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBladeLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBladeLocalPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBladeLocalPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // fan blade local XY radius spans [0.545 .. 1.540]
          float r = length(vBladeLocalPos.xy);
          float grain = 0.5 + 0.5 * sin(r * 46.0);
          float rootDark = 1.0 - smoothstep(0.56, 0.74, r);
          float divider = smoothstep(1.24, 1.27, r) * (1.0 - smoothstep(1.30, 1.33, r));
          float amberTip = smoothstep(1.31, 1.35, r);

          vec3 aluminum = mix(vec3(0.68, 0.75, 0.84), vec3(0.88, 0.92, 0.97), grain * 0.55);
          vec3 col = mix(aluminum, vec3(0.24, 0.29, 0.37), rootDark * 0.65);
          col = mix(col, vec3(0.10, 0.13, 0.18), divider * 0.92);
          col = mix(col, vec3(0.98, 0.72, 0.12), amberTip);
          diffuseColor.rgb = col;
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float r = length(vBladeLocalPos.xy);
          float amberTip = smoothstep(1.31, 1.35, r);
          roughnessFactor = mix(0.24, 0.34, amberTip);
        }`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        {
          float r = length(vBladeLocalPos.xy);
          float amberTip = smoothstep(1.31, 1.35, r);
          metalnessFactor = mix(0.82, 0.22, amberTip);
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float r = length(vBladeLocalPos.xy);
          float amberTip = smoothstep(1.31, 1.35, r);
          // Subtle rim visibility so the spinning blades stay clear high up on the wall
          totalEmissiveRadiance += mix(vec3(0.14, 0.18, 0.24), vec3(0.42, 0.28, 0.04), amberTip);
        }`
      );
  };

  return { housingMat, ductBackMat, bladeMat, textures: [] };
}

