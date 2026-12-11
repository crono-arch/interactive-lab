import * as THREE from 'three';

let sharedMetalTechTex: THREE.CanvasTexture | null = null;
let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedFlankDecalTex: THREE.CanvasTexture | null = null;
let sharedOledEyeTex: THREE.CanvasTexture | null = null;
let sharedTankGaugeTex: THREE.CanvasTexture | null = null;

/**
 * Seamless 512x512 brushed titanium & micro-hex hydro-tech surface pattern.
 * Used via triplanar projection so curved hulls, wings, and ducts have zero UV stretching.
 */
function getBrushedTechTexture(): THREE.CanvasTexture {
  if (sharedMetalTechTex) return sharedMetalTechTex;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d4dee8';
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal brushed-metal micro-streaks
  for (let y = 0; y < size; y += 2) {
    const shade = 204 + Math.floor((Math.sin(y * 0.73) * 0.5 + 0.5) * 26);
    ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 12})`;
    ctx.fillRect(0, y, size, 1.5);
  }

  // Fine hexagonal hydro-composite micro-mesh overlay
  ctx.strokeStyle = 'rgba(15, 42, 74, 0.11)';
  ctx.lineWidth = 1;
  const r = 16;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 !== 0 ? dy * 0.5 : 0);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k;
        const px = cx + Math.cos(a) * (r - 1.5);
        const py = cy + Math.sin(a) * (r - 1.5);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Crisp precision panel grid seams & flush micro-rivets
  ctx.strokeStyle = 'rgba(12, 24, 42, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  ctx.fillStyle = 'rgba(15, 28, 46, 0.34)';
  const rivetPts = [
    [18, 18], [size - 18, 18], [18, size - 18], [size - 18, size - 18],
    [size * 0.5 - 18, 18], [size * 0.5 + 18, 18],
    [size * 0.5 - 18, size * 0.5 - 18], [size * 0.5 + 18, size * 0.5 + 18],
  ];
  for (const [rx, ry] of rivetPts) {
    ctx.beginPath();
    ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedMetalTechTex = tex;
  return tex;
}

/**
 * Seamless 256x256 dark 3K aerospace carbon fiber weave for propellers & armored underside.
 */
function getHydroCarbonTexture(): THREE.CanvasTexture {
  if (sharedCarbonTex) return sharedCarbonTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1420';
  ctx.fillRect(0, 0, size, size);

  const cell = 12;
  for (let y = 0; y < size; y += cell) {
    const row = Math.floor(y / cell);
    for (let x = 0; x < size; x += cell) {
      const col = Math.floor(x / cell);
      const isH = (col + row) % 4 < 2;
      const g = isH
        ? ctx.createLinearGradient(x, y, x + cell, y)
        : ctx.createLinearGradient(x, y, x, y + cell);
      g.addColorStop(0.0, '#101826');
      g.addColorStop(0.45, isH ? '#28384e' : '#1f2d40');
      g.addColorStop(1.0, '#0d1420');
      ctx.fillStyle = g;
      ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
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

let sharedWingBadgeTex: THREE.CanvasTexture | null = null;

/**
 * 1024x512 high-contrast hero livery sticker ("AQUA-01 // H2O TURBO" + water droplet crest).
 * Projected upright and non-mirrored onto the front forehead (above OLED eyes) and top-rear crown.
 */
function getHydroFlankDecalTexture(): THREE.CanvasTexture {
  if (sharedFlankDecalTex) return sharedFlankDecalTex;

  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;

  // Bold swept dark-navy badge plate with crisp white & electric-cyan outer frame
  ctx.save();
  ctx.translate(cx, cy);
  ctx.transform(1, 0, -0.18, 1, 0, 0);

  ctx.fillStyle = '#071426';
  ctx.fillRect(-430, -138, 860, 276);

  // Crisp outer pearl-white border
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(-430, -138, 860, 276);

  // Upper bright electric-cyan hydro accent bar
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-438, -162, 876, 26);

  // Lower safety-amber industrial stripe
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-438, 136, 876, 24);

  // Bold corner chevron accents
  for (let i = 0; i < 2; i++) {
    const ox = -402 + i * 32;
    ctx.fillStyle = i === 1 ? '#f59e0b' : '#38bdf8';
    ctx.fillRect(ox, -110, 18, 220);
    ctx.fillRect(-ox - 18, -110, 18, 220);
  }
  ctx.restore();

  // Large circular hydro droplet emblem badge
  const badgeX = cx - 222;
  ctx.beginPath();
  ctx.arc(badgeX, cy, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#061529';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();

  // Water droplet icon inside emblem
  ctx.save();
  ctx.translate(badgeX, cy + 6);
  const dropGrad = ctx.createLinearGradient(0, -72, 0, 68);
  dropGrad.addColorStop(0, '#e0f2fe');
  dropGrad.addColorStop(0.45, '#38bdf8');
  dropGrad.addColorStop(1, '#0284c7');
  ctx.fillStyle = dropGrad;
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.bezierCurveTo(50, -8, 60, 32, 42, 56);
  ctx.bezierCurveTo(22, 76, -22, 76, -42, 56);
  ctx.bezierCurveTo(-60, 32, -50, -8, 0, -72);
  ctx.closePath();
  ctx.fill();

  // Specular highlight inside droplet
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  ctx.ellipse(-16, 14, 9, 22, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bold high-contrast unit stencil typography
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 108px "Arial Black", Impact, system-ui, sans-serif';
  ctx.fillText('AQUA-01', cx - 86, cy - 26);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '800 38px "JetBrains Mono", monospace';
  ctx.fillText('H2O TURBO · UNIT 01', cx - 82, cy + 62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedFlankDecalTex = tex;
  return tex;
}

/**
 * 1024x384 wide wing-duct cowling sticker ("01 // H2O" + water droplet emblem + racing chevrons).
 * Projected cleanly onto the front, rear, and outer rims of both tilt-rotor wing ducts.
 */
function getHydroWingBadgeTexture(): THREE.CanvasTexture {
  if (sharedWingBadgeTex) return sharedWingBadgeTex;

  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;

  // Sleek dark-navy aerodynamic banner
  ctx.save();
  ctx.translate(cx, cy);
  ctx.transform(1, 0, -0.22, 1, 0, 0);

  ctx.fillStyle = 'rgba(7, 20, 38, 0.94)';
  ctx.fillRect(-420, -118, 840, 236);

  // Bright cyan top & amber bottom accent bars
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-430, -134, 860, 22);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-430, 112, 860, 20);

  // Diagonal forward chevrons on left & right ends
  const drawChevron = (ox: number, dir: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ox, -84);
    ctx.lineTo(ox + dir * 40, -84);
    ctx.lineTo(ox + dir * 74, 0);
    ctx.lineTo(ox + dir * 40, 84);
    ctx.lineTo(ox, 84);
    ctx.lineTo(ox + dir * 34, 0);
    ctx.closePath();
    ctx.fill();
  };
  drawChevron(-385, 1, '#38bdf8');
  drawChevron(-320, 1, '#f59e0b');
  drawChevron(385, -1, '#38bdf8');
  drawChevron(320, -1, '#f59e0b');
  ctx.restore();

  // Droplet emblem on left of text
  const dropX = cx - 175;
  ctx.beginPath();
  ctx.arc(dropX, cy, 86, 0, Math.PI * 2);
  ctx.fillStyle = '#061529';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();

  ctx.save();
  ctx.translate(dropX, cy + 4);
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.bezierCurveTo(38, -6, 46, 26, 32, 44);
  ctx.bezierCurveTo(16, 60, -16, 60, -32, 44);
  ctx.bezierCurveTo(-46, 26, -38, -6, 0, -54);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-12, 10, 7, 16, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp "01 · H2O" lettering
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 106px "Arial Black", Impact, system-ui, sans-serif';
  ctx.fillText('01', cx - 64, cy - 6);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 58px "JetBrains Mono", monospace';
  ctx.fillText('H2O', cx + 98, cy - 28);

  ctx.fillStyle = '#f59e0b';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.fillText('HYDRO JET', cx + 98, cy + 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedWingBadgeTex = tex;
  return tex;
}

/**
 * 384x256 cyberpunk OLED robotic eye texture (matched to pPlane1 / pPlane2's ~1.5:1 aspect).
 * Gives the Watering Bot expressive glowing electric-cyan cybernetic optics.
 */
function getOledEyeTexture(): THREE.CanvasTexture {
  if (sharedOledEyeTex) return sharedOledEyeTex;

  const w = 384;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep obsidian glossy OLED housing
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 16, w * 0.5, h * 0.5, w * 0.54);
  bg.addColorStop(0, '#07243d');
  bg.addColorStop(0.55, '#041224');
  bg.addColorStop(1, '#02060d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark chrome bezel frame
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  const cx = w * 0.5;
  const cy = h * 0.5;

  // Soft cyan bloom halo
  const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 108);
  halo.addColorStop(0, 'rgba(125, 211, 252, 0.92)');
  halo.addColorStop(0.45, 'rgba(14, 165, 233, 0.45)');
  halo.addColorStop(1, 'rgba(2, 132, 199, 0.0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fill();

  // Segmented outer HUD reticle ring
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 7;
  for (let i = 0; i < 4; i++) {
    const start = i * (Math.PI / 2) + 0.22;
    const end = (i + 1) * (Math.PI / 2) - 0.22;
    ctx.beginPath();
    ctx.arc(cx, cy, 86, start, end);
    ctx.stroke();
  }

  // Bright inner cybernetic iris ring
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing cyan-white central pupil
  const core = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, 38);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.45, '#7dd3fc');
  core.addColorStop(1, '#0284c7');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();

  // Crisp studio specular catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(cx - 24, cy - 26, 14, 9, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 22, cy + 20, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Subtle horizontal OLED scanlines
  ctx.fillStyle = 'rgba(2, 8, 18, 0.24)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedOledEyeTex = tex;
  return tex;
}

/**
 * 512x256 calibrated pressure-tank glass markings & internal H2O gradient texture.
 */
function getTankGaugeTexture(): THREE.CanvasTexture {
  if (sharedTankGaugeTex) return sharedTankGaugeTex;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Translucent aqua-blue water volume fill (denser at bottom, bright meniscus near top)
  const waterGrad = ctx.createLinearGradient(0, 0, 0, h);
  waterGrad.addColorStop(0.0, '#bae6fd');
  waterGrad.addColorStop(0.18, '#38bdf8');
  waterGrad.addColorStop(0.24, '#e0f2fe'); // crisp bright water meniscus line
  waterGrad.addColorStop(0.30, '#0ea5e9');
  waterGrad.addColorStop(0.75, '#0284c7');
  waterGrad.addColorStop(1.0, '#075985');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle internal micro-bubbles suspended in the pressurized hydro-tank
  for (let i = 0; i < 65; i++) {
    const bx = (Math.sin(i * 12.9898) * 0.5 + 0.5) * w;
    const by = 62 + (Math.cos(i * 78.233) * 0.5 + 0.5) * (h - 74);
    const br = 2 + (i % 5) * 1.4;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Calibrated metric gauge ladder printed on two opposite sides of the glass tank
  for (const gx of [128, 384]) {
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.lineWidth = 2.5;
    ctx.font = '800 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const levels = [
      { y: 58, label: '100% MAX' },
      { y: 106, label: '75%' },
      { y: 154, label: '50%' },
      { y: 202, label: '25% H2O' },
    ];
    for (const lv of levels) {
      ctx.beginPath();
      ctx.moveTo(gx - 24, lv.y);
      ctx.lineTo(gx + 10, lv.y);
      ctx.stroke();
      ctx.fillText(lv.label, gx + 16, lv.y);
    }
    // Minor tick marks
    ctx.lineWidth = 1.5;
    for (let ty = 70; ty <= 214; ty += 12) {
      ctx.beginPath();
      ctx.moveTo(gx - 12, ty);
      ctx.lineTo(gx + 4, ty);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedTankGaugeTex = tex;
  return tex;
}

/**
 * Main spherical chassis & front nozzle livery for `watering_bot` (`standardSurface1`).
 * Local axes on `watering_bot`:
 *   +Y = forward (nozzle spout extends to y ≈ +1.41)
 *   -Z = up (upper dome z ∈ [-0.93..+0.16], lower belly keel z ∈ [+0.76..+0.99])
 *   +/-X = left / right flanks
 */
function createWateringBotHullMaterial(): THREE.MeshPhysicalMaterial {
  const techTex = getBrushedTechTexture();
  const carbonTex = getHydroCarbonTexture();
  const flankDecalTex = getHydroFlankDecalTexture();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.36,
    roughness: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.75,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'watering-bot-hull-livery-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTechMap = { value: techTex };
    shader.uniforms.uCarbonMap = { value: carbonTex };
    shader.uniforms.uFlankDecalMap = { value: flankDecalTex };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWbPos;
        varying vec3 vWbNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWbPos = position;
        vWbNorm = normal;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTechMap;
        uniform sampler2D uCarbonMap;
        uniform sampler2D uFlankDecalMap;
        varying vec3 vWbPos;
        varying vec3 vWbNorm;

        vec3 wbTriplanar(sampler2D tex, vec3 pos, vec3 norm, float scale) {
          vec3 an = pow(abs(normalize(norm + vec3(1e-5))), vec3(4.0));
          an /= max(an.x + an.y + an.z, 1e-4);
          vec3 cx = texture2D(tex, pos.zy * scale).rgb;
          vec3 cy = texture2D(tex, pos.xz * scale).rgb;
          vec3 cz = texture2D(tex, pos.xy * scale).rgb;
          return cx * an.x + cy * an.y + cz * an.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wbMetalMask = 0.0;
        float wbCarbonMask = 0.0;
        float wbSeamMask = 0.0;
        vec3 wbEmissive = vec3(0.0);

        {
          vec3 p = vWbPos;
          vec3 n = normalize(vWbNorm + vec3(1e-5));
          // Convert local coordinates to intuitive bot orientation: up = -p.z, fwd = p.y, side = p.x
          float upY = -p.z;
          float fwdZ = p.y;
          float sideX = p.x;

          vec3 techGrain = wbTriplanar(uTechMap, p, n, 1.35);
          vec3 carbonCol = wbTriplanar(uCarbonMap, p, n, 2.2);

          // 1. Base two-tone hydro ceramic-white dome + deep ocean-cobalt shoulder armor
          vec3 ceramicWhite = vec3(0.86, 0.91, 0.96) * mix(vec3(1.0), techGrain * 1.12, 0.55);
          vec3 deepCobalt = vec3(0.055, 0.145, 0.275) * mix(vec3(1.0), techGrain * 1.25, 0.45);
          float upperDome = smoothstep(-0.08, 0.06, upY);
          vec3 baseCol = mix(deepCobalt, ceramicWhite, upperDome);

          // 2. Twin cyberpunk hydro-cobalt & electric-cyan center crown stripes along sideX = 0
          float ax = abs(sideX);
          float centerCobalt = (1.0 - smoothstep(0.14, 0.16, ax)) * smoothstep(0.05, 0.18, upY);
          float cyanPin = smoothstep(0.155, 0.165, ax) * (1.0 - smoothstep(0.195, 0.205, ax)) * smoothstep(0.05, 0.18, upY);
          baseCol = mix(baseCol, deepCobalt * 0.95, centerCobalt);
          baseCol = mix(baseCol, vec3(0.16, 0.78, 1.0), cyanPin);
          wbEmissive += vec3(0.04, 0.24, 0.38) * cyanPin;

          // 3. Tank collar trim ring just above & below the transparent glass water reservoir (upY in [-0.76..-0.16])
          float upperRim = 1.0 - smoothstep(0.0, 0.045, abs(upY + 0.13));
          float lowerKeel = 1.0 - smoothstep(-0.78, -0.71, upY);
          baseCol = mix(baseCol, vec3(0.12, 0.20, 0.30), upperRim * 0.85);
          baseCol = mix(baseCol, carbonCol * 1.08, lowerKeel);
          wbCarbonMask = max(wbCarbonMask, lowerKeel);
          wbMetalMask = max(wbMetalMask, upperRim);

          // Glowing cyan gasket line framing the glass water tank lip
          float tankGlowLine = 1.0 - smoothstep(0.0, 0.018, abs(upY + 0.155));
          baseCol = mix(baseCol, vec3(0.24, 0.84, 1.0), tankGlowLine);
          wbEmissive += vec3(0.08, 0.40, 0.58) * tankGlowLine;

          // 4. Front high-pressure water nozzle spout (fwdZ > 0.96): gunmetal + machined brass collar
          float spoutMask = smoothstep(0.95, 1.02, fwdZ);
          float brassCollar = smoothstep(1.06, 1.09, fwdZ) * (1.0 - smoothstep(1.19, 1.22, fwdZ));
          float nozzleTipRing = smoothstep(1.33, 1.37, fwdZ);
          vec3 spoutCol = mix(vec3(0.12, 0.17, 0.24) * techGrain * 1.25, vec3(0.86, 0.64, 0.16), brassCollar);
          spoutCol = mix(spoutCol, vec3(0.22, 0.84, 1.0), nozzleTipRing);
          baseCol = mix(baseCol, spoutCol, spoutMask);
          wbMetalMask = max(wbMetalMask, spoutMask * 0.92);
          wbEmissive += vec3(0.08, 0.36, 0.55) * nozzleTipRing * spoutMask;

          // 5A. Front Forehead "AQUA-01" hero sticker (right above the OLED eyes, facing the lab desk!)
          float frontGate = smoothstep(0.28, 0.46, n.y)
                          * smoothstep(0.32, 0.40, upY)
                          * (1.0 - smoothstep(0.84, 0.90, upY))
                          * (1.0 - spoutMask);
          if (frontGate > 0.01) {
            float uFront = sideX * 0.92 + 0.5;
            float vFront = (upY - 0.36) * 2.05;
            if (uFront > 0.01 && uFront < 0.99 && vFront > 0.01 && vFront < 0.99) {
              vec4 decal = texture2D(uFlankDecalMap, vec2(uFront, vFront));
              baseCol = mix(baseCol, decal.rgb, decal.a * frontGate);
              wbEmissive += decal.rgb * (decal.a * frontGate * 0.14);
            }
          }

          // 5B. Top-Rear Crown "AQUA-01" hero sticker (100% unobstructed, facing the 3rd-person pilot camera!)
          float topGate = smoothstep(0.50, 0.72, -n.z)
                        * smoothstep(0.54, 0.64, upY)
                        * (1.0 - smoothstep(0.20, 0.34, fwdZ))
                        * (1.0 - spoutMask);
          if (topGate > 0.01) {
            float uTop = -sideX * 0.88 + 0.5;
            float vTop = (fwdZ + 0.68) * 1.16;
            if (uTop > 0.01 && uTop < 0.99 && vTop > 0.01 && vTop < 0.99) {
              vec4 decal = texture2D(uFlankDecalMap, vec2(uTop, vTop));
              baseCol = mix(baseCol, decal.rgb, decal.a * topGate);
              wbEmissive += decal.rgb * (decal.a * topGate * 0.14);
            }
          }

          // 6. Subtle armored panel cutlines
          float panelA = 1.0 - smoothstep(0.0, 0.014, abs(upY - 0.48));
          float panelB = (1.0 - smoothstep(0.0, 0.012, abs(fwdZ + 0.22))) * smoothstep(0.05, 0.20, upY);
          wbSeamMask = clamp(max(panelA * 0.5, panelB * 0.42) * (1.0 - spoutMask), 0.0, 1.0);
          baseCol *= (1.0 - wbSeamMask * 0.55);

          diffuseColor.rgb = baseCol;
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.24, 0.44, wbCarbonMask);
        roughnessFactor = mix(roughnessFactor, 0.18, wbMetalMask);
        roughnessFactor = mix(roughnessFactor, 0.75, wbSeamMask);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(0.32, 0.85, wbMetalMask);
        metalnessFactor = mix(metalnessFactor, 0.26, wbCarbonMask);
        metalnessFactor *= (1.0 - wbSeamMask * 0.65);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += wbEmissive;`
      );
  };

  return mat;
}

