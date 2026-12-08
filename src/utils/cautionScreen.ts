import * as THREE from 'three';

export interface CautionScreenAssembly {
  group: THREE.Group;
  setDisappearProgress: (t: number) => void;
  dispose: () => void;
}

const CAUTION_HEADER = '>>>SYSTEM PROTOCOL: CAUTION SCREEN<<<';
const CAUTION_BODY =
  'bienvenidos al laboratorio y gracias para probar nuestros experimentos. tienes despues de entrar a tu derecha, los experimentos que tu puedes probar sus afectividadeds. cada uno tiene su fuerza. espero que le interese.';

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

function drawHazardStripeBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isEmissive: boolean
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = isEmissive ? '#451a03' : '#1c1204';
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = isEmissive ? '#f59e0b' : '#fbbf24';
  const stripeW = 34;
  for (let sx = x - h; sx < x + w + h; sx += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + stripeW, y + h);
    ctx.lineTo(sx + stripeW + h, y);
    ctx.lineTo(sx + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCautionCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isEmissive: boolean
) {
  // Deep tactical display background
  if (!isEmissive) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#070c14');
    grad.addColorStop(0.5, '#0b1422');
    grad.addColorStop(1, '#050910');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#03060b';
  }
  ctx.fillRect(0, 0, width, height);

  // Blueprint micro-grid
  ctx.strokeStyle = isEmissive ? 'rgba(245, 158, 11, 0.06)' : 'rgba(56, 189, 248, 0.10)';
  ctx.lineWidth = 1.5;
  const step = 64;
  for (let gx = 0; gx <= width; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy <= height; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  const pad = 42;
  const innerW = width - pad * 2;

  // Outer glowing amber HUD frame
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 5;
  drawRoundedRect(ctx, pad, pad, innerW, height - pad * 2, 18);
  ctx.stroke();

  // Top & Bottom Caution Hazard Chevron Strips
  drawHazardStripeBand(ctx, pad + 18, pad + 18, innerW - 36, 30, isEmissive);
  drawHazardStripeBand(ctx, pad + 18, height - pad - 48, innerW - 36, 30, isEmissive);

  // System Protocol Header Box
  const hdrY = pad + 64;
  const hdrH = 122;
  ctx.fillStyle = isEmissive ? 'rgba(245, 158, 11, 0.16)' : 'rgba(120, 53, 15, 0.36)';
  drawRoundedRect(ctx, pad + 24, hdrY, innerW - 48, hdrH, 12);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Warning diamond icon left of header
  const triCx = pad + 92;
  const triCy = hdrY + hdrH / 2 + 4;
  ctx.strokeStyle = '#fbbf24';
  ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(triCx, triCy - 34);
  ctx.lineTo(triCx + 34, triCy + 26);
  ctx.lineTo(triCx - 34, triCy + 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.font = '900 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('!', triCx, triCy + 18);

  // Exact Caution Screen Title
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 44px "JetBrains Mono", monospace';
  ctx.fillText(CAUTION_HEADER, pad + 152, hdrY + 75);

  // Main Message Card
  const msgY = hdrY + hdrH + 28;
  const msgH = 540;
  ctx.fillStyle = isEmissive ? 'rgba(8, 18, 30, 0.65)' : 'rgba(6, 15, 26, 0.88)';
  drawRoundedRect(ctx, pad + 24, msgY, innerW - 48, msgH, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Cyan vertical accent bar
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(pad + 44, msgY + 34, 10, msgH - 68);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('AVISO DE ACCESO // ZONA DE EXPERIMENTACIÓN', pad + 78, msgY + 62);

  // User's exact briefing text rendered large and crisp
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 45px "Rajdhani", "Segoe UI", sans-serif';
  const lines = wrapTextLines(ctx, CAUTION_BODY, innerW - 160);
  const startTextY = msgY + 132;
  const lineStep = 64;
  lines.forEach((line, idx) => {
    if (startTextY + idx * lineStep < msgY + msgH - 28) {
      ctx.fillText(line, pad + 78, startTextY + idx * lineStep);
    }
  });

  // Bottom directional status strip
  const footY = msgY + msgH + 22;
  const footH = height - pad - 62 - footY;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  drawRoundedRect(ctx, pad + 24, footY, innerW - 48, footH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('● ACCESO AIRLOCK FRONTAL', pad + 52, footY + footH / 2 + 9);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('EXPERIMENTOS A TU DERECHA AL ENTRAR ▶', width - pad - 52, footY + footH / 2 + 9);
  ctx.textAlign = 'left';

  // Scanline overlay for crisp monitor feel
  for (let sy = 0; sy < height; sy += 6) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.fillRect(0, sy, width, 2);
  }
}

/**
 * Builds an armored sci-fi Caution Briefing Screen kiosk standing in front of the airlock door,
 * angled toward the approaching player without blocking access through the trigger_box/door.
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

  // Materials (matte anti-glare finish; transparent-capable so the kiosk can fade & retract smoothly)
  const chassisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.25,
      roughness: 0.78,
      envMapIntensity: 0.35,
      transparent: true,
      opacity: 1,
    })
  );
  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.2,
      roughness: 0.85,
      envMapIntensity: 0.25,
      transparent: true,
      opacity: 1,
    })
  );
  const amberNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.4,
      transparent: true,
      opacity: 1,
    })
  );
  const cyanNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.4,
      transparent: true,
      opacity: 1,
    })
  );

  // Canvas Display Textures (1600x1024 -> 1.56 aspect matching 4.7m x 3.0m display plane)
  const texW = 1600;
  const texH = 1024;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = texW;
  dCanvas.height = texH;
  const dCtx = dCanvas.getContext('2d')!;
  drawCautionCanvas(dCtx, texW, texH, false);

  const mapTex = new THREE.CanvasTexture(dCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = 8;
  mapTex.needsUpdate = true;
  textures.push(mapTex);

  // Unlit matte display material eliminates all specular glare/glint from overhead lights, IBL, and flashlight
  const screenMat = trackMat(
    new THREE.MeshBasicMaterial({
      name: 'CautionScreenMat',
      map: mapTex,
      color: new THREE.Color('#ffffff'),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
    })
  );

  // 1. Anchored Floor Plinth (flush at local y = 0)
  const basePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.1, 0.24, 1.45)), darkTrimMat);
  basePlate.position.set(0, 0.12, 0);
  group.add(basePlate);

  const upperPlinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 0.24, 1.05)), chassisMat);
  upperPlinth.position.set(0, 0.36, 0);
  group.add(upperPlinth);

  const baseAmberStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.56, 0.07, 1.1)), amberNeonMat);
  baseAmberStrip.position.set(0, 0.26, 0);
  group.add(baseAmberStrip);

  // 2. Twin Vertical Support Pylons
  for (const sx of [-1.75, 1.75]) {
    const col = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 3.05, 0.48)), chassisMat);
    col.position.set(sx, 1.9, -0.04);
    group.add(col);

    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 2.7, 0.52)), cyanNeonMat);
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

  // Left/Right side neon framing bars
  for (const sx of [-2.56, 2.56]) {
    const sideBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 3.2, 0.3)), amberNeonMat);
    sideBar.position.set(sx, 0, 0.02);
    monitorGroup.add(sideBar);
  }

  // Top beacon hood
  const topBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.11, 0.2)), amberNeonMat);
  topBar.position.set(0, 1.73, 0.02);
  monitorGroup.add(topBar);

  // Glowing Front Display Screen Plane
  const screenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.7, 3.0)), screenMat);
  screenPlane.position.set(0, 0, 0.16);
  monitorGroup.add(screenPlane);

  // Subtle back screen panel so viewing from behind door looks clean too
  const backScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.7, 3.0)), screenMat);
  backScreen.position.set(0, 0, -0.145);
  backScreen.rotation.y = Math.PI;
  monitorGroup.add(backScreen);

  group.add(monitorGroup);

  // Tag all meshes for click interaction & shadow setup
  group.traverse((obj) => {
    obj.userData.isCautionScreen = true;
    if (obj instanceof THREE.Mesh) {
      const isDisplayFace = obj === screenPlane || obj === backScreen;
      obj.castShadow = !isDisplayFace;
      obj.receiveShadow = !isDisplayFace;
    }
  });

  const setDisappearProgress = (rawT: number) => {
    const t = THREE.MathUtils.clamp(rawT, 0, 1);
    if (t >= 0.995) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const eased = t * t * (3 - 2 * t);
    const fade = 1 - eased;
    group.scale.set(1, Math.max(0.02, 1 - eased * 0.92), Math.max(0.02, 1 - eased * 0.5));
    screenMat.opacity = fade;
    chassisMat.opacity = fade;
    darkTrimMat.opacity = fade;
    amberNeonMat.opacity = fade;
    cyanNeonMat.opacity = fade;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, setDisappearProgress, dispose };
}
