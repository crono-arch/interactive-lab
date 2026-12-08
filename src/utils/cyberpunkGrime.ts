import * as THREE from 'three';

export type GrimeSurfaceRole = 'floor' | 'wall' | 'machinery' | 'glass';

export interface CyberpunkGrimeDecorHandle {
  group: THREE.Group;
  timeUniform: { value: number };
  disposables: Array<THREE.Material | THREE.Texture | THREE.BufferGeometry>;
}

// Shared GLSL procedural noise helpers for world-space triplanar grime (UV-independent, never stretches)
const GLSL_GRIME_NOISE = `
float grimeHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float grimeNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = grimeHash21(i);
  float b = grimeHash21(i + vec2(1.0, 0.0));
  float c = grimeHash21(i + vec2(0.0, 1.0));
  float d = grimeHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float grimeFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * grimeNoise2D(p);
    p = rot * p * 2.07 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}
`;

let sharedFloorDetailTex: THREE.CanvasTexture | null = null;

/**
 * Generates a crisp 1024x1024 seamlessly tileable industrial concrete/steel grime detail map
 * (cracks, grease stains, boot scuffs, drag scratches, oil splatters, rust blotches, and slab seams)
 * sampled in world XZ coordinates so the main lab floor never stretches or looks flat/clean.
 */
