import * as THREE from 'three';

export interface DeskSelectButtonRig {
  group: THREE.Group;
  plungerGroup: THREE.Group;
  plungerMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshStandardMaterial;
  restingPlungerY: number;
  pressTimer: number;
}

/**
 * Builds a tactile 4-part procedural 3D selection button assembly for the desk console,
 * grounded at local y = 0 (bottom-center pivot) so it sits flush on the desk surface.
 */
export function createDeskSelectButton(): DeskSelectButtonRig {
  const group = new THREE.Group();
  group.name = 'select-button';

  const tagMesh = (mesh: THREE.Mesh) => {
    mesh.name = 'select-button';
    mesh.userData.isSelectButton = true;
    mesh.userData.preservePropMaterial = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  };

  // 1. Beveled octagonal brushed gunmetal base housing (distinct from dark navy desk)
  const octShape = new THREE.Shape();
  const outerR = 0.29;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(angle) * outerR;
    const y = Math.sin(angle) * outerR;
    if (i === 0) octShape.moveTo(x, y);
    else octShape.lineTo(x, y);
  }
  octShape.closePath();

  const housingGeo = new THREE.ExtrudeGeometry(octShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  housingGeo.rotateX(-Math.PI / 2);
  housingGeo.translate(0, 0.015, 0);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.82,
    roughness: 0.42,
    envMapIntensity: 1.55,
  });
  const housingMesh = new THREE.Mesh(housingGeo, housingMat);
  tagMesh(housingMesh);
  group.add(housingMesh);

  // 2. Bright brushed stainless collar bezel
  const collarGeo = new THREE.CylinderGeometry(0.22, 0.25, 0.08, 24);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.9,
    roughness: 0.2,
    envMapIntensity: 1.75,
  });
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.position.y = 0.115;
  tagMesh(collarMesh);
  group.add(collarMesh);

  // 3. Illuminated status halo ring seated around collar top
  const haloGeo = new THREE.TorusGeometry(0.215, 0.022, 12, 32);
  haloGeo.rotateX(Math.PI / 2);
  const haloMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.25,
    metalness: 0.15,
    roughness: 0.18,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.y = 0.155;
  tagMesh(haloMesh);
  group.add(haloMesh);

  // 4. Tactile backlit polycarbonate plunger assembly (cap + glowing target reticle)
  const plungerGroup = new THREE.Group();
  plungerGroup.name = 'select-button';
  const restingPlungerY = 0.16;
  plungerGroup.position.y = restingPlungerY;

  const plungerGeo = new THREE.CylinderGeometry(0.175, 0.195, 0.11, 24);
  const plungerMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.95,
    metalness: 0.16,
    roughness: 0.16,
    envMapIntensity: 1.65,
  });
  const plungerMesh = new THREE.Mesh(plungerGeo, plungerMat);
  plungerMesh.position.y = 0.055;
  tagMesh(plungerMesh);
  plungerGroup.add(plungerMesh);

  const reticleGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.02, 16);
  const reticleMat = new THREE.MeshStandardMaterial({
    color: 0xf0f9ff,
    emissive: 0x7dd3fc,
    emissiveIntensity: 1.35,
    metalness: 0.08,
    roughness: 0.1,
  });
  const reticleMesh = new THREE.Mesh(reticleGeo, reticleMat);
  reticleMesh.position.y = 0.114;
  tagMesh(reticleMesh);
  plungerGroup.add(reticleMesh);

  group.add(plungerGroup);

  // Scale up visual desk button (~1.38x) for easier visibility & interaction without overlapping neighbors
  group.scale.setScalar(1.38);

  // Generous invisible raycast hitbox pad (~0.85m x 0.62m x 0.85m world) over the center selection button
  const hitboxGeo = new THREE.BoxGeometry(0.62, 0.45, 0.62);
  const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitboxMesh = new THREE.Mesh(hitboxGeo, hitboxMat);
  hitboxMesh.position.set(0, 0.22, 0);
  hitboxMesh.name = 'select-button';
  hitboxMesh.userData.isSelectButton = true;
  hitboxMesh.userData.isInvisibleHitbox = true;
  group.add(hitboxMesh);

  return {
    group,
    plungerGroup,
    plungerMat,
    haloMat,
    restingPlungerY,
    pressTimer: 0,
  };
}

