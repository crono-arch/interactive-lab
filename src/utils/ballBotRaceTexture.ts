import * as THREE from 'three';

let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedFlankDecalTex: THREE.CanvasTexture | null = null;

/**
 * Procedural 512x512 2x2 twill 3K carbon fiber weave texture.
 */
function getCarbonWeaveTexture(): THREE.CanvasTexture {
  if (sharedCarbonTex) return sharedCarbonTex;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c1017';
  ctx.fillRect(0, 0, size, size);

  const cell = 16; // 32x32 woven fiber blocks across tile
  for (let y = 0; y < size; y += cell) {
    const row = Math.floor(y / cell);
    for (let x = 0; x < size; x += cell) {
      const col = Math.floor(x / cell);
      // 2x2 twill diagonal pattern
      const phase = (col + row) % 4;
      const isHorizontalWarp = phase < 2;

      if (isHorizontalWarp) {
        const g = ctx.createLinearGradient(x, y, x + cell, y);
        g.addColorStop(0.0, '#10151f');
        g.addColorStop(0.35, '#2b3444');
        g.addColorStop(0.62, '#3a465c');
        g.addColorStop(1.0, '#121824');
        ctx.fillStyle = g;
        ctx.fillRect(x + 0.5, y + 1, cell - 1, cell - 2);
      } else {
        const g = ctx.createLinearGradient(x, y, x, y + cell);
        g.addColorStop(0.0, '#0e131c');
        g.addColorStop(0.38, '#202836');
        g.addColorStop(0.65, '#2d3748');
        g.addColorStop(1.0, '#0d121a');
        ctx.fillStyle = g;
        ctx.fillRect(x + 1, y + 0.5, cell - 2, cell - 1);
      }
    }
  }

  // Subtle glossy weave micro-sheen
  ctx.strokeStyle = 'rgba(180, 210, 245, 0.06)';
  ctx.lineWidth = 1;
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedCarbonTex = tex;
  return tex;
}

/**
 * Procedural 1024x1024 transparent motorsport flank livery decal sheet.
 * Projected upright and non-mirrored onto both +X and -X flanks of Ball Bot.
 * Features a crisp white racing roundel ("02"), diagonal speed chevrons,
 * checkered corner accent, and GT/cyberpunk motorsport stencils.
 */
