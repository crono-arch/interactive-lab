import * as THREE from 'three';

export type GrimeSurfaceRole = 'floor' | 'wall' | 'machinery' | 'glass';

export interface CyberpunkGrimeDecorHandle {
  group: THREE.Group;
  timeUniform: { value: number };
  disposables: Array<THREE.Material | THREE.Texture | THREE.BufferGeometry>;
}

let sharedFloorDetailTex: THREE.CanvasTexture | null = null;
let sharedWallDetailTex: THREE.CanvasTexture | null = null;
let sharedGrimeNoiseTex: THREE.DataTexture | null = null;

/**
 * Generates a seamless tileable 256x256 RGBA noise texture once on startup so
 * lab floor/wall/machinery/glass shaders perform 1–2 hardware texture lookups
 * instead of 7+ per-pixel 4-octave procedural FBM evaluations (~85–90% less ALU).
 * Channels: R = macro FBM, G = mid FBM, B = fine grit/scratches, A = puddle/streak FBM.
 */
function getSharedGrimeNoiseTexture(): THREE.DataTexture {
  if (sharedGrimeNoiseTex) return sharedGrimeNoiseTex;

  const size = 256;
  const data = new Uint8Array(size * size * 4);

  const hash2 = (ix: number, iy: number, period: number, seed: number): number => {
    const wx = ((ix % period) + period) % period;
    const wy = ((iy % period) + period) % period;
    let h = Math.imul(wx, 374761393) ^ Math.imul(wy, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  const tileNoise = (u: number, v: number, period: number, seed: number): number => {
    const x = u * period;
    const y = v * period;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, period, seed);
    const b = hash2(ix + 1, iy, period, seed);
    const c = hash2(ix, iy + 1, period, seed);
    const d = hash2(ix + 1, iy + 1, period, seed);
    const ab = a + (b - a) * sx;
    const cd = c + (d - c) * sx;
    return ab + (cd - ab) * sy;
  };

  const tileFbm = (u: number, v: number, basePeriod: number, octaves: number, seed: number): number => {
    let val = 0;
    let amp = 0.5;
    let norm = 0;
    let p = basePeriod;
    for (let o = 0; o < octaves; o++) {
      val += amp * tileNoise(u, v, p, seed + o * 31);
      norm += amp;
      amp *= 0.5;
      p *= 2;
    }
    return val / norm;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const r = tileFbm(u, v, 8, 4, 11);
      const g = tileFbm(u, v, 16, 3, 53);
      const b = tileFbm(u, v, 32, 2, 97);
      const a = tileFbm(u, v, 10, 4, 149);
      data[idx] = Math.min(255, Math.max(0, Math.round(r * 255)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g * 255)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b * 255)));
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  sharedGrimeNoiseTex = tex;
  return tex;
}

/**
 * Generates a crisp 1024x1024 seamlessly tileable cyberpunk industrial steel-deck & concrete map
 * (midnight-slate armored deck plates, corner hex bolts, recessed tech channels, micro-knurl ribs,
 * cracks, grease stains, boot scuffs, drag scratches, and oil splatters) sampled in world XZ space.
 */