/**
 * Tilt-rotor wing duct cowling material (`watering_bot_left_duct_mesh` & `watering_bot_right_duct_mesh`).
 * Positioned in centered uniform duct-pivot space: +Y is top, -Y is bottom, +Z is forward.
 * Projects crisp, non-mirrored "01 H2O" stickers onto the front, rear, and outer curved faces.
 */
function createWateringBotDuctMaterial(side: 'left' | 'right'): THREE.MeshPhysicalMaterial {
  const techTex = getBrushedTechTexture();
  const carbonTex = getHydroCarbonTexture();
  const wingBadgeTex = getHydroWingBadgeTexture();
  const ductCenterX = side === 'left' ? 2.42 : -2.42;
  const sideSign = side === 'left' ? 1.0 : -1.0;

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.42,
    roughness: 0.26,
    clearcoat: 0.92,
    clearcoatRoughness: 0.10,
    envMapIntensity: 1.75,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => `watering-bot-duct-cowling-v2-${side}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTechMap = { value: techTex };
    shader.uniforms.uCarbonMap = { value: carbonTex };
    shader.uniforms.uWingBadgeMap = { value: wingBadgeTex };
    shader.uniforms.uDuctCenterX = { value: ductCenterX };
    shader.uniforms.uSideSign = { value: sideSign };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDuctPos;
        varying vec3 vDuctNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vDuctPos = position;
        vDuctNorm = normal;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTechMap;
        uniform sampler2D uCarbonMap;
        uniform sampler2D uWingBadgeMap;
        uniform float uDuctCenterX;
        uniform float uSideSign;
        varying vec3 vDuctPos;
        varying vec3 vDuctNorm;

        vec3 ductTriplanar(sampler2D tex, vec3 pos, vec3 norm, float scale) {
          vec3 an = pow(abs(normalize(norm + vec3(1e-5))), vec3(4.0));
          an /= max(an.x + an.y + an.z, 1e-4);
          vec3 cx = texture2D(tex, pos.zy * scale).rgb;
          vec3 cy = texture2D(tex, pos.xz * scale).rgb;
          vec3 cz = texture2D(tex, pos.xy * scale).rgb;
          return cx * an.x + cy * an.y + cz * an.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 ductEmissive = vec3(0.0);
        {
          vec3 p = vDuctPos;
          vec3 n = normalize(vDuctNorm + vec3(1e-5));
          vec3 tech = ductTriplanar(uTechMap, p, n, 0.45);
          vec3 carb = ductTriplanar(uCarbonMap, p, n, 0.72);

          // Upper/mid ceramic-white aero shroud, lower deep ocean-cobalt & carbon exhaust skirt
          vec3 upperCol = vec3(0.87, 0.92, 0.97) * mix(vec3(1.0), tech * 1.12, 0.50);
          vec3 lowerCol = mix(vec3(0.06, 0.15, 0.29), carb * 1.15, 0.5);
          float topMask = smoothstep(-0.62, -0.38, p.y);
          vec3 col = mix(lowerCol, upperCol, topMask);

          // Crisp safety-amber tilt-rotor warning band along lower cowling lip (keeps mid-upper clear for stickers!)
          float amberBand = 1.0 - smoothstep(0.0, 0.14, abs(p.y + 0.66));
          float diagStripe = step(0.45, fract((p.x + p.z) * 0.95));
          vec3 hazardCol = mix(vec3(0.08, 0.11, 0.16), vec3(0.95, 0.62, 0.07), diagStripe);
          col = mix(col, hazardCol, amberBand * 0.90);

          // Glowing electric-cyan intake lip ring along top rim
          float topRim = smoothstep(0.62, 0.82, p.y);
          col = mix(col, vec3(0.22, 0.82, 1.0), topRim * 0.65);
          ductEmissive += vec3(0.05, 0.24, 0.36) * topRim;

          // Front (+Z), Rear (-Z), and Outer Side (+/-X) high-visibility "01 H2O" wing duct stickers
          float dx = p.x - uDuctCenterX;
          float vSticker = (p.y + 0.42) * 0.95;
          if (vSticker > 0.01 && vSticker < 0.99) {
            // Front face (+Z) — clearly visible from lab desk
            float frontMask = smoothstep(0.55, 0.75, n.z) * smoothstep(1.2, 1.8, p.z);
            if (frontMask > 0.01) {
              float uFront = dx * 0.23 + 0.5;
              if (uFront > 0.01 && uFront < 0.99) {
                vec4 b = texture2D(uWingBadgeMap, vec2(uFront, vSticker));
                col = mix(col, b.rgb, b.a * frontMask);
                ductEmissive += b.rgb * (b.a * frontMask * 0.14);
              }
            }
            // Rear face (-Z) — clearly visible while piloting in 3rd-person!
            float rearMask = smoothstep(0.55, 0.75, -n.z) * smoothstep(1.2, 1.8, -p.z);
            if (rearMask > 0.01) {
              float uRear = -dx * 0.23 + 0.5;
              if (uRear > 0.01 && uRear < 0.99) {
                vec4 b = texture2D(uWingBadgeMap, vec2(uRear, vSticker));
                col = mix(col, b.rgb, b.a * rearMask);
                ductEmissive += b.rgb * (b.a * rearMask * 0.14);
              }
            }
            // Outer rim (+/-X) — clearly visible from side profile!
            float outerMask = smoothstep(0.55, 0.75, n.x * uSideSign) * smoothstep(1.0, 1.8, dx * uSideSign);
            if (outerMask > 0.01) {
              float uOuter = (-p.z * uSideSign) * 0.21 + 0.5;
              if (uOuter > 0.01 && uOuter < 0.99) {
                vec4 b = texture2D(uWingBadgeMap, vec2(uOuter, vSticker));
                col = mix(col, b.rgb, b.a * outerMask);
                ductEmissive += b.rgb * (b.a * outerMask * 0.14);
              }
            }
          }

          diffuseColor.rgb = col;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += ductEmissive;`
      );
  };

  return mat;
}