function getFlankLiveryDecalTexture(): THREE.CanvasTexture {
  if (sharedFlankDecalTex) return sharedFlankDecalTex;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = 512;
  const cy = 478;

  // 1. Swept aerodynamic flank speed slashes (extending behind/forward of roundel)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.transform(1, 0, -0.28, 1, 0, 0); // motorsport forward italic slant

  // Rear dark carbon wedge backing
  ctx.fillStyle = 'rgba(12, 16, 24, 0.92)';
  ctx.fillRect(-355, -72, 710, 144);

  // Upper bright pearl-white racing speed blade
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-375, -94, 750, 26);

  // Electric cyan cyberpunk motorsport pinstripe
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-360, -64, 720, 10);

  // Industrial gold/amber accent racing slash
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-360, 56, 720, 12);

  // Lower crisp white trim blade
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(-340, 74, 680, 16);

  // Bold diagonal chevrons on left & right wings
  const drawChevron = (ox: number, dir: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ox, -50);
    ctx.lineTo(ox + dir * 32, -50);
    ctx.lineTo(ox + dir * 56, 0);
    ctx.lineTo(ox + dir * 32, 50);
    ctx.lineTo(ox, 50);
    ctx.lineTo(ox + dir * 24, 0);
    ctx.closePath();
    ctx.fill();
  };
  drawChevron(-315, 1, '#f8fafc');
  drawChevron(-265, 1, '#f59e0b');
  drawChevron(315, -1, '#f8fafc');
  drawChevron(265, -1, '#38bdf8');
  ctx.restore();

  // 2. Classic circular motorsport racing roundel in center
  const roundelR = 178;

  // Dark carbon drop outline
  ctx.beginPath();
  ctx.arc(cx, cy, roundelR + 18, 0, Math.PI * 2);
  ctx.fillStyle = '#0c111b';
  ctx.fill();

  // Electric cyan outer ring accent
  ctx.beginPath();
  ctx.arc(cx, cy, roundelR + 10, 0, Math.PI * 2);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Crisp pearl-white roundel disc
  const discGrad = ctx.createRadialGradient(cx - 38, cy - 42, 18, cx, cy, roundelR);
  discGrad.addColorStop(0, '#ffffff');
  discGrad.addColorStop(0.78, '#eef2f7');
  discGrad.addColorStop(1, '#d8e0eb');
  ctx.beginPath();
  ctx.arc(cx, cy, roundelR, 0, Math.PI * 2);
  ctx.fillStyle = discGrad;
  ctx.fill();

  // Inner motorsport hairline ring
  ctx.beginPath();
  ctx.arc(cx, cy, roundelR - 14, 0, Math.PI * 2);
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Small checkered flag arc inside top of roundel
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, roundelR - 20, -Math.PI * 0.72, -Math.PI * 0.28);
  ctx.arc(cx, cy, roundelR - 46, -Math.PI * 0.28, -Math.PI * 0.72, true);
  ctx.closePath();
  ctx.clip();
  const chkSize = 14;
  for (let y = cy - roundelR; y < cy; y += chkSize) {
    for (let x = cx - roundelR; x < cx + roundelR; x += chkSize) {
      const dark = ((Math.floor(x / chkSize) + Math.floor(y / chkSize)) & 1) === 0;
      ctx.fillStyle = dark ? '#0f172a' : '#f8fafc';
      ctx.fillRect(x, y, chkSize, chkSize);
    }
  }
  ctx.restore();

  // Bold italicized racing number "02" (matching Pulli-2)
  ctx.save();
  ctx.translate(cx - 8, cy + 12);
  ctx.transform(1, 0, -0.18, 1, 0, 0);
  ctx.font = '900 186px "Arial Black", Impact, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Red motorsport offset shadow
  ctx.fillStyle = '#dc2626';
  ctx.fillText('02', 9, 8);

  // Deep carbon ink core
  ctx.fillStyle = '#0b101b';
  ctx.fillText('02', 0, 0);

  // Subtle metallic highlight stroke
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeText('02', 0, 0);
  ctx.restore();

  // 3. Upper sponsor/chassis motorsport badge
  ctx.save();
  ctx.fillStyle = 'rgba(11, 16, 26, 0.90)';
  ctx.beginPath();
  ctx.roundRect(cx - 190, 212, 380, 48, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = '900 28px "Arial Black", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('APEX  //  TURBO GT', cx, 237);
  ctx.restore();

  // 4. Lower motorsport spec telemetry stencil & red TOW arrow
  ctx.save();
  ctx.fillStyle = 'rgba(11, 16, 26, 0.88)';
  ctx.beginPath();
  ctx.roundRect(cx - 210, 686, 420, 44, 5);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = '800 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('AERO SPEC  ·  NITRO-02  ·  GT', cx, 709);

  // Iconic motorsport red TOW hook triangle badge
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(cx, 744);
  ctx.lineTo(cx - 22, 774);
  ctx.lineTo(cx + 22, 774);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = '900 16px sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('TOW', cx, 792);
  ctx.restore();

  // 5. Subtle mechanical louver intake vents flanking top/bottom
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 20, 0.86)';
  for (let i = 0; i < 4; i++) {
    const vy = 152 + i * 13;
    ctx.fillRect(cx - 95 + i * 8, vy, 190 - i * 16, 6);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedFlankDecalTex = tex;
  return tex;
}

interface RaceHullOptions {
  /** Approximate local-space radius of the spherical hull (1.0 for ball.005, ~1.092 for quad_body_dome). */
  localRadius: number;
  /** Local-space Y offset of the sphere/hemisphere center (0 for ball.005, ~0.3304 for quad_body_dome). */
  localCenterY?: number;
  /** True for ball.005 which includes the top docking collar (p.y > 0.96). */
  hasTopCollar: boolean;
  /** True for the upper-hemisphere quadruped dome so skirt, checkered belt, and flank decals sit cleanly on dir.y in [0, 1]. */
  isQuadruped?: boolean;
}