export interface WaterJetRig {
  group: THREE.Group;
  coreBeam: THREE.Mesh;
  outerSpray: THREE.Mesh;
  mistSpray: THREE.Mesh;
  nozzleFlare: THREE.Mesh;
  splashRing: THREE.Mesh;
  splashSphere: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  outerMat: THREE.MeshBasicMaterial;
  mistMat: THREE.MeshBasicMaterial;
  splashMat: THREE.MeshBasicMaterial;
  coreTex: THREE.CanvasTexture;
  outerTex: THREE.CanvasTexture;
  mistTex: THREE.CanvasTexture;
  splashTex: THREE.CanvasTexture;
}

function createWaterFoamTexture(variant: 'core' | 'outer' | 'mist'): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (variant === 'core') {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.72)';
      ctx.fillRect(0, 0, w, h);
    } else if (variant === 'outer') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    const streakCount = variant === 'core' ? 160 : variant === 'outer' ? 130 : 90;
    for (let i = 0; i < streakCount; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const sw = variant === 'core' ? 2 + Math.random() * 7 : 2 + Math.random() * 10;
      const sh = 24 + Math.random() * 92;
      const alpha =
        variant === 'core'
          ? 0.25 + Math.random() * 0.65
          : variant === 'outer'
            ? 0.15 + Math.random() * 0.55
            : 0.08 + Math.random() * 0.34;
      const isWhiteFoam = Math.random() < (variant === 'core' ? 0.65 : 0.72);
      ctx.fillStyle = isWhiteFoam
        ? `rgba(240, 249, 255, ${alpha})`
        : `rgba(125, 211, 252, ${alpha})`;

      // Wrap vertically for seamless repeat scrolling
      ctx.fillRect(x, y, sw, sh);
      if (y + sh > h) {
        ctx.fillRect(x, y - h, sw, sh);
      }
    }

    // Add frothy bubbles & turbulence specks
    const bubbleCount = variant === 'core' ? 110 : 85;
    for (let i = 0; i < bubbleCount; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 1.5 + Math.random() * 4.5;
      const alpha = 0.25 + Math.random() * 0.55;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createWaterSplashDiscTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.35, 'rgba(224, 242, 254, 0.78)');
    grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.38)');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Irregular water splash droplets around rim
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2 + Math.random() * 0.2;
      const dist = 24 + Math.random() * 32;
      const r = 2 + Math.random() * 5.5;
      ctx.fillStyle = `rgba(240, 249, 255, ${0.4 + Math.random() * 0.5})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a realistic frothy pressurized water jet + aerated spray sheath + splash burst oriented along local +Z.
 */
export function createWaterJetRig(): WaterJetRig {
  const group = new THREE.Group();
  group.name = 'watering_bot_water_jet';
  group.visible = false;

  const coreTex = createWaterFoamTexture('core');
  coreTex.repeat.set(2, 4);
  const outerTex = createWaterFoamTexture('outer');
  outerTex.repeat.set(3, 5);
  const mistTex = createWaterFoamTexture('mist');
  mistTex.repeat.set(3, 4);
  const splashTex = createWaterSplashDiscTexture();

  const coreGeo = new THREE.CylinderGeometry(0.42, 0.76, 1, 18, 1, true);
  coreGeo.rotateX(Math.PI / 2);
  coreGeo.translate(0, 0, 0.5);
  const coreMat = new THREE.MeshBasicMaterial({
    map: coreTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const coreBeam = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreBeam);

  const outerGeo = new THREE.CylinderGeometry(0.68, 1.65, 1, 18, 1, true);
  outerGeo.rotateX(Math.PI / 2);
  outerGeo.translate(0, 0, 0.5);
  const outerMat = new THREE.MeshBasicMaterial({
    map: outerTex,
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const outerSpray = new THREE.Mesh(outerGeo, outerMat);
  group.add(outerSpray);

  const mistGeo = new THREE.CylinderGeometry(0.95, 2.55, 1, 18, 1, true);
  mistGeo.rotateX(Math.PI / 2);
  mistGeo.translate(0, 0, 0.5);
  const mistMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const mistSpray = new THREE.Mesh(mistGeo, mistMat);
  group.add(mistSpray);

  const nozzleGeo = new THREE.ConeGeometry(0.95, 2.2, 16, 1, true);
  nozzleGeo.rotateX(-Math.PI / 2);
  nozzleGeo.translate(0, 0, 1.0);
  const nozzleFlare = new THREE.Mesh(nozzleGeo, outerMat);
  group.add(nozzleFlare);

  const splashGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const splashMat = new THREE.MeshBasicMaterial({
    map: splashTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const splashRing = new THREE.Mesh(splashGeo, splashMat);
  group.add(splashRing);

  const splashSphereGeo = new THREE.SphereGeometry(1.55, 14, 12);
  const splashSphere = new THREE.Mesh(splashSphereGeo, outerMat);
  group.add(splashSphere);

  return {
    group,
    coreBeam,
    outerSpray,
    mistSpray,
    nozzleFlare,
    splashRing,
    splashSphere,
    coreMat,
    outerMat,
    mistMat,
    splashMat,
    coreTex,
    outerTex,
    mistTex,
    splashTex,
  };
}

export interface PedestalBeaconRig {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  coreMesh: THREE.Object3D;
  ringMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  badgeSprite: THREE.Sprite;
  badgeMat: THREE.SpriteMaterial;
  updateState: (
    canPilot: boolean,
    elapsedTime: number,
    delta: number,
    accentHex?: number,
    isMaster?: boolean
  ) => void;
  dispose: () => void;
}

function createPedestalControlBadgeTexture(canPilot: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  const border = canPilot ? '#34d399' : '#38bdf8';
  const fillBg = canPilot ? 'rgba(4, 34, 24, 0.90)' : 'rgba(10, 20, 34, 0.88)';
  const textCol = canPilot ? '#38BDF8' : '#bae6fd';
  const subCol = canPilot ? '#38BDF8' : '#94a3b8';

  // Rounded plaque
  const pad = 10;
  const r = 24;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(w - pad - r, pad);
  ctx.quadraticCurveTo(w - pad, pad, w - pad, pad + r);
  ctx.lineTo(w - pad, h - pad - r);
  ctx.quadraticCurveTo(w - pad, h - pad, w - pad - r, h - pad);
  ctx.lineTo(pad + r, h - pad);
  ctx.quadraticCurveTo(pad, h - pad, pad, h - pad - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();

  ctx.fillStyle = fillBg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = border;
  ctx.stroke();

  // Mini gamepad icon on the left
  ctx.save();
  ctx.translate(78, h / 2);
  ctx.strokeStyle = border;
  ctx.fillStyle = canPilot ? 'rgba(52, 211, 153, 0.22)' : 'rgba(56, 189, 248, 0.18)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-36, -22, 72, 44, 14);
  ctx.fill();
  ctx.stroke();

  // D-pad cross inside icon
  ctx.fillStyle = border;
  ctx.fillRect(-24, -4, 18, 8);
  ctx.fillRect(-19, -9, 8, 18);

  // Action dots on right side of icon
  ctx.beginPath();
  ctx.arc(16, -6, 4, 0, Math.PI * 2);
  ctx.arc(24, 2, 4, 0, Math.PI * 2);
  ctx.arc(16, 10, 4, 0, Math.PI * 2);
  ctx.arc(8, 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Text lines
  ctx.fillStyle = textCol;
  ctx.font = 'bold 38px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(canPilot ? 'PILOTAR [E]' : 'CONTROL [E]', 138, 72);

  ctx.fillStyle = subCol;
  ctx.font = 'bold 22px monospace';
  ctx.fillText(canPilot ? 'PEDESTAL LISTO · CLIC' : 'CALIBRA MODELO [F]', 138, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a clear, unmistakable 3D remote controller emblem + holographic badge above the control pedestal.
 */
export function createPedestalBeacon(): PedestalBeaconRig {
  const group = new THREE.Group();
  group.name = 'control_pedestal_beacon';

  const markPedestal = (obj: THREE.Object3D) => {
    obj.userData.isControlPedestal = true;
  };
  markPedestal(group);

  // Outer status ring around pedestal console top
  const ringGeo = new THREE.TorusGeometry(0.68, 0.032, 14, 40);
  ringGeo.rotateX(Math.PI / 2);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.7,
    metalness: 0.25,
    roughness: 0.2,
    transparent: true,
    opacity: 0.88,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  markPedestal(ringMesh);
  group.add(ringMesh);

  // Secondary counter-rotating orbital ring (activates when a model is routed)
  const orbitRingGeo = new THREE.TorusGeometry(0.84, 0.018, 10, 40);
  orbitRingGeo.rotateX(Math.PI / 2);
  const orbitRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.1,
    metalness: 0.3,
    roughness: 0.2,
    transparent: true,
    opacity: 0.0,
  });
  const orbitRingMesh = new THREE.Mesh(orbitRingGeo, orbitRingMat);
  orbitRingMesh.position.y = 0.26;
  markPedestal(orbitRingMesh);
  group.add(orbitRingMesh);

  // Sculpted Golden Master Crown Ring (unfolds above pedestal when all 4/4 models are certified)
  const masterCrownGroup = new THREE.Group();
  masterCrownGroup.position.set(0, 0.92, 0);
  masterCrownGroup.visible = false;
  const masterCrownMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.55,
    metalness: 0.82,
    roughness: 0.16,
    transparent: true,
    opacity: 0.0,
  });
  const crownBaseGeo = new THREE.TorusGeometry(0.46, 0.022, 10, 32);
  crownBaseGeo.rotateX(Math.PI / 2);
  const crownBase = new THREE.Mesh(crownBaseGeo, masterCrownMat);
  markPedestal(crownBase);
  masterCrownGroup.add(crownBase);

  const spireGeo = new THREE.OctahedronGeometry(0.068, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const spire = new THREE.Mesh(spireGeo, masterCrownMat);
    spire.position.set(Math.cos(a) * 0.46, 0.09, Math.sin(a) * 0.46);
    markPedestal(spire);
    masterCrownGroup.add(spire);
  }
  group.add(masterCrownGroup);

  // Sculpted 3D Gamepad / Controller Emblem hovering inside the ring
  const controllerGroup = new THREE.Group();
  controllerGroup.name = 'control_pedestal_gamepad_symbol';
  controllerGroup.position.set(0, 0.42, 0);
  markPedestal(controllerGroup);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.x = -0.32;
  markPedestal(tiltGroup);
  controllerGroup.add(tiltGroup);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0f172a,
    emissiveIntensity: 0.45,
    metalness: 0.55,
    roughness: 0.28,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.25,
    metalness: 0.15,
    roughness: 0.15,
  });

  // Main controller chassis body (rounded capsule-like plate)
  const bodyShape = new THREE.Shape();
  const bw = 0.42;
  const bh = 0.22;
  const br = 0.09;
  bodyShape.moveTo(-bw + br, -bh);
  bodyShape.lineTo(bw - br, -bh);
  bodyShape.quadraticCurveTo(bw, -bh, bw, -bh + br);
  bodyShape.lineTo(bw, bh - br);
  bodyShape.quadraticCurveTo(bw, bh, bw - br, bh);
  bodyShape.lineTo(-bw + br, bh);
  bodyShape.quadraticCurveTo(-bw, bh, -bw, bh - br);
  bodyShape.lineTo(-bw, -bh + br);
  bodyShape.quadraticCurveTo(-bw, -bh, -bw + br, -bh);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  bodyGeo.center();
  const bodyMesh = new THREE.Mesh(bodyGeo, coreMat);
  markPedestal(bodyMesh);
  tiltGroup.add(bodyMesh);

  // Glowing perimeter trim band around controller chassis
  const rimGeo = new THREE.TorusGeometry(0.45, 0.015, 8, 36);
  rimGeo.scale(1.0, 0.56, 1.0);
  const rimMesh = new THREE.Mesh(rimGeo, accentMat);
  rimMesh.position.z = 0.0;
  markPedestal(rimMesh);
  tiltGroup.add(rimMesh);

  // Twin angled ergonomic grips (left & right)
  const gripGeo = new THREE.CapsuleGeometry(0.095, 0.26, 6, 12);
  const leftGrip = new THREE.Mesh(gripGeo, coreMat);
  leftGrip.position.set(-0.37, -0.22, -0.01);
  leftGrip.rotation.z = -0.34;
  leftGrip.rotation.x = 0.14;
  markPedestal(leftGrip);
  tiltGroup.add(leftGrip);

  const rightGrip = new THREE.Mesh(gripGeo, coreMat);
  rightGrip.position.set(0.37, -0.22, -0.01);
  rightGrip.rotation.z = 0.34;
  rightGrip.rotation.x = 0.14;
  markPedestal(rightGrip);
  tiltGroup.add(rightGrip);

  // Front & back face indicators so gamepad reads from BOTH sides of the pedestal
  for (const faceSign of [1, -1]) {
    const faceZ = faceSign * 0.088;

    // Left D-Pad cross
    const dpadH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.058, 0.03), accentMat);
    dpadH.position.set(-0.22, 0.02, faceZ);
    markPedestal(dpadH);
    tiltGroup.add(dpadH);

    const dpadV = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.18, 0.03), accentMat);
    dpadV.position.set(-0.22, 0.02, faceZ);
    markPedestal(dpadV);
    tiltGroup.add(dpadV);

    // Right 4-button diamond cluster (A/B/X/Y style)
    const btnGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.032, 14);
    btnGeo.rotateX(Math.PI / 2);
    const btnOffsets: Array<[number, number]> = [
      [0.22, 0.095],
      [0.22, -0.055],
      [0.145, 0.02],
      [0.295, 0.02],
    ];
    btnOffsets.forEach(([bx, by]) => {
      const btn = new THREE.Mesh(btnGeo, accentMat);
      btn.position.set(bx, by, faceZ);
      markPedestal(btn);
      tiltGroup.add(btn);
    });

    // Twin analog thumbstick caps
    const stickGeo = new THREE.CylinderGeometry(0.055, 0.062, 0.036, 16);
    stickGeo.rotateX(Math.PI / 2);
    for (const sx of [-0.09, 0.09]) {
      const stick = new THREE.Mesh(stickGeo, accentMat);
      stick.position.set(sx, -0.1, faceZ);
      markPedestal(stick);
      tiltGroup.add(stick);
    }
  }

  // Top remote wireless signal arcs above controller
  for (let i = 0; i < 2; i++) {
    const arcGeo = new THREE.TorusGeometry(0.16 + i * 0.1, 0.014, 8, 24, Math.PI * 0.68);
    const arcMesh = new THREE.Mesh(arcGeo, accentMat);
    arcMesh.position.set(0, 0.28 + i * 0.03, 0);
    arcMesh.rotation.z = Math.PI * 0.16;
    markPedestal(arcMesh);
    tiltGroup.add(arcMesh);
  }

  group.add(controllerGroup);

  // Floating camera-facing sprite badge ("CONTROL [E]" / "PILOTAR [E]")
  const standbyTex = createPedestalControlBadgeTexture(false);
  const readyTex = createPedestalControlBadgeTexture(true);
  const badgeMat = new THREE.SpriteMaterial({
    map: standbyTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.96,
  });
  const badgeSprite = new THREE.Sprite(badgeMat);
  badgeSprite.position.set(0, 1.32, 0);
  badgeSprite.scale.set(1.65, 0.62, 1);
  markPedestal(badgeSprite);
  group.add(badgeSprite);

  // Invisible click hitbox sphere around controller symbol so clicking is effortless
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 0.55, 0);
  hitMesh.userData.isControlPedestal = true;
  hitMesh.userData.isInvisibleHitbox = true;
  group.add(hitMesh);

  let lastReadyState: boolean | null = null;
  let orbitBlend = 0;
  let masterBlend = 0;
  const _unitColor = new THREE.Color();
  const _brightTint = new THREE.Color(0xffffff);

  const updateState: PedestalBeaconRig['updateState'] = (
    canPilot,
    elapsedTime,
    delta,
    accentHex = 0x34d399,
    isMaster = false
  ) => {
    controllerGroup.rotation.y += delta * (canPilot ? 1.85 : 0.75);
    badgeSprite.position.y = (isMaster ? 1.44 : 1.24) + Math.sin(elapsedTime * 3.0) * 0.05;

    orbitBlend = THREE.MathUtils.damp(orbitBlend, canPilot ? 1 : 0, 7, delta);
    masterBlend = THREE.MathUtils.damp(masterBlend, isMaster ? 1 : 0, 5, delta);

    if (canPilot) {
      _unitColor.setHex(accentHex);
      ringMat.color.copy(_unitColor);
      ringMat.emissive.copy(_unitColor);
      ringMat.emissiveIntensity = 1.25 + Math.sin(elapsedTime * 4.0) * 0.35;

      coreMat.color.copy(_unitColor).multiplyScalar(0.24);
      coreMat.emissive.copy(_unitColor).multiplyScalar(0.45);
      coreMat.emissiveIntensity = 0.78;

      accentMat.color.copy(_unitColor).lerp(_brightTint, 0.45);
      accentMat.emissive.copy(_unitColor);
      accentMat.emissiveIntensity = 1.55 + Math.sin(elapsedTime * 5.0) * 0.3;
    } else {
      const idleHex = isMaster ? 0xfacc15 : 0x38bdf8;
      const idleEm = isMaster ? 0xd97706 : 0x0284c7;
      ringMat.color.setHex(idleHex);
      ringMat.emissive.setHex(idleEm);
      ringMat.emissiveIntensity = isMaster ? 0.95 : 0.65;

      coreMat.color.setHex(0x1e293b);
      coreMat.emissive.setHex(0x0f172a);
      coreMat.emissiveIntensity = 0.45;

      accentMat.color.setHex(idleHex);
      accentMat.emissive.setHex(idleEm);
      accentMat.emissiveIntensity = isMaster ? 1.2 : 0.95;
    }

    orbitRingMesh.visible = orbitBlend > 0.02;
    if (orbitRingMesh.visible) {
      orbitRingMat.color.setHex(accentHex);
      orbitRingMat.emissive.setHex(accentHex);
      orbitRingMat.opacity = orbitBlend * 0.75;
      orbitRingMesh.rotation.z -= delta * 1.65;
      orbitRingMesh.rotation.x = Math.sin(elapsedTime * 1.9) * 0.22;
    }

    masterCrownGroup.visible = masterBlend > 0.02;
    if (masterCrownGroup.visible) {
      masterCrownMat.opacity = masterBlend * 0.92;
      masterCrownMat.emissiveIntensity = 1.3 + Math.sin(elapsedTime * 3.4) * 0.35;
      masterCrownGroup.rotation.y += delta * 1.1;
      masterCrownGroup.scale.setScalar(0.75 + masterBlend * 0.25);
    }

    if (lastReadyState !== canPilot) {
      lastReadyState = canPilot;
      badgeMat.map = canPilot ? readyTex : standbyTex;
      badgeMat.needsUpdate = true;
    }
  };

  const dispose = () => {
    standbyTex.dispose();
    readyTex.dispose();
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        if (obj instanceof THREE.Mesh && obj.geometry) geos.add(obj.geometry);
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) if (m) mats.add(m);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    ringMesh,
    coreMesh: controllerGroup,
    ringMat,
    coreMat,
    accentMat,
    badgeSprite,
    badgeMat,
    updateState,
    dispose,
  };
}