function getWorldFloorDetailTexture(): THREE.CanvasTexture {
  if (sharedFloorDetailTex) return sharedFloorDetailTex;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Weathered dark industrial concrete base
  ctx.fillStyle = '#56606e';
  ctx.fillRect(0, 0, size, size);

  let s = 51731;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Helper to draw seamlessly across tile boundaries (3x3 wrap offsets)
  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        fn(ox, oy);
      }
    }
  };

  // 1. Broad mottled concrete soot, damp grime & dried dust patches
  for (let i = 0; i < 85; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 45 + rand() * 145;
    const kind = rand();
    drawWrapped((ox, oy) => {
      const g = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.08, cx + ox, cy + oy, r);
      if (kind < 0.52) {
        // Heavy dark soot / grease grime
        g.addColorStop(0, `rgba(14, 18, 24, ${0.38 + rand() * 0.28})`);
        g.addColorStop(0.55, `rgba(22, 27, 34, ${0.18 + rand() * 0.16})`);
        g.addColorStop(1, 'rgba(14, 18, 24, 0)');
      } else if (kind < 0.78) {
        // Oxidized rust / chemical grime blotch
        g.addColorStop(0, `rgba(92, 46, 22, ${0.30 + rand() * 0.22})`);
        g.addColorStop(0.6, `rgba(58, 32, 18, ${0.14 + rand() * 0.12})`);
        g.addColorStop(1, 'rgba(58, 32, 18, 0)');
      } else {
        // Pale chalky concrete wear / dried mineral ring
        g.addColorStop(0, `rgba(128, 138, 150, ${0.16 + rand() * 0.14})`);
        g.addColorStop(1, 'rgba(128, 138, 150, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // 2. Industrial concrete/metal deck expansion joints (2x2 slabs per tile) with packed grime halos
  const step = size / 2;
  for (let g = 0; g < size; g += step) {
    // Wide dark dirt halo trapped along each joint
    const hGrad = ctx.createLinearGradient(0, g - 28, 0, g + 28);
    hGrad.addColorStop(0, 'rgba(10, 12, 16, 0)');
    hGrad.addColorStop(0.5, 'rgba(10, 12, 16, 0.58)');
    hGrad.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, g - 28, size, 56);

    const vGrad = ctx.createLinearGradient(g - 28, 0, g + 28, 0);
    vGrad.addColorStop(0, 'rgba(10, 12, 16, 0)');
    vGrad.addColorStop(0.5, 'rgba(10, 12, 16, 0.58)');
    vGrad.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(g - 28, 0, 56, size);

    // Sharp recessed groove line
    ctx.fillStyle = 'rgba(5, 7, 10, 0.92)';
    ctx.fillRect(0, g - 3, size, 6);
    ctx.fillRect(g - 3, 0, 6, size);

    // Subtle chipped bright concrete bevel beside groove
    ctx.fillStyle = 'rgba(135, 148, 164, 0.24)';
    ctx.fillRect(0, g + 3, size, 2);
    ctx.fillRect(g + 3, 0, 2, size);
  }

  // 3. Sharp branching concrete cracks
  for (let c = 0; c < 18; c++) {
    let x = rand() * size;
    let y = rand() * size;
    let ang = rand() * Math.PI * 2;
    const segs = 7 + Math.floor(rand() * 10);
    ctx.strokeStyle = `rgba(8, 10, 14, ${0.55 + rand() * 0.35})`;
    ctx.lineWidth = 1.2 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < segs; k++) {
      ang += (rand() - 0.5) * 1.05;
      x += Math.cos(ang) * (12 + rand() * 28);
      y += Math.sin(ang) * (12 + rand() * 28);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 4. Heavy boot scuffs, cart/crate drag scratches & wheel streaks
  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 24 + rand() * 110;
    const isLightScratch = rand() > 0.68;
    ctx.strokeStyle = isLightScratch
      ? `rgba(148, 160, 174, ${0.14 + rand() * 0.16})`
      : `rgba(10, 12, 16, ${0.28 + rand() * 0.32})`;
    ctx.lineWidth = isLightScratch ? 1.2 + rand() * 1.8 : 4 + rand() * 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // 5. Fine concrete pitting, grit & dark oil drip splatters
  for (let i = 0; i < 950; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.9 + rand() * 4.2;
    const dark = rand() > 0.28;
    ctx.fillStyle = dark
      ? `rgba(8, 11, 16, ${0.22 + rand() * 0.45})`
      : `rgba(130, 142, 156, ${0.14 + rand() * 0.18})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedFloorDetailTex = tex;
  return tex;
}

/**
 * Enhances a main-level MeshStandardMaterial / MeshPhysicalMaterial with world-space triplanar
 * cyberpunk grime, rust streaks, damp stains, oil puddles, panel seam dirt, and realistic
 * wet/matte PBR roughness contrast — completely immune to stretched or missing Blender UVs.
 */
export function applyCyberpunkGrimeToMaterial<T extends THREE.Material>(
  sourceMat: T,
  role: GrimeSurfaceRole
): T {
  if (!(sourceMat instanceof THREE.MeshStandardMaterial)) {
    return sourceMat;
  }

  const mat = sourceMat.clone() as T & THREE.MeshStandardMaterial;
  mat.userData.hasCyberpunkGrime = true;
  mat.userData.grimeRole = role;

  if (role === 'floor') {
    // Rich weathered industrial deck base that still reflects cyan/magenta lab lighting
    mat.roughness = Math.max(mat.roughness, 0.76);
    mat.metalness = Math.max(mat.metalness, 0.18);
    mat.envMapIntensity = 1.45;
  } else if (role === 'wall') {
    mat.roughness = Math.max(mat.roughness, 0.78);
    mat.metalness = Math.max(mat.metalness, 0.16);
    mat.envMapIntensity = 1.25;
  } else if (role === 'machinery') {
    mat.roughness = Math.max(mat.roughness, 0.52);
    mat.metalness = Math.max(mat.metalness, 0.42);
    mat.envMapIntensity = 1.45;
  }

  const cacheKey = `cyberpunk-grime-${role}-v2`;
  mat.customProgramCacheKey = () => cacheKey;
  const floorDetailTex = role === 'floor' ? getWorldFloorDetailTexture() : null;

  mat.onBeforeCompile = (shader) => {
    if (floorDetailTex) {
      shader.uniforms.uFloorDetailMap = { value: floorDetailTex };
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGrimeWorldPos;
        varying vec3 vGrimeWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGrimeWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGrimeWorldNormal = normalize(mat3(modelMatrix) * normal);`
      );

    if (role === 'floor') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uFloorDetailMap;
          varying vec3 vGrimeWorldPos;
          varying vec3 vGrimeWorldNormal;
          ${GLSL_GRIME_NOISE}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            vec2 wp = vGrimeWorldPos.xz;

            // Sample high-res 1024px tileable concrete/scuff/crack/grease grime texture in world space (zero UV stretch)
            vec3 detailA = texture2D(uFloorDetailMap, wp * 0.145).rgb;
            vec3 detailB = texture2D(uFloorDetailMap, wp * 0.068 + vec2(0.37, 0.61)).rgb;
            vec3 floorDetail = mix(detailA, detailB, 0.35);

            // Multi-scale non-repeating dirt, heavy foot-traffic soot & oil stains across the whole lab
            float macroGrime = grimeFbm(wp * 0.13 + vec2(3.1, -7.4));
            float midDirt = grimeFbm(wp * 0.48 + vec2(-11.2, 4.8));
            float fineGrit = grimeNoise2D(wp * 3.4);

            // Damp oil puddles (localized dark glossy slicks reflecting neon lights)
            float puddleNoise = grimeFbm(wp * 0.20 + vec2(19.4, 8.2));
            float puddleMask = smoothstep(0.49, 0.67, puddleNoise);

            // Wall-perimeter & corner grime buildup along main hall edges & doorway threshold
            float edgeDirt =
              smoothstep(-6.2, -10.4, wp.x) +
              smoothstep(31.5, 37.8, wp.x) +
              smoothstep(-8.2, -12.6, wp.y) +
              smoothstep(8.2, 12.6, wp.y) * step(wp.y, 13.5);
            edgeDirt = clamp(edgeDirt * 0.92, 0.0, 1.0);

            // Base weathered concrete modulated strongly by crisp world-space grime detail
            vec3 normBase = mix(vec3(0.30, 0.34, 0.40), diffuseColor.rgb * 0.62, 0.45);
            vec3 baseTone = normBase * (floorDetail * 1.65) * (0.76 + 0.34 * fineGrit);

            vec3 sootCol = vec3(0.022, 0.028, 0.038);
            vec3 rustStain = vec3(0.20, 0.095, 0.042);
            vec3 oilSheen = vec3(0.018, 0.042, 0.062);

            float dirtFactor = clamp(
              smoothstep(0.26, 0.72, macroGrime) * 0.68 +
              smoothstep(0.35, 0.80, midDirt) * 0.34 +
              edgeDirt * 0.58,
              0.0,
              0.92
            );
            float rustPatch = smoothstep(0.52, 0.76, grimeFbm(wp * 0.32 + vec2(-5.7, 22.1))) * 0.62;

            vec3 col = mix(baseTone, sootCol, dirtFactor);
            col = mix(col, rustStain, rustPatch * (0.45 + edgeDirt * 0.55));
            col = mix(col, oilSheen, puddleMask * 0.65);

            // Subtle iridescent cyan/magenta oil-film sheen inside wet slicks
            float iridWave = sin(wp.x * 2.4 + wp.y * 1.9 + puddleNoise * 10.0);
            vec3 iridTint = mix(vec3(0.07, 0.28, 0.38), vec3(0.30, 0.08, 0.28), 0.5 + 0.5 * iridWave);
            col += iridTint * puddleMask * 0.18;

            diffuseColor.rgb = col;
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          {
            vec2 rwp = vGrimeWorldPos.xz;
            float rDetail = texture2D(uFloorDetailMap, rwp * 0.145).r;
            float rPuddle = smoothstep(0.48, 0.66, grimeFbm(rwp * 0.20 + vec2(19.4, 8.2)));
            float rDust = grimeFbm(rwp * 0.55 + vec2(-8.3, 14.1));
            // Sharp contrast between dry dusty/grimy concrete (0.85-0.94) and glossy wet puddles (0.07)
            roughnessFactor = mix(clamp(0.64 + rDust * 0.26 + (0.5 - rDetail) * 0.22, 0.45, 0.96), 0.07, rPuddle);
          }`
        );
    } else if (role === 'wall') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vGrimeWorldPos;
          varying vec3 vGrimeWorldNormal;
          ${GLSL_GRIME_NOISE}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            // Triplanar projection coordinates along dominant wall face
            vec3 an = abs(vGrimeWorldNormal);
            vec2 wallUV = an.x > an.z ? vGrimeWorldPos.zy : vGrimeWorldPos.xy;
            if (an.y > 0.72) wallUV = vGrimeWorldPos.xz;
            float hY = vGrimeWorldPos.y;

            // Architectural metal/concrete bulkhead panel seams (3.2m x 2.8m)
            vec2 panelF = abs(fract(vec2(wallUV.x * 0.31, hY * 0.35)) - 0.5);
            float panelSeam = 1.0 - smoothstep(0.478, 0.498, max(panelF.x, panelF.y));

            // Baseboard splash-grime & boot scuff band (Y: 0 .. 1.9m)
            float floorBandNoise = grimeFbm(vec2(wallUV.x * 0.45, hY * 0.9));
            float lowerGrime = smoothstep(2.15, -0.1, hY + (floorBandNoise - 0.5) * 1.15);

            // Ceiling water leaks & vertical rust-oil drip streaks descending from top
            float streakCol = grimeFbm(vec2(wallUV.x * 1.65, hY * 0.16 + 4.2));
            float fineDrip = grimeNoise2D(vec2(wallUV.x * 5.2, hY * 0.22));
            float topLeakMask = smoothstep(2.8, 8.9, hY + (streakCol - 0.45) * 4.2);
            float dripStreaks = smoothstep(0.46, 0.74, streakCol * 0.72 + fineDrip * 0.35) * topLeakMask;

            // Broad patchy damp soot & concrete weathering
            float wallNoise = grimeFbm(wallUV * 0.32 + vec2(9.2, -3.5));
            float microGrain = grimeNoise2D(wallUV * 4.5);

            vec3 cleanCol = diffuseColor.rgb;
            // Ensure very dark materials still show readable industrial texture contrast
            vec3 weatheredBase = mix(cleanCol * 0.72, cleanCol * 1.18 + vec3(0.02, 0.028, 0.04), microGrain * 0.5 + wallNoise * 0.5);
            vec3 sootDark = vec3(0.018, 0.022, 0.032);
            vec3 rustColor = vec3(0.19, 0.088, 0.042);
            vec3 dampMossTint = vec3(0.035, 0.068, 0.062);

            vec3 col = weatheredBase;
            col = mix(col, sootDark, clamp(lowerGrime * 0.72 + smoothstep(0.45, 0.85, wallNoise) * 0.38, 0.0, 0.82));
            col = mix(col, dampMossTint, lowerGrime * smoothstep(0.42, 0.75, floorBandNoise) * 0.45);
            col = mix(col, rustColor, dripStreaks * 0.68);
            col = mix(col, sootDark, dripStreaks * 0.32);

            // Grime packed into panel seams
            col *= mix(0.32, 1.0, panelSeam);

            diffuseColor.rgb = col;
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          {
            vec3 ran = abs(vGrimeWorldNormal);
            vec2 ruv = ran.x > ran.z ? vGrimeWorldPos.zy : vGrimeWorldPos.xy;
            if (ran.y > 0.72) ruv = vGrimeWorldPos.xz;
            float rStreak = grimeFbm(vec2(ruv.x * 1.65, vGrimeWorldPos.y * 0.16 + 4.2));
            float rDamp = smoothstep(0.55, 0.76, rStreak) * smoothstep(2.5, 8.8, vGrimeWorldPos.y);
            float rBase = grimeFbm(ruv * 0.45);
            roughnessFactor = mix(0.62 + rBase * 0.30, 0.24, rDamp);
          }`
        );
    } else if (role === 'machinery') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vGrimeWorldPos;
          varying vec3 vGrimeWorldNormal;
          ${GLSL_GRIME_NOISE}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            vec3 an = abs(vGrimeWorldNormal);
            vec2 muv = an.y > 0.65 ? vGrimeWorldPos.xz : (an.x > an.z ? vGrimeWorldPos.zy : vGrimeWorldPos.xy);
            float grease = grimeFbm(muv * 0.95 + vec2(4.7, -9.1));
            float scratches = grimeNoise2D(vec2(muv.x * 12.0, muv.y * 2.2));
            float scratchLine = smoothstep(0.86, 0.96, scratches) * smoothstep(0.35, 0.75, grease);
            float lowGrease = smoothstep(1.35, 0.0, vGrimeWorldPos.y);

            vec3 col = diffuseColor.rgb;
            vec3 grimeTint = vec3(0.025, 0.032, 0.044);
            vec3 rustEdge = vec3(0.22, 0.10, 0.045);
            vec3 bareSteel = vec3(0.42, 0.48, 0.56);

            col = mix(col, grimeTint, clamp(smoothstep(0.46, 0.84, grease) * 0.46 + lowGrease * 0.45, 0.0, 0.72));
            col = mix(col, rustEdge, lowGrease * smoothstep(0.5, 0.8, grease) * 0.42);
            col = mix(col, bareSteel, scratchLine * 0.35);
            diffuseColor.rgb = col;
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          {
            vec3 ran = abs(vGrimeWorldNormal);
            vec2 ruv = ran.y > 0.65 ? vGrimeWorldPos.xz : (ran.x > ran.z ? vGrimeWorldPos.zy : vGrimeWorldPos.xy);
            float rGrease = grimeFbm(ruv * 0.95 + vec2(4.7, -9.1));
            roughnessFactor = clamp(0.32 + rGrease * 0.48, 0.22, 0.88);
          }`
        );
    } else if (role === 'glass') {
      // Subtle edge condensation/grime smudges around window borders while keeping center clear
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vGrimeWorldPos;
          ${GLSL_GRIME_NOISE}`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            float edgeY = smoothstep(2.2, 0.1, vGrimeWorldPos.y) + smoothstep(7.2, 9.3, vGrimeWorldPos.y);
            float streak = grimeFbm(vec2(vGrimeWorldPos.x * 1.4, vGrimeWorldPos.y * 0.35));
            float smudge = clamp(edgeY * 0.65 + smoothstep(0.62, 0.86, streak) * 0.22, 0.0, 0.65);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.36, 0.40), smudge * 0.45);
            diffuseColor.a = clamp(diffuseColor.a + smudge * 0.14, 0.08, 0.52);
          }`
        );
    }
  };

  mat.needsUpdate = true;
  return mat;
}

// =========================================================================
// Procedural Grime Decal Texture Generators
// =========================================================================

function createOilPuddleTextures(seed: number, accentHex?: string): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  rCtx.fillStyle = '#E8E8E8';
  rCtx.fillRect(0, 0, size, size);

  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Multi-lobe organic dark oil/grime puddle silhouette
  const lobes = 9;
  for (let i = 0; i < lobes; i++) {
    const angle = (i / lobes) * Math.PI * 2 + rand() * 0.6;
    const dist = i === 0 ? 0 : 28 + rand() * 96;
    const cx = size * 0.5 + Math.cos(angle) * dist;
    const cy = size * 0.5 + Math.sin(angle) * dist;
    const rad = i === 0 ? 155 : 58 + rand() * 88;

    const g = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    g.addColorStop(0, 'rgba(6, 9, 14, 0.88)');
    g.addColorStop(0.52, 'rgba(12, 18, 26, 0.68)');
    g.addColorStop(0.82, 'rgba(26, 22, 18, 0.28)');
    g.addColorStop(1, 'rgba(12, 16, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Glossy low-roughness interior
    const rg = rCtx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad * 0.85);
    rg.addColorStop(0, 'rgba(18, 18, 18, 0.95)');
    rg.addColorStop(0.65, 'rgba(42, 42, 42, 0.75)');
    rg.addColorStop(1, 'rgba(220, 220, 220, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rad * 0.85, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Iridescent oil-film rainbow swirl arcs
  const iridColors = accentHex
    ? [accentHex, 'rgba(56, 189, 248, 0.24)', 'rgba(232, 121, 249, 0.28)']
    : ['rgba(34, 211, 238, 0.22)', 'rgba(192, 132, 252, 0.22)', 'rgba(250, 204, 21, 0.16)'];
  for (let i = 0; i < 6; i++) {
    const cx = size * (0.34 + rand() * 0.32);
    const cy = size * (0.34 + rand() * 0.32);
    const rad = 36 + rand() * 64;
    const ig = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    ig.addColorStop(0, iridColors[i % iridColors.length]);
    ig.addColorStop(0.6, iridColors[(i + 1) % iridColors.length]);
    ig.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Splatter droplets around outer edge
  for (let i = 0; i < 45; i++) {
    const a = rand() * Math.PI * 2;
    const d = 120 + rand() * 115;
    const x = size * 0.5 + Math.cos(a) * d;
    const y = size * 0.5 + Math.sin(a) * d;
    const r = 2 + rand() * 7;
    ctx.fillStyle = `rgba(10, 12, 16, ${0.28 + rand() * 0.42})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