/**
 * Builds an automotive clearcoat PBR MeshPhysicalMaterial with procedural local-space
 * race car livery: metallic Rosso Red flake paint, twin Pearl White Le Mans stripes with
 * electric-cyan pinstripes, checkered flag trim, triplanar 3K carbon fiber lower skirt,
 * non-mirrored "02" racing roundels & sponsor decals on both +/-X flanks, panel seams,
 * and subtle cyberpunk motorsport LED accents. Zero UV dependency.
 */
export function createBallBotRaceHullMaterial(options: RaceHullOptions): THREE.MeshPhysicalMaterial {
  const carbonTex = getCarbonWeaveTexture();
  const flankDecalTex = getFlankLiveryDecalTexture();
  const centerY = options.localCenterY ?? 0;
  const isQuad = Boolean(options.isQuadruped);

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.44,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.85,
    side: THREE.DoubleSide,
  });

  const cacheTag = isQuad ? 'quad-v2' : options.hasTopCollar ? 'sphere-v2' : 'hull-v2';
  mat.customProgramCacheKey = () => `ball-bot-race-car-livery-${cacheTag}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCarbonMap = { value: carbonTex };
    shader.uniforms.uFlankDecalMap = { value: flankDecalTex };
    shader.uniforms.uRaceRadius = { value: Math.max(0.1, options.localRadius) };
    shader.uniforms.uRaceCenterY = { value: centerY };
    shader.uniforms.uHasTopCollar = { value: options.hasTopCollar ? 1.0 : 0.0 };
    shader.uniforms.uIsQuadruped = { value: isQuad ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRaceLocalPos;
        varying vec3 vRaceLocalNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRaceLocalPos = position;
        vRaceLocalNorm = normal;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uCarbonMap;
        uniform sampler2D uFlankDecalMap;
        uniform float uRaceRadius;
        uniform float uRaceCenterY;
        uniform float uHasTopCollar;
        uniform float uIsQuadruped;
        varying vec3 vRaceLocalPos;
        varying vec3 vRaceLocalNorm;

        float raceHash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        vec3 sampleTriplanarCarbon(vec3 pos, vec3 norm, float scale) {
          vec3 an = pow(abs(normalize(norm + vec3(1e-5))), vec3(4.0));
          an /= max(an.x + an.y + an.z, 1e-4);
          vec3 cx = texture2D(uCarbonMap, pos.zy * scale).rgb;
          vec3 cy = texture2D(uCarbonMap, pos.xz * scale).rgb;
          vec3 cz = texture2D(uCarbonMap, pos.xy * scale).rgb;
          return cx * an.x + cy * an.y + cz * an.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float raceCarbonMask = 0.0;
        float raceDecalMask = 0.0;
        float raceCollarMetal = 0.0;
        float raceSeamMask = 0.0;
        vec3 raceEmissiveBoost = vec3(0.0);

        {
          vec3 p = (vRaceLocalPos - vec3(0.0, uRaceCenterY, 0.0)) / uRaceRadius;
          vec3 dir = normalize(p + vec3(1e-5));
          vec3 carbonCol = sampleTriplanarCarbon(p, vRaceLocalNorm, 2.35);

          // 1. Metallic Rosso Racing Red base coat with fine automotive paint flake
          float flake = raceHash21(floor(p.xz * 260.0 + p.y * 190.0));
          vec3 rossoDeep = vec3(0.50, 0.022, 0.035);
          vec3 rossoBright = vec3(0.84, 0.048, 0.068);
          float coatGrad = smoothstep(mix(-0.55, 0.05, uIsQuadruped), mix(0.65, 0.92, uIsQuadruped), dir.y);
          vec3 baseCol = mix(rossoDeep, rossoBright, coatGrad);
          baseCol += vec3(0.11, 0.025, 0.028) * smoothstep(0.76, 1.0, flake);

          // 2. Twin Le Mans / GT Pearl White center racing stripes along the X=0 meridian
          float ax = abs(dir.x);
          float centerGap = 1.0 - smoothstep(0.026, 0.034, ax);
          float whiteStripe = smoothstep(0.030, 0.038, ax) * (1.0 - smoothstep(0.138, 0.146, ax));
          float cyanPin = smoothstep(0.146, 0.152, ax) * (1.0 - smoothstep(0.168, 0.174, ax));
          float darkTrim = smoothstep(0.172, 0.178, ax) * (1.0 - smoothstep(0.194, 0.200, ax));

          // Mask stripes out of top collar (sphere) and flat underside disc (quadruped)
          float notCollar = 1.0 - step(0.5, uHasTopCollar) * smoothstep(0.91, 0.94, p.y);
          float stripeActive = notCollar * mix(smoothstep(-0.78, -0.62, dir.y), smoothstep(0.06, 0.13, dir.y), uIsQuadruped);

          baseCol = mix(baseCol, carbonCol * 0.72, centerGap * stripeActive);
          baseCol = mix(baseCol, vec3(0.95, 0.96, 0.98), whiteStripe * stripeActive);
          baseCol = mix(baseCol, vec3(0.16, 0.76, 1.0), cyanPin * stripeActive);
          baseCol = mix(baseCol, vec3(0.05, 0.07, 0.11), darkTrim * stripeActive);

          raceDecalMask = max(raceDecalMask, whiteStripe * stripeActive);
          raceEmissiveBoost += vec3(0.05, 0.26, 0.42) * cyanPin * stripeActive;

          // 3. Lower 3K Carbon Fiber aerodynamic diffuser skirt
          // Quadruped dome spans dir.y in [0, 1], so its aero skirt wraps the lower rim [0, 0.11]
          float skirtLine = mix(
            -0.44 + 0.05 * cos(atan(dir.z, dir.x) * 2.0),
            0.105,
            uIsQuadruped
          );
          float lowerSkirt = 1.0 - smoothstep(skirtLine - 0.014, skirtLine + 0.014, dir.y);
          // Flat underside disc of quadruped dome is always carbon fiber
          if (uIsQuadruped > 0.5 && p.y < 0.025) {
            lowerSkirt = 1.0;
          }
          baseCol = mix(baseCol, carbonCol * 0.92, lowerSkirt);
          raceCarbonMask = max(raceCarbonMask, lowerSkirt);

          // Amber racing skirt pinstripe right on top of the carbon diffuser edge
          float skirtPin = (1.0 - smoothstep(0.0, 0.013, abs(dir.y - (skirtLine + 0.015)))) * (1.0 - whiteStripe * 0.85);
          if (uIsQuadruped > 0.5 && p.y < 0.025) skirtPin = 0.0;
          baseCol = mix(baseCol, vec3(0.96, 0.62, 0.07), skirtPin);
          raceEmissiveBoost += vec3(0.24, 0.13, 0.01) * skirtPin;

          // 4. Crisp 2-row Checkered Racing Flag belt right above the diffuser skirt
          float chkBot = skirtLine + 0.026;
          float chkTop = skirtLine + mix(0.128, 0.116, uIsQuadruped);
          float chkBand = smoothstep(chkBot - 0.007, chkBot + 0.007, dir.y)
                        * (1.0 - smoothstep(chkTop - 0.007, chkTop + 0.007, dir.y));
          if (uIsQuadruped > 0.5 && p.y < 0.025) chkBand = 0.0;
          // Keep twin center stripes clean through the checkered belt
          float chkGate = chkBand * smoothstep(0.185, 0.215, ax);
          if (chkGate > 0.01) {
            float az = atan(dir.z, dir.x); // [-PI, PI]
            float uCell = floor((az + 3.14159265) / (6.2831853 / 36.0));
            float vCell = floor((dir.y - chkBot) / ((chkTop - chkBot) * 0.5));
            float checker = mod(uCell + vCell, 2.0);
            vec3 chkCol = mix(vec3(0.045, 0.055, 0.08), vec3(0.95, 0.96, 0.98), checker);
            baseCol = mix(baseCol, chkCol, chkGate);
            raceDecalMask = max(raceDecalMask, chkGate * 0.85);
          }

          // 5. Left & Right Flank "02" Racing Roundel + Motorsport Decals (non-mirrored!)
          float flankMinX = mix(0.40, 0.34, uIsQuadruped);
          float flankGate = smoothstep(flankMinX, flankMinX + 0.16, abs(dir.x))
                          * notCollar
                          * smoothstep(chkTop - 0.005, chkTop + 0.025, dir.y);
          if (flankGate > 0.01) {
            float uFlank = (dir.x >= 0.0 ? -dir.z : dir.z) * mix(0.72, 0.82, uIsQuadruped) + 0.5;
            float vFlank = mix(
              dir.y * 0.78 + 0.40,
              (dir.y - 0.15) * 1.15 + 0.11,
              uIsQuadruped
            );
            if (uFlank > 0.01 && uFlank < 0.99 && vFlank > 0.01 && vFlank < 0.99) {
              vec4 decal = texture2D(uFlankDecalMap, vec2(uFlank, vFlank));
              float a = decal.a * flankGate;
              baseCol = mix(baseCol, decal.rgb, a);
              raceDecalMask = max(raceDecalMask, a);
            }
          }

          // 6. Top Docking Collar (sphere model only: carbon crown + titanium/red anodized clamp ring)
          if (uHasTopCollar > 0.5) {
            float collarRing = smoothstep(0.905, 0.922, p.y) * (1.0 - smoothstep(0.965, 0.980, p.y));
            float collarCap = smoothstep(0.965, 0.982, p.y);
            baseCol = mix(baseCol, vec3(0.76, 0.80, 0.86), collarRing);
            baseCol = mix(baseCol, carbonCol * 0.88, collarCap);
            raceCollarMetal = max(raceCollarMetal, collarRing);
            raceCarbonMask = max(raceCarbonMask, collarCap);
          }

          // 7. Subtle aerodynamic panel seam cutlines
          float eqSeamY = mix(0.38, 0.76, uIsQuadruped);
          float eqSeam = 1.0 - smoothstep(0.0, 0.010, abs(dir.y - eqSeamY));
          float vertSeam = (1.0 - smoothstep(0.0, 0.008, abs(abs(dir.z) - 0.52))) * smoothstep(0.24, 0.36, ax);
          raceSeamMask = clamp(max(eqSeam * 0.45, vertSeam * 0.38) * notCollar * (1.0 - lowerSkirt), 0.0, 1.0);
          baseCol *= (1.0 - raceSeamMask * 0.58);

          diffuseColor.rgb = baseCol;
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.20, 0.46, raceCarbonMask);
        roughnessFactor = mix(roughnessFactor, 0.28, raceDecalMask * 0.75);
        roughnessFactor = mix(roughnessFactor, 0.16, raceCollarMetal);
        roughnessFactor = mix(roughnessFactor, 0.78, raceSeamMask);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(0.48, 0.30, raceCarbonMask);
        metalnessFactor = mix(metalnessFactor, 0.14, raceDecalMask);
        metalnessFactor = mix(metalnessFactor, 0.88, raceCollarMetal);
        metalnessFactor *= (1.0 - raceSeamMask * 0.7);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += raceEmissiveBoost;`
      );
  };

  return mat;
}