/**
 * Spinning rotor blade material (`watering_bot_left_propeller_mesh` & `watering_bot_right_propeller_mesh`).
 * Centered at (0,0,0) in propeller-pivot space: dark carbon hub/blades with high-vis amber & cyan tips.
 */
function createWateringBotPropellerMaterial(): THREE.MeshPhysicalMaterial {
  const carbonTex = getHydroCarbonTexture();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.46,
    roughness: 0.30,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.65,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'watering-bot-propeller-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCarbonMap = { value: carbonTex };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPropPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPropPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uCarbonMap;
        varying vec3 vPropPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 propEmissive = vec3(0.0);
        {
          float r = length(vPropPos.xz);
          vec3 carb = texture2D(uCarbonMap, vPropPos.xz * 0.85).rgb;

          // Brushed titanium center spinner cap (r < 0.45)
          float hubMask = 1.0 - smoothstep(0.36, 0.48, r);
          // Safety-amber & electric-cyan high-visibility rotor tip rings
          float cyanBand = smoothstep(1.45, 1.55, r) * (1.0 - smoothstep(1.78, 1.88, r));
          float tipAmber = smoothstep(1.86, 1.98, r);

          vec3 col = carb * 1.18;
          col = mix(col, vec3(0.74, 0.80, 0.88), hubMask);
          col = mix(col, vec3(0.20, 0.82, 1.0), cyanBand);
          col = mix(col, vec3(0.96, 0.62, 0.07), tipAmber);

          propEmissive += vec3(0.06, 0.28, 0.44) * cyanBand;
          propEmissive += vec3(0.22, 0.12, 0.01) * tipAmber;
          diffuseColor.rgb = col;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += propEmissive;`
      );
  };

  return mat;
}

/**
 * Central wing spars & collar mounting frame (`polySurface3` central hull mesh).
 */
function createWateringBotWingSparMaterial(): THREE.MeshPhysicalMaterial {
  const techTex = getBrushedTechTexture();
  const carbonTex = getHydroCarbonTexture();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.56,
    roughness: 0.28,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.75,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'watering-bot-wing-spar-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTechMap = { value: techTex };
    shader.uniforms.uCarbonMap = { value: carbonTex };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSparPos;
        varying vec3 vSparNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSparPos = position;
        vSparNorm = normal;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTechMap;
        uniform sampler2D uCarbonMap;
        varying vec3 vSparPos;
        varying vec3 vSparNorm;

        vec3 sparTriplanar(sampler2D tex, vec3 pos, vec3 norm, float scale) {
          vec3 an = pow(abs(normalize(norm + vec3(1e-5))), vec3(4.0));
          an /= max(an.x + an.y + an.z, 1e-4);
          vec3 cx = texture2D(tex, pos.zy * scale).rgb;
          vec3 cy = texture2D(tex, pos.xz * scale).rgb;
          vec3 cz = texture2D(tex, pos.xy * scale).rgb;
          return cx * an.x + cy * an.y + cz * an.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 sparEmissive = vec3(0.0);
        {
          vec3 p = vSparPos;
          vec3 n = normalize(vSparNorm + vec3(1e-5));
          vec3 tech = sparTriplanar(uTechMap, p, n, 1.3);
          vec3 carb = sparTriplanar(uCarbonMap, p, n, 2.0);

          // Dark slate-titanium structural wing beams with ceramic-white leading edge & cyan conduit line
          vec3 col = mix(vec3(0.08, 0.17, 0.30) * tech * 1.25, carb * 1.15, 0.42);
          float topCap = smoothstep(0.05, 0.22, -p.z);
          col = mix(col, vec3(0.84, 0.90, 0.95) * tech * 1.06, topCap * 0.72);

          float conduitLine = 1.0 - smoothstep(0.0, 0.045, abs(p.y));
          col = mix(col, vec3(0.20, 0.80, 1.0), conduitLine * 0.75);
          sparEmissive += vec3(0.05, 0.26, 0.40) * conduitLine;

          diffuseColor.rgb = col;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += sparEmissive;`
      );
  };

  return mat;
}

