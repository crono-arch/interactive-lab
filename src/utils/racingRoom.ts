import * as THREE from 'three';

export interface RacingStepCallbacks {
  onTeleportToTrack?: () => void;
  onBoostPad?: (padName: string) => void;
  onBumperHit?: (bumperName: string) => void;
  onLapComplete?: (lap: number, lapTimeSec: number, isBest: boolean) => void;
  onRespawnOnTrack?: () => void;
}

export interface RacingStepResult {
  onTrack: boolean;
  onTeleporter: boolean;
  speedKmh: number;
  lap: number;
  currentLapSec: number;
  bestLapSec: number | null;
  boostsHit: number;
  boostTimer: number;
  isGrounded: boolean;
  surfaceNormal: THREE.Vector3;
  roadYaw: number | null;
}

export interface RacingRoomController {
  root: THREE.Object3D;
  stagingSpawnPos: THREE.Vector3;
  stagingFloorY: number;
  trackSpawnPos: THREE.Vector3;
  trackSpawnYaw: number;
  ballRadius: number;
  teleporterPos: THREE.Vector3;
  trackLightPos: THREE.Vector3;
  isOnTrack: () => boolean;
  isOnTeleporter: (pos: THREE.Vector3) => boolean;
  teleportToTrack: (pos: THREE.Vector3, vel: THREE.Vector3) => number;
  teleportToStaging: (pos: THREE.Vector3, vel: THREE.Vector3) => number;
  resetRace: (pos: THREE.Vector3, vel: THREE.Vector3, keepOnTrack?: boolean) => number;
  stepBallPhysics: (
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    yaw: number,
    input: { forward: number; strafe: number; boostDash: boolean; jump: boolean },
    delta: number,
    elapsedTime: number,
    callbacks?: RacingStepCallbacks
  ) => RacingStepResult;
  updateVisuals: (delta: number, elapsedTime: number, isActiveRoom: boolean) => void;
  getLapCount: () => number;
  getBestLapSec: () => number | null;
  getBoostsHit: () => number;
  getCurrentSpeedKmh: () => number;
  dispose: () => void;
}

interface TriSample {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  nx: number;
  ny: number;
  nz: number;
  minY: number;
  maxY: number;
}

interface WallSeg2D {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  minY: number;
  maxY: number;
}

interface BumperInfo {
  name: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  ringMat: THREE.MeshStandardMaterial | null;
  flashTimer: number;
  cooldown: number;
}

interface BoostPadInfo {
  name: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  mat: THREE.MeshStandardMaterial | null;
  flashTimer: number;
  cooldown: number;
}

const CELL_SIZE = 8.0;

function cellKey(cx: number, cz: number): number {
  // Fast integer hash for grid coords in [-512, 511]
  return ((cx + 512) << 10) | (cz + 512);
}

function formatTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec <= 0) return '--:--.--';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function createStagingWallTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#182230';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = (i * 83) % size;
    const y = (i * 149 + Math.floor(i / 9) * 17) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3, 3);
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 2.5;
  for (let p = 0; p <= size; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Subtle racing stripe accent near lower wall trim
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, size - 22, size, 8);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, size - 10, size, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createScoreboardBackgroundCanvas(w: number, h: number): HTMLCanvasElement {
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = w;
  bgCanvas.height = h;
  const ctx = bgCanvas.getContext('2d')!;
  const sx = w / 1024;
  const sy = h / 828;
  ctx.save();
  ctx.scale(sx, sy);

  const grad = ctx.createLinearGradient(0, 0, 0, 828);
  grad.addColorStop(0, '#060c16');
  grad.addColorStop(0.5, '#0c1626');
  grad.addColorStop(1, '#050a12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 828);

  // Blueprint grid (drawn ONCE onto static offscreen canvas)
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
  ctx.lineWidth = 1.5;
  for (let gx = 0; gx <= 1024; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, 828);
    ctx.stroke();
  }
  for (let gy = 0; gy <= 828; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(1024, gy);
    ctx.stroke();
  }

  // Outer cyan frame
  const margin = 28;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  ctx.strokeRect(margin, margin, 1024 - margin * 2, 828 - margin * 2);

  const innerX = 48;
  const innerW = 1024 - innerX * 2;
  const headY = 48;
  const headH = 112;
  ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
  ctx.fillRect(innerX, headY, innerW, headH);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(innerX, headY, innerW, headH);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 38px "JetBrains Mono", monospace';
  ctx.fillText('RACING ROOM', innerX + 24, headY + 52, 600);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('BALL BOT // CIRCUITO DE PRUEBAS', innerX + 24, headY + 90, 600);

  // Static footer box & instructions
  const cardGap = 24;
  const cardH = 208;
  const cardsStartY = headY + headH + 26;
  const footY = cardsStartY + cardH * 2 + cardGap + 26;
  const footH = 828 - margin - 20 - footY;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(innerX, footY, innerW, footH);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(innerX, footY, innerW, footH);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText('SUBE AL TELEPORTER + CLIC DER. PARA IR AL RACECOURSE', 512, footY + footH * 0.42, innerW - 44);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '700 19px "JetBrains Mono", monospace';
  ctx.fillText('[WASD] RODAR   •   [SHIFT / CLIC] TURBO   •   [SPACE] SALTAR   •   [R] REINICIAR', 512, footY + footH * 0.78, innerW - 44);

  ctx.restore();
  return bgCanvas;
}

function drawScoreboardCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bgCanvas: HTMLCanvasElement,
  state: {
    lap: number;
    currentLapSec: number;
    bestLapSec: number | null;
    topSpeedKmh: number;
    boostsHit: number;
    onTrack: boolean;
  }
) {
  ctx.drawImage(bgCanvas, 0, 0, w, h);
  ctx.save();
  ctx.scale(w / 1024, h / 828);

  const innerX = 48;
  const innerW = 1024 - innerX * 2;
  const headY = 48;
  const headH = 112;

  const drawFittedText = (
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    weight: number,
    basePx: number
  ) => {
    ctx.font = `${weight} ${basePx}px "JetBrains Mono", monospace`;
    ctx.fillText(text, x, y, maxWidth);
  };

  ctx.textBaseline = 'alphabetic';

  // Header right status badge (strictly bounded inside right 246px)
  const badgeW = 246;
  const badgeH = 60;
  const badgeX = innerX + innerW - badgeW - 20;
  const badgeY = headY + (headH - badgeH) / 2;
  ctx.fillStyle = state.onTrack ? 'rgba(245, 158, 11, 0.20)' : 'rgba(56, 189, 248, 0.18)';
  ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
  ctx.strokeStyle = state.onTrack ? '#fbbf24' : '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

  ctx.textAlign = 'center';
  ctx.fillStyle = state.onTrack ? '#fbbf24' : '#38bdf8';
  drawFittedText(
    state.onTrack ? 'EN PISTA' : 'BAHIA LISTA',
    badgeX + badgeW / 2,
    badgeY + 39,
    badgeW - 24,
    800,
    24
  );

  // Main metric cards (2x2 grid)
  const cards: Array<{ label: string; value: string; sub?: string; accent: string }> = [
    { label: 'VUELTA ACTUAL', value: `VUELTA ${state.lap}`, accent: '#38bdf8' },
    { label: 'CRONOMETRO', value: formatTime(state.currentLapSec), accent: '#f8fafc' },
    { label: 'MEJOR VUELTA', value: formatTime(state.bestLapSec), accent: '#fbbf24' },
    {
      label: 'VELOCIDAD MAX',
      value: `${Math.round(state.topSpeedKmh)} KM/H`,
      sub: `BOOSTS ACTIVADOS: ${state.boostsHit}`,
      accent: '#38bdf8',
    },
  ];

  const cardGap = 24;
  const cardW = (innerW - cardGap) / 2;
  const cardH = 208;
  const cardsStartY = headY + headH + 26;

  cards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = innerX + col * (cardW + cardGap);
    const y = cardsStartY + row * (cardH + cardGap);
    const textMaxW = cardW - 52;

    ctx.fillStyle = 'rgba(10, 19, 34, 0.88)';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, cardW, cardH);

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x, y, 8, cardH);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    drawFittedText(c.label, x + 26, y + 48, textMaxW, 700, 22);

    ctx.fillStyle = c.accent;
    drawFittedText(c.value, x + 26, y + (c.sub ? 124 : 138), textMaxW, 900, 50);

    if (c.sub) {
      ctx.fillStyle = '#fde68a';
      drawFittedText(c.sub, x + 26, y + 174, textMaxW, 700, 20);
    }
  });

  ctx.restore();
}

/**
 * Prepares `racing room.glb` with lightweight O(1) spatial grids for the 3D rollercoaster track,
 * guardrail deflection, 5 boost pads, 16 pinball bumpers, glowing teleporter pad, and live scoreboard.
 */
