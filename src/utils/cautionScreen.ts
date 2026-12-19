import * as THREE from 'three';

export interface CautionScreenAssembly {
  group: THREE.Group;
  updateDoorState: (isOpen: boolean) => void;
  dispose: () => void;
}

export const CAUTION_ACCESS_TITLE = 'Aviso de Acceso — Laboratorio de Experimentación';
export const CAUTION_ACCESS_SUMMARY =
  'Bienvenido al laboratorio de experimentación. Al cruzar la compuerta, encontrarás a tu derecha los módulos de prueba para validar la efectividad y potencia de cada unidad.';

interface RoadmapStep {
  num: string;
  title: string;
  description: string;
  icon: 'door' | 'table' | 'bot';
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'square';

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + len, y + h);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x + w - len, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - len);
  ctx.stroke();

  ctx.restore();
}

function drawHeaderEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  isOpen: boolean
) {
  const size = 76;
  const x = cx - size / 2;
  const y = cy - size / 2;

  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 16);
  ctx.fillStyle = isOpen ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 158, 11, 0.18)';
  ctx.fill();
  ctx.strokeStyle = isOpen ? '#34d399' : '#fbbf24';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = isOpen ? '#6ee7b7' : '#fde68a';
  ctx.fillStyle = isOpen ? '#6ee7b7' : '#fde68a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isOpen) {
    // Checkmark inside subtle ring
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 1);
    ctx.lineTo(cx - 2, cy + 9);
    ctx.lineTo(cx + 12, cy - 8);
    ctx.stroke();
  } else {
    // Sealed access shield / lock icon
    drawRoundedRect(ctx, cx - 16, cy - 2, 32, 24, 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 10, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 10, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStepIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  kind: RoadmapStep['icon'],
  color: string,
  isDone: boolean
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'door') {
    if (isDone) {
      // Open airlock doorway with checkmark
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 1);
      ctx.lineTo(cx - 2, cy + 7);
      ctx.lineTo(cx + 9, cy - 6);
      ctx.stroke();
    } else {
      // Sliding airlock panels opening outward
      drawRoundedRect(ctx, cx - 22, cy - 17, 18, 34, 3);
      ctx.stroke();
      drawRoundedRect(ctx, cx + 4, cy - 17, 18, 34, 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy);
      ctx.lineTo(cx - 16, cy);
      ctx.moveTo(cx + 10, cy);
      ctx.lineTo(cx + 16, cy);
      ctx.stroke();
    }
  } else if (kind === 'table') {
    // Console table + 3 hologram bars
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy + 14);
    ctx.lineTo(cx + 22, cy + 14);
    ctx.moveTo(cx - 16, cy + 14);
    ctx.lineTo(cx - 12, cy + 4);
    ctx.lineTo(cx + 12, cy + 4);
    ctx.lineTo(cx + 16, cy + 14);
    ctx.stroke();

    drawRoundedRect(ctx, cx - 14, cy - 14, 7, 13, 2);
    ctx.stroke();
    drawRoundedRect(ctx, cx - 3.5, cy - 19, 7, 18, 2);
    ctx.stroke();
    drawRoundedRect(ctx, cx + 7, cy - 11, 7, 10, 2);
    ctx.stroke();
  } else {
    // Pilot reticle / steering helm
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 23);
    ctx.lineTo(cx, cy - 13);
    ctx.moveTo(cx, cy + 13);
    ctx.lineTo(cx, cy + 23);
    ctx.moveTo(cx - 23, cy);
    ctx.lineTo(cx - 13, cy);
    ctx.moveTo(cx + 13, cy);
    ctx.lineTo(cx + 23, cy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCautionCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isOpen: boolean
) {
  const accentPrimary = isOpen ? '#34d399' : '#f59e0b';
  const accentBright = isOpen ? '#a7f3d0' : '#fde68a';
  const accentSoft = isOpen ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)';
  const accentBorder = isOpen ? 'rgba(52, 211, 153, 0.55)' : 'rgba(245, 158, 11, 0.55)';

  // 1. Clean high-contrast obsidian slate background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#060b14');
  bgGrad.addColorStop(0.5, '#0b1322');
  bgGrad.addColorStop(1, '#060a12');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient header glow matching live door state
  const radGrad = ctx.createRadialGradient(width * 0.5, 110, 40, width * 0.5, 110, 760);
  radGrad.addColorStop(0, isOpen ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.15)');
  radGrad.addColorStop(1, 'rgba(6, 11, 20, 0)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, width, height);

  // Minimal architectural grid (very faint so text legibility dominates)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  const gridStep = 80;
  for (let gx = gridStep; gx < width; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = gridStep; gy < height; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  const pad = 38;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  // Outer hairline frame + crisp corner brackets
  drawRoundedRect(ctx, pad, pad, innerW, innerH, 20);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawCornerBrackets(ctx, pad - 1, pad - 1, innerW + 2, innerH + 2, 34, accentPrimary);

  // 2. Top Status Header Banner
  const contentX = pad + 26;
  const contentW = innerW - 52;
  const hdrY = pad + 26;
  const hdrH = 128;

  drawRoundedRect(ctx, contentX, hdrY, contentW, hdrH, 16);
  ctx.fillStyle = 'rgba(11, 19, 34, 0.88)';
  ctx.fill();
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // State emblem on the left
  drawHeaderEmblem(ctx, contentX + 66, hdrY + hdrH / 2, isOpen);

  // Main title + subtitle
  const titleX = contentX + 126;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accentBright;
  ctx.font = '800 42px "Orbitron", "JetBrains Mono", sans-serif';
  ctx.fillText(isOpen ? 'ACCESO AUTORIZADO' : 'AVISO DE ACCESO', titleX, hdrY + 62);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 25px "Rajdhani", "Segoe UI", sans-serif';
  ctx.fillText(
    isOpen
      ? 'COMPUERTA PRINCIPAL ABIERTA · ZONA DE EXPERIMENTACIÓN ACTIVA'
      : 'SECTOR DE ENTRADA · CONTROL DE COMPUERTA PRINCIPAL',
    titleX,
    hdrY + 100
  );

  // Right-aligned live status badge (color + symbol + explicit label)
  const badgeText = isOpen ? '✓ PASE AL LABORATORIO' : '● COMPUERTA SELLADA';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgeW = badgeTextW + 46;
  const badgeH = 54;
  const badgeX = contentX + contentW - badgeW - 26;
  const badgeY = hdrY + (hdrH - badgeH) / 2;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 12);
  ctx.fillStyle = accentSoft;
  ctx.fill();
  ctx.strokeStyle = accentPrimary;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = accentBright;
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 35);
  ctx.textAlign = 'left';

  // 3. Clean Welcome Briefing Panel
  const msgY = hdrY + hdrH + 22;
  const msgH = 260;

  drawRoundedRect(ctx, contentX, msgY, contentW, msgH, 16);
  ctx.fillStyle = 'rgba(10, 17, 30, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('RESUMEN DE BIENVENIDA', contentX + 34, msgY + 46);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 42px "Rajdhani", "Segoe UI", sans-serif';
  const welcomeLines = wrapTextLines(ctx, CAUTION_ACCESS_SUMMARY, contentW - 68);
  const welcomeStartY = msgY + 106;
  const welcomeStep = 56;
  welcomeLines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line, contentX + 34, welcomeStartY + idx * welcomeStep);
  });

  // 4. 3-Step Visual Roadmap
  const stepsY = msgY + msgH + 22;
  const stepsH = 304;
  const gap = 22;
  const cardW = (contentW - gap * 2) / 3;

  const steps: RoadmapStep[] = [
    {
      num: '01',
      title: isOpen ? 'Compuerta abierta' : 'Abre la compuerta',
      description: isOpen
        ? 'Paso despejado hacia la sala principal del laboratorio.'
        : 'Acércate a la puerta o usa el panel lateral.',
      icon: 'door',
    },
    {
      num: '02',
      title: 'Elige en la mesa',
      description: 'Selecciona un experimento a tu derecha al entrar.',
      icon: 'table',
    },
    {
      num: '03',
      title: 'Pilota el modelo',
      description: 'Activa el pedestal frente a la ventana de pruebas.',
      icon: 'bot',
    },
  ];

  steps.forEach((step, idx) => {
    const cx = contentX + idx * (cardW + gap);
    const isStep1Done = idx === 0 && isOpen;
    const isCurrentFocus = (!isOpen && idx === 0) || (isOpen && idx === 1);

    const cardAccent = isStep1Done
      ? '#34d399'
      : isCurrentFocus
        ? isOpen
          ? '#38bdf8'
          : '#f59e0b'
        : '#64748b';
    const cardBorder = isStep1Done
      ? 'rgba(52, 211, 153, 0.55)'
      : isCurrentFocus
        ? isOpen
          ? 'rgba(56, 189, 248, 0.65)'
          : 'rgba(245, 158, 11, 0.65)'
        : 'rgba(148, 163, 184, 0.24)';

    drawRoundedRect(ctx, cx, stepsY, cardW, stepsH, 16);
    ctx.fillStyle = isCurrentFocus ? 'rgba(15, 25, 44, 0.94)' : 'rgba(11, 19, 34, 0.84)';
    ctx.fill();
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = isCurrentFocus || isStep1Done ? 2.5 : 1.75;
    ctx.stroke();

    // Subtle top accent bar inside card
    ctx.save();
    drawRoundedRect(ctx, cx, stepsY, cardW, stepsH, 16);
    ctx.clip();
    ctx.fillStyle = cardAccent;
    ctx.fillRect(cx, stepsY, cardW, isCurrentFocus || isStep1Done ? 6 : 3);
    ctx.restore();

    // Step number pill + minimal geometric icon
    const badgeNumW = 68;
    const badgeNumH = 44;
    drawRoundedRect(ctx, cx + 26, stepsY + 28, badgeNumW, badgeNumH, 10);
    ctx.fillStyle = isStep1Done
      ? 'rgba(16, 185, 129, 0.20)'
      : isCurrentFocus
        ? isOpen
          ? 'rgba(56, 189, 248, 0.18)'
          : 'rgba(245, 158, 11, 0.18)'
        : 'rgba(148, 163, 184, 0.12)';
    ctx.fill();

    ctx.fillStyle = isStep1Done
      ? '#6ee7b7'
      : isCurrentFocus
        ? isOpen
          ? '#7dd3fc'
          : '#fde68a'
        : '#cbd5e1';
    ctx.font = '800 26px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(step.num, cx + 26 + badgeNumW / 2, stepsY + 59);
    ctx.textAlign = 'left';

    drawStepIcon(ctx, cx + cardW - 50, stepsY + 50, step.icon, cardAccent, isStep1Done);

    // Step Title
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px "Rajdhani", "Segoe UI", sans-serif';
    ctx.fillText(step.title, cx + 26, stepsY + 128);

    // Step Description (wrapped cleanly)
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 28px "Rajdhani", "Segoe UI", sans-serif';
    const descLines = wrapTextLines(ctx, step.description, cardW - 52);
    descLines.slice(0, 3).forEach((line, lIdx) => {
      ctx.fillText(line, cx + 26, stepsY + 174 + lIdx * 38);
    });
  });

  // 5. Bottom Live Status Strip (purely informational, non-interactive)
  const footY = stepsY + stepsH + 22;
  const footH = height - pad - 26 - footY;

  drawRoundedRect(ctx, contentX, footY, contentW, footH, 14);
  ctx.fillStyle = accentSoft;
  ctx.fill();
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = accentBright;
  ctx.font = '700 28px "JetBrains Mono", monospace';
  const footText = isOpen
    ? 'COMPUERTA ABIERTA · EXPERIMENTOS A TU DERECHA ▶'
    : 'COMPUERTA SELLADA · ACÉRCATE PARA INGRESAR AL LABORATORIO';
  ctx.fillText(footText, contentX + 34, footY + footH / 2 + 10);

  // Right live status pill (outlined informational indicator)
  const statusLabel = isOpen ? 'ACCESO ACTIVO ✓' : 'EN ESPERA';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  const statusW = ctx.measureText(statusLabel).width + 40;
  const statusH = Math.min(50, footH - 24);
  const statusX = contentX + contentW - statusW - 22;
  const statusY = footY + (footH - statusH) / 2;

  drawRoundedRect(ctx, statusX, statusY, statusW, statusH, 10);
  ctx.fillStyle = 'rgba(6, 16, 28, 0.55)';
  ctx.fill();
  ctx.strokeStyle = accentPrimary;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = accentBright;
  ctx.textAlign = 'center';
  ctx.fillText(statusLabel, statusX + statusW / 2, statusY + statusH / 2 + 8);
  ctx.textAlign = 'left';
}

