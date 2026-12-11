import * as THREE from 'three';

export interface WindowLoadingScreenController {
  mesh: THREE.Mesh;
  setState: (opts: { visible: boolean; mode?: 'standby' | 'loading'; roomLabel?: string | null }) => void;
  update: (delta: number, elapsedTime: number) => void;
  dispose: () => void;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform vec3 uAccent;
  uniform vec3 uAccentHi;
  uniform float uIsLoading;
  uniform float uAspect;
  uniform vec2 uRingCenter;
  uniform vec2 uRingRadii;   // x = outerR / h, y = innerR / h
  uniform vec4 uBarRect;     // x0, y0, x1, y1 in UV space
  uniform vec4 uStripRect;   // x0, y0, x1, y1 in UV space
  uniform float uStripGapU;  // gap fraction inside strip width

  varying vec2 vUv;

  const float TWO_PI = 6.28318530718;
  const float PI = 3.14159265359;

  void main() {
    vec3 col = texture2D(uMap, vUv).rgb;

    // 1. Subtle cyberpunk horizontal holographic sweep + ultra-fine scanline texture
    float sweepV = 1.0 - fract(uTime * 0.14);
    float sweepBand = exp(-pow((vUv.y - sweepV) * 14.0, 2.0));
    float microScan = 0.985 + 0.015 * sin(vUv.y * 360.0);
    col = col * microScan + uAccent * (sweepBand * mix(0.085, 0.115, uIsLoading));

    // 2. Dual counter-rotating anti-aliased loading ring arcs (aspect-corrected)
    vec2 p = vec2((vUv.x - uRingCenter.x) * uAspect, vUv.y - uRingCenter.y);
    float r = length(p);
    float ang = atan(p.y, p.x);
    float aa = 0.0045;

    // Outer primary rotating arc
    float outerR = uRingRadii.x;
    float outerHalfW = 0.0065;
    float outerRing = 1.0 - smoothstep(outerHalfW - aa, outerHalfW + aa, abs(r - outerR));
    float spinA = -uTime * mix(1.9, 3.8, uIsLoading);
    float dAngA = mod(ang - spinA, TWO_PI);
    float arcLenA = PI * 0.88;
    float arcMaskA = smoothstep(0.0, 0.08, dAngA) * (1.0 - smoothstep(arcLenA - 0.08, arcLenA, dAngA));
    float tailA = 0.35 + 0.65 * smoothstep(0.0, arcLenA, dAngA);
    float outerArc = outerRing * arcMaskA * tailA;

    // Soft outer glow around active outer arc
    float outerGlowRing = exp(-pow((r - outerR) / 0.022, 2.0));
    float outerGlow = outerGlowRing * arcMaskA * tailA * 0.24;

    // Inner opposite secondary arc
    float innerR = uRingRadii.y;
    float innerHalfW = 0.0042;
    float innerRing = 1.0 - smoothstep(innerHalfW - aa, innerHalfW + aa, abs(r - innerR));
    float spinB = uTime * mix(1.25, 2.6, uIsLoading);
    float dAngB = mod(ang - spinB, TWO_PI);
    float arcLenB = PI * 0.65;
    float arcMaskB = smoothstep(0.0, 0.08, dAngB) * (1.0 - smoothstep(arcLenB - 0.08, arcLenB, dAngB));
    float tailB = 0.4 + 0.6 * smoothstep(0.0, arcLenB, dAngB);
    float innerArc = innerRing * arcMaskB * tailB;

    // Subtle breathing glow inside core circle
    float coreMask = 1.0 - smoothstep(innerR * 0.50, innerR * 0.62, r);
    float corePulse = (0.5 + 0.5 * sin(uTime * mix(2.4, 5.2, uIsLoading))) * 0.14;

    col = mix(col, uAccent, clamp(outerArc, 0.0, 1.0));
    col = mix(col, uAccentHi, clamp(innerArc, 0.0, 1.0));
    col += uAccent * (outerGlow + coreMask * corePulse);

    // 3. Animated 24-segment glowing progress bar
    if (
      vUv.x >= uBarRect.x && vUv.x <= uBarRect.z &&
      vUv.y >= uBarRect.y && vUv.y <= uBarRect.w
    ) {
      vec2 b = (vUv - uBarRect.xy) / (uBarRect.zw - uBarRect.xy);
      float segCount = 24.0;
      float sx = b.x * segCount;
      float segIdx = floor(sx);
      float segFrac = fract(sx);

      float segMaskX = smoothstep(0.08, 0.16, segFrac) * (1.0 - smoothstep(0.84, 0.92, segFrac));
      float segMaskY = smoothstep(0.16, 0.28, b.y) * (1.0 - smoothstep(0.72, 0.84, b.y));
      float segMask = segMaskX * segMaskY;

      float speed = mix(7.5, 14.0, uIsLoading);
      float wavePos = mod(uTime * speed, segCount + 6.0);
      float standbyIntensity = 0.14 + (1.0 - clamp(abs(segIdx - wavePos) / 4.5, 0.0, 1.0)) * 0.78;
      float loadingIntensity = step(segIdx, wavePos) * 0.76 + 0.16;
      float intensity = mix(standbyIntensity, loadingIntensity, uIsLoading);

      col = mix(col, mix(uAccent, uAccentHi, 0.25), segMask * intensity);
    }

    // 4. Bottom 4 testing bay readiness strip scanner (standby mode) / gentle pulse (loading mode)
    if (
      vUv.x >= uStripRect.x && vUv.x <= uStripRect.z &&
      vUv.y >= uStripRect.y && vUv.y <= uStripRect.w
    ) {
      vec2 s = (vUv - uStripRect.xy) / (uStripRect.zw - uStripRect.xy);
      float cardStep = (1.0 + uStripGapU) / 4.0;
      float cardW = cardStep - uStripGapU;
      float cardIdx = floor(s.x / cardStep);
      float localX = mod(s.x, cardStep);
      float insideCard = step(localX, cardW);

      if (uIsLoading < 0.5) {
        float activeIdx = floor(mod(uTime * 1.1, 4.0));
        float isActive = insideCard * (1.0 - step(0.5, abs(cardIdx - activeIdx)));
        // Soft fill + crisp glowing border on the currently scanned bay card
        float borderX = step(localX, cardW * 0.015) + step(cardW * 0.985, localX);
        float borderY = step(s.y, 0.06) + step(0.94, s.y);
        float borderMask = clamp(borderX + borderY, 0.0, 1.0);
        col += uAccent * isActive * (0.14 + borderMask * 0.55);
      } else {
        float pulse = 0.04 + 0.04 * sin(uTime * 5.0);
        col += uAccent * insideCard * pulse;
      }
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

/**
 * Mounts a zero-upload-per-frame, GPU-animated panoramic "Loading Screen" panel directly
 * onto the main lab's observation `"window"` glass pane whenever no testing room is selected
 * (or while an on-demand testing room is loading).
 *
 * Static typography and layout are baked to the offscreen canvas ONLY when mode/roomLabel
 * changes; all motion (rotating arcs, segmented progress bar, scanline sweep, bay scanner)
 * runs directly in a lightweight fragment shader at 60 FPS with zero GPU texture re-uploads.
 */
export function createWindowLoadingScreenController(
  labRoot: THREE.Object3D
): WindowLoadingScreenController | null {
  labRoot.updateMatrixWorld(true);

  let glassMesh: THREE.Mesh | null = null;
  let fallbackWindowObj: THREE.Object3D | null = null;

  labRoot.traverse((obj) => {
    const lower = (obj.name || '').toLowerCase();
    const parentLower = (obj.parent?.name || '').toLowerCase();
    const isWindowNode = lower === 'window' || lower.startsWith('window_') || parentLower === 'window';
    if (!isWindowNode) return;

    if (!fallbackWindowObj) {
      fallbackWindowObj = obj;
    }

    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const hasGlassMat = mats.some((m) => (m?.name || '').toLowerCase().includes('glass'));
      if (hasGlassMat) {
        glassMesh = obj;
      }
    }
  });

  const targetObj = glassMesh ?? fallbackWindowObj;
  if (!targetObj) return null;

  const winBox = new THREE.Box3().setFromObject(targetObj);
  if (winBox.isEmpty()) return null;

  const winCenter = new THREE.Vector3();
  const winSize = new THREE.Vector3();
  winBox.getCenter(winCenter);
  winBox.getSize(winSize);

  const screenW = Math.max(6, winSize.x * 0.996);
  const screenH = Math.max(3, winSize.y * 0.994);

  // Canvas sized proportionally to the panoramic window (~2.38:1) so typography stays razor-sharp
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.max(256, Math.round((1024 * screenH) / screenW));
  const ctx = canvas.getContext('2d')!;

  // Raw sRGB canvas pixels passed directly through the unlit ShaderMaterial (no extra color-space drift)
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;

  // Precompute shared layout metrics in pixels & UV space so GPU shader overlays align pixel-perfect
  const w = canvas.width;
  const h = canvas.height;
  const pad = 22;
  const centerX = w * 0.5;
  const ringY = h * 0.42;
  const outerR = Math.min(54, h * 0.13);
  const innerR = outerR * 0.68;

  const barW = Math.min(540, w - 160);
  const barH = 14;
  const barX = centerX - barW / 2;
  const barY = ringY + outerR + 88;

  const stripY = h - pad - 48;
  const stripX = pad + 14;
  const stripTotalW = w - (pad + 14) * 2;
  const stripH = 36;
  const stripGapPx = 12;

  // Explicit sRGB [0..1] vectors (THREE.Color auto-linearizes hex values under ColorManagement)
  const STANDBY_ACCENT = new THREE.Vector3(0x38 / 255, 0xbd / 255, 0xf8 / 255);
  const STANDBY_ACCENT_HI = new THREE.Vector3(0x7d / 255, 0xd3 / 255, 0xfc / 255);
  const LOADING_ACCENT = new THREE.Vector3(0xf5 / 255, 0x9e / 255, 0x0b / 255);
  const LOADING_ACCENT_HI = new THREE.Vector3(0xfd / 255, 0xe0 / 255, 0x47 / 255);

  const geometry = new THREE.PlaneGeometry(screenW, screenH);
  const material = new THREE.ShaderMaterial({
    name: 'WindowLoadingScreenMat',
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.FrontSide,
    depthWrite: true,
    transparent: false,
    toneMapped: false,
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 },
      uAccent: { value: STANDBY_ACCENT.clone() },
      uAccentHi: { value: STANDBY_ACCENT_HI.clone() },
      uIsLoading: { value: 0.0 },
      uAspect: { value: w / h },
      uRingCenter: { value: new THREE.Vector2(centerX / w, 1.0 - ringY / h) },
      uRingRadii: { value: new THREE.Vector2(outerR / h, innerR / h) },
      uBarRect: {
        value: new THREE.Vector4(
          barX / w,
          1.0 - (barY + barH) / h,
          (barX + barW) / w,
          1.0 - barY / h
        ),
      },
      uStripRect: {
        value: new THREE.Vector4(
          stripX / w,
          1.0 - (stripY + stripH) / h,
          (stripX + stripTotalW) / w,
          1.0 - stripY / h
        ),
      },
      uStripGapU: { value: stripGapPx / stripTotalW },
    },
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'window_loading_screen';
  mesh.userData.isHighlightHelper = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  // Position flush on the +Z (lab interior) face of the glass pane so there is zero Z-fighting
  const worldPos = new THREE.Vector3(winCenter.x, winCenter.y, winBox.max.z + 0.045);
  labRoot.worldToLocal(worldPos);
  mesh.position.copy(worldPos);
  mesh.rotation.set(0, 0, 0);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.visible = true;
  labRoot.add(mesh);

  let mode: 'standby' | 'loading' = 'standby';
  let roomLabel: string | null = null;
  let dirty = true;

  const BAY_MODULES = [
    { id: 'BAY-01', name: 'WATER-BOT-RANGE' },
    { id: 'BAY-02', name: 'TRAINING ROOM' },
    { id: 'BAY-03', name: 'TRASH COLLECTION' },
    { id: 'BAY-04', name: 'RACING ROOM' },
  ];

  // Draws ONLY the static backdrop + crisp typography (called once on init & on state change)
  const renderStaticBackdrop = () => {
    const isLoading = mode === 'loading';
    const accent = isLoading ? '#f59e0b' : '#38bdf8';
    const accentSoft = isLoading ? 'rgba(245, 158, 11, 0.22)' : 'rgba(56, 189, 248, 0.16)';
    const accentLine = isLoading ? 'rgba(245, 158, 11, 0.45)' : 'rgba(56, 189, 248, 0.35)';

    material.uniforms.uAccent.value.copy(isLoading ? LOADING_ACCENT : STANDBY_ACCENT);
    material.uniforms.uAccentHi.value.copy(isLoading ? LOADING_ACCENT_HI : STANDBY_ACCENT_HI);
    material.uniforms.uIsLoading.value = isLoading ? 1.0 : 0.0;

    // Deep dark industrial display backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#050a14');
    bgGrad.addColorStop(0.5, '#091223');
    bgGrad.addColorStop(1, '#050a14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle blueprint grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    const gridStep = 40;
    for (let x = gridStep; x < w; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = gridStep; y < h; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Outer technical frame & corner brackets
    ctx.strokeStyle = accentLine;
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    const br = 24;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * br);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * br, cy);
      ctx.stroke();
    }

    // Top header strip
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(pad + 14, pad + 12, w - (pad + 14) * 2, 42);
    ctx.strokeStyle = accentLine;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad + 14, pad + 12, w - (pad + 14) * 2, 42);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText('OBSERVATION BAY · HOLOGRAPHIC SHUTTER', pad + 30, pad + 39);

    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.font = '800 15px "JetBrains Mono", monospace';
    ctx.fillText(isLoading ? 'STATUS: LOADING ROOM' : 'STATUS: STANDBY · NO ROOM', w - pad - 30, pad + 39);

    // Static circular guide track + inner core (rotating arcs are rendered on GPU)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(centerX, ringY, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = accentSoft;
    ctx.beginPath();
    ctx.arc(centerX, ringY, innerR * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = '800 15px "JetBrains Mono", monospace';
    ctx.fillText(isLoading ? 'SYNC' : 'LAB', centerX, ringY + 5);

    // Main title + subtitle
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 30px "JetBrains Mono", monospace';
    const titleText = isLoading
      ? `CARGANDO ${(roomLabel || 'CUARTO DE PRUEBAS').toUpperCase()}...`
      : 'LOADING TESTING BAY...';
    ctx.fillText(titleText, centerX, ringY + outerR + 42);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    const subtitleText = isLoading
      ? 'INICIALIZANDO MÓDULO DE SIMULACIÓN Y TELEMETRÍA EN LA BAHÍA'
      : 'NINGÚN CUARTO SELECCIONADO · ELIGE UN MODELO EN EL ESCRITORIO [F] PARA CARGAR SU SALA';
    ctx.fillText(subtitleText, centerX, ringY + outerR + 70);

    // Recessed progress bar frame (animated 24 segments are rendered on GPU)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.strokeStyle = accentLine;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(barX, barY, barW, barH);

    // Bottom 4 testing bay readiness strip (standby scanning highlight is rendered on GPU)
    const cardW = (stripTotalW - stripGapPx * (BAY_MODULES.length - 1)) / BAY_MODULES.length;
    for (let i = 0; i < BAY_MODULES.length; i++) {
      const mod = BAY_MODULES[i];
      const cx = stripX + i * (cardW + stripGapPx);
      const isTargetRoom =
        isLoading && (roomLabel || '').toLowerCase().includes(mod.name.toLowerCase().split(' ')[0]);

      ctx.fillStyle = isTargetRoom ? accentSoft : 'rgba(15, 23, 42, 0.80)';
      ctx.fillRect(cx, stripY, cardW, stripH);
      ctx.strokeStyle = isTargetRoom ? accent : 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx, stripY, cardW, stripH);

      ctx.textAlign = 'left';
      ctx.fillStyle = isTargetRoom ? accent : '#64748b';
      ctx.font = '800 12px "JetBrains Mono", monospace';
      ctx.fillText(mod.id, cx + 10, stripY + 22);

      ctx.textAlign = 'right';
      ctx.fillStyle = isTargetRoom ? '#f8fafc' : '#94a3b8';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(mod.name, cx + cardW - 10, stripY + 22);
    }

    texture.needsUpdate = true;
  };

  renderStaticBackdrop();
  dirty = false;

  return {
    mesh,
    setState: (opts) => {
      const nextMode = opts.mode ?? 'standby';
      const nextLabel = opts.roomLabel ?? null;
      const stateChanged = mode !== nextMode || roomLabel !== nextLabel;
      if (mesh.visible !== opts.visible || stateChanged) {
        mesh.visible = opts.visible;
        mode = nextMode;
        roomLabel = nextLabel;
        if (stateChanged) {
          dirty = true;
        }
      }
    },
    update: (_delta, elapsedTime) => {
      if (!mesh.visible) return;
      if (dirty) {
        dirty = false;
        renderStaticBackdrop();
      }
      // Pure GPU uniform update — zero canvas redraws and zero texture uploads per frame
      material.uniforms.uTime.value = elapsedTime;
    },
    dispose: () => {
      if (mesh.parent) {
        mesh.parent.remove(mesh);
      }
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
