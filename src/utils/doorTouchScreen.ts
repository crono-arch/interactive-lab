import * as THREE from 'three';

export interface DoorTouchScreenController {
  updateDoorState: (isOpen: boolean) => void;
  dispose: () => void;
}

function drawDoorScreenCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isOpen: boolean,
  isEmissive: boolean
) {
  const accent = isOpen ? '#34d399' : '#38bdf8';
  const statusColor = isOpen ? '#34d399' : '#fbbf24';
  const statusBg = isOpen ? 'rgba(16, 185, 129, 0.22)' : 'rgba(245, 158, 11, 0.20)';

  // Background
  if (!isEmissive) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#05101d');
    grad.addColorStop(0.5, '#071728');
    grad.addColorStop(1, '#030a12');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#020810';
  }
  ctx.fillRect(0, 0, width, height);

  // Subtle pixel / blueprint grid
  ctx.strokeStyle = isEmissive ? 'rgba(56, 189, 248, 0.08)' : 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1.5;
  const step = 64;
  for (let x = 0; x <= width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Outer HUD frame & corner brackets
  const pad = 42;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // Corner L-brackets
  const cLen = 54;
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 8;
  const corners = [
    [pad - 6, pad - 6, 1, 1],
    [width - pad + 6, pad - 6, -1, 1],
    [pad - 6, height - pad + 6, 1, -1],
    [width - pad + 6, height - pad + 6, -1, -1],
  ] as const;
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * cLen, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * cLen);
    ctx.stroke();
  }

  // Header Banner
  ctx.fillStyle = 'rgba(14, 116, 144, 0.28)';
  ctx.fillRect(pad + 20, pad + 20, width - (pad + 20) * 2, 130);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(pad + 20, pad + 20, width - (pad + 20) * 2, 130);

  ctx.fillStyle = isOpen ? '#38BDF8' : accent;
  ctx.font = 'bold 42px monospace';
  ctx.fillText('AIRLOCK // ACCESS', pad + 44, pad + 78);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('TOUCH CONTROL TERMINAL', pad + 44, pad + 124);

  // Status Pill Box
  const statusY = pad + 180;
  ctx.fillStyle = statusBg;
  ctx.fillRect(pad + 20, statusY, width - (pad + 20) * 2, 108);
  ctx.strokeStyle = statusColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(pad + 20, statusY, width - (pad + 20) * 2, 108);

  ctx.fillStyle = isOpen ? '#38BDF8' : statusColor;
  ctx.font = 'bold 44px monospace';
  ctx.fillText(isOpen ? 'ESTADO: ABIERTA' : 'ESTADO: SELLADA', pad + 46, statusY + 54);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '24px monospace';
  ctx.fillText(
    isOpen ? 'COMPUERTA DESBLOQUEADA' : 'AUTORIZACIÓN REQUERIDA',
    pad + 46,
    statusY + 90
  );

  // Left side: Biometric Touch Scanner Ring
  const scanCx = 290;
  const scanCy = 575;
  const outerR = 165;

  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(scanCx, scanCy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([22, 14]);
  ctx.strokeStyle = statusColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(scanCx, scanCy, outerR - 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = isOpen ? 'rgba(16, 185, 129, 0.22)' : 'rgba(56, 189, 248, 0.16)';
  ctx.beginPath();
  ctx.arc(scanCx, scanCy, outerR - 46, 0, Math.PI * 2);
  ctx.fill();

  // Fingerprint / concentric arcs inside scanner
  ctx.strokeStyle = '#f0f9ff';
  ctx.lineWidth = 5;
  for (let r = 24; r <= 96; r += 22) {
    ctx.beginPath();
    ctx.arc(scanCx, scanCy + 8, r, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(scanCx, scanCy + 8, r, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TOUCH', scanCx, scanCy + outerR + 46);
  ctx.textAlign = 'left';

  // Right side: Tactile Numeric Keypad Grid (3x4)
  const padX = 525;
  const padY = 415;
  const btnW = 116;
  const btnH = 82;
  const gap = 16;
  const keys = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['CLR', '0', 'OK'],
  ];

  for (let r = 0; r < keys.length; r++) {
    for (let c = 0; c < keys[r].length; c++) {
      const label = keys[r][c];
      const bx = padX + c * (btnW + gap);
      const by = padY + r * (btnH + gap);
      const isOk = label === 'OK';
      const isClr = label === 'CLR';

      ctx.fillStyle = isOk
        ? isOpen
          ? 'rgba(16, 185, 129, 0.38)'
          : 'rgba(56, 189, 248, 0.34)'
        : isClr
          ? 'rgba(245, 158, 11, 0.25)'
          : 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(bx, by, btnW, btnH);

      ctx.strokeStyle = isOk ? accent : isClr ? '#fbbf24' : 'rgba(56, 189, 248, 0.6)';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, btnW, btnH);

      ctx.fillStyle = '#f8fafc';
      ctx.font = label.length > 1 ? 'bold 28px monospace' : 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + btnW / 2, by + btnH / 2 + 2);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Footer Bar
  const footY = height - pad - 88;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(pad + 20, footY, width - (pad + 20) * 2, 68);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad + 20, footY, width - (pad + 20) * 2, 68);

  ctx.fillStyle = accent;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(
    isOpen ? '> TOCAR O [E] PARA CERRAR' : '> TOCAR O [E] PARA ABRIR',
    pad + 44,
    footY + 43
  );
}

/**
 * Repairs the collapsed UVs and missing texture on the door-frame touch screen mesh (`Cube005_2` / `Material.016`)
 * and returns a controller that keeps the screen synchronized with doorOpen state.
 */
export function applyDoorTouchScreenTexture(
  doorFrameObj: THREE.Object3D
): DoorTouchScreenController | null {
  let targetMesh: THREE.Mesh | null = null;

  doorFrameObj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mat = Array.isArray(child.material) ? child.material[0] : child.material;
    const matName = (mat?.name || '').toLowerCase();
    const childName = (child.name || '').toLowerCase();
    if (
      matName === 'material.016' ||
      childName === 'cube005_2' ||
      childName.includes('touch') ||
      childName.includes('screen')
    ) {
      targetMesh = child;
    }
  });

  if (!targetMesh) return null;

  const screenMesh = targetMesh as THREE.Mesh;
  screenMesh.userData.isDoorTouchScreen = true;

  // Remap planar UVs from vertex X/Y extents so the 1024x1024 UI maps upright [0..1]
  const geom = screenMesh.geometry;
  const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
  if (posAttr && posAttr.count > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const spanX = Math.max(0.0001, maxX - minX);
    const spanY = Math.max(0.0001, maxY - minY);
    const newUVs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const u = THREE.MathUtils.clamp((posAttr.getX(i) - minX) / spanX, 0.005, 0.995);
      const v = THREE.MathUtils.clamp((posAttr.getY(i) - minY) / spanY, 0.005, 0.995);
      newUVs[i * 2] = u;
      newUVs[i * 2 + 1] = v;
    }
    geom.setAttribute('uv', new THREE.BufferAttribute(newUVs, 2));
  }

  const size = 1024;
  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = size;
  diffuseCanvas.height = size;
  const dCtx = diffuseCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d')!;

  drawDoorScreenCanvas(dCtx, size, size, false, false);
  drawDoorScreenCanvas(eCtx, size, size, false, true);

  const mapTex = new THREE.CanvasTexture(diffuseCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = 8;
  mapTex.needsUpdate = true;

  const emissiveTex = new THREE.CanvasTexture(emissiveCanvas);
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  emissiveTex.anisotropy = 8;
  emissiveTex.needsUpdate = true;

  const screenMat = new THREE.MeshStandardMaterial({
    name: 'DoorTouchScreenMat',
    map: mapTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: emissiveTex,
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.25,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });

  screenMesh.material = screenMat;
  screenMesh.castShadow = false;
  screenMesh.receiveShadow = false;

  let lastIsOpen: boolean | null = false;

  return {
    updateDoorState: (isOpen: boolean) => {
      if (lastIsOpen === isOpen) return;
      lastIsOpen = isOpen;
      drawDoorScreenCanvas(dCtx, size, size, isOpen, false);
      drawDoorScreenCanvas(eCtx, size, size, isOpen, true);
      mapTex.needsUpdate = true;
      emissiveTex.needsUpdate = true;
    },
    dispose: () => {
      mapTex.dispose();
      emissiveTex.dispose();
      screenMat.dispose();
    },
  };
}
