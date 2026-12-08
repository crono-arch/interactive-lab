import * as THREE from 'three';

export interface UnderConstructionSignAssembly {
  group: THREE.Group;
  setModelLabel: (label: string | null) => void;
  update: (delta: number, elapsedTime: number) => void;
  dispose: () => void;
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

function drawHazardBand(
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

  ctx.fillStyle = isEmissive ? '#1f1002' : '#111318';
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = isEmissive ? '#f59e0b' : '#facc15';
  const stripeW = 54;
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

function drawBillboardCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  modelName: string,
  isEmissive: boolean
) {
  // Deep industrial charcoal/slate backdrop
  if (!isEmissive) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#0a0f18');
    grad.addColorStop(0.5, '#111827');
    grad.addColorStop(1, '#070b12');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = '#04060a';
  }
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural blueprint grid
  ctx.strokeStyle = isEmissive ? 'rgba(245, 158, 11, 0.08)' : 'rgba(56, 189, 248, 0.11)';
  ctx.lineWidth = 2;
  const gridStep = 64;
  for (let gx = 0; gx <= width; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy <= height; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // Top & Bottom bold yellow/black industrial hazard bands
  const bandH = 84;
  drawHazardBand(ctx, 0, 0, width, bandH, isEmissive);
  drawHazardBand(ctx, 0, height - bandH, width, bandH, isEmissive);

  // Outer amber border frame
  const padX = 56;
  const frameY = bandH + 34;
  const frameW = width - padX * 2;
  const frameH = height - (bandH + 34) * 2;

  ctx.fillStyle = isEmissive ? 'rgba(245, 158, 11, 0.06)' : 'rgba(9, 14, 24, 0.86)';
  drawRoundedRect(ctx, padX, frameY, frameW, frameH, 22);
  ctx.fill();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Inner corner tech ticks
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  const tickLen = 46;
  const corners: Array<[number, number, number, number]> = [
    [padX + 24, frameY + 24, 1, 1],
    [padX + frameW - 24, frameY + 24, -1, 1],
    [padX + 24, frameY + frameH - 24, 1, -1],
    [padX + frameW - 24, frameY + frameH - 24, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * tickLen);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * tickLen, cy);
    ctx.stroke();
  }

  // Top warning header badge
  const topLabelY = frameY + 94;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 38px "JetBrains Mono", monospace';
  ctx.fillText('AVISO DE SECTOR  //  SALA DE PRUEBAS EN DESARROLLO', width / 2, topLabelY);

  // Twin warning triangle icons flanking the headline
  const drawWarningTriangle = (cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 1.05, cy + r * 0.78);
    ctx.lineTo(cx - r * 1.05, cy + r * 0.78);
    ctx.closePath();
    ctx.fillStyle = isEmissive ? 'rgba(245, 158, 11, 0.35)' : 'rgba(245, 158, 11, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 72px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy + r * 0.56);
    ctx.restore();
  };

  const mainBandY = frameY + 150;
  const mainBandH = 264;
  ctx.fillStyle = isEmissive ? 'rgba(245, 158, 11, 0.16)' : 'rgba(120, 53, 15, 0.34)';
  drawRoundedRect(ctx, padX + 52, mainBandY, frameW - 104, mainBandH, 16);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 5;
  ctx.stroke();

  const iconCenterY = mainBandY + mainBandH / 2 + 6;
  drawWarningTriangle(padX + 168, iconCenterY, 64);
  drawWarningTriangle(width - padX - 168, iconCenterY, 64);

  // Main Headline: [ BAJO CONSTRUCCION ]
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = isEmissive ? 24 : 14;
  ctx.font = '900 112px "Rajdhani", "Segoe UI", sans-serif';
  ctx.fillText('[ BAJO CONSTRUCCION ]', width / 2, mainBandY + 170);
  ctx.restore();

  // Dynamic model status plate below
  const subBoxY = mainBandY + mainBandH + 46;
  const subBoxH = 148;
  ctx.fillStyle = isEmissive ? 'rgba(8, 20, 34, 0.55)' : 'rgba(10, 18, 32, 0.92)';
  drawRoundedRect(ctx, padX + 120, subBoxY, frameW - 240, subBoxH, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.fillText('CUARTO CORRESPONDIENTE AL MODELO SELECCIONADO:', width / 2, subBoxY + 54);

  const cleanName = modelName.trim() ? modelName.toUpperCase() : 'MODELO SIN CUARTO ASIGNADO';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 50px "JetBrains Mono", monospace';
  ctx.fillText(cleanName, width / 2, subBoxY + 116);

  // Bottom engineering telemetry line
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(
    'PROXIMAMENTE DISPONIBLE  •  SELECCIONA OTRO EXPERIMENTO EN LA MESA PARA PROBAR',
    width / 2,
    frameY + frameH - 42
  );

  // Crisp scanlines
  for (let sy = 0; sy < height; sy += 6) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, sy, width, 2);
  }
}

function createHazardStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  drawHazardBand(ctx, 0, 0, 512, 128, false);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createDeckGridTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141b26';
  ctx.fillRect(0, 0, 512, 512);

  // Steel diamond/industrial plate grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  // Subtle bolts at intersections
  ctx.fillStyle = 'rgba(203, 213, 225, 0.28)';
  for (let gx = 32; gx < 512; gx += 64) {
    for (let gy = 32; gy < 512; gy += 64) {
      ctx.beginPath();
      ctx.arc(gx, gy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a multi-part industrial 3D "[BAJO CONSTRUCCION]" billboard & construction bay deck
 * positioned behind the lab observation window whenever a selected model has no testing room yet.
 */
export function createUnderConstructionSign(): UnderConstructionSignAssembly {
  const group = new THREE.Group();
  group.name = 'under-construction-billboard-bay';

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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const hazardTex = trackTex(createHazardStripeTexture());
  const deckTex = trackTex(createDeckGridTexture());

  // Varied PBR materials (distinct metalness & roughness across adjacent structural parts)
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.78,
      roughness: 0.32,
      envMapIntensity: 1.5,
    })
  );
  const matteFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.35,
      roughness: 0.68,
      envMapIntensity: 1.1,
    })
  );
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: deckTex,
      color: 0x94a3b8,
      metalness: 0.52,
      roughness: 0.58,
      envMapIntensity: 1.2,
    })
  );
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.44,
      metalness: 0.18,
      envMapIntensity: 1.15,
    })
  );
  const amberGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.6,
      roughness: 0.18,
      metalness: 0.3,
    })
  );
  const beaconDomeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 1.4,
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    })
  );
  const coneOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.42,
      metalness: 0.05,
      envMapIntensity: 1.0,
    })
  );
  const coneStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: new THREE.Color(0xe2e8f0),
      emissiveIntensity: 0.38,
      roughness: 0.25,
      metalness: 0.1,
    })
  );
  const rubberBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  // Billboard procedural display canvases (2048x1024 -> 2:1 aspect)
  const texW = 2048;
  const texH = 1024;
  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = texW;
  diffuseCanvas.height = texH;
  const diffuseCtx = diffuseCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = texW;
  emissiveCanvas.height = texH;
  const emissiveCtx = emissiveCanvas.getContext('2d')!;

  let currentLabel = '';
  drawBillboardCanvas(diffuseCtx, texW, texH, currentLabel, false);
  drawBillboardCanvas(emissiveCtx, texW, texH, currentLabel, true);

  const mapTex = trackTex(new THREE.CanvasTexture(diffuseCanvas));
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = 8;
  mapTex.needsUpdate = true;

  const emissiveTex = trackTex(new THREE.CanvasTexture(emissiveCanvas));
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  emissiveTex.anisotropy = 8;
  emissiveTex.needsUpdate = true;

  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'UnderConstructionBillboardMat',
      map: mapTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emissiveTex,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.14,
      envMapIntensity: 1.2,
    })
  );

  // 1. Industrial Steel Staging Deck (bottom sits flush at local y = 0)
  const deckGeo = trackGeo(new THREE.BoxGeometry(16.0, 0.3, 9.6));
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.position.set(0, 0.15, 0.6);
  group.add(deckMesh);

  // Front & side hazard curb trim on deck
  const frontCurb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.08, 0.32, 0.24)), hazardMat);
  frontCurb.position.set(0, 0.16, 5.42);
  group.add(frontCurb);

  // 2. Heavy Twin Support Plinths + Vertical Steel Gantry Towers + Cross Bracing
  const pylonGeo = trackGeo(new THREE.BoxGeometry(0.55, 5.2, 0.65));
  const plinthGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.45, 2.2));
  const braceGeo = trackGeo(new THREE.BoxGeometry(0.24, 3.1, 0.24));

  for (const sx of [-4.2, 4.2]) {
    const plinth = new THREE.Mesh(plinthGeo, matteFrameMat);
    plinth.position.set(sx, 0.525, -0.2);
    group.add(plinth);

    const pylon = new THREE.Mesh(pylonGeo, darkSteelMat);
    pylon.position.set(sx, 3.25, -0.25);
    group.add(pylon);

    // Angled rear buttress struts for realistic load-bearing billboard silhouette
    const strut = new THREE.Mesh(braceGeo, darkSteelMat);
    strut.position.set(sx, 1.85, -1.25);
    strut.rotation.x = 0.52;
    group.add(strut);
  }

  // Lower horizontal structural tie beam
  const lowerBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.95, 0.36, 0.42)), darkSteelMat);
  lowerBeam.position.set(0, 2.15, -0.25);
  group.add(lowerBeam);

  // 3. Main Armored Billboard Frame & Illuminated Canvas Display (11.2m x 5.6m)
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 5.35, 0);

  const backingBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.8, 6.2, 0.46)), darkSteelMat);
  boardGroup.add(backingBox);

  const innerBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.45, 5.85, 0.12)), matteFrameMat);
  innerBezel.position.set(0, 0, 0.22);
  boardGroup.add(innerBezel);

  // Side amber accent rails
  const sideRailGeo = trackGeo(new THREE.BoxGeometry(0.14, 6.0, 0.52));
  for (const sx of [-5.96, 5.96]) {
    const sideRail = new THREE.Mesh(sideRailGeo, amberGlowMat);
    sideRail.position.set(sx, 0, 0.04);
    boardGroup.add(sideRail);
  }

  // Front glowing display plane (+Z faces directly toward the lab observation window)
  const displayPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11.1, 5.55)), screenMat);
  displayPlane.position.set(0, 0, 0.295);
  boardGroup.add(displayPlane);

  // 4. Overhead Floodlight Boom + 3 Industrial Lamp Fixtures
  const lightBoom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.4, 0.14, 0.14)), darkSteelMat);
  lightBoom.position.set(0, 3.32, 1.05);
  boardGroup.add(lightBoom);

  const armGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.12, 1.15));
  const hoodGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.22, 0.42));
  const bulbGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.08, 0.28));
  for (const lx of [-3.4, 0, 3.4]) {
    const arm = new THREE.Mesh(armGeo, darkSteelMat);
    arm.position.set(lx, 3.32, 0.52);
    boardGroup.add(arm);

    const hood = new THREE.Mesh(hoodGeo, matteFrameMat);
    hood.position.set(lx, 3.22, 1.08);
    hood.rotation.x = 0.42;
    boardGroup.add(hood);

    const bulb = new THREE.Mesh(bulbGeo, amberGlowMat);
    bulb.position.set(lx, 3.12, 1.04);
    bulb.rotation.x = 0.42;
    boardGroup.add(bulb);
  }

  // 5. Twin Top Rotating Warning Beacons
  const beaconRotors: THREE.Group[] = [];
  const beaconBaseGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.3, 0.22, 16));
  const beaconDomeGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.23, 0.36, 16));
  const reflectorGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.26, 0.06));

  for (const bx of [-5.25, 5.25]) {
    const bBase = new THREE.Mesh(beaconBaseGeo, matteFrameMat);
    bBase.position.set(bx, 3.21, 0.04);
    boardGroup.add(bBase);

    const dome = new THREE.Mesh(beaconDomeGeo, beaconDomeMat);
    dome.position.set(bx, 3.48, 0.04);
    boardGroup.add(dome);

    const rotor = new THREE.Group();
    rotor.position.set(bx, 3.48, 0.04);
    const reflector = new THREE.Mesh(reflectorGeo, amberGlowMat);
    reflector.position.set(0, 0, 0.08);
    rotor.add(reflector);
    boardGroup.add(rotor);
    beaconRotors.push(rotor);
  }

  group.add(boardGroup);

  // 6. Industrial Safety Barricades flanking the billboard base
  const barLegGeo = trackGeo(new THREE.BoxGeometry(0.12, 1.35, 0.12));
  const barPlankGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.42, 0.12));
  for (const bx of [-4.6, 4.6]) {
    const barricade = new THREE.Group();
    barricade.position.set(bx, 0.3, 2.55);
    barricade.rotation.y = bx < 0 ? 0.18 : -0.18;

    for (const lx of [-1.25, 1.25]) {
      const frontLeg = new THREE.Mesh(barLegGeo, darkSteelMat);
      frontLeg.position.set(lx, 0.65, 0.24);
      frontLeg.rotation.x = -0.22;
      barricade.add(frontLeg);

      const backLeg = new THREE.Mesh(barLegGeo, darkSteelMat);
      backLeg.position.set(lx, 0.65, -0.24);
      backLeg.rotation.x = 0.22;
      barricade.add(backLeg);
    }

    const topPlank = new THREE.Mesh(barPlankGeo, hazardMat);
    topPlank.position.set(0, 1.12, 0);
    barricade.add(topPlank);

    const lowPlank = new THREE.Mesh(barPlankGeo, matteFrameMat);
    lowPlank.position.set(0, 0.56, 0);
    barricade.add(lowPlank);

    group.add(barricade);
  }

  // 7. Traffic Safety Cones (tapered cone + reflective collar + weighted rubber base)
  const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.08, 0.62));
  const coneBodyGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.24, 0.86, 16));
  const coneRingGeo = trackGeo(new THREE.CylinderGeometry(0.115, 0.165, 0.22, 16, 1, true));
  const coneCoords: Array<[number, number]> = [
    [-6.5, 3.6],
    [-2.4, 3.4],
    [2.4, 3.4],
    [6.5, 3.6],
  ];
  for (const [cx, cz] of coneCoords) {
    const cone = new THREE.Group();
    cone.position.set(cx, 0.3, cz);

    const cBase = new THREE.Mesh(coneBaseGeo, rubberBaseMat);
    cBase.position.y = 0.04;
    cone.add(cBase);

    const cBody = new THREE.Mesh(coneBodyGeo, coneOrangeMat);
    cBody.position.y = 0.47;
    cone.add(cBody);

    const cStripe = new THREE.Mesh(coneRingGeo, coneStripeMat);
    cStripe.position.y = 0.56;
    cone.add(cStripe);

    group.add(cone);
  }

  // Dedicated front warm illumination so the billboard reads brightly through the observation glass
  const frontLight = new THREE.PointLight(0xfde68a, 4.2, 26, 1.25);
  frontLight.position.set(0, 6.2, 4.8);
  group.add(frontLight);

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = true;
    }
  });

  const setModelLabel = (label: string | null) => {
    const next = (label || '').trim();
    if (next === currentLabel) return;
    currentLabel = next;
    drawBillboardCanvas(diffuseCtx, texW, texH, currentLabel, false);
    drawBillboardCanvas(emissiveCtx, texW, texH, currentLabel, true);
    mapTex.needsUpdate = true;
    emissiveTex.needsUpdate = true;
  };

  const update = (delta: number, elapsedTime: number) => {
    if (!group.visible) return;
    const clampedDelta = Math.min(delta, 0.08);
    beaconRotors[0].rotation.y += clampedDelta * 5.2;
    beaconRotors[1].rotation.y -= clampedDelta * 5.2;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.4);
    beaconDomeMat.emissiveIntensity = 1.0 + pulse * 1.45;
    amberGlowMat.emissiveIntensity = 1.25 + pulse * 0.65;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { group, setModelLabel, update, dispose };
}