/**
 * Convenience builder for the spherical Ball Bot (`ball.005`) used both under pulli-2
 * and rolling on the Racecourse.
 */
export function createBallBotRaceSphereMaterial(): THREE.MeshPhysicalMaterial {
  return createBallBotRaceHullMaterial({
    localRadius: 1.0,
    localCenterY: 0.1024,
    hasTopCollar: true,
    isQuadruped: false,
  });
}

/**
 * UV-independent triplanar 3K carbon fiber + glossy racing-red armor accent material
 * for Ball Bot's articulated suspension leg struts.
 */
function createBallBotRaceStrutMaterial(): THREE.MeshPhysicalMaterial {
  const carbonTex = getCarbonWeaveTexture();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.36,
    roughness: 0.32,
    clearcoat: 0.90,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.65,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'ball-bot-race-strut-triplanar-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCarbonMap = { value: carbonTex };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vStrutLocalPos;
        varying vec3 vStrutLocalNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vStrutLocalPos = position;
        vStrutLocalNorm = normal;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uCarbonMap;
        varying vec3 vStrutLocalPos;
        varying vec3 vStrutLocalNorm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 an = pow(abs(normalize(vStrutLocalNorm + vec3(1e-5))), vec3(4.0));
          an /= max(an.x + an.y + an.z, 1e-4);
          float s = 4.2;
          vec3 cx = texture2D(uCarbonMap, vStrutLocalPos.zy * s).rgb;
          vec3 cy = texture2D(uCarbonMap, vStrutLocalPos.xz * s).rgb;
          vec3 cz = texture2D(uCarbonMap, vStrutLocalPos.xy * s).rgb;
          vec3 carbonCol = cx * an.x + cy * an.y + cz * an.z;

          // Clean Rosso Red + Pearl White motorsport collar band around the mid-strut
          float bandCoord = vStrutLocalPos.y;
          float redBand = smoothstep(-0.14, -0.11, bandCoord) * (1.0 - smoothstep(0.06, 0.09, bandCoord));
          float whiteTrim = (1.0 - smoothstep(0.0, 0.022, abs(bandCoord + 0.13)))
                          + (1.0 - smoothstep(0.0, 0.022, abs(bandCoord - 0.08)));
          vec3 col = mix(carbonCol * 1.15, vec3(0.78, 0.05, 0.07), redBand * 0.92);
          col = mix(col, vec3(0.95, 0.96, 0.98), clamp(whiteTrim, 0.0, 1.0));
          diffuseColor.rgb = col;
        }`
      );
  };
  return mat;
}

export interface BallBotRaceQuadrupedMaterials {
  hullMat: THREE.MeshPhysicalMaterial;
  strutMat: THREE.MeshPhysicalMaterial;
  jointMat: THREE.MeshPhysicalMaterial;
  clawMat: THREE.MeshStandardMaterial;
  eyeBezelMat: THREE.MeshPhysicalMaterial;
  eyeLensMat: THREE.MeshPhysicalMaterial;
}

/**
 * Builds the cohesive motorsport material suite for the articulated 4-legged Ball Bot
 * inside the Racing Room bay.
 */
export function createBallBotRaceQuadrupedMaterials(): BallBotRaceQuadrupedMaterials {
  // Main chassis dome (flat base at raw y = 5.9 -> scaled 0.3304, hemisphere radius = 19.5 -> scaled 1.092)
  const hullMat = createBallBotRaceHullMaterial({
    localRadius: 1.092,
    localCenterY: 0.3304,
    hasTopCollar: false,
    isQuadruped: true,
  });

  // Suspension leg fairings: UV-independent triplanar 3K carbon fiber with Rosso Red & White motorsport band
  const strutMat = createBallBotRaceStrutMaterial();

  // Articulated hip/knee joints: anodized motorsport gold / Brembo-bronze metallic hardware
  const jointMat = new THREE.MeshPhysicalMaterial({
    color: 0xd89e28,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.7,
    side: THREE.DoubleSide,
  });

  // Feet claws: high-grip matte racing slick tire rubber
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    metalness: 0.08,
    roughness: 0.84,
    envMapIntensity: 0.95,
    side: THREE.DoubleSide,
  });

  // Eye visor bezel: sleek dark satin carbon-gunmetal (zero UV stretching)
  const eyeBezelMat = new THREE.MeshPhysicalMaterial({
    color: 0x161d29,
    metalness: 0.72,
    roughness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.55,
    side: THREE.DoubleSide,
  });

  // Front optic lens: bright GT Xenon / cyber-cyan racing headlamp
  const eyeLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.75,
    metalness: 0.18,
    roughness: 0.10,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.9,
    side: THREE.DoubleSide,
  });

  return {
    hullMat,
    strutMat,
    jointMat,
    clawMat,
    eyeBezelMat,
    eyeLensMat,
  };
}