function getWorldFloorDetailTexture(): THREE.CanvasTexture {
  if (sharedFloorDetailTex) return sharedFloorDetailTex;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep cyberpunk midnight-slate industrial deck base harmonizing with the window loading screen
  ctx.fillStyle = '#243247';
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

  // 1. Subtle blueprint micro-grid & anti-slip industrial deck texture
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let p = 0; p < size; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 2. Broad mottled soot, damp oil grime & weathered steel patina
  for (let i = 0; i < 82; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 45 + rand() * 145;
    const kind = rand();
    drawWrapped((ox, oy) => {
      const g = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.08, cx + ox, cy + oy, r);
      if (kind < 0.56) {
        g.addColorStop(0, `rgba(6, 11, 20, ${0.42 + rand() * 0.28})`);
        g.addColorStop(0.55, `rgba(12, 20, 34, ${0.20 + rand() * 0.16})`);
        g.addColorStop(1, 'rgba(6, 11, 20, 0)');
      } else if (kind < 0.80) {
        g.addColorStop(0, `rgba(74, 42, 20, ${0.26 + rand() * 0.18})`);
        g.addColorStop(0.6, `rgba(42, 26, 18, ${0.12 + rand() * 0.10})`);
        g.addColorStop(1, 'rgba(42, 26, 18, 0)');
      } else {
        g.addColorStop(0, `rgba(72, 102, 134, ${0.16 + rand() * 0.12})`);
        g.addColorStop(1, 'rgba(72, 102, 134, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // 3. Modular armored 2x2 floor plates with recessed seams, cyan-steel bevels, corner bolts & tech channels
  const step = size / 2;
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const px = gx * step;
      const py = gy * step;

      // Subtle inset inner deck plate frame
      ctx.strokeStyle = 'rgba(8, 13, 24, 0.72)';
      ctx.lineWidth = 4;
      ctx.strokeRect(px + 22, py + 22, step - 44, step - 44);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 25, py + 25, step - 50, step - 50);

      // Recessed center maintenance cross-hair notches
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.fillRect(px + step * 0.5 - 18, py + 12, 36, 3);
      ctx.fillRect(px + step * 0.5 - 18, py + step - 15, 36, 3);
      ctx.fillRect(px + 12, py + step * 0.5 - 18, 3, 36);
      ctx.fillRect(px + step - 15, py + step * 0.5 - 18, 3, 36);

      // Corner industrial hex bolts
      const boltOffs = [
        [38, 38],
        [step - 38, 38],
        [38, step - 38],
        [step - 38, step - 38],
      ];
      for (const [bx, by] of boltOffs) {
        ctx.fillStyle = 'rgba(5, 9, 16, 0.85)';
        ctx.beginPath();
        ctx.arc(px + bx, py + by, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
        ctx.beginPath();
        ctx.arc(px + bx - 1.2, py + by - 1.2, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle worn amber industrial stencil tick on alternating plates
      if ((gx + gy) % 2 === 0) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
        ctx.fillRect(px + 56, py + 34, 42, 5);
        ctx.fillRect(px + 104, py + 34, 14, 5);
      }
    }
  }

  // Major slab expansion joints with packed grime halos & crisp recessed steel grooves
  for (let g = 0; g < size; g += step) {
    const hGrad = ctx.createLinearGradient(0, g - 28, 0, g + 28);
    hGrad.addColorStop(0, 'rgba(4, 8, 14, 0)');
    hGrad.addColorStop(0.5, 'rgba(4, 8, 14, 0.65)');
    hGrad.addColorStop(1, 'rgba(4, 8, 14, 0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, g - 28, size, 56);

    const vGrad = ctx.createLinearGradient(g - 28, 0, g + 28, 0);
    vGrad.addColorStop(0, 'rgba(4, 8, 14, 0)');
    vGrad.addColorStop(0.5, 'rgba(4, 8, 14, 0.65)');
    vGrad.addColorStop(1, 'rgba(4, 8, 14, 0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(g - 28, 0, 56, size);

    ctx.fillStyle = 'rgba(3, 6, 12, 0.94)';
    ctx.fillRect(0, g - 3.5, size, 7);
    ctx.fillRect(g - 3.5, 0, 7, size);

    ctx.fillStyle = 'rgba(125, 211, 252, 0.20)';
    ctx.fillRect(0, g + 3.5, size, 1.8);
    ctx.fillRect(g + 3.5, 0, 1.8, size);
  }

  // 4. Sharp branching deck fractures & stress cracks
  for (let c = 0; c < 14; c++) {
    let x = rand() * size;
    let y = rand() * size;
    let ang = rand() * Math.PI * 2;
    const segs = 6 + Math.floor(rand() * 9);
    ctx.strokeStyle = `rgba(4, 7, 12, ${0.55 + rand() * 0.35})`;
    ctx.lineWidth = 1.1 + rand() * 1.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < segs; k++) {
      ang += (rand() - 0.5) * 1.05;
      x += Math.cos(ang) * (12 + rand() * 26);
      y += Math.sin(ang) * (12 + rand() * 26);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 5. Heavy boot scuffs, crate drag scratches & metallic wear streaks
  for (let i = 0; i < 88; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 24 + rand() * 105;
    const isMetalScratch = rand() > 0.64;
    ctx.strokeStyle = isMetalScratch
      ? `rgba(148, 184, 214, ${0.15 + rand() * 0.16})`
      : `rgba(5, 8, 14, ${0.28 + rand() * 0.30})`;
    ctx.lineWidth = isMetalScratch ? 1.1 + rand() * 1.6 : 4 + rand() * 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // 6. Fine metallic pitting, grit & dark oil drip splatters
  for (let i = 0; i < 850; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.9 + rand() * 3.8;
    const dark = rand() > 0.28;
    ctx.fillStyle = dark
      ? `rgba(4, 7, 13, ${0.24 + rand() * 0.45})`
      : `rgba(120, 152, 184, ${0.13 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedFloorDetailTex = tex;
  return tex;
}

/**
 * Generates a crisp 1024x1024 seamlessly tileable cyberpunk bulkhead armor wall texture
 * (midnight-navy steel plates, chamfered panel seams, ventilation louvers, conduit channels,
 * corner rivets, subtle cyan blueprint framing & weathered industrial grime) matching the
 * observation window loading screen aesthetic.
 */
function getWorldWallCyberpunkTexture(): THREE.CanvasTexture {
  if (sharedWallDetailTex) return sharedWallDetailTex;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep midnight-slate architectural bulkhead base matching #091223 loading screen
  ctx.fillStyle = '#1e2c42';
  ctx.fillRect(0, 0, size, size);

  let s = 84219;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // 1. Subtle brushed horizontal armor-steel grain
  for (let y = 0; y < size; y += 3) {
    const alpha = 0.03 + rand() * 0.04;
    ctx.fillStyle = rand() > 0.5 ? `rgba(148, 188, 224, ${alpha})` : `rgba(4, 9, 18, ${alpha * 1.4})`;
    ctx.fillRect(0, y, size, 2);
  }

  // 2. Faint blueprint technical grid matching the loading screen HUD
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
  ctx.lineWidth = 1;
  for (let p = 0; p < size; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 3. Asymmetric architectural cyberpunk bulkhead armor modules (2 columns x 2 stacked bays)
  const cols = [0, 512];
  const rows = [
    { y: 0, h: 384 },
    { y: 384, h: 640 },
  ];

  for (let c = 0; c < cols.length; c++) {
    for (let r = 0; r < rows.length; r++) {
      const px = cols[c];
      const py = rows[r].y;
      const pw = 512;
      const ph = rows[r].h;

      // Subtle per-panel tone shift for authentic modular steel plating
      ctx.fillStyle = (c + r) % 2 === 0 ? 'rgba(12, 20, 34, 0.24)' : 'rgba(34, 52, 78, 0.18)';
      ctx.fillRect(px + 8, py + 8, pw - 16, ph - 16);

      // Chamfered inner armor bevel frame
      ctx.strokeStyle = 'rgba(5, 9, 18, 0.82)';
      ctx.lineWidth = 5;
      ctx.strokeRect(px + 18, py + 18, pw - 36, ph - 36);

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 22, py + 22, pw - 44, ph - 44);

      // Corner technical bracket marks (echoing the loading screen's corner HUD brackets)
      const br = 22;
      const bx0 = px + 34;
      const by0 = py + 34;
      const bx1 = px + pw - 34;
      const by1 = py + ph - 34;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
      ctx.lineWidth = 2.5;
      const bCorners: Array<[number, number, number, number]> = [
        [bx0, by0, 1, 1],
        [bx1, by0, -1, 1],
        [bx0, by1, 1, -1],
        [bx1, by1, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of bCorners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * br);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * br, cy);
        ctx.stroke();
      }

      // Corner fasteners / rivets
      const rivets = [
        [px + 30, py + 30],
        [px + pw - 30, py + 30],
        [px + 30, py + ph - 30],
        [px + pw - 30, py + ph - 30],
      ];
      for (const [rx, ry] of rivets) {
        ctx.fillStyle = 'rgba(4, 8, 16, 0.88)';
        ctx.beginPath();
        ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(148, 184, 214, 0.36)';
        ctx.beginPath();
        ctx.arc(rx - 1, ry - 1, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Recessed louver vents on upper-right & lower-left panels
      if ((c + r) % 2 === 1) {
        const vx = px + 72;
        const vy = py + ph * 0.5 - 54;
        const vw = pw - 144;
        ctx.fillStyle = 'rgba(5, 9, 17, 0.58)';
        ctx.fillRect(vx - 8, vy - 10, vw + 16, 118);
        for (let lv = 0; lv < 7; lv++) {
          const ly = vy + lv * 15;
          ctx.fillStyle = 'rgba(3, 6, 12, 0.92)';
          ctx.fillRect(vx, ly, vw, 7);
          ctx.fillStyle = 'rgba(100, 148, 188, 0.22)';
          ctx.fillRect(vx, ly + 7, vw, 2);
        }
      } else {
        // Vertical recessed conduit channel + subtle amber caution barcode
        ctx.fillStyle = 'rgba(5, 10, 18, 0.65)';
        ctx.fillRect(px + pw - 96, py + 44, 24, ph - 88);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.fillRect(px + pw - 86, py + 52, 4, ph - 104);

        // Industrial amber micro-bars
        ctx.fillStyle = 'rgba(245, 158, 11, 0.30)';
        ctx.fillRect(px + 54, py + ph - 66, 52, 6);
        ctx.fillRect(px + 114, py + ph - 66, 18, 6);
        ctx.fillRect(px + 138, py + ph - 66, 8, 6);
      }
    }
  }

  // 4. Deep structural bulkhead divider channels
  const vDivs = [0, 512];
  const hDivs = [0, 384];
  for (const vx of vDivs) {
    ctx.fillStyle = 'rgba(3, 6, 12, 0.95)';
    ctx.fillRect(vx - 4, 0, 8, size);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.18)';
    ctx.fillRect(vx + 4, 0, 2, size);
  }
  for (const hy of hDivs) {
    ctx.fillStyle = 'rgba(3, 6, 12, 0.95)';
    ctx.fillRect(0, hy - 4, size, 8);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.18)';
    ctx.fillRect(0, hy + 4, size, 2);
  }

  // 5. Cyberpunk weathering: subtle vertical oil/condensation streaks & edge scuffs
  for (let i = 0; i < 42; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sh = 60 + rand() * 210;
    const sw = 4 + rand() * 14;
    const grad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    grad.addColorStop(0, `rgba(4, 8, 15, ${0.24 + rand() * 0.22})`);
    grad.addColorStop(1, 'rgba(4, 8, 15, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, sw, sh);
  }

  for (let i = 0; i < 70; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 18 + rand() * 65;
    const ang = (rand() - 0.5) * 0.45;
    ctx.strokeStyle = `rgba(148, 188, 224, ${0.09 + rand() * 0.12})`;
    ctx.lineWidth = 1 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedWallDetailTex = tex;
  return tex;
}

/**
 * Enhances a main-level MeshStandardMaterial / MeshPhysicalMaterial with world-space triplanar
 * cyberpunk bulkhead armor plating, recessed cyan/amber conduit accents, weathered grime,
 * oil puddles, and realistic wet/matte PBR roughness contrast — harmonizing the general lab
 * room with the panoramic observation window loading screen.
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
    mat.roughness = Math.max(mat.roughness, 0.72);
    mat.metalness = Math.max(mat.metalness, 0.26);
    mat.envMapIntensity = 1.55;
  } else if (role === 'wall') {
    mat.roughness = Math.max(mat.roughness, 0.62);
    mat.metalness = Math.max(mat.metalness, 0.36);
    mat.envMapIntensity = 1.45;
  } else if (role === 'machinery') {
    mat.roughness = Math.max(mat.roughness, 0.44);
    mat.metalness = Math.max(mat.metalness, 0.54);
    mat.envMapIntensity = 1.55;
  }

  const cacheKey = `cyberpunk-grime-${role}-v4`;
  mat.customProgramCacheKey = () => cacheKey;
  const floorDetailTex = role === 'floor' ? getWorldFloorDetailTexture() : null;
  const wallDetailTex = role === 'wall' ? getWorldWallCyberpunkTexture() : null;
  const noiseTex = getSharedGrimeNoiseTexture();

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrimeNoiseMap = { value: noiseTex };
    if (floorDetailTex) {
      shader.uniforms.uFloorDetailMap = { value: floorDetailTex };
    }
    if (wallDetailTex) {
      shader.uniforms.uWallDetailMap = { value: wallDetailTex };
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
          uniform sampler2D uGrimeNoiseMap;
          varying vec3 vGrimeWorldPos;
          varying vec3 vGrimeWorldNormal;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float gFloorDetailR = 0.45;
          float gFloorPuddle = 0.0;
          float gFloorDust = 0.5;
          float gFloorWearBreak = 0.5;
          {
            vec2 wp = vGrimeWorldPos.xz;

            // Sample crisp 1024px cyberpunk armored deck texture in world space (zero UV stretch)
            vec3 detailA = texture2D(uFloorDetailMap, wp * 0.145).rgb;
            vec3 detailB = texture2D(uFloorDetailMap, wp * 0.068 + vec2(0.37, 0.61)).rgb;
            vec3 floorDetail = mix(detailA, detailB, 0.30);
            gFloorDetailR = detailA.r;

            // Pre-baked multi-scale RGBA noise (replaces 7 procedural 4-octave FBM loops per pixel)
            vec4 nMacro = texture2D(uGrimeNoiseMap, wp * 0.022 + vec2(0.13, 0.71));
            vec4 nFine = texture2D(uGrimeNoiseMap, wp * 0.064 + vec2(0.41, 0.19));
            float macroGrime = nMacro.r;
            float midDirt = nMacro.g;
            float fineGrit = nFine.b;
            float puddleNoise = nMacro.a;
            float puddleMask = smoothstep(0.49, 0.67, puddleNoise);

            gFloorPuddle = puddleMask;
            gFloorDust = nFine.g;
            gFloorWearBreak = smoothstep(0.28, 0.72, nFine.a);

            // Wall-perimeter & corner grime buildup along main hall edges & doorway threshold
            float edgeDirt =
              smoothstep(-6.2, -10.4, wp.x) +
              smoothstep(31.5, 37.8, wp.x) +
              smoothstep(-8.2, -12.6, wp.y) +
              smoothstep(8.2, 12.6, wp.y) * step(wp.y, 13.5);
            edgeDirt = clamp(edgeDirt * 0.88, 0.0, 1.0);

            // Deep midnight-slate steel deck base harmonized with the window loading screen (#091223)
            vec3 cyberDeckBase = mix(vec3(0.11, 0.16, 0.24), diffuseColor.rgb * 0.36 + vec3(0.04, 0.07, 0.12), 0.35);
            vec3 baseTone = cyberDeckBase * (0.45 + floorDetail * 2.15) * (0.80 + 0.28 * fineGrit);

            vec3 sootCol = vec3(0.015, 0.024, 0.040);
            vec3 rustStain = vec3(0.16, 0.082, 0.042);
            vec3 oilSheen = vec3(0.014, 0.040, 0.068);

            float dirtFactor = clamp(
              smoothstep(0.30, 0.75, macroGrime) * 0.56 +
              smoothstep(0.38, 0.82, midDirt) * 0.28 +
              edgeDirt * 0.52,
              0.0,
              0.84
            );
            float rustPatch = smoothstep(0.56, 0.78, nFine.r) * 0.48;

            vec3 col = mix(baseTone, sootCol, dirtFactor);
            col = mix(col, rustStain, rustPatch * (0.38 + edgeDirt * 0.55));
            col = mix(col, oilSheen, puddleMask * 0.62);

            // Iridescent cyan/magenta neon oil-film sheen inside wet puddles
            float iridWave = sin(wp.x * 2.4 + wp.y * 1.9 + puddleNoise * 10.0);
            vec3 iridTint = mix(vec3(0.08, 0.34, 0.48), vec3(0.34, 0.09, 0.34), 0.5 + 0.5 * iridWave);
            col += iridTint * puddleMask * 0.22;

            diffuseColor.rgb = col;
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(clamp(0.56 + gFloorDust * 0.28 + (0.45 - gFloorDetailR) * 0.24, 0.38, 0.94), 0.06, gFloorPuddle);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            // Subtle recessed cyan data-grid glow in deck seam intersections across the main lab floor
            vec2 gCell = abs(fract(vGrimeWorldPos.xz * 0.145) - 0.5);
            float seamPulse = smoothstep(0.488, 0.499, max(gCell.x, gCell.y));
            float nodeCorner = smoothstep(0.42, 0.50, min(gCell.x, gCell.y));
            totalEmissiveRadiance += vec3(0.06, 0.32, 0.52) * (seamPulse * 0.09 + nodeCorner * 0.22) * gFloorWearBreak;
          }`
        );
    } else if (role === 'wall') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uWallDetailMap;
          uniform sampler2D uGrimeNoiseMap;
          varying vec3 vGrimeWorldPos;
          varying vec3 vGrimeWorldNormal;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float gWallPanelB = 0.4;
          float gWallDamp = 0.0;
          float gWallBaseNoise = 0.5;
          float gWallGritFade = 0.8;
          {
            // Triplanar projection coordinates along dominant wall/ceiling face
            vec3 an = abs(vGrimeWorldNormal);
            bool isCeilingOrHorizontal = an.y > 0.72;
            vec2 wallUV = an.x > an.z ? vGrimeWorldPos.zy : vGrimeWorldPos.xy;
            if (isCeilingOrHorizontal) wallUV = vGrimeWorldPos.xz;
            float hY = vGrimeWorldPos.y;

            // Sample high-res cyberpunk bulkhead armor texture in world space (zero stretching)
            vec2 sampleUV = isCeilingOrHorizontal ? wallUV * 0.16 : vec2(wallUV.x * 0.20, hY * 0.22);
            vec3 wallTex = texture2D(uWallDetailMap, sampleUV).rgb;
            gWallPanelB = wallTex.b;

            // Pre-baked RGBA noise lookups (replaces 5 procedural FBM loops per wall pixel)
            vec4 nWall = texture2D(uGrimeNoiseMap, wallUV * 0.042 + vec2(0.27, 0.63));
            vec4 nStreak = texture2D(uGrimeNoiseMap, vec2(wallUV.x * 0.19, hY * 0.028 + 0.35));

            // Baseboard splash-grime & lower scuffed armor band (Y: 0 .. 1.8m)
            float floorBandNoise = nWall.g;
            float lowerGrime = isCeilingOrHorizontal ? 0.0 : smoothstep(2.0, -0.1, hY + (floorBandNoise - 0.5) * 1.0);

            // Overhead water leaks & vertical rust-oil drip streaks descending from ceiling
            float streakCol = nStreak.a;
            float fineDrip = nStreak.b;
            float topLeakMask = isCeilingOrHorizontal ? 0.0 : smoothstep(3.2, 8.9, hY + (streakCol - 0.45) * 4.0);
            float dripStreaks = smoothstep(0.48, 0.76, streakCol * 0.72 + fineDrip * 0.35) * topLeakMask;

            float wallNoise = nWall.r;
            float microGrain = nWall.b;
            gWallBaseNoise = nWall.g;
            gWallDamp = isCeilingOrHorizontal ? 0.0 : smoothstep(0.55, 0.76, streakCol) * smoothstep(2.5, 8.8, hY);
            gWallGritFade = 0.62 + 0.38 * nWall.b;

            // Harmonized midnight-navy cyberpunk steel palette matching the observation window loading screen
            vec3 cyberWallBase = isCeilingOrHorizontal
              ? vec3(0.055, 0.088, 0.145)
              : mix(vec3(0.095, 0.148, 0.235), diffuseColor.rgb * 0.28 + vec3(0.05, 0.08, 0.14), 0.30);

            vec3 weatheredBase = cyberWallBase * (0.42 + wallTex * 2.35) * (0.84 + 0.24 * microGrain);
            vec3 sootDark = vec3(0.012, 0.020, 0.036);
            vec3 rustColor = vec3(0.17, 0.082, 0.040);
            vec3 dampCyanTint = vec3(0.026, 0.068, 0.092);

            vec3 col = weatheredBase;
            col = mix(col, sootDark, clamp(lowerGrime * 0.62 + smoothstep(0.48, 0.86, wallNoise) * 0.32, 0.0, 0.76));
            col = mix(col, dampCyanTint, lowerGrime * smoothstep(0.42, 0.75, floorBandNoise) * 0.38);
            col = mix(col, rustColor, dripStreaks * 0.56);
            col = mix(col, sootDark, dripStreaks * 0.28);

            // Recessed dark dado rail channel at Y ~ 1.42m framing the glowing cyan filament
            if (!isCeilingOrHorizontal) {
              float dadoGroove = 1.0 - smoothstep(0.08, 0.14, abs(hY - 1.42));
              float upperBeam = 1.0 - smoothstep(0.12, 0.20, abs(hY - 7.95));
              col = mix(col, vec3(0.012, 0.020, 0.035), clamp(dadoGroove * 0.85 + upperBeam * 0.75, 0.0, 0.88));
            }

            diffuseColor.rgb = col;
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(clamp(0.44 + gWallBaseNoise * 0.34 + (0.4 - gWallPanelB) * 0.22, 0.34, 0.88), 0.18, gWallDamp);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            vec3 ean = abs(vGrimeWorldNormal);
            if (ean.y < 0.45) {
              float wallCoord = ean.x > ean.z ? vGrimeWorldPos.z : vGrimeWorldPos.x;
              float ey = vGrimeWorldPos.y;

              // Electric cyan recessed dado conduit strip (Y = 1.42m) with modular panel breaks
              float cyanLine = 1.0 - smoothstep(0.016, 0.036, abs(ey - 1.42));
              float cyanSeg = smoothstep(0.04, 0.09, abs(fract(wallCoord * 0.20) - 0.5));
              vec3 cyanGlow = vec3(0.14, 0.70, 0.98) * cyanLine * cyanSeg * gWallGritFade * 0.78;

              // Subtle industrial amber telemetry dashes along upper bulkhead beam (Y = 7.95m)
              float amberLine = 1.0 - smoothstep(0.022, 0.046, abs(ey - 7.95));
              float amberDash = step(0.68, fract(wallCoord * 0.25));
              vec3 amberGlow = vec3(0.96, 0.58, 0.06) * amberLine * amberDash * gWallGritFade * 0.65;

              totalEmissiveRadiance += cyanGlow + amberGlow;
            }
          }`
        );
    } else if (role === 'machinery') {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uGrimeNoiseMap;
          varying vec3 vGrimeWorldPos;
          varying vec3 vGrimeWorldNormal;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float gMachGrease = 0.45;
          {
            vec3 an = abs(vGrimeWorldNormal);
            vec2 muv = an.y > 0.65 ? vGrimeWorldPos.xz : (an.x > an.z ? vGrimeWorldPos.zy : vGrimeWorldPos.xy);
            vec4 nMach = texture2D(uGrimeNoiseMap, muv * 0.11 + vec2(0.19, 0.57));
            float grease = nMach.r;
            gMachGrease = grease;
            float scratches = texture2D(uGrimeNoiseMap, vec2(muv.x * 0.42, muv.y * 0.08)).b;
            float scratchLine = smoothstep(0.76, 0.92, scratches) * smoothstep(0.32, 0.75, grease);
            float lowGrease = smoothstep(1.35, 0.0, vGrimeWorldPos.y);

            // Cohesive gunmetal-slate cyberpunk chassis matching the lab armor & loading screen
            vec3 col = mix(diffuseColor.rgb * 0.72, vec3(0.095, 0.145, 0.225), 0.42);
            vec3 grimeTint = vec3(0.016, 0.024, 0.038);
            vec3 rustEdge = vec3(0.20, 0.095, 0.042);
            vec3 bareSteel = vec3(0.44, 0.56, 0.68);

            col = mix(col, grimeTint, clamp(smoothstep(0.46, 0.84, grease) * 0.46 + lowGrease * 0.42, 0.0, 0.70));
            col = mix(col, rustEdge, lowGrease * smoothstep(0.52, 0.82, grease) * 0.36);
            col = mix(col, bareSteel, scratchLine * 0.38);
            diffuseColor.rgb = col;
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(0.28 + gMachGrease * 0.46, 0.20, 0.84);`
        );
    } else if (role === 'glass') {
      // Subtle edge condensation/grime smudges around window borders while keeping center clear
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uGrimeNoiseMap;
          varying vec3 vGrimeWorldPos;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            float edgeY = smoothstep(2.2, 0.1, vGrimeWorldPos.y) + smoothstep(7.2, 9.3, vGrimeWorldPos.y);
            float streak = texture2D(uGrimeNoiseMap, vec2(vGrimeWorldPos.x * 0.15, vGrimeWorldPos.y * 0.045)).a;
            float smudge = clamp(edgeY * 0.65 + smoothstep(0.62, 0.86, streak) * 0.22, 0.0, 0.65);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.36, 0.48), smudge * 0.45);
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