/**
 * Builds an armored sci-fi Access Briefing Kiosk standing in front of the airlock door.
 * Remains permanently mounted and updates live to "Acceso Autorizado" when the airlock opens.
 */
export function createCautionScreenAssembly(): CautionScreenAssembly {
  const group = new THREE.Group();
  group.name = 'airlock-caution-screen';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Fully opaque anti-glare hardware materials (no alpha sorting overhead)
  const chassisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.28,
      roughness: 0.76,
      envMapIntensity: 0.35,
    })
  );
  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.22,
      roughness: 0.84,
      envMapIntensity: 0.25,
    })
  );
  const statusLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.35,
    })
  );
  const accentRailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 1.0,
      roughness: 0.22,
      metalness: 0.35,
    })
  );

  // Crisp 1600x1024 Canvas Display Texture (1.5625 aspect matching 4.7m x 3.0m display plane)
  const texW = 1600;
  const texH = 1024;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = texW;
  dCanvas.height = texH;
  const dCtx = dCanvas.getContext('2d')!;

  const mapTex = new THREE.CanvasTexture(dCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = 8;
  textures.push(mapTex);

  // Unlit opaque display plane eliminates specular glare from overhead lamps and flashlight
  const screenMat = trackMat(
    new THREE.MeshBasicMaterial({
      name: 'CautionScreenMat',
      map: mapTex,
      color: new THREE.Color('#ffffff'),
      side: THREE.FrontSide,
    })
  );

  // 1. Anchored Floor Plinth (flush at local y = 0)
  const basePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.1, 0.24, 1.45)), darkTrimMat);
  basePlate.position.set(0, 0.12, 0);
  group.add(basePlate);

  const upperPlinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 0.24, 1.05)), chassisMat);
  upperPlinth.position.set(0, 0.36, 0);
  group.add(upperPlinth);

  const baseStatusStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.56, 0.07, 1.1)),
    statusLedMat
  );
  baseStatusStrip.position.set(0, 0.26, 0);
  group.add(baseStatusStrip);

  // 2. Twin Vertical Support Pylons
  for (const sx of [-1.75, 1.75]) {
    const col = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 3.05, 0.48)), chassisMat);
    col.position.set(sx, 1.9, -0.04);
    group.add(col);

    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 2.7, 0.52)), accentRailMat);
    rail.position.set(sx + (sx < 0 ? -0.18 : 0.18), 1.9, -0.04);
    group.add(rail);
  }

  // Lower cross brace
  const crossBrace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.28, 0.28)), darkTrimMat);
  crossBrace.position.set(0, 1.65, -0.04);
  group.add(crossBrace);

  // 3. Elevated Display Housing (tilted slightly back for comfortable reading at eye height)
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(0, 4.45, 0);
  monitorGroup.rotation.x = -0.06;

  const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.05, 3.35, 0.26)), chassisMat);
  monitorGroup.add(housing);

  const bezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.84, 3.14, 0.08)), darkTrimMat);
  bezel.position.set(0, 0, 0.11);
  monitorGroup.add(bezel);

  // Left/Right side live-state LED framing bars
  for (const sx of [-2.56, 2.56]) {
    const sideBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 3.2, 0.3)), statusLedMat);
    sideBar.position.set(sx, 0, 0.02);
    monitorGroup.add(sideBar);
  }

  // Top beacon hood
  const topBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.11, 0.2)), statusLedMat);
  topBar.position.set(0, 1.73, 0.02);
  monitorGroup.add(topBar);

  // Front Display Screen Plane
  const screenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.7, 3.0)), screenMat);
  screenPlane.position.set(0, 0, 0.16);
  monitorGroup.add(screenPlane);

  // Back Display Screen Plane so viewing from inside the lab remains crisp and informative
  const backScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.7, 3.0)), screenMat);
  backScreen.position.set(0, 0, -0.145);
  backScreen.rotation.y = Math.PI;
  monitorGroup.add(backScreen);

  group.add(monitorGroup);

  // Tag all meshes for click/tap interaction & shadow setup
  group.traverse((obj) => {
    obj.userData.isCautionScreen = true;
    if (obj instanceof THREE.Mesh) {
      const isDisplayFace = obj === screenPlane || obj === backScreen;
      obj.castShadow = !isDisplayFace;
      obj.receiveShadow = !isDisplayFace;
    }
  });

  let lastDoorOpen: boolean | null = null;
  let isDisposed = false;

  const renderState = (isOpen: boolean) => {
    if (isDisposed) return;
    drawCautionCanvas(dCtx, texW, texH, isOpen);
    mapTex.needsUpdate = true;

    if (isOpen) {
      statusLedMat.color.setHex(0x10b981);
      statusLedMat.emissive.setHex(0x34d399);
      statusLedMat.emissiveIntensity = 1.3;
      accentRailMat.emissive.setHex(0x38bdf8);
      accentRailMat.emissiveIntensity = 1.2;
    } else {
      statusLedMat.color.setHex(0xf59e0b);
      statusLedMat.emissive.setHex(0xf59e0b);
      statusLedMat.emissiveIntensity = 1.25;
      accentRailMat.emissive.setHex(0x0ea5e9);
      accentRailMat.emissiveIntensity = 0.95;
    }
  };

  const updateDoorState = (isOpen: boolean) => {
    if (lastDoorOpen === isOpen) return;
    lastDoorOpen = isOpen;
    renderState(isOpen);
  };

  // Draw initial closed state immediately
  updateDoorState(false);

  // Refresh texture once after web fonts finish loading so Orbitron/Rajdhani/JetBrains Mono are sharp
  if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (!isDisposed && lastDoorOpen !== null) {
        renderState(lastDoorOpen);
      }
    });
  }

  const dispose = () => {
    isDisposed = true;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, updateDoorState, dispose };
}