export function prepareRacingRoom(roomRoot: THREE.Object3D): RacingRoomController {
  roomRoot.name = 'racing-room-modular';
  roomRoot.userData.roomId = 'racing-room';
  // racing room.glb is authored in exact 1:1 lab world coordinates right behind the observation glass
  roomRoot.position.set(0, 0, 0);
  roomRoot.rotation.set(0, 0, 0);
  roomRoot.scale.set(1, 1, 1);
  roomRoot.updateMatrixWorld(true);

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTexs.push(t);
    return t;
  };

  const stagingTex = trackTex(createStagingWallTexture());
  const stagingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stagingTex,
      color: 0xb8c7d9,
      metalness: 0.32,
      roughness: 0.62,
      side: THREE.DoubleSide,
      envMapIntensity: 1.15,
    })
  );

  const observationGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const teleporterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.5,
      metalness: 0.65,
      roughness: 0.22,
      envMapIntensity: 1.6,
    })
  );

  const scoreboardBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.72,
      roughness: 0.34,
      envMapIntensity: 1.35,
    })
  );

  // Live Scoreboard Canvas (512x414 = 4x lighter GPU uploads, cached static background, matte anti-glare MeshBasicMaterial)
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 414;
  const sbCtx = sbCanvas.getContext('2d')!;
  const sbBgCanvas = createScoreboardBackgroundCanvas(sbCanvas.width, sbCanvas.height);
  const sbTex = trackTex(new THREE.CanvasTexture(sbCanvas));
  sbTex.colorSpace = THREE.SRGBColorSpace;
  sbTex.anisotropy = 4;

  const sbScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sbTex,
      color: new THREE.Color('#ffffff'),
    })
  );

  // References discovered from GLB
  let trackSurfaceMesh: THREE.Mesh | null = null;
  const guardrailMeshes: THREE.Mesh[] = [];
  const boostPads: BoostPadInfo[] = [];
  const bumpers: BumperInfo[] = [];
  let raceCourseRoot: THREE.Object3D | null = null;
  let stagingFloorY = -0.14;
  const stagingBounds = { minX: -1.1, maxX: 23.0, minZ: -29.8, maxZ: -14.0 };
  const teleporterPos = new THREE.Vector3(21.53, -0.21, -26.76);
  let teleporterHalfX = 1.25;
  let teleporterHalfZ = 1.25;
  const trackSpawnPos = new THREE.Vector3(-20.44, -2.65, -39.70);
  let archCrossX = 0.0;
  let archMinZ = -48.5;
  let archMaxZ = -30.0;
  let archMinY = -12.0;
  let archMaxY = 6.0;
  const trackWorldBox = new THREE.Box3();

  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();
  const tmpSize = new THREE.Vector3();

  // Pass 1: Optimize materials, disable expensive shadow-casting on massive track geometry, & collect landmarks
  roomRoot.traverse((obj) => {
    const name = obj.name || '';
    const lower = name.toLowerCase();

    if (lower === 'racecourse_root') {
      raceCourseRoot = obj;
    } else if (lower === 'race spawn' || lower === 'race_spawn' || lower === 'race-spawn') {
      obj.getWorldPosition(trackSpawnPos);
      obj.visible = false;
    } else if (lower === 'ball_vehicle_reference') {
      obj.visible = false;
    } else if (lower === 'start_finish_arch') {
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) {
        tmpBox.getCenter(tmpCenter);
        archCrossX = tmpCenter.x;
        archMinZ = tmpBox.min.z - 2.5;
        archMaxZ = tmpBox.max.z + 2.5;
        archMinY = tmpBox.min.y - 3.0;
        archMaxY = tmpBox.max.y + 4.0;
      }
    } else if (lower.startsWith('bumper_') && !lower.includes('pillars')) {
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) {
        tmpBox.getCenter(tmpCenter);
        tmpBox.getSize(tmpSize);
        let ringMat: THREE.MeshStandardMaterial | null = null;
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = false;
            child.receiveShadow = false;
            const cLower = child.name.toLowerCase();
            if (cLower.startsWith('mesh_6') && child.material) {
              const cloned = (
                Array.isArray(child.material) ? child.material[0] : child.material
              ).clone();
              if (cloned instanceof THREE.MeshStandardMaterial) {
                cloned.emissiveIntensity = 1.15;
                ringMat = cloned;
                ownedMats.push(cloned);
              }
              child.material = cloned;
            }
          }
        });
        bumpers.push({
          name,
          x: tmpCenter.x,
          y: tmpBox.min.y,
          z: tmpCenter.z,
          radius: Math.max(0.55, Math.max(tmpSize.x, tmpSize.z) * 0.5),
          height: Math.max(1.8, tmpSize.y),
          ringMat,
          flashTimer: 0,
          cooldown: 0,
        });
      }
    }

    if (!(obj instanceof THREE.Mesh)) return;

    // Performance safety: strip ALL expensive KHR_materials_transmission render passes anywhere in the GLB
    const parentLower = (obj.parent?.name || '').toLowerCase();
    const isCubePart = lower === 'cube' || parentLower === 'cube';
    const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasTransmissionMat = rawMats.some(
      (m) => m instanceof THREE.MeshPhysicalMaterial && m.transmission > 0.01
    );
    const hasGlassName =
      lower.includes('glass') ||
      rawMats.some((m) => ((m as THREE.Material | undefined)?.name || '').toLowerCase().includes('glass'));
    const isGlassWindow = hasTransmissionMat || (isCubePart && hasGlassName);

    // Never cast shadows from the sprawling track / guardrails / bumpers; only staging walls receive shadow
    obj.castShadow = false;
    obj.receiveShadow = isCubePart && !isGlassWindow;
    obj.frustumCulled = true;

    if (isGlassWindow) {
      obj.material = observationGlassMat;
      obj.renderOrder = 2;
    } else if (isCubePart) {
      obj.material = stagingMat;
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) {
        stagingBounds.minX = tmpBox.min.x + 1.35;
        stagingBounds.maxX = tmpBox.max.x - 1.35;
        stagingBounds.minZ = tmpBox.min.z + 1.35;
        stagingBounds.maxZ = tmpBox.max.z - 1.35;
        stagingFloorY = -0.14;
      }
    } else if (lower === 'teleporter') {
      obj.material = teleporterMat;
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) {
        tmpBox.getCenter(teleporterPos);
        tmpBox.getSize(tmpSize);
        teleporterPos.y = tmpBox.max.y;
        teleporterHalfX = Math.max(1.0, tmpSize.x * 0.5);
        teleporterHalfZ = Math.max(1.0, tmpSize.z * 0.5);
      }
    } else if (lower === 'race scoreboard' || lower === 'race_scoreboard') {
      obj.material = scoreboardBodyMat;
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) {
        tmpBox.getCenter(tmpCenter);
        tmpBox.getSize(tmpSize);
        const screenW = Math.max(4.5, tmpSize.z * 0.91);
        const screenH = Math.max(3.0, tmpSize.y * 0.89);
        const sbPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(screenW, screenH)), sbScreenMat);
        sbPlane.name = 'racing-scoreboard-screen';
        sbPlane.position.set(tmpBox.max.x + 0.04, tmpCenter.y, tmpCenter.z);
        sbPlane.rotation.y = Math.PI / 2; // Face +X toward the staging bay & observation window
        roomRoot.add(sbPlane);
      }
    } else if (lower === 'track_surface') {
      trackSurfaceMesh = obj;
      trackWorldBox.setFromObject(obj);
      if (obj.material && !Array.isArray(obj.material) && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.side = THREE.DoubleSide;
        obj.material.envMapIntensity = 1.15;
      }
    } else if (lower.startsWith('guardrail')) {
      guardrailMeshes.push(obj);
      if (obj.material && !Array.isArray(obj.material) && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.side = THREE.DoubleSide;
        obj.material.metalness = 0.55;
        obj.material.roughness = 0.32;
      }
    } else if (lower.startsWith('boost_pad')) {
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) {
        tmpBox.getCenter(tmpCenter);
        tmpBox.getSize(tmpSize);
        let padMat: THREE.MeshStandardMaterial | null = null;
        if (obj.material) {
          const cloned = (Array.isArray(obj.material) ? obj.material[0] : obj.material).clone();
          if (cloned instanceof THREE.MeshStandardMaterial) {
            cloned.emissive.setHex(0x0ea5e9);
            cloned.emissiveIntensity = 1.45;
            padMat = cloned;
            ownedMats.push(cloned);
          }
          obj.material = cloned;
        }
        boostPads.push({
          name,
          x: tmpCenter.x,
          y: tmpCenter.y,
          z: tmpCenter.z,
          radius: Math.max(2.1, Math.max(tmpSize.x, tmpSize.z) * 0.55),
          mat: padMat,
          flashTimer: 0,
          cooldown: 0,
        });
      }
    }
  });

  // Add glowing animated portal halo + beam over the teleporter pad so players immediately spot it
  const portalRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const portalBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const portalGroup = new THREE.Group();
  portalGroup.name = 'racing-teleporter-vfx';
  portalGroup.position.set(teleporterPos.x, teleporterPos.y + 0.06, teleporterPos.z);

  const portalRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.95, 1.38, 28)), portalRingMat);
  portalRing.rotation.x = -Math.PI / 2;
  portalGroup.add(portalRing);

  const portalBeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.05, 1.25, 3.8, 20, 1, true)),
    portalBeamMat
  );
  portalBeam.position.y = 1.9;
  portalGroup.add(portalBeam);
  roomRoot.add(portalGroup);

  // Freeze static matrices on all non-animated racing room & track meshes to save per-frame CPU overhead
  roomRoot.updateMatrixWorld(true);
  roomRoot.traverse((obj) => {
    if (obj === roomRoot || obj === portalGroup || obj === portalRing) return;
    if (obj instanceof THREE.Mesh) {
      obj.matrixAutoUpdate = false;
      obj.updateMatrix();
    }
  });

  const trackCenter = new THREE.Vector3(0, -4.26, -67.24);
  const trackSpan = new THREE.Vector3(116, 4, 64);
  if (!trackWorldBox.isEmpty()) {
    trackWorldBox.getCenter(trackCenter);
    trackWorldBox.getSize(trackSpan);
  }
  const eastCheckpointX = trackCenter.x + trackSpan.x * 0.25;
  const northCheckpointZ = trackCenter.z - trackSpan.z * 0.22;
  const fallRespawnY = (!trackWorldBox.isEmpty() ? trackWorldBox.min.y : -9.0) - 12.0;

  const trackLightPos = new THREE.Vector3(
    trackCenter.x,
    (!trackWorldBox.isEmpty() ? trackWorldBox.max.y : -4.0) + 28.0,
    trackCenter.z
  );

  // Build O(1) Spatial Grid for Track_Surface upward-facing triangles
  const trackGrid = new Map<number, TriSample[]>();
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  if (trackSurfaceMesh) {
    const mesh = trackSurfaceMesh as THREE.Mesh;
    mesh.updateMatrixWorld(true);
    const geom = mesh.geometry;
    const posAttr = geom.getAttribute('position');
    const idxAttr = geom.index;
    const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
    const mw = mesh.matrixWorld;

    // Auto-detect road deck orientation: some Blender exports have inverted triangle winding
    // where the top driving surface has nrm.y < -0.25 and the underside of the slab has nrm.y > 0.25.
    const posYTris: TriSample[] = [];
    const negYTris: TriSample[] = [];
    let posYSum = 0;
    let negYSum = 0;

    for (let t = 0; t < triCount; t++) {
      const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
      const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

      v0.fromBufferAttribute(posAttr, i0).applyMatrix4(mw);
      v1.fromBufferAttribute(posAttr, i1).applyMatrix4(mw);
      v2.fromBufferAttribute(posAttr, i2).applyMatrix4(mw);

      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      nrm.crossVectors(e1, e2);
      const len = nrm.length();
      if (len < 1e-5) continue;
      nrm.divideScalar(len);

      if (Math.abs(nrm.y) < 0.25) continue;

      const avgY = (v0.y + v1.y + v2.y) / 3;
      const flip = nrm.y < 0 ? -1 : 1;
      const sample: TriSample = {
        ax: v0.x,
        ay: v0.y,
        az: v0.z,
        bx: v1.x,
        by: v1.y,
        bz: v1.z,
        cx: v2.x,
        cy: v2.y,
        cz: v2.z,
        nx: nrm.x * flip,
        ny: nrm.y * flip,
        nz: nrm.z * flip,
        minY: Math.min(v0.y, v1.y, v2.y),
        maxY: Math.max(v0.y, v1.y, v2.y),
      };

      if (nrm.y > 0) {
        posYTris.push(sample);
        posYSum += avgY;
      } else {
        negYTris.push(sample);
        negYSum += avgY;
      }
    }

    const posAvgY = posYTris.length > 0 ? posYSum / posYTris.length : -Infinity;
    const negAvgY = negYTris.length > 0 ? negYSum / negYTris.length : -Infinity;
    const topDeckTris = negAvgY > posAvgY ? negYTris : posYTris;

    for (let i = 0; i < topDeckTris.length; i++) {
      const sample = topDeckTris[i];
      const minCX = Math.floor(Math.min(sample.ax, sample.bx, sample.cx) / CELL_SIZE);
      const maxCX = Math.floor(Math.max(sample.ax, sample.bx, sample.cx) / CELL_SIZE);
      const minCZ = Math.floor(Math.min(sample.az, sample.bz, sample.cz) / CELL_SIZE);
      const maxCZ = Math.floor(Math.max(sample.az, sample.bz, sample.cz) / CELL_SIZE);
      for (let cx = minCX; cx <= maxCX; cx++) {
        for (let cz = minCZ; cz <= maxCZ; cz++) {
          const k = cellKey(cx, cz);
          let list = trackGrid.get(k);
          if (!list) {
            list = [];
            trackGrid.set(k, list);
          }
          list.push(sample);
        }
      }
    }
  }

  // Build O(1) Spatial Grid for Guardrail_Left & Guardrail_Right vertical segments
  const guardrailGrid = new Map<number, WallSeg2D[]>();
  for (const gMesh of guardrailMeshes) {
    gMesh.updateMatrixWorld(true);
    const geom = gMesh.geometry;
    const posAttr = geom.getAttribute('position');
    const idxAttr = geom.index;
    const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
    const mw = gMesh.matrixWorld;

    for (let t = 0; t < triCount; t++) {
      const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
      const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

      v0.fromBufferAttribute(posAttr, i0).applyMatrix4(mw);
      v1.fromBufferAttribute(posAttr, i1).applyMatrix4(mw);
      v2.fromBufferAttribute(posAttr, i2).applyMatrix4(mw);

      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      nrm.crossVectors(e1, e2);
      const len = nrm.length();
      if (len < 1e-5) continue;
      if (Math.abs(nrm.y / len) > 0.65) continue;

      // Pick longest XZ edge of vertical quad-triangle as crisp 2D rail segment
      const d01 = (v1.x - v0.x) ** 2 + (v1.z - v0.z) ** 2;
      const d12 = (v2.x - v1.x) ** 2 + (v2.z - v1.z) ** 2;
      const d20 = (v0.x - v2.x) ** 2 + (v0.z - v2.z) ** 2;
      let ax = v0.x,
        az = v0.z,
        bx = v1.x,
        bz = v1.z;
      if (d12 >= d01 && d12 >= d20) {
        ax = v1.x;
        az = v1.z;
        bx = v2.x;
        bz = v2.z;
      } else if (d20 >= d01 && d20 >= d12) {
        ax = v2.x;
        az = v2.z;
        bx = v0.x;
        bz = v0.z;
      }
      if ((bx - ax) ** 2 + (bz - az) ** 2 < 0.04) continue;

      const seg: WallSeg2D = {
        ax,
        az,
        bx,
        bz,
        minY: Math.min(v0.y, v1.y, v2.y) - 0.5,
        maxY: Math.max(v0.y, v1.y, v2.y) + 1.4,
      };
      const minCX = Math.floor(Math.min(ax, bx) / CELL_SIZE);
      const maxCX = Math.floor(Math.max(ax, bx) / CELL_SIZE);
      const minCZ = Math.floor(Math.min(az, bz) / CELL_SIZE);
      const maxCZ = Math.floor(Math.max(az, bz) / CELL_SIZE);
      for (let cx = minCX; cx <= maxCX; cx++) {
        for (let cz = minCZ; cz <= maxCZ; cz++) {
          const k = cellKey(cx, cz);
          let list = guardrailGrid.get(k);
          if (!list) {
            list = [];
            guardrailGrid.set(k, list);
          }
          list.push(seg);
        }
      }
    }
  }

  // Query local road forward heading (yaw) from nearby guardrail tangents with curve look-ahead
  const sampleRoadForwardYaw = (
    qx: number,
    qz: number,
    qy: number,
    refYaw: number
  ): number | null => {
    const refFwdX = Math.sin(refYaw);
    const refFwdZ = Math.cos(refYaw);
    let sumX = 0;
    let sumZ = 0;
    let sumW = 0;

    // Blend current road tangent (45%) with look-ahead tangent 5.5m down the road (55%) to anticipate curves
    for (let pass = 0; pass < 2; pass++) {
      const lookDist = pass === 0 ? 0 : 5.5;
      const passWeight = pass === 0 ? 0.45 : 0.55;
      const sx = qx + refFwdX * lookDist;
      const sz = qz + refFwdZ * lookDist;
      const baseCX = Math.floor(sx / CELL_SIZE);
      const baseCZ = Math.floor(sz / CELL_SIZE);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const segs = guardrailGrid.get(cellKey(baseCX + ox, baseCZ + oz));
          if (!segs) continue;
          for (let i = 0; i < segs.length; i++) {
            const seg = segs[i];
            if (seg.maxY < qy - 3.5 || seg.minY > qy + 3.5) continue;

            const abx = seg.bx - seg.ax;
            const abz = seg.bz - seg.az;
            const lenSq = abx * abx + abz * abz;
            if (lenSq < 0.0625) continue; // skip tiny <0.25m slivers

            let t = ((sx - seg.ax) * abx + (sz - seg.az) * abz) / lenSq;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
            const dx = sx - (seg.ax + abx * t);
            const dz = sz - (seg.az + abz * t);
            const distSq = dx * dx + dz * dz;
            if (distSq > 196) continue; // > 14m away

            const segLen = Math.sqrt(lenSq);
            let tx = abx / segLen;
            let tz = abz / segLen;
            let dot = tx * refFwdX + tz * refFwdZ;
            if (Math.abs(dot) < 0.15) continue; // ignore transverse end-caps
            if (dot < 0) {
              tx = -tx;
              tz = -tz;
              dot = -dot;
            }

            const w = passWeight * (segLen / (1.8 + Math.sqrt(distSq))) * (0.35 + 0.65 * dot);
            sumX += tx * w;
            sumZ += tz * w;
            sumW += w;
          }
        }
      }
    }

    if (sumW < 0.05 || sumX * sumX + sumZ * sumZ < 1e-6) return null;
    return Math.atan2(sumX, sumZ);
  };

  // Query exact road surface height & normal at (qx, qz) closest to currentY
  const _surfaceOutNormal = new THREE.Vector3(0, 1, 0);
  const sampleTrackSurface = (
    qx: number,
    qz: number,
    refY: number
  ): { hit: boolean; y: number; normal: THREE.Vector3 } => {
    const cx = Math.floor(qx / CELL_SIZE);
    const cz = Math.floor(qz / CELL_SIZE);
    const list = trackGrid.get(cellKey(cx, cz));
    if (!list || list.length === 0) {
      return { hit: false, y: refY, normal: _surfaceOutNormal.set(0, 1, 0) };
    }

    let bestY = -Infinity;
    let bestDiff = Infinity;
    let bestTri: TriSample | null = null;

    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const v0x = t.bx - t.ax;
      const v0z = t.bz - t.az;
      const v1x = t.cx - t.ax;
      const v1z = t.cz - t.az;
      const v2x = qx - t.ax;
      const v2z = qz - t.az;

      const d00 = v0x * v0x + v0z * v0z;
      const d01 = v0x * v1x + v0z * v1z;
      const d11 = v1x * v1x + v1z * v1z;
      const denom = d00 * d11 - d01 * d01;
      if (Math.abs(denom) < 1e-8) continue;

      const d20 = v2x * v0x + v2z * v0z;
      const d21 = v2x * v1x + v2z * v1z;
      const v = (d11 * d20 - d01 * d21) / denom;
      const w = (d00 * d21 - d01 * d20) / denom;
      const u = 1 - v - w;
      if (u >= -0.005 && v >= -0.005 && w >= -0.005) {
        const hy = u * t.ay + v * t.by + w * t.cy;
        // Favor decks within reasonable vertical snap distance (handles overpasses cleanly!)
        const diff = Math.abs(hy - refY);
        if (hy <= refY + 2.8 && diff < bestDiff) {
          bestDiff = diff;
          bestY = hy;
          bestTri = t;
        }
      }
    }

    if (bestTri) {
      _surfaceOutNormal.set(bestTri.nx, bestTri.ny, bestTri.nz);
      return { hit: true, y: bestY, normal: _surfaceOutNormal };
    }
    return { hit: false, y: refY, normal: _surfaceOutNormal.set(0, 1, 0) };
  };

  // Resolve initial exact ground height at track spawn (accounting for slope tangent lift)
  const ballRadius = 1.05;
  const initTrackHit = sampleTrackSurface(trackSpawnPos.x, trackSpawnPos.z, trackSpawnPos.y);
  if (initTrackHit.hit) {
    const initLift = ballRadius / Math.max(0.55, initTrackHit.normal.y);
    trackSpawnPos.y = initTrackHit.y + initLift;
  } else {
    trackSpawnPos.y = -8.25 + ballRadius;
  }
  const trackSpawnYaw = Math.PI / 2; // Facing +X down the start straight toward Bumper_1 & Boost_Pad_1
  const stagingSpawnPos = new THREE.Vector3(10.5, stagingFloorY + ballRadius, -21.2);

  // Runtime race state
  let onTrack = false;
  let onTeleporterNow = false;
  let lap = 1;
  let currentLapSec = 0;
  let bestLapSec: number | null = null;
  let topSpeedKmh = 0;
  let currentSpeedKmh = 0;
  let boostsHit = 0;
  let boostTimer = 0;
  let boostDashCooldown = 0;
  let teleporterCooldown = 0;
  let isGrounded = true;
  let passedEastCheckpoint = false;
  let passedNorthCheckpoint = false;
  let lastTrackX = trackSpawnPos.x;
  let lastSafePos = trackSpawnPos.clone();
  let lastSafeTimer = 0;
  let scoreboardDirtyTimer = 0;

  const isOnTeleporter = (pos: THREE.Vector3): boolean => {
    if (onTrack) return false;
    const padMargin = 0.8;
    return (
      Math.abs(pos.x - teleporterPos.x) <= teleporterHalfX + padMargin &&
      Math.abs(pos.z - teleporterPos.z) <= teleporterHalfZ + padMargin
    );
  };

  let lastScoreboardKey = '';
  const refreshScoreboard = (force = false) => {
    const key = `${lap}|${Math.floor(currentLapSec * 10)}|${bestLapSec?.toFixed(2) ?? '-'}|${Math.round(topSpeedKmh)}|${boostsHit}|${onTrack ? 1 : 0}`;
    if (!force && key === lastScoreboardKey) return;
    lastScoreboardKey = key;
    drawScoreboardCanvas(sbCtx, sbCanvas.width, sbCanvas.height, sbBgCanvas, {
      lap,
      currentLapSec,
      bestLapSec,
      topSpeedKmh,
      boostsHit,
      onTrack,
    });
    sbTex.needsUpdate = true;
  };
  refreshScoreboard(true);

  const teleportToTrack = (pos: THREE.Vector3, vel: THREE.Vector3): number => {
    onTrack = true;
    onTeleporterNow = false;
    pos.copy(trackSpawnPos);
    vel.set(0, 0, 0);
    lastSafePos.copy(trackSpawnPos);
    lastTrackX = trackSpawnPos.x;
    passedEastCheckpoint = false;
    passedNorthCheckpoint = false;
    currentLapSec = 0;
    boostTimer = 0;
    teleporterCooldown = 1.2;
    isGrounded = true;
    refreshScoreboard(true);
    return trackSpawnYaw;
  };

  const teleportToStaging = (pos: THREE.Vector3, vel: THREE.Vector3): number => {
    onTrack = false;
    onTeleporterNow = false;
    pos.copy(stagingSpawnPos);
    vel.set(0, 0, 0);
    boostTimer = 0;
    teleporterCooldown = 1.2;
    isGrounded = true;
    refreshScoreboard(true);
    return 0; // Face +Z toward observation window
  };

  const resetRace = (pos: THREE.Vector3, vel: THREE.Vector3, keepOnTrack?: boolean): number => {
    lap = 1;
    currentLapSec = 0;
    boostsHit = 0;
    passedEastCheckpoint = false;
    passedNorthCheckpoint = false;
    if (keepOnTrack ?? onTrack) {
      return teleportToTrack(pos, vel);
    }
    return teleportToStaging(pos, vel);
  };

  // Scratch vectors (zero GC)
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _wish = new THREE.Vector3();
  const _retNormal = new THREE.Vector3(0, 1, 0);

  const stepBallPhysics = (
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    yaw: number,
    input: { forward: number; strafe: number; boostDash: boolean; jump: boolean },
    delta: number,
    _elapsedTime: number,
    callbacks?: RacingStepCallbacks
  ): RacingStepResult => {
    const dt = Math.min(delta, 0.05);
    if (teleporterCooldown > 0) teleporterCooldown = Math.max(0, teleporterCooldown - dt);
    if (boostDashCooldown > 0) boostDashCooldown = Math.max(0, boostDashCooldown - dt);
    if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);

    // Direction vectors in Ball Bot's yaw frame (+Z is local front; D right is -X)
    _fwd.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    _right.set(-Math.cos(yaw), 0, Math.sin(yaw)).normalize();
    _wish.set(0, 0, 0);
    if (input.forward !== 0) _wish.addScaledVector(_fwd, input.forward);
    if (input.strafe !== 0) _wish.addScaledVector(_right, input.strafe);
    if (_wish.lengthSq() > 0.001) _wish.normalize();

    // Manual Turbo Spin Dash (Shift / Left Click)
    if (input.boostDash && boostDashCooldown <= 0) {
      boostDashCooldown = 1.15;
      boostTimer = Math.max(boostTimer, 0.55);
      const dashDir = _wish.lengthSq() > 0.01 ? _wish : _fwd;
      vel.x += dashDir.x * 16.5;
      vel.z += dashDir.z * 16.5;
      callbacks?.onBoostPad?.('Turbo Spin Dash');
    }

    // Acceleration, rolling grip, & speed cap
    const maxSpeed = onTrack ? (boostTimer > 0 ? 52.0 : 34.0) : 16.5;
    const accel = onTrack ? (boostTimer > 0 ? 56.0 : 36.0) : 26.0;
    vel.x += _wish.x * accel * dt;
    vel.z += _wish.z * accel * dt;

    // Natural drag & high-speed lateral grip so cornering feels crisp & responsive
    const drag = _wish.lengthSq() > 0.01 ? 1.15 : 2.85;
    const dampFactor = Math.exp(-drag * dt);
    vel.x *= dampFactor;
    vel.z *= dampFactor;

    const hSpeed = Math.hypot(vel.x, vel.z);
    if (hSpeed > maxSpeed) {
      const s = maxSpeed / hSpeed;
      vel.x *= s;
      vel.z *= s;
    }

    // Hop / Jump
    if (input.jump && isGrounded) {
      vel.y = 10.5;
      isGrounded = false;
    }

    // Gravity
    vel.y -= 26.0 * dt;

    // Sub-step position integration so high speed never tunnels through guardrails or bumpers
    const moveDist = Math.hypot(vel.x * dt, vel.z * dt);
    const steps = Math.max(1, Math.min(3, Math.ceil(moveDist / 0.65)));
    const subDt = dt / steps;

    _retNormal.set(0, 1, 0);

    for (let s = 0; s < steps; s++) {
      pos.x += vel.x * subDt;
      pos.y += vel.y * subDt;
      pos.z += vel.z * subDt;

      if (!onTrack) {
        // STAGING ROOM (`Cube`) collision & teleporter trigger
        const groundY = stagingFloorY + ballRadius;
        if (pos.y <= groundY) {
          pos.y = groundY;
          if (vel.y < 0) vel.y = 0;
          isGrounded = true;
        }
        if (pos.x < stagingBounds.minX) {
          pos.x = stagingBounds.minX;
          if (vel.x < 0) vel.x *= -0.45;
        } else if (pos.x > stagingBounds.maxX) {
          pos.x = stagingBounds.maxX;
          if (vel.x > 0) vel.x *= -0.45;
        }
        if (pos.z < stagingBounds.minZ) {
          pos.z = stagingBounds.minZ;
          if (vel.z < 0) vel.z *= -0.45;
        } else if (pos.z > stagingBounds.maxZ) {
          pos.z = stagingBounds.maxZ;
          if (vel.z > 0) vel.z *= -0.45;
        }
      } else {
        // RACE TRACK (`RaceCourse_Root`) physics
        const surf = sampleTrackSurface(pos.x, pos.z, pos.y - ballRadius);
        if (surf.hit) {
          // Exact tangent clearance on hills & banked curves (R / cos(slope)) so the sphere never clips into the road
          const slopeLift = ballRadius / Math.max(0.55, surf.normal.y);
          const targetCenterY = surf.y + slopeLift;
          if (pos.y <= targetCenterY + 0.35 && vel.y <= 3.5) {
            pos.y = targetCenterY;
            vel.y = 0;
            isGrounded = true;
            _retNormal.copy(surf.normal);

            // Subtle slope acceleration (roll faster downhill, slight climb pull uphill)
            vel.x += surf.normal.x * 11.5 * subDt;
            vel.z += surf.normal.z * 11.5 * subDt;
          }
        } else if (pos.y < fallRespawnY) {
          // Safety auto-respawn onto last safe track position if knocked off
          pos.copy(lastSafePos);
          vel.set(0, 0, 0);
          isGrounded = true;
          callbacks?.onRespawnOnTrack?.();
          break;
        }

        // Guardrail deflection via O(1) spatial grid (only check neighbor cells when near cell edge)
        const baseCX = Math.floor(pos.x / CELL_SIZE);
        const baseCZ = Math.floor(pos.z / CELL_SIZE);
        const ballYMin = pos.y - ballRadius;
        const ballYMax = pos.y + ballRadius;
        const railRadius = ballRadius + 0.35;
        const railRadSq = railRadius * railRadius;
        const localCellX = pos.x - baseCX * CELL_SIZE;
        const localCellZ = pos.z - baseCZ * CELL_SIZE;
        const minOX = localCellX < railRadius ? -1 : 0;
        const maxOX = localCellX > CELL_SIZE - railRadius ? 1 : 0;
        const minOZ = localCellZ < railRadius ? -1 : 0;
        const maxOZ = localCellZ > CELL_SIZE - railRadius ? 1 : 0;

        for (let ox = minOX; ox <= maxOX; ox++) {
          for (let oz = minOZ; oz <= maxOZ; oz++) {
            const segs = guardrailGrid.get(cellKey(baseCX + ox, baseCZ + oz));
            if (!segs) continue;
            for (let i = 0; i < segs.length; i++) {
              const seg = segs[i];
              if (seg.maxY < ballYMin || seg.minY > ballYMax) continue;

              const abx = seg.bx - seg.ax;
              const abz = seg.bz - seg.az;
              const lenSq = abx * abx + abz * abz;
              let t = lenSq > 1e-6 ? ((pos.x - seg.ax) * abx + (pos.z - seg.az) * abz) / lenSq : 0;
              if (t < 0) t = 0;
              else if (t > 1) t = 1;
              const qx = seg.ax + abx * t;
              const qz = seg.az + abz * t;
              const dx = pos.x - qx;
              const dz = pos.z - qz;
              const dSq = dx * dx + dz * dz;
              if (dSq < railRadSq && dSq > 1e-6) {
                const dist = Math.sqrt(dSq);
                const nx = dx / dist;
                const nz = dz / dist;
                pos.x = qx + nx * railRadius;
                pos.z = qz + nz * railRadius;
                const vn = vel.x * nx + vel.z * nz;
                if (vn < 0) {
                  // Smooth elastic slide along guardrail without losing forward momentum
                  vel.x -= 1.38 * vn * nx;
                  vel.z -= 1.38 * vn * nz;
                }
              }
            }
          }
        }

        // 16 Pinball Bumpers
        for (let i = 0; i < bumpers.length; i++) {
          const b = bumpers[i];
          if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - subDt);
          if (pos.y + ballRadius < b.y || pos.y - ballRadius > b.y + b.height + 0.6) continue;
          const dx = pos.x - b.x;
          const dz = pos.z - b.z;
          const minR = ballRadius + b.radius;
          const dSq = dx * dx + dz * dz;
          if (dSq < minR * minR && dSq > 1e-6) {
            const dist = Math.sqrt(dSq);
            const nx = dx / dist;
            const nz = dz / dist;
            pos.x = b.x + nx * minR;
            pos.z = b.z + nz * minR;
            const reboundSpeed = Math.max(19.0, Math.hypot(vel.x, vel.z) * 1.18);
            vel.x = nx * reboundSpeed;
            vel.z = nz * reboundSpeed;
            b.flashTimer = 0.55;
            if (b.cooldown <= 0) {
              b.cooldown = 0.25;
              callbacks?.onBumperHit?.(b.name);
            }
          }
        }

        // 5 Boost Pads
        for (let i = 0; i < boostPads.length; i++) {
          const p = boostPads[i];
          if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - subDt);
          if (Math.abs(pos.y - ballRadius - p.y) > 2.2) continue;
          const dx = pos.x - p.x;
          const dz = pos.z - p.z;
          if (dx * dx + dz * dz <= (p.radius + ballRadius * 0.6) ** 2 && p.cooldown <= 0) {
            p.cooldown = 1.4;
            p.flashTimer = 0.75;
            boostTimer = 1.65;
            boostsHit += 1;
            const boostDir = _wish.lengthSq() > 0.01 ? _wish : _fwd;
            vel.x = boostDir.x * Math.max(44.0, Math.hypot(vel.x, vel.z) + 18.0);
            vel.z = boostDir.z * Math.max(44.0, Math.hypot(vel.x, vel.z) + 18.0);
            callbacks?.onBoostPad?.(p.name);
          }
        }
      }
    }

    // Track lap timer, checkpoints, & safe respawn snapshot
    currentSpeedKmh = Math.hypot(vel.x, vel.z) * 3.6;
    if (currentSpeedKmh > topSpeedKmh) topSpeedKmh = currentSpeedKmh;

    if (onTrack) {
      currentLapSec += dt;

      if (isGrounded) {
        lastSafeTimer += dt;
        if (lastSafeTimer >= 0.45) {
          lastSafeTimer = 0;
          lastSafePos.copy(pos);
        }
      }

      if (pos.x > eastCheckpointX) passedEastCheckpoint = true;
      if (pos.z < northCheckpointZ) passedNorthCheckpoint = true;

      // Cross Start_Finish_Arch heading +X after passing both circuit checkpoints
      if (
        passedEastCheckpoint &&
        passedNorthCheckpoint &&
        lastTrackX < archCrossX &&
        pos.x >= archCrossX &&
        pos.z >= archMinZ &&
        pos.z <= archMaxZ &&
        pos.y > archMinY &&
        pos.y < archMaxY
      ) {
        const finishedTime = currentLapSec;
        const isBest = bestLapSec === null || finishedTime < bestLapSec;
        if (isBest) bestLapSec = finishedTime;
        const completedLap = lap;
        lap += 1;
        currentLapSec = 0;
        passedEastCheckpoint = false;
        passedNorthCheckpoint = false;
        refreshScoreboard();
        callbacks?.onLapComplete?.(completedLap, finishedTime, isBest);
      }
      lastTrackX = pos.x;
    }

    // Only refresh staging-bay scoreboard while in staging bay (avoid useless GPU uploads while racing on track)
    if (!onTrack) {
      scoreboardDirtyTimer += dt;
      if (scoreboardDirtyTimer >= 0.5) {
        scoreboardDirtyTimer = 0;
        refreshScoreboard();
      }
    }

    onTeleporterNow = !onTrack && isOnTeleporter(pos);
    const roadYaw = onTrack ? sampleRoadForwardYaw(pos.x, pos.z, pos.y, yaw) : null;

    return {
      onTrack,
      onTeleporter: onTeleporterNow,
      speedKmh: currentSpeedKmh,
      lap,
      currentLapSec,
      bestLapSec,
      boostsHit,
      boostTimer,
      isGrounded,
      surfaceNormal: _retNormal,
      roadYaw,
    };
  };

  const updateVisuals = (delta: number, elapsedTime: number, isActiveRoom: boolean) => {
    if (!isActiveRoom) return;
    const dt = Math.min(delta, 0.08);

    // Keep RaceCourse_Root visible whenever racing room is active so players see the track through the window
    if (raceCourseRoot) {
      (raceCourseRoot as THREE.Object3D).visible = true;
    }

    // Pulse teleporter pad & hologram beam (bright golden-amber surge when Ball Bot is standing on it)
    const armed = onTeleporterNow && !onTrack;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * (armed ? 7.5 : 3.8));
    teleporterMat.emissive.setHex(armed ? 0xf59e0b : 0x0ea5e9);
    teleporterMat.emissiveIntensity = armed ? 2.2 + pulse * 1.15 : 1.15 + pulse * 0.85;
    portalRing.rotation.z += dt * (armed ? 4.2 : 1.4);
    portalRingMat.color.setHex(armed ? 0xfbbf24 : 0x38bdf8);
    portalRingMat.opacity = armed ? 0.82 + pulse * 0.18 : 0.6 + pulse * 0.35;
    portalBeamMat.color.setHex(armed ? 0xfbbf24 : 0x38bdf8);
    portalBeamMat.opacity = armed ? 0.28 + pulse * 0.18 : 0.14 + pulse * 0.14;

    if (!onTrack) return;

    // Animate bumper flashes & boost pad pulses only while on track
    for (let i = 0; i < bumpers.length; i++) {
      const b = bumpers[i];
      if (b.flashTimer > 0) {
        b.flashTimer = Math.max(0, b.flashTimer - dt);
        if (b.ringMat) {
          b.ringMat.emissiveIntensity = 1.15 + (b.flashTimer / 0.55) * 3.6;
        }
      }
    }
    for (let i = 0; i < boostPads.length; i++) {
      const p = boostPads[i];
      if (p.flashTimer > 0) p.flashTimer = Math.max(0, p.flashTimer - dt);
      if (p.mat) {
        p.mat.emissiveIntensity = 1.2 + pulse * 0.55 + (p.flashTimer / 0.75) * 2.8;
      }
    }
  };

  const dispose = () => {
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
    ownedTexs.forEach((t) => t.dispose());
    trackGrid.clear();
    guardrailGrid.clear();
  };

  return {
    root: roomRoot,
    stagingSpawnPos,
    stagingFloorY,
    trackSpawnPos,
    trackSpawnYaw,
    ballRadius,
    teleporterPos,
    trackLightPos,
    isOnTrack: () => onTrack,
    isOnTeleporter,
    teleportToTrack,
    teleportToStaging,
    resetRace,
    stepBallPhysics,
    updateVisuals,
    getLapCount: () => lap,
    getBestLapSec: () => bestLapSec,
    getBoostsHit: () => boostsHit,
    getCurrentSpeedKmh: () => currentSpeedKmh,
    dispose,
  };
}