/**
 * Pressurized transparent borosilicate glass water reservoir (`glass` material).
 * Uses cylindrical local-space projection (`z in [0.16..0.76]`) so calibrated H2O gauge ticks
 * and meniscus glow align cleanly across the full tank height with zero `transmission` FPS cost.
 */
function createWateringBotGlassTankMaterial(): THREE.MeshPhysicalMaterial {
  const gaugeTex = getTankGaugeTexture();
  const mat = new THREE.MeshPhysicalMaterial({
    name: 'WateringBotHydroGlassMat',
    color: 0xffffff,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    metalness: 0.14,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.15,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'watering-bot-hydro-glass-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGaugeMap = { value: gaugeTex };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTankPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTankPos = position;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uGaugeMap;
        varying vec3 vTankPos;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 tankEmissive = vec3(0.0);
        {
          // Cylindrical unwrap around local Z axis (z=0.16 top of glass -> v=1, z=0.76 bottom -> v=0)
          float uCyl = fract(atan(vTankPos.y, vTankPos.x) / 6.2831853 + 0.5);
          float vCyl = clamp(1.0 - (vTankPos.z - 0.155) / 0.61, 0.01, 0.99);
          vec3 gaugeCol = texture2D(uGaugeMap, vec2(uCyl, vCyl)).rgb;
          diffuseColor.rgb = gaugeCol;
          // Subtle internal cyan-aqua luminescence inside pressurized water tank
          tankEmissive = gaugeCol * 0.42;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += tankEmissive;`
      );
  };

  return mat;
}

/**
 * Glowing cyberpunk OLED robotic eyes (`pPlane1`, `pPlane2`).
 */
function createWateringBotEyeMaterial(): THREE.MeshPhysicalMaterial {
  const eyeTex = getOledEyeTexture();
  return new THREE.MeshPhysicalMaterial({
    name: 'WateringBotOledEyeMat',
    map: eyeTex,
    emissive: 0xffffff,
    emissiveMap: eyeTex,
    emissiveIntensity: 1.35,
    metalness: 0.18,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
    side: THREE.DoubleSide,
  });
}

/**
 * Anodized electric-aqua intake trim rings (`Material` on `polySurface3`) with triplanar brushed grain.
 */
function createWateringBotAquaTrimMaterial(): THREE.MeshPhysicalMaterial {
  const techTex = getBrushedTechTexture();
  const mat = new THREE.MeshPhysicalMaterial({
    name: 'WateringBotAquaTrimMat',
    color: 0xffffff,
    emissive: 0x0284c7,
    emissiveIntensity: 0.34,
    metalness: 0.80,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.10,
    envMapIntensity: 1.9,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'watering-bot-aqua-trim-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTechMap = { value: techTex };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTrimPos;
        varying vec3 vTrimNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTrimPos = position;
        vTrimNorm = normal;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTechMap;
        varying vec3 vTrimPos;
        varying vec3 vTrimNorm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 an = pow(abs(normalize(vTrimNorm + vec3(1e-5))), vec3(4.0));
          an /= max(an.x + an.y + an.z, 1e-4);
          float s = 2.6;
          vec3 g = texture2D(uTechMap, vTrimPos.zy * s).rgb * an.x
                 + texture2D(uTechMap, vTrimPos.xz * s).rgb * an.y
                 + texture2D(uTechMap, vTrimPos.xy * s).rgb * an.z;
          diffuseColor.rgb = vec3(0.18, 0.84, 0.96) * mix(vec3(1.0), g * 1.15, 0.55);
        }`
      );
  };
  return mat;
}

/**
 * Machined anodized brass / hydro-gold rear valve & pressure hardware (`Material.001`) with triplanar grain.
 */
function createWateringBotBrassValveMaterial(): THREE.MeshPhysicalMaterial {
  const techTex = getBrushedTechTexture();
  const mat = new THREE.MeshPhysicalMaterial({
    name: 'WateringBotBrassValveMat',
    color: 0xffffff,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.95,
    side: THREE.DoubleSide,
  });

  mat.customProgramCacheKey = () => 'watering-bot-brass-valve-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTechMap = { value: techTex };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBrassPos;
        varying vec3 vBrassNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBrassPos = position;
        vBrassNorm = normal;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTechMap;
        varying vec3 vBrassPos;
        varying vec3 vBrassNorm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 an = pow(abs(normalize(vBrassNorm + vec3(1e-5))), vec3(4.0));
          an /= max(an.x + an.y + an.z, 1e-4);
          float s = 4.2;
          vec3 g = texture2D(uTechMap, vBrassPos.zy * s).rgb * an.x
                 + texture2D(uTechMap, vBrassPos.xz * s).rgb * an.y
                 + texture2D(uTechMap, vBrassPos.xy * s).rgb * an.z;
          diffuseColor.rgb = vec3(0.92, 0.68, 0.18) * mix(vec3(1.0), g * 1.12, 0.55);
        }`
      );
  };
  return mat;
}

/**
 * Applies the full procedural Cyberpunk Hydro-Bot PBR texture & livery suite to a prepared
 * Watering Bot instance (after `rigWateringBotRotors` has split out ducts and propellers).
 */
export function applyWateringBotTextures(
  botInstance: THREE.Group,
  onMeshMaterialAssigned?: (mesh: THREE.Mesh, mat: THREE.Material | THREE.Material[]) => void
): void {
  // Reuse one material per role within this instance to minimize shader switches & draw overhead
  let hullMat: THREE.MeshPhysicalMaterial | null = null;
  let leftDuctMat: THREE.MeshPhysicalMaterial | null = null;
  let rightDuctMat: THREE.MeshPhysicalMaterial | null = null;
  let propMat: THREE.MeshPhysicalMaterial | null = null;
  let sparMat: THREE.MeshPhysicalMaterial | null = null;
  let glassMat: THREE.MeshPhysicalMaterial | null = null;
  let eyeMat: THREE.MeshPhysicalMaterial | null = null;
  let aquaTrimMat: THREE.MeshPhysicalMaterial | null = null;
  let brassMat: THREE.MeshPhysicalMaterial | null = null;

  const resolveForMeshAndMat = (mesh: THREE.Mesh, origMat: THREE.Material): THREE.Material => {
    const meshName = (mesh.name || '').toLowerCase();
    const parentName = (mesh.parent?.name || '').toLowerCase();
    const matName = (origMat.name || '').toLowerCase();

    // 1. Front OLED Eyes
    if (matName.includes('eye') || meshName.includes('pplane') || parentName.includes('eye')) {
      if (!eyeMat) eyeMat = createWateringBotEyeMaterial();
      return eyeMat;
    }

    // 2. Pressurized Glass Water Reservoir
    if (
      matName.includes('glass') ||
      ('transmission' in origMat && (origMat as THREE.MeshPhysicalMaterial).transmission > 0)
    ) {
      if (!glassMat) glassMat = createWateringBotGlassTankMaterial();
      return glassMat;
    }

    // 3. Machined Brass Rear Valve (`Material.001`)
    if (matName === 'material.001' || matName.includes('brass') || matName.includes('gold')) {
      if (!brassMat) brassMat = createWateringBotBrassValveMaterial();
      return brassMat;
    }

    // 4. Anodized Aqua-Teal Intake Manifolds (`Material` on `polySurface3`)
    if (matName === 'material') {
      if (!aquaTrimMat) aquaTrimMat = createWateringBotAquaTrimMaterial();
      return aquaTrimMat;
    }

    // 5. Spinning Rotor Propellers (split out by rigWateringBotRotors)
    if (meshName.includes('propeller')) {
      if (!propMat) propMat = createWateringBotPropellerMaterial();
      return propMat;
    }

    // 6. Tilt-Rotor Duct Cowlings (split out by rigWateringBotRotors)
    if (meshName.includes('duct')) {
      if (meshName.includes('right')) {
        if (!rightDuctMat) rightDuctMat = createWateringBotDuctMaterial('right');
        return rightDuctMat;
      }
      if (!leftDuctMat) leftDuctMat = createWateringBotDuctMaterial('left');
      return leftDuctMat;
    }

    // 7. Central Wing Collar / Spars (`polySurface3`)
    if (meshName.includes('polysurface') || parentName.includes('polysurface')) {
      if (!sparMat) sparMat = createWateringBotWingSparMaterial();
      return sparMat;
    }

    // 8. Primary Chassis Dome & Nozzle Spout (`watering_bot`)
    if (!hullMat) hullMat = createWateringBotHullMaterial();
    return hullMat;
  };

  botInstance.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    if (obj.material) {
      obj.material = Array.isArray(obj.material)
        ? obj.material.map((m) => resolveForMeshAndMat(obj, m))
        : resolveForMeshAndMat(obj, obj.material);
    }

    if (onMeshMaterialAssigned) {
      onMeshMaterialAssigned(obj, obj.material);
    }
  });
}