/**
 * Generates an organic multi-lobed spilled lava-lamp liquid mask + meniscus edge texture
 * so the puddle beneath "broken lava lamp" looks like a real glossy pool of spilled fluid.
 */
function createBrokenLavaSpillTextures(): {
  alphaMap: THREE.CanvasTexture;
  meniscusMap: THREE.CanvasTexture;
} {
  const size = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const mCanvas = document.createElement('canvas');
  mCanvas.width = size;
  mCanvas.height = size;
  const mCtx = mCanvas.getContext('2d')!;

  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, size, size);

  // Sculpted flowing spill lobes: thicker pool under the broken glass mouth (left-center)
  // tapering along the fallen cylinder body (right) and spilling forward toward the room (+Z)
  const lobes: Array<{ cx: number; cy: number; rx: number; ry: number; rot: number; strength: number }> = [
    // Primary burst pouring out of snapped glass mouth (X ~ 21.5, Z ~ -8.4)
    { cx: 196, cy: 256, rx: 148, ry: 122, rot: -0.18, strength: 1.0 },
    // Pool directly beneath the fallen glass belly
    { cx: 310, cy: 248, rx: 142, ry: 96, rot: 0.08, strength: 0.96 },
    // Forward ooze tongue toward center lab walkway (+Z)
    { cx: 228, cy: 356, rx: 94, ry: 74, rot: 0.34, strength: 0.92 },
    { cx: 306, cy: 334, rx: 72, ry: 54, rot: -0.25, strength: 0.88 },
    // Back spill lobe under the lamp toward wall (-Z)
    { cx: 248, cy: 168, rx: 88, ry: 62, rot: -0.14, strength: 0.9 },
    // Tendril flowing toward detached lava lamp base (-X)
    { cx: 108, cy: 234, rx: 66, ry: 48, rot: 0.24, strength: 0.85 },
    { cx: 132, cy: 312, rx: 52, ry: 38, rot: -0.4, strength: 0.82 },
    // Secondary trailing dribble toward metal end-cap (+X)
    { cx: 408, cy: 266, rx: 58, ry: 44, rot: 0.16, strength: 0.8 },
  ];

  for (const l of lobes) {
    aCtx.save();
    aCtx.translate(l.cx, l.cy);
    aCtx.rotate(l.rot);
    aCtx.scale(1, l.ry / l.rx);
    const g = aCtx.createRadialGradient(0, 0, l.rx * 0.42, 0, 0, l.rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${l.strength})`);
    g.addColorStop(0.76, `rgba(255, 255, 255, ${l.strength * 0.96})`);
    g.addColorStop(0.92, `rgba(210, 210, 210, ${l.strength * 0.55})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(0, 0, l.rx, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();
  }

  // Scattered detached liquid splash droplets around the spill perimeter
  let s = 31337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 34; i++) {
    const ang = rand() * Math.PI * 2;
    const distX = 128 + rand() * 102;
    const distY = 98 + rand() * 96;
    const dx = size * 0.5 + Math.cos(ang) * distX;
    const dy = size * 0.5 + Math.sin(ang) * distY;
    const dr = 5 + rand() * 16;
    if (dx < dr + 6 || dx > size - dr - 6 || dy < dr + 6 || dy > size - dr - 6) continue;
    const dg = aCtx.createRadialGradient(dx, dy, dr * 0.3, dx, dy, dr);
    dg.addColorStop(0, 'rgba(255,255,255,0.95)');
    dg.addColorStop(0.78, 'rgba(235,235,235,0.85)');
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = dg;
    aCtx.beginPath();
    aCtx.arc(dx, dy, dr, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Compute crisp liquid meniscus rim highlight map from alpha edge slope
  const aImg = aCtx.getImageData(0, 0, size, size);
  const mImg = mCtx.createImageData(size, size);
  for (let i = 0; i < aImg.data.length; i += 4) {
    const a = aImg.data[i] / 255;
    // Crisp surface-tension bright ring right near the wet liquid border (a in 0.25..0.85)
    const rim = Math.max(0, 1 - Math.abs(a - 0.58) / 0.34);
    const val = Math.round(Math.pow(rim, 1.5) * 255);
    mImg.data[i] = val;
    mImg.data[i + 1] = val;
    mImg.data[i + 2] = val;
    mImg.data[i + 3] = 255;
  }
  mCtx.putImageData(mImg, 0, 0);

  const alphaMap = new THREE.CanvasTexture(aCanvas);
  alphaMap.anisotropy = 4;
  alphaMap.needsUpdate = true;

  const meniscusMap = new THREE.CanvasTexture(mCanvas);
  meniscusMap.anisotropy = 4;
  meniscusMap.needsUpdate = true;

  return { alphaMap, meniscusMap };
}

function createWallDripGrimeTexture(seed: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  let s = seed * 7919 + 104729;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Top vent/seam soot smudge
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.42);
  topGrad.addColorStop(0, 'rgba(8, 10, 14, 0.72)');
  topGrad.addColorStop(0.45, 'rgba(34, 20, 12, 0.35)');
  topGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(28, 0, w - 56, h * 0.42);

  // Vertical rust & oil leak streaks dripping downward
  for (let i = 0; i < 42; i++) {
    const x = 36 + rand() * (w - 72);
    const len = 90 + rand() * (h - 110);
    const width = 3 + rand() * 14;
    const isRust = rand() > 0.48;
    const grad = ctx.createLinearGradient(x, 0, x, len);
    if (isRust) {
      grad.addColorStop(0, `rgba(74, 32, 14, ${0.42 + rand() * 0.32})`);
      grad.addColorStop(0.55, `rgba(54, 26, 12, ${0.22 + rand() * 0.22})`);
      grad.addColorStop(1, 'rgba(34, 18, 10, 0)');
    } else {
      grad.addColorStop(0, `rgba(6, 9, 13, ${0.48 + rand() * 0.34})`);
      grad.addColorStop(0.6, `rgba(12, 16, 20, ${0.22 + rand() * 0.2})`);
      grad.addColorStop(1, 'rgba(6, 9, 13, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x - width * 0.5, 0, width, len, width * 0.5);
    ctx.fill();
  }

  // Damp mildew/soot blotches
  for (let i = 0; i < 16; i++) {
    const cx = 64 + rand() * (w - 128);
    const cy = 24 + rand() * (h * 0.65);
    const r = 24 + rand() * 58;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, `rgba(10, 14, 16, ${0.22 + rand() * 0.24})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createWornHazardTapeTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Grimy faded industrial yellow-amber + black diagonal stripes
  ctx.save();
  ctx.fillStyle = 'rgba(202, 138, 4, 0.72)';
  ctx.fillRect(0, 16, w, h - 32);

  ctx.fillStyle = 'rgba(10, 12, 16, 0.86)';
  for (let x = -h; x < w + h; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 24, 16);
    ctx.lineTo(x + 24 - (h - 32) * 0.65, h - 16);
    ctx.lineTo(x - (h - 32) * 0.65, h - 16);
    ctx.closePath();
    ctx.fill();
  }

  // Heavy scuffing, tire/boot scratches, and chipped-off patches
  ctx.globalCompositeOperation = 'destination-out';
  let s = 41923;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 160; i++) {
    const cx = rand() * w;
    const cy = 12 + rand() * (h - 24);
    const rw = 4 + rand() * 26;
    const rh = 3 + rand() * 14;
    ctx.fillStyle = `rgba(0,0,0,${0.32 + rand() * 0.62})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw * 0.5, rh * 0.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark grime overlay baked into remaining paint
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 35; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const r = 18 + rand() * 44;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, 'rgba(8, 10, 14, 0.62)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createRustyFloorGrateTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Outer floor dirt halo around drain
  const halo = ctx.createRadialGradient(256, 256, 150, 256, 256, 254);
  halo.addColorStop(0, 'rgba(10, 12, 16, 0.85)');
  halo.addColorStop(0.75, 'rgba(24, 16, 12, 0.42)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Recessed dark pit
  ctx.fillStyle = '#05070a';
  ctx.fillRect(46, 46, size - 92, size - 92);

  // Rusted iron frame & grating bars
  ctx.strokeStyle = '#3b291e';
  ctx.lineWidth = 18;
  ctx.strokeRect(52, 52, size - 104, size - 104);

  ctx.fillStyle = '#293038';
  for (let x = 74; x <= size - 86; x += 28) {
    ctx.fillRect(x, 60, 10, size - 120);
  }
  for (let y = 112; y <= size - 112; y += 96) {
    ctx.fillRect(60, y, size - 120, 12);
  }

  // Rust oxidation & oil grime on bars
  let s = 88211;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 40; i++) {
    const x = 48 + rand() * (size - 96);
    const y = 48 + rand() * (size - 96);
    const r = 12 + rand() * 34;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, rand() > 0.45 ? 'rgba(112, 46, 18, 0.46)' : 'rgba(6, 9, 12, 0.55)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCyberStencilTexture(
  headline: string,
  subline: string,
  accentColor: string,
  seed: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  let s = seed * 3571 + 19937;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Faint spray-paint overspray mist
  const mist = ctx.createRadialGradient(w * 0.5, h * 0.48, 24, w * 0.5, h * 0.48, 220);
  mist.addColorStop(0, 'rgba(10, 14, 20, 0.45)');
  mist.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, w, h);

  // Stencil frame & corner ticks
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.62;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 28, w - 48, h - 56);

  // Bold industrial stencil headline
  ctx.fillStyle = accentColor;
  ctx.font = '900 48px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(headline, w * 0.5, h * 0.40);

  // Sub-stencil warning code
  ctx.fillStyle = '#cbd5e1';
  ctx.globalAlpha = 0.56;
  ctx.font = '700 22px "Courier New", monospace';
  ctx.fillText(subline, w * 0.5, h * 0.68);

  // Paint drip trails from stencil letters
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.36;
  for (let i = 0; i < 14; i++) {
    const dx = 64 + rand() * (w - 128);
    const dy = 86 + rand() * 58;
    const dl = 18 + rand() * 68;
    ctx.fillRect(dx, dy, 2 + rand() * 3.5, dl);
  }

  // Distress / chipping pass so stencil feels aged into the concrete
  ctx.globalCompositeOperation = 'destination-out';
  ctx.globalAlpha = 1;
  for (let i = 0; i < 140; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 2 + rand() * 14;
    ctx.fillStyle = `rgba(0,0,0,${0.25 + rand() * 0.58})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the non-colliding cyberpunk grime decor layer for the main laboratory (`laboratoy3.glb`):
 * - Iridescent oil slicks & wet floor stains (broken lava lamp spill, rail drips, airlock boot grime)
 * - Rusted floor drainage grates & peeling industrial hazard tape
 * - Wall rust/soot leak streaks beneath fans & vents + weathered cyberpunk industrial stencils
 * - Subtle slow-drifting GPU dust/grime motes catching the neon lab lighting
 */
export function createMainLabGrimeDecor(): CyberpunkGrimeDecorHandle {
  const group = new THREE.Group();
  group.name = 'main-lab-cyberpunk-grime-decor';
  group.userData.isGrimeDecor = true;
  group.userData.isHighlightHelper = true;

  const disposables: Array<THREE.Material | THREE.Texture | THREE.BufferGeometry> = [];
  const timeUniform = { value: 0 };
  const noopRaycast = () => {};

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(planeGeo);

  // 1. Oil slicks & wet floor puddles (flush at Y = 0.024, clearcoat + iridescence)
  const oilTexA = createOilPuddleTextures(11);
  const oilTexB = createOilPuddleTextures(29);
  disposables.push(
    oilTexA.map,
    oilTexA.roughnessMap,
    oilTexB.map,
    oilTexB.roughnessMap
  );

  const makePuddleMat = (texPair: { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }, emissiveHex = 0x000000, emissiveIntensity = 0) => {
    const mat = new THREE.MeshPhysicalMaterial({
      map: texPair.map,
      roughnessMap: texPair.roughnessMap,
      roughness: 0.16,
      metalness: 0.14,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      iridescence: 0.85,
      iridescenceIOR: 1.38,
      iridescenceThicknessRange: [180, 480],
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity,
      envMapIntensity: 1.65,
    });
    disposables.push(mat);
    return mat;
  };

  const oilMatA = makePuddleMat(oilTexA);
  const oilMatB = makePuddleMat(oilTexB);

  const floorPuddles: Array<{
    x: number;
    z: number;
    sx: number;
    sz: number;
    rot: number;
    mat: THREE.Material;
  }> = [
    // Hydraulic coolant drips under containment tube rail
    { x: 34.0, z: 3.4, sx: 6.4, sz: 5.2, rot: -0.4, mat: oilMatA },
    { x: 34.4, z: -6.0, sx: 5.8, sz: 4.8, rot: 1.1, mat: oilMatB },
    // Scuffed oil & boot grime near the diagnostics desk
    { x: 19.6, z: -0.5, sx: 5.2, sz: 6.4, rot: 0.15, mat: oilMatB },
    // Damp grime track in front of control pedestal & window
    { x: 10.6, z: -6.4, sx: 5.6, sz: 4.4, rot: -0.25, mat: oilMatA },
    // Airlock doorway wet boot-print stains (main hall + corridor)
    { x: 1.3, z: 9.8, sx: 5.4, sz: 4.6, rot: 0.5, mat: oilMatA },
    { x: 1.1, z: 19.2, sx: 6.2, sz: 7.4, rot: -0.18, mat: oilMatB },
    { x: 0.4, z: 34.5, sx: 7.2, sz: 6.6, rot: 0.9, mat: oilMatA },
    // Grime under shard display cases & whiteboard corner
    { x: -3.2, z: -5.2, sx: 5.8, sz: 6.4, rot: 0.72, mat: oilMatB },
    { x: 8.5, z: 4.8, sx: 7.4, sz: 6.4, rot: -0.62, mat: oilMatA },
    // Heavy central walkway grime, soot smears & coolant drips across the main floor
    { x: 14.2, z: -1.6, sx: 7.8, sz: 6.2, rot: 0.42, mat: oilMatB },
    { x: 5.4, z: -2.4, sx: 6.8, sz: 5.8, rot: -0.85, mat: oilMatA },
    { x: 16.5, z: 6.2, sx: 7.2, sz: 5.4, rot: 1.25, mat: oilMatB },
    { x: 28.4, z: 4.5, sx: 6.6, sz: 5.8, rot: -0.35, mat: oilMatA },
    { x: -1.8, z: 5.6, sx: 5.6, sz: 5.2, rot: 0.22, mat: oilMatB },
    { x: 25.8, z: -3.5, sx: 6.4, sz: 5.6, rot: 0.95, mat: oilMatA },
  ];

  floorPuddles.forEach((p, idx) => {
    const mesh = new THREE.Mesh(planeGeo, p.mat);
    mesh.name = `grime-puddle-${idx}`;
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = p.rot;
    mesh.position.set(p.x, 0.024 + (idx % 3) * 0.002, p.z);
    mesh.scale.set(p.sx, p.sz, 1);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.raycast = noopRaycast;
    group.add(mesh);
  });

  // 1B. Vibrant Spilled Liquid Puddle directly beneath "broken lava lamp"
  //     (glass spans X: 21.49..27.87, Z: -10.08..-6.67; open shattered mouth at X ~ 21.5, Z ~ -8.38)
  const lavaSpillTex = createBrokenLavaSpillTextures();
  disposables.push(lavaSpillTex.alphaMap, lavaSpillTex.meniscusMap);

  const brokenLavaPuddleMat = new THREE.MeshPhysicalMaterial({
    name: 'BrokenLavaLampLiquidPuddleMat',
    color: new THREE.Color('#2c0c4e'),
    alphaMap: lavaSpillTex.alphaMap,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 1.0,
    roughness: 0.05,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.72,
    iridescenceIOR: 1.36,
    iridescenceThicknessRange: [180, 480],
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    envMapIntensity: 2.0,
  });
  brokenLavaPuddleMat.customProgramCacheKey = () => 'broken-lava-lamp-puddle-v1';
  brokenLavaPuddleMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uMeniscusMap = { value: lavaSpillTex.meniscusMap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vPuddleUv;
        varying vec3 vPuddleWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPuddleUv = uv;
        vPuddleWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform sampler2D uMeniscusMap;
        varying vec2 vPuddleUv;
        varying vec3 vPuddleWorldPos;
        ${GLSL_GRIME_NOISE}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 wp = vPuddleWorldPos.xz;
          float t = uTime * 0.42;
          vec2 flowUv = wp * 0.52 + vec2(sin(wp.y * 0.9 + t) * 0.16, cos(wp.x * 0.8 - t * 0.85) * 0.16);
          float swirlA = grimeFbm(flowUv + vec2(t * 0.28, -t * 0.18));
          float swirlB = grimeFbm(flowUv * 1.75 - vec2(t * 0.22, t * 0.26) + vec2(4.2, -2.7));
          float waxRibbon = smoothstep(0.46, 0.72, swirlA * 0.62 + swirlB * 0.52);
          float hotCore = smoothstep(0.66, 0.84, swirlA * 0.55 + swirlB * 0.60);
          float meniscus = texture2D(uMeniscusMap, vPuddleUv).r;

          vec3 sapphireCarrier = mix(vec3(0.05, 0.24, 0.56), vec3(0.24, 0.08, 0.46), swirlB);
          vec3 magentaWax = mix(vec3(0.92, 0.14, 0.62), vec3(1.0, 0.44, 0.16), hotCore);
          vec3 col = mix(sapphireCarrier, magentaWax, waxRibbon);
          col = mix(col, vec3(0.55, 0.92, 1.0), meniscus * 0.42);
          diffuseColor.rgb = col;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec2 wp = vPuddleWorldPos.xz;
          float t = uTime * 0.42;
          vec2 flowUv = wp * 0.52 + vec2(sin(wp.y * 0.9 + t) * 0.16, cos(wp.x * 0.8 - t * 0.85) * 0.16);
          float swirlA = grimeFbm(flowUv + vec2(t * 0.28, -t * 0.18));
          float swirlB = grimeFbm(flowUv * 1.75 - vec2(t * 0.22, t * 0.26) + vec2(4.2, -2.7));
          float waxRibbon = smoothstep(0.45, 0.72, swirlA * 0.62 + swirlB * 0.52);
          float hotCore = smoothstep(0.65, 0.84, swirlA * 0.55 + swirlB * 0.60);
          float meniscus = texture2D(uMeniscusMap, vPuddleUv).r;
          float pulse = 0.88 + 0.12 * sin(uTime * 1.9 + swirlA * 5.0);

          vec3 carrierGlow = mix(vec3(0.06, 0.42, 0.78), vec3(0.38, 0.12, 0.68), swirlB) * 0.72;
          vec3 waxGlow = mix(vec3(0.96, 0.16, 0.64), vec3(1.0, 0.56, 0.18), hotCore) * (1.35 * waxRibbon + 0.85 * hotCore);
          vec3 rimSheen = vec3(0.38, 0.86, 1.0) * meniscus * 0.65;
          totalEmissiveRadiance += (carrierGlow + waxGlow + rimSheen) * pulse;
        }`
      );
  };
  disposables.push(brokenLavaPuddleMat);

  const lavaPuddleMesh = new THREE.Mesh(planeGeo, brokenLavaPuddleMat);
  lavaPuddleMesh.name = 'broken-lava-lamp-liquid-puddle';
  lavaPuddleMesh.rotation.x = -Math.PI / 2;
  lavaPuddleMesh.position.set(23.5, 0.036, -8.15);
  lavaPuddleMesh.scale.set(9.4, 6.8, 1);
  lavaPuddleMesh.receiveShadow = true;
  lavaPuddleMesh.castShadow = false;
  lavaPuddleMesh.renderOrder = 2;
  lavaPuddleMesh.raycast = noopRaycast;
  group.add(lavaPuddleMesh);

  // 3D flattened glossy molten wax blobs sitting inside the liquid puddle
  const waxBlobGeo = new THREE.SphereGeometry(1, 18, 12);
  disposables.push(waxBlobGeo);
  const waxBlobMatMagenta = new THREE.MeshPhysicalMaterial({
    name: 'SpilledLavaWaxMagentaMat',
    color: new THREE.Color('#ec4899'),
    emissive: new THREE.Color('#db2777'),
    emissiveIntensity: 1.15,
    roughness: 0.12,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.8,
  });
  const waxBlobMatAmber = new THREE.MeshPhysicalMaterial({
    name: 'SpilledLavaWaxAmberMat',
    color: new THREE.Color('#fb923c'),
    emissive: new THREE.Color('#f97316'),
    emissiveIntensity: 1.2,
    roughness: 0.12,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.8,
  });
  disposables.push(waxBlobMatMagenta, waxBlobMatAmber);

  const waxBlobs: Array<{ x: number; z: number; rx: number; ry: number; rz: number; rot: number; amber: boolean }> = [
    { x: 21.55, z: -7.55, rx: 0.56, ry: 0.075, rz: 0.42, rot: 0.4, amber: false },
    { x: 22.35, z: -6.72, rx: 0.46, ry: 0.065, rz: 0.36, rot: -0.55, amber: true },
    { x: 20.82, z: -8.35, rx: 0.38, ry: 0.06, rz: 0.32, rot: 0.8, amber: true },
    { x: 23.85, z: -6.58, rx: 0.52, ry: 0.07, rz: 0.34, rot: 0.15, amber: false },
    { x: 25.45, z: -6.92, rx: 0.36, ry: 0.055, rz: 0.28, rot: -0.9, amber: true },
    { x: 21.95, z: -9.55, rx: 0.44, ry: 0.06, rz: 0.31, rot: 1.1, amber: false },
    { x: 23.15, z: -7.08, rx: 0.28, ry: 0.05, rz: 0.24, rot: 0.25, amber: true },
    { x: 20.15, z: -7.62, rx: 0.26, ry: 0.048, rz: 0.22, rot: -0.35, amber: false },
    { x: 24.75, z: -9.85, rx: 0.34, ry: 0.055, rz: 0.27, rot: 0.65, amber: true },
  ];
  waxBlobs.forEach((b, idx) => {
    const blob = new THREE.Mesh(waxBlobGeo, b.amber ? waxBlobMatAmber : waxBlobMatMagenta);
    blob.name = `broken-lava-wax-blob-${idx}`;
    blob.position.set(b.x, 0.032 + b.ry * 0.45, b.z);
    blob.scale.set(b.rx, b.ry, b.rz);
    blob.rotation.y = b.rot;
    blob.castShadow = false;
    blob.receiveShadow = true;
    blob.raycast = noopRaycast;
    group.add(blob);
  });

  // Scattered translucent shattered glass shards around the broken lamp's snapped neck
  const shardGeo = new THREE.ConeGeometry(0.16, 0.38, 3);
  shardGeo.rotateX(Math.PI * 0.5);
  shardGeo.scale(1, 0.18, 1);
  disposables.push(shardGeo);
  const shardMat = new THREE.MeshPhysicalMaterial({
    name: 'BrokenLavaGlassShardMat',
    color: new THREE.Color('#bae6fd'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 0.32,
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 2.0,
  });
  disposables.push(shardMat);

  const glassShards: Array<{ x: number; z: number; s: number; rotY: number }> = [
    { x: 21.12, z: -7.25, s: 1.15, rotY: 0.5 },
    { x: 21.65, z: -6.85, s: 0.92, rotY: 1.9 },
    { x: 20.68, z: -8.72, s: 1.05, rotY: -0.8 },
    { x: 22.15, z: -7.42, s: 0.78, rotY: 2.6 },
    { x: 21.25, z: -9.38, s: 0.95, rotY: -2.1 },
    { x: 22.65, z: -6.42, s: 0.85, rotY: 0.9 },
    { x: 20.42, z: -7.85, s: 0.72, rotY: 1.3 },
    { x: 23.35, z: -6.82, s: 0.88, rotY: -1.4 },
    { x: 21.48, z: -8.02, s: 1.1, rotY: 2.1 },
    { x: 22.85, z: -9.62, s: 0.82, rotY: -0.4 },
  ];
  glassShards.forEach((sh, idx) => {
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.name = `broken-lava-glass-shard-${idx}`;
    shard.position.set(sh.x, 0.055, sh.z);
    shard.scale.setScalar(sh.s);
    shard.rotation.set(0.08 * (idx % 3), sh.rotY, 0.06 * ((idx + 1) % 3));
    shard.castShadow = false;
    shard.receiveShadow = false;
    shard.raycast = noopRaycast;
    group.add(shard);
  });

  // Warm magenta-coral bounce light rising from the spilled liquid puddle onto the floor & broken glass
  const puddleGlowLight = new THREE.PointLight(0xf43f5e, 2.6, 11, 2);
  puddleGlowLight.name = 'broken-lava-puddle-glow-light';
  puddleGlowLight.position.set(22.8, 0.65, -8.0);
  group.add(puddleGlowLight);

  // 2. Rusted Floor Drainage Grates (flush at Y = 0.020)
  const grateTex = createRustyFloorGrateTexture();
  disposables.push(grateTex);
  const grateMat = new THREE.MeshStandardMaterial({
    map: grateTex,
    roughness: 0.74,
    metalness: 0.62,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  disposables.push(grateMat);

  const grates: Array<{ x: number; z: number; size: number; rot: number }> = [
    { x: 20.6, z: -6.4, size: 2.5, rot: 0 },
    { x: 31.2, z: -2.6, size: 2.6, rot: Math.PI * 0.5 },
    { x: 1.2, z: 24.5, size: 2.8, rot: 0 },
    { x: -2.2, z: 1.8, size: 2.2, rot: 0 },
  ];

  grates.forEach((g, idx) => {
    const mesh = new THREE.Mesh(planeGeo, grateMat);
    mesh.name = `grime-grate-${idx}`;
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = g.rot;
    mesh.position.set(g.x, 0.020, g.z);
    mesh.scale.set(g.size, g.size, 1);
    mesh.receiveShadow = true;
    mesh.raycast = noopRaycast;
    group.add(mesh);
  });

  // 3. Chipped & Peeling Cyberpunk Hazard Floor Stripes
  const hazardTex = createWornHazardTapeTexture();
  disposables.push(hazardTex);
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.82,
    metalness: 0.08,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(hazardMat);

  const hazardStrips: Array<{ x: number; z: number; len: number; width: number; rot: number }> = [
    // Airlock blast-door caution threshold
    { x: 1.2, z: 11.45, len: 6.4, width: 0.85, rot: 0 },
    // Observation bay glass safety line
    { x: 10.4, z: -10.85, len: 18.0, width: 0.72, rot: 0 },
    // Containment tube rail danger perimeter
    { x: 30.8, z: -1.8, len: 14.5, width: 0.78, rot: Math.PI * 0.5 },
  ];

  hazardStrips.forEach((h, idx) => {
    const mesh = new THREE.Mesh(planeGeo, hazardMat);
    mesh.name = `grime-hazard-strip-${idx}`;
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = h.rot;
    mesh.position.set(h.x, 0.028, h.z);
    mesh.scale.set(h.len, h.width, 1);
    mesh.receiveShadow = true;
    mesh.raycast = noopRaycast;
    group.add(mesh);
  });

  // 4. Vertical Wall Rust/Oil Drip Streaks beneath Fans & Ceiling Seams
  const dripTexA = createWallDripGrimeTexture(17);
  const dripTexB = createWallDripGrimeTexture(63);
  disposables.push(dripTexA, dripTexB);

  const dripMatA = new THREE.MeshStandardMaterial({
    map: dripTexA,
    roughness: 0.62,
    metalness: 0.12,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const dripMatB = new THREE.MeshStandardMaterial({
    map: dripTexB,
    roughness: 0.58,
    metalness: 0.14,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  disposables.push(dripMatA, dripMatB);

  const wallDrips: Array<{
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    rotY: number;
    mat: THREE.Material;
  }> = [
    // Heavy exhaust grime streaming down beneath wall fans (starts below fan housings at Y = 6.85)
    { x: 27.7, y: 3.4, z: -11.12, w: 6.4, h: 6.6, rotY: 0, mat: dripMatA },
    // Back-left wall near shard storage (Z = -11.12, facing +Z)
    { x: -5.8, y: 4.6, z: -11.12, w: 7.2, h: 8.4, rotY: 0, mat: dripMatB },
    // Right wall behind rail tubes (X = 36.85, facing -X)
    { x: 36.85, y: 4.7, z: -8.0, w: 6.2, h: 8.4, rotY: -Math.PI * 0.5, mat: dripMatA },
    { x: 36.85, y: 4.6, z: 5.4, w: 5.8, h: 8.2, rotY: -Math.PI * 0.5, mat: dripMatB },
    // Front wall beside airlock door & lava lamp (Z = 11.88, facing -Z)
    { x: 18.8, y: 4.5, z: 11.88, w: 7.4, h: 8.2, rotY: Math.PI, mat: dripMatB },
    { x: 28.4, y: 4.6, z: 11.88, w: 6.6, h: 8.2, rotY: Math.PI, mat: dripMatA },
    // Entry corridor side walls
    { x: -9.65, y: 4.5, z: 24.0, w: 8.5, h: 8.4, rotY: Math.PI * 0.5, mat: dripMatA },
    { x: 11.75, y: 4.5, z: 31.0, w: 8.5, h: 8.4, rotY: -Math.PI * 0.5, mat: dripMatB },
  ];

  wallDrips.forEach((d, idx) => {
    const mesh = new THREE.Mesh(planeGeo, d.mat);
    mesh.name = `grime-wall-drip-${idx}`;
    mesh.position.set(d.x, d.y, d.z);
    mesh.rotation.y = d.rotY;
    mesh.scale.set(d.w, d.h, 1);
    mesh.receiveShadow = true;
    mesh.raycast = noopRaycast;
    group.add(mesh);
  });

  // 5. Weathered Cyberpunk Industrial Wall Stencils
  const stencilA = createCyberStencilTexture('SECTOR // 04', 'BIO-MECH TEST BAY · 危険', '#f59e0b', 101);
  const stencilB = createCyberStencilTexture('HIGH VOLTAGE', 'NEURAL LINK CAUTION · 実験室', '#38bdf8', 202);
  const stencilC = createCyberStencilTexture('CONTAINMENT', 'AUTHORIZED CYBER-OPS ONLY', '#f43f5e', 303);
  disposables.push(stencilA, stencilB, stencilC);

  const makeStencilMat = (tex: THREE.CanvasTexture) => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.86,
      metalness: 0.05,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    disposables.push(mat);
    return mat;
  };

  const stencils = [
    // Main hall back-right concrete wall below exhaust fans
    { x: 32.8, y: 4.2, z: -11.10, w: 5.2, h: 2.6, rotY: 0, mat: makeStencilMat(stencilA) },
    // Front wall near airlock door frame
    { x: -5.4, y: 5.4, z: 11.86, w: 4.6, h: 2.3, rotY: Math.PI, mat: makeStencilMat(stencilC) },
    // Entry corridor welcome warning
    { x: 11.72, y: 4.6, z: 20.5, w: 5.2, h: 2.6, rotY: -Math.PI * 0.5, mat: makeStencilMat(stencilB) },
  ];

  stencils.forEach((st, idx) => {
    const mesh = new THREE.Mesh(planeGeo, st.mat);
    mesh.name = `grime-wall-stencil-${idx}`;
    mesh.position.set(st.x, st.y, st.z);
    mesh.rotation.y = st.rotY;
    mesh.scale.set(st.w, st.h, 1);
    mesh.raycast = noopRaycast;
    group.add(mesh);
  });

  // 6. Subtle Floating Cyberpunk Atmospheric Dust & Grime Motes (GPU-animated)
  const moteCount = 240;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount * 3);
  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < moteCount; i++) {
    const inCorridor = i >= 195;
    if (inCorridor) {
      motePositions[i * 3] = -7.5 + rand() * 17.5;
      motePositions[i * 3 + 1] = 0.6 + rand() * 7.6;
      motePositions[i * 3 + 2] = 15.0 + rand() * 28.0;
    } else {
      motePositions[i * 3] = -8.5 + rand() * 44.0;
      motePositions[i * 3 + 1] = 0.5 + rand() * 8.0;
      motePositions[i * 3 + 2] = -10.8 + rand() * 21.8;
    }
    moteSeeds[i * 3] = rand() * Math.PI * 2; // phase
    moteSeeds[i * 3 + 1] = 0.4 + rand() * 0.9; // speed/size scale
    moteSeeds[i * 3 + 2] = rand(); // tint selector (dust / cyan / amber)
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 3));
  disposables.push(moteGeo);

  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      varying float vTint;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * (0.28 + aSeed.y * 0.25) + aSeed.x;
        p.x += sin(t * 0.7 + aSeed.x) * 0.45;
        p.y += sin(t * 0.55 + aSeed.x * 1.7) * 0.35;
        p.z += cos(t * 0.62 + aSeed.x * 0.8) * 0.45;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = max(1.5, -mvPosition.z);
        gl_PointSize = clamp((24.0 * aSeed.y) / dist, 1.5, 5.5);
        vTint = aSeed.z;
        vAlpha = smoothstep(52.0, 8.0, dist) * (0.22 + 0.16 * sin(t * 1.3));
      }
    `,
    fragmentShader: `
      varying float vTint;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        vec3 dustCol = vec3(0.68, 0.72, 0.76);
        vec3 cyanCol = vec3(0.32, 0.82, 0.98);
        vec3 amberCol = vec3(0.96, 0.68, 0.28);
        vec3 col = vTint < 0.65 ? dustCol : (vTint < 0.86 ? cyanCol : amberCol);
        gl_FragColor = vec4(col, soft * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(moteMat);

  const motes = new THREE.Points(moteGeo, moteMat);
  motes.name = 'main-lab-cyberpunk-dust-motes';
  motes.frustumCulled = false;
  motes.raycast = noopRaycast;
  group.add(motes);

  return { group, timeUniform, disposables };
}
