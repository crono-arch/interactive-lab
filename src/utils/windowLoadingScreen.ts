import * as THREE from 'three';

export interface WindowLoadingScreenController {
  mesh: THREE.Mesh;
  setState: (opts: { visible: boolean; mode?: 'standby' | 'loading'; roomLabel?: string | null }) => void;
  update: (delta: number, elapsedTime: number) => void;
  dispose: () => void;
}

/**
 * Mounts an animated panoramic "Loading Screen" panel directly onto the main lab's
 * observation `"window"` glass pane whenever no testing room is selected (or while
 * an on-demand testing room is loading).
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

  // Canvas sized proportionally to the panoramic window (~2.38:1) so spinners & typography never stretch
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.max(256, Math.round((1024 * screenH) / screenW));
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const geometry = new THREE.PlaneGeometry(screenW, screenH);
  const material = new THREE.MeshBasicMaterial({
    name: 'WindowLoadingScreenMat',
    map: texture,
    color: new THREE.Color('#ffffff'),
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'window_loading_screen';
  mesh.userData.isHighlightHelper = true;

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
  let drawAccum = 0;
  let dirty = true;

  const BAY_MODULES = [
    { id: 'BAY-01', name: 'WATER-BOT-RANGE' },
    { id: 'BAY-02', name: 'TRAINING ROOM' },
    { id: 'BAY-03', name: 'TRASH COLLECTION' },
    { id: 'BAY-04', name: 'RACING ROOM' },
  ];

  const renderFrame = (t: number) => {
    const w = canvas.width;
    const h = canvas.height;
    const isLoading = mode === 'loading';
    const accent = isLoading ? '#f59e0b' : '#38bdf8';
    const accentSoft = isLoading ? 'rgba(245, 158, 11, 0.22)' : 'rgba(56, 189, 248, 0.18)';
    const accentLine = isLoading ? 'rgba(245, 158, 11, 0.45)' : 'rgba(56, 189, 248, 0.35)';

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

    // Subtle horizontal scanline sweep
    const sweepY = ((t * 58) % (h + 90)) - 45;
    const sweepGrad = ctx.createLinearGradient(0, sweepY - 36, 0, sweepY + 36);
    sweepGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    sweepGrad.addColorStop(0.5, isLoading ? 'rgba(245, 158, 11, 0.11)' : 'rgba(56, 189, 248, 0.09)');
    sweepGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = sweepGrad;
    ctx.fillRect(0, sweepY - 36, w, 72);

    // Outer technical frame & corner brackets
    const pad = 22;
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

    // Center animated circular loading ring
    const centerX = w * 0.5;
    const ringY = h * 0.42;
    const outerR = Math.min(54, h * 0.13);
    const innerR = outerR * 0.68;

    // Static guide track
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(centerX, ringY, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating primary arc
    const spinA = t * (isLoading ? 3.8 : 1.9);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(centerX, ringY, outerR, spinA, spinA + Math.PI * 0.82);
    ctx.stroke();

    // Secondary opposite inner arc
    const spinB = -t * (isLoading ? 2.6 : 1.25);
    ctx.strokeStyle = isLoading ? '#fde047' : '#7dd3fc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, ringY, innerR, spinB, spinB + Math.PI * 0.6);
    ctx.stroke();

    // Center core icon / dots
    ctx.fillStyle = accentSoft;
    ctx.beginPath();
    ctx.arc(centerX, ringY, innerR * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = '800 15px "JetBrains Mono", monospace';
    const pct = isLoading ? Math.min(99, Math.floor(((t * 65) % 88) + 12)) : null;
    ctx.fillText(pct !== null ? `${pct}%` : 'LAB', centerX, ringY + 5);

    // Main title + animated ellipsis
    const dots = '.'.repeat((Math.floor(t * 2.4) % 3) + 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 30px "JetBrains Mono", monospace';
    const titleText = isLoading
      ? `CARGANDO ${(roomLabel || 'CUARTO DE PRUEBAS').toUpperCase()}${dots}`
      : `LOADING TESTING BAY${dots}`;
    ctx.fillText(titleText, centerX, ringY + outerR + 42);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    const subtitleText = isLoading
      ? 'INICIALIZANDO MÓDULO DE SIMULACIÓN Y TELEMETRÍA EN LA BAHÍA'
      : 'NINGÚN CUARTO SELECCIONADO · ELIGE UN MODELO EN EL ESCRITORIO [F] PARA CARGAR SU SALA';
    ctx.fillText(subtitleText, centerX, ringY + outerR + 70);

    // Animated segmented progress bar
    const barW = Math.min(540, w - 160);
    const barH = 14;
    const barX = centerX - barW / 2;
    const barY = ringY + outerR + 88;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.strokeStyle = accentLine;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(barX, barY, barW, barH);

    const segCount = 24;
    const segGap = 4;
    const segW = (barW - segGap * (segCount + 1)) / segCount;
    const wavePos = (t * (isLoading ? 14 : 7.5)) % (segCount + 6);
    for (let i = 0; i < segCount; i++) {
      const dist = Math.abs(i - wavePos);
      let alpha = 0.14;
      if (isLoading) {
        alpha = i <= wavePos ? 0.88 : 0.16;
      } else if (dist < 4.5) {
        alpha = 0.25 + (1 - dist / 4.5) * 0.72;
      }
      ctx.fillStyle = isLoading
        ? `rgba(245, 158, 11, ${alpha.toFixed(2)})`
        : `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
      ctx.fillRect(barX + segGap + i * (segW + segGap), barY + 3, segW, barH - 6);
    }

    // Bottom 4 testing bay readiness strip
    const stripY = h - pad - 48;
    const stripX = pad + 14;
    const stripTotalW = w - (pad + 14) * 2;
    const gap = 12;
    const cardW = (stripTotalW - gap * (BAY_MODULES.length - 1)) / BAY_MODULES.length;
    const scanIdx = Math.floor(t * 1.1) % BAY_MODULES.length;

    for (let i = 0; i < BAY_MODULES.length; i++) {
      const mod = BAY_MODULES[i];
      const cx = stripX + i * (cardW + gap);
      const isHighlighted = isLoading
        ? (roomLabel || '').toLowerCase().includes(mod.name.toLowerCase().split(' ')[0])
        : i === scanIdx;

      ctx.fillStyle = isHighlighted ? accentSoft : 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(cx, stripY, cardW, 36);
      ctx.strokeStyle = isHighlighted ? accent : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx, stripY, cardW, 36);

      ctx.textAlign = 'left';
      ctx.fillStyle = isHighlighted ? accent : '#64748b';
      ctx.font = '800 12px "JetBrains Mono", monospace';
      ctx.fillText(mod.id, cx + 10, stripY + 22);

      ctx.textAlign = 'right';
      ctx.fillStyle = isHighlighted ? '#f8fafc' : '#94a3b8';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(mod.name, cx + cardW - 10, stripY + 22);
    }

    texture.needsUpdate = true;
  };

  renderFrame(0);

  return {
    mesh,
    setState: (opts) => {
      const nextMode = opts.mode ?? 'standby';
      const nextLabel = opts.roomLabel ?? null;
      if (mesh.visible !== opts.visible || mode !== nextMode || roomLabel !== nextLabel) {
        mesh.visible = opts.visible;
        mode = nextMode;
        roomLabel = nextLabel;
        dirty = true;
      }
    },
    update: (delta, elapsedTime) => {
      if (!mesh.visible) return;
      drawAccum += delta;
      if (dirty || drawAccum >= 1 / 15) {
        drawAccum = 0;
        dirty = false;
        renderFrame(elapsedTime);
      }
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
