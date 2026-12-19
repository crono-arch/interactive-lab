import * as THREE from 'three';

export interface TrainingBrickState {
  name: string;
  mesh: THREE.Object3D;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  restWorldCenter: THREE.Vector3;
  worldBox: THREE.Box3;
  hp: number;
  maxHp: number;
  broken: boolean;
  wobble: number;
  hitFlash: number;
  repairFlash: number;
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
}

export interface TrainingStrikeResult {
  hitBag: boolean;
  hitBrickName: string | null;
  hitEnemy?: boolean;
  enemyDefeatedNow?: boolean;
  enemyHp?: number;
  enemyMaxHp?: number;
  brokenNow: boolean;
  repairedBricks: boolean;
  respawnedEnemy?: boolean;
  brokenCount: number;
  totalBricks: number;
}

export interface TrainingCollisionResult {
  shatteredBrickName: string | null;
  hitBag: boolean;
  brokenCount: number;
  totalBricks: number;
}

export interface TrainingCombatState {
  minotaurHp: number;
  minotaurMaxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  enemyAlive: boolean;
  enemyCrumbled: boolean;
  playerInArena: boolean;
  nearRedoButton: boolean;
  nearBrickFix: boolean;
  enemyAttacking: boolean;
  minotaurHitFlash: number;
  fightElapsedSeconds: number;
  fightAttempts: number;
  victoryRecorded: boolean;
  victoryHpRemaining: number | null;
  victoryTimeSeconds: number | null;
  victoryAttempts: number | null;
}

export interface TrainingUpdateCallbacks {
  minotaurPos?: THREE.Vector3;
  isMinotaurActive?: boolean;
  onMinotaurDamaged?: (damage: number, newHp: number, maxHp: number, knockbackDir: THREE.Vector3) => void;
  onMinotaurDefeated?: () => void;
  onArenaExitReset?: (healedPlayer: boolean, healedEnemy: boolean) => void;
  onEnemyAttack?: (kind: 'orb' | 'shockwave') => void;
}

export interface TrainingRoomController {
  root: THREE.Object3D;
  spawnPos: THREE.Vector3;
  enemySpawnPos: THREE.Vector3 | null;
  floorY: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  cameraBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  arenaLightConfig: { pos: THREE.Vector3; distance: number } | null;
  clampPosition: (pos: THREE.Vector3, margin?: number) => void;
  mountGuardianSpireEnemy: (template: THREE.Group) => void;
  hasGuardianSpireEnemy: () => boolean;
  applyStrike: (
    origin: THREE.Vector3,
    forwardDir: THREE.Vector3,
    range: number,
    power: number,
    isCharge: boolean
  ) => TrainingStrikeResult;
  checkMinotaurCollisions: (
    pos: THREE.Vector3,
    moveDir: THREE.Vector3,
    speed: number,
    isCharging: boolean
  ) => TrainingCollisionResult;
  pressBrickFixButton: () => boolean;
  pressRedoButton: () => boolean;
  isNearBrickFix: (pos: THREE.Vector3) => boolean;
  isNearRedoButton: (pos: THREE.Vector3) => boolean;
  getBrickFixMeshes: () => THREE.Object3D[];
  getRedoButtonMeshes: () => THREE.Object3D[];
  getCombatState: () => TrainingCombatState;
  update: (delta: number, elapsedTime: number, callbacks?: TrainingUpdateCallbacks) => void;
  reset: () => void;
  getBrokenCount: () => number;
  getTotalBricks: () => number;
  dispose: () => void;
}

export interface DynamicTrashCube {
  mesh: THREE.Object3D;
  shadowMesh: THREE.Mesh;
  active: boolean;
  isOriginal: boolean;
  variantId: number;
  variantLabel: string;
  restPos: THREE.Vector3;
  pos: THREE.Vector3;
  prevWorldPos: THREE.Vector3;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  halfHeight: number;
  eating: boolean;
  eatProgress: number;
  isSpatProjectile: boolean;
  edibleCooldown: number;
}

export interface TrashEatResult {
  ate: boolean;
  variantLabel?: string;
  scrapCharges: number;
  activeTrashCount: number;
  totalTrashCount: number;
  maxTrashCount: number;
}

export interface TrashSpitResult {
  spat: boolean;
  variantLabel?: string;
  scrapCharges: number;
  activeTrashCount: number;
}

export interface TrashCollectionController {
  root: THREE.Object3D;
  spawnPos: THREE.Vector3;
  scrapHoleCenter: THREE.Vector3;
  floorY: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawnTrashCube: () => boolean;
  eatNearbyTrash: (
    origin: THREE.Vector3,
    forwardDir: THREE.Vector3,
    range: number
  ) => TrashEatResult;
  spitScrapCube: (
    origin: THREE.Vector3,
    aimDir: THREE.Vector3
  ) => TrashSpitResult;
  getTrashChuteMeshes: () => THREE.Object3D[];
  update: (
    delta: number,
    elapsedTime: number,
    callbacks?: {
      onScrapHoleDelete?: () => void;
      onWallBounce?: () => void;
      onChuteAutoSpawn?: () => void;
      trashManMouthWorldPos?: THREE.Vector3;
      trashManWorldPos?: THREE.Vector3;
      trashManForwardDir?: THREE.Vector3;
      spitAimDir?: THREE.Vector3;
      isPilotingTrashMan?: boolean;
    }
  ) => void;
  reset: () => void;
  getRecycledCount: () => number;
  getScrapCharges: () => number;
  getActiveTrashCount: () => number;
  getTotalTrashCount: () => number;
  getMaxTrashCount: () => number;
  holeLightPos: THREE.Vector3;
  getHoleLightIntensity: () => number;
  dispose: () => void;
}

export interface WaterBotTargetStatus {
  label: string;
  hpRatio: number;
  knocked: boolean;
}

export interface WaterBotScoreboardSnapshot {
  targets: WaterBotTargetStatus[];
  dummiesDown: number;
  totalDummies: number;
  totalKnockdowns: number;
  attackMode: 'hose' | 'balloon';
  certified: boolean;
}

export interface WaterBotScoreboardController {
  update: (snapshot: WaterBotScoreboardSnapshot) => void;
  dispose: () => void;
}

function alignRoomByAnchor(
  roomRoot: THREE.Object3D,
  roomSpawnerWorldPos: THREE.Vector3,
  parentRoot: THREE.Object3D
): void {
  roomRoot.updateMatrixWorld(true);
  let anchor: THREE.Object3D | null = null;
  roomRoot.traverse((child) => {
    if (child === roomRoot || !child.name) return;
    const lower = child.name.toLowerCase();
    if (
      lower === 'room spawn' ||
      lower === 'room_spawn' ||
      lower === 'room-spawn' ||
      lower === 'roomspawn'
    ) {
      anchor = child;
    }
  });

  const targetLocalPos = roomSpawnerWorldPos.clone();
  parentRoot.worldToLocal(targetLocalPos);

  if (anchor) {
    const anchorWorldPos = new THREE.Vector3();
    (anchor as THREE.Object3D).getWorldPosition(anchorWorldPos);
    roomRoot.position.add(targetLocalPos.clone().sub(anchorWorldPos));
    (anchor as THREE.Object3D).visible = false;
    (anchor as THREE.Object3D).castShadow = false;
    (anchor as THREE.Object3D).receiveShadow = false;
  } else {
    // Rooms authored directly in 1:1 lab world coordinates (e.g. training room2.glb) stay at origin
    roomRoot.position.set(0, 0, 0);
  }
  roomRoot.updateMatrixWorld(true);
}

function createProceduralConcreteTexture(
  baseHex: string,
  accentHex: string,
  gridHex: string
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete/industrial speckle
  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % size;
    const y = (i * 137 + Math.floor(i / 7) * 19) % size;
    const w = 2 + (i % 5);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, w, w);
  }

  // Architectural panel seams
  ctx.strokeStyle = gridHex;
  ctx.lineWidth = 3;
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

  // Thin safety accent stripe
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, size - 18, size, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createBrickWallTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  singleBrickMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Mortar base
  ctx.fillStyle = '#a8a29e';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#1f2937';
  bCtx.fillRect(0, 0, size, size);

  // Subtle mortar sand grain
  for (let i = 0; i < 1200; i++) {
    const gx = (i * 97) % size;
    const gy = (i * 151 + Math.floor(i / 11) * 23) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  const rows = 8;
  const cols = 4;
  const mortar = 6;
  const rowH = size / rows;
  const brickW = size / cols;
  const clayPalette = ['#9e3b2b', '#8d3224', '#ae4733', '#7f2b1f', '#a6402e', '#b9513b', '#943627'];

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const stagger = (r % 2) * (brickW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * brickW + stagger;
      const bx = x + mortar * 0.5;
      const by = y + mortar * 0.5;
      const bw = brickW - mortar;
      const bh = rowH - mortar;

      const seed = Math.abs(r * 17 + (c + 3) * 31);
      const baseColor = clayPalette[seed % clayPalette.length];

      // Clay brick body
      ctx.fillStyle = baseColor;
      ctx.fillRect(bx, by, bw, bh);

      // Subtle vertical bevel gradient for 3D brick relief
      const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
      grad.addColorStop(0, 'rgba(255, 224, 194, 0.16)');
      grad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(28, 10, 6, 0.28)');
      ctx.fillStyle = grad;
      ctx.fillRect(bx, by, bw, bh);

      // Clay speckles and kiln pits
      for (let s = 0; s < 14; s++) {
        const sx = bx + 4 + ((seed * 19 + s * 37) % Math.max(4, Math.floor(bw - 8)));
        const sy = by + 4 + ((seed * 29 + s * 23) % Math.max(4, Math.floor(bh - 8)));
        ctx.fillStyle = s % 3 === 0 ? 'rgba(255, 210, 180, 0.12)' : 'rgba(24, 8, 5, 0.18)';
        ctx.fillRect(sx, sy, 3 + (s % 4), 2 + (s % 3));
      }

      // Bump map raised brick face
      bCtx.fillStyle = '#e5e7eb';
      bCtx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
      bCtx.strokeStyle = '#9ca3af';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  // Dedicated single-brick chunk texture with mortar dust along the perimeter
  const singleCanvas = document.createElement('canvas');
  singleCanvas.width = 256;
  singleCanvas.height = 256;
  const sCtx = singleCanvas.getContext('2d')!;
  sCtx.fillStyle = '#9b3a2b';
  sCtx.fillRect(0, 0, 256, 256);

  const sGrad = sCtx.createLinearGradient(0, 0, 0, 256);
  sGrad.addColorStop(0, 'rgba(255, 224, 194, 0.2)');
  sGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  sGrad.addColorStop(1, 'rgba(30, 10, 6, 0.28)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);

  // Dusty mortar edge trim
  sCtx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
  sCtx.lineWidth = 10;
  sCtx.strokeRect(5, 5, 246, 246);

  for (let i = 0; i < 240; i++) {
    const px = (i * 47) % 244 + 6;
    const py = (i * 83 + Math.floor(i / 7) * 19) % 244 + 6;
    sCtx.fillStyle = i % 3 === 0 ? 'rgba(255, 220, 195, 0.14)' : 'rgba(24, 8, 5, 0.22)';
    sCtx.fillRect(px, py, 3 + (i % 5), 2 + (i % 4));
  }

  const singleBrickMap = new THREE.CanvasTexture(singleCanvas);
  singleBrickMap.colorSpace = THREE.SRGBColorSpace;
  singleBrickMap.anisotropy = 4;
  singleBrickMap.needsUpdate = true;

  return { map, bumpMap, singleBrickMap };
}

function createBrickFixLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 256, 256);

  // Outer glowing border
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);

  // Brick icon
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(58, 48, 64, 28);
  ctx.fillRect(132, 48, 66, 28);
  ctx.fillRect(88, 86, 80, 28);

  // Label text
  ctx.fillStyle = '#e0f2fe';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BRICK', 128, 166);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 38px monospace';
  ctx.fillText('FIX', 128, 210);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createScrapCubeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(0, 0, size, size);

  // Compressed metal plates & scrap strips
  const palette = ['#52525b', '#71717a', '#92400e', '#334155', '#475569', '#a16207'];
  for (let i = 0; i < 64; i++) {
    const x = (i * 53) % (size - 32);
    const y = (i * 89) % (size - 24);
    const w = 22 + (i % 5) * 14;
    const h = 14 + (i % 4) * 12;
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  // Binding straps around compacted scrap bale
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 46, size, 12);
  ctx.fillRect(0, size - 58, size, 12);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 50, size, 4);
  ctx.fillRect(0, size - 54, size, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function prepareTrainingRoom(
  roomRoot: THREE.Object3D,
  roomSpawnerWorldPos: THREE.Vector3,
  parentRoot: THREE.Object3D
): TrainingRoomController {
  roomRoot.name = 'training_room_spawned_model';
  roomRoot.userData.isSpawnedExternalModel = true;
  roomRoot.userData.roomId = 'training-room';

  alignRoomByAnchor(roomRoot, roomSpawnerWorldPos, parentRoot);

  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];

  const arenaTex = createProceduralConcreteTexture('#1e293b', '#38bdf8', 'rgba(148, 163, 184, 0.16)');
  ownedTextures.push(arenaTex);
  const arenaMat = new THREE.MeshStandardMaterial({
    name: 'TrainingArenaShellMat',
    map: arenaTex,
    roughness: 0.68,
    metalness: 0.25,
    side: THREE.DoubleSide,
    envMapIntensity: 1.15,
  });
  ownedMaterials.push(arenaMat);

  const bagMat = new THREE.MeshStandardMaterial({
    name: 'TrainingPunchingBagMat',
    color: new THREE.Color('#991b1b'),
    roughness: 0.44,
    metalness: 0.14,
    side: THREE.DoubleSide,
    envMapIntensity: 1.25,
  });
  ownedMaterials.push(bagMat);

  const { map: brickTex, bumpMap: brickBumpTex, singleBrickMap } = createBrickWallTextures();
  ownedTextures.push(brickTex, brickBumpTex, singleBrickMap);

  const brickDebrisMat = new THREE.MeshStandardMaterial({
    name: 'TrainingBrickDebrisMat',
    map: singleBrickMap,
    color: new THREE.Color('#ffffff'),
    roughness: 0.84,
    metalness: 0.06,
    envMapIntensity: 0.9,
  });
  ownedMaterials.push(brickDebrisMat);

  const brickFixPedestalMat = new THREE.MeshStandardMaterial({
    name: 'TrainingBrickFixPedestalMat',
    color: new THREE.Color('#1e293b'),
    roughness: 0.42,
    metalness: 0.68,
    side: THREE.DoubleSide,
    envMapIntensity: 1.3,
  });
  ownedMaterials.push(brickFixPedestalMat);

  const brickFixCapMat = new THREE.MeshStandardMaterial({
    name: 'TrainingBrickFixCapMat',
    color: new THREE.Color('#0ea5e9'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 0.72,
    roughness: 0.25,
    metalness: 0.35,
    envMapIntensity: 1.4,
  });
  ownedMaterials.push(brickFixCapMat);

  const brickFixLabelTex = createBrickFixLabelTexture();
  ownedTextures.push(brickFixLabelTex);
  const brickFixLabelMat = new THREE.MeshStandardMaterial({
    name: 'TrainingBrickFixLabelMat',
    map: brickFixLabelTex,
    emissiveMap: brickFixLabelTex,
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.2,
  });
  ownedMaterials.push(brickFixLabelMat);

  let punchingBagObj: THREE.Object3D | null = null;
  let punchingBagPivot: THREE.Group | null = null;
  const punchingBagRestCenter = new THREE.Vector3(19.88, 4.78, -24.51);
  const punchingBagRestScale = new THREE.Vector3(1, 1, 1);
  let bagPivotHeight = 4.9;
  let bagAngleX = 0;
  let bagAngleY = 0;
  let bagAngleZ = 0;
  let bagVelX = 0;
  let bagVelY = 0;
  let bagVelZ = 0;
  let bagRecoil = 0;
  let bagFlash = 0;
  let bagBodyHitCooldown = 0;

  const bricks: TrainingBrickState[] = [];
  const spawnPos = new THREE.Vector3(9.89, 0.30, -20.76);
  let enemySpawnPos: THREE.Vector3 | null = null;
  let floorY = 0.30;
  const bounds = { minX: -4.4, maxX: 24.4, minZ: -50.8, maxZ: -14.6 };
  const cameraBounds = { minX: -4.4, maxX: 24.4, minZ: -50.8, maxZ: -14.6 };

  // Circular battle arena (Circle.001 in training room2.glb)
  let hasCircularArena = false;
  let arenaCenterX = -39.06;
  let arenaCenterZ = -40.61;
  let arenaRadius = 20.04;

  // Fighting scoreboard & redo button (training room2.glb)
  let fightingScoreboardObj: THREE.Object3D | null = null;
  let redoButtonObj: THREE.Object3D | null = null;
  const redoButtonCenter = new THREE.Vector3();
  const redoButtonMeshes: THREE.Object3D[] = [];
  let redoButtonFlash = 0;
  const redoButtonMat = new THREE.MeshStandardMaterial({
    name: 'TrainingRedoButtonMat',
    color: new THREE.Color('#10b981'),
    emissive: new THREE.Color('#22c55e'),
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.35,
    envMapIntensity: 1.4,
  });
  ownedMaterials.push(redoButtonMat);

  // Minotaur & Guardian Spire Boss Combat State
  const minotaurMaxHp = 100;
  let minotaurHp = minotaurMaxHp;
  let minotaurHitFlash = 0;
  let minotaurDamageCooldown = 0;
  let playerInArenaNow = false;
  let wasPlayerInArena = false;
  let nearRedoButtonNow = false;
  let nearBrickFixNow = false;

  let enemyGroup: THREE.Group | null = null;
  const enemyRestPos = new THREE.Vector3(-39.14, 0.30, -40.63);
  const enemyLivePos = new THREE.Vector3(-39.14, 0.30, -40.63);
  const enemyBaseYaw = Math.PI / 2; // Facing +X toward arena entrance
  let enemyCurrentYaw = enemyBaseYaw;
  const enemyMaxHp = 500;
  let enemyHp = enemyMaxHp;
  let enemyAlive = false;
  let enemyCrumbled = false;
  let enemyHitFlash = 0;
  let enemyHitCooldown = 0;
  let enemyWobble = 0;
  let enemyAttackCooldown = 1.6;
  let enemyChargeKind: 'none' | 'orb' | 'shockwave' = 'none';
  let enemyChargeTimer = 0;
  let enemyChargeDuration = 0.65;
  let enemyCoreLight: THREE.PointLight | null = null;

  // Minotaur vs Guardian Spire fight telemetry (starts when Minotaur enters circular arena)
  let fightElapsedSeconds = 0;
  let fightTimerRunning = false;
  let fightAttempts = 0;
  let victoryRecordedForCurrentSpawn = false;
  let lastVictoryHpRemaining: number | null = null;
  let lastVictoryTimeSeconds: number | null = null;
  let lastVictoryAttempts: number | null = null;
  let scoreboardTickAccum = 0;
  const enemyGlowMats: THREE.MeshStandardMaterial[] = [];
  const enemyOwnedMats: THREE.Material[] = [];

  // Enemy plasma orb projectiles & radial shockwave VFX (strictly inside circular arena)
  interface EnemyOrb {
    mesh: THREE.Mesh;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
  }
  const enemyOrbs: EnemyOrb[] = [];
  const enemyOrbGeo = new THREE.SphereGeometry(0.82, 16, 12);
  const enemyOrbMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.94,
  });
  ownedGeometries.push(enemyOrbGeo);
  ownedMaterials.push(enemyOrbMat);

  const shockwaveRingGeo = new THREE.RingGeometry(0.75, 1.0, 36);
  const shockwaveRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ownedGeometries.push(shockwaveRingGeo);
  ownedMaterials.push(shockwaveRingMat);
  const shockwaveRingMesh = new THREE.Mesh(shockwaveRingGeo, shockwaveRingMat);
  shockwaveRingMesh.name = 'guardian_spire_shockwave_ring';
  shockwaveRingMesh.rotation.x = -Math.PI / 2;
  shockwaveRingMesh.visible = false;
  roomRoot.add(shockwaveRingMesh);
  let shockwaveBlastTimer = 0;

  // Dedicated InstancedMesh crumble rubble for Guardian Spire defeat ("se derrumba")
  const MAX_ENEMY_DEBRIS = 44;
  const ENEMY_DEBRIS_MIN_LIFE = 4.4;
  const ENEMY_DEBRIS_LIFE_VARIANCE = 0.6;
  const ENEMY_DEBRIS_FADE_SEC = 0.8;
  const enemyDebrisGeo = new THREE.DodecahedronGeometry(0.55, 0);
  const enemyDebrisMat = new THREE.MeshStandardMaterial({
    name: 'GuardianSpireCrumbleMat',
    color: new THREE.Color('#ffffff'),
    roughness: 0.45,
    metalness: 0.58,
    envMapIntensity: 1.15,
  });
  ownedGeometries.push(enemyDebrisGeo);
  ownedMaterials.push(enemyDebrisMat);
  const enemyDebrisMesh = new THREE.InstancedMesh(enemyDebrisGeo, enemyDebrisMat, MAX_ENEMY_DEBRIS);
  enemyDebrisMesh.name = 'guardian_spire_crumble_debris';
  enemyDebrisMesh.count = 0;
  enemyDebrisMesh.castShadow = false;
  enemyDebrisMesh.receiveShadow = false;
  enemyDebrisMesh.frustumCulled = false;
  roomRoot.add(enemyDebrisMesh);

  interface CrumbleChunk {
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    rot: THREE.Euler;
    angVel: THREE.Vector3;
    scale: THREE.Vector3;
    halfY: number;
    settled: boolean;
    age: number;
    maxLife: number;
    color: THREE.Color;
  }
  const enemyDebrisChunks: CrumbleChunk[] = [];
  const enemyDebrisPalette = [
    new THREE.Color('#1e3a8a'), // metallic blue armor
    new THREE.Color('#d4af37'), // gold trim
    new THREE.Color('#334155'), // dark slate core
    new THREE.Color('#22c55e'), // shattered emerald crystal
    new THREE.Color('#64748b'), // steel strut
  ];

  let brickFixObj: THREE.Object3D | null = null;
  let brickFixButtonCap: THREE.Mesh | null = null;
  let brickFixCapRestY = 0;
  const brickFixCenter = new THREE.Vector3();
  const brickFixMeshes: THREE.Object3D[] = [];
  let brickFixFlash = 0;
  let brickFixPressTimer = 0;

  // Live fighting scoreboard canvas (512x424 = 4x lighter GPU uploads, rendered at virtual 1024x848 layout)
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 424;
  const sbCtx = sbCanvas.getContext('2d')!;
  const sbTex = new THREE.CanvasTexture(sbCanvas);
  sbTex.colorSpace = THREE.SRGBColorSpace;
  sbTex.anisotropy = 4;
  ownedTextures.push(sbTex);

  const formatFightTime = (seconds: number): string => {
    const safe = Math.max(0, seconds);
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    const tenths = Math.floor((safe * 10) % 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  };

  const drawFightingScoreboard = () => {
    const w = 1024;
    const h = 848;
    sbCtx.save();
    sbCtx.scale(sbCanvas.width / w, sbCanvas.height / h);
    sbCtx.fillStyle = '#070d19';
    sbCtx.fillRect(0, 0, w, h);

    sbCtx.strokeStyle = victoryRecordedForCurrentSpawn ? '#f59e0b' : '#38bdf8';
    sbCtx.lineWidth = 6;
    sbCtx.strokeRect(24, 24, w - 48, h - 48);

    // Header banner
    sbCtx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    sbCtx.fillRect(46, 44, w - 92, 108);
    sbCtx.strokeStyle = victoryRecordedForCurrentSpawn
      ? 'rgba(245, 158, 11, 0.65)'
      : 'rgba(56, 189, 248, 0.55)';
    sbCtx.lineWidth = 3;
    sbCtx.strokeRect(46, 44, w - 92, 108);

    sbCtx.textAlign = 'left';
    sbCtx.fillStyle = '#f8fafc';
    sbCtx.font = '800 38px "JetBrains Mono", monospace';
    sbCtx.fillText('FIGHTING SCOREBOARD', 74, 95);
    sbCtx.fillStyle = '#7dd3fc';
    sbCtx.font = '600 20px "JetBrains Mono", monospace';
    sbCtx.fillText('MINOTAUR VS GUARDIAN SPIRE', 74, 132);

    // Fight status badge on right side of header
    const badgeX = 720;
    const badgeY = 66;
    const badgeW = 234;
    const badgeH = 64;
    const statusLabel = victoryRecordedForCurrentSpawn
      ? 'VICTORIA'
      : fightTimerRunning
        ? 'EN COMBATE'
        : 'EN ESPERA';
    const badgeBg = victoryRecordedForCurrentSpawn
      ? 'rgba(245, 158, 11, 0.2)'
      : fightTimerRunning
        ? 'rgba(239, 68, 68, 0.22)'
        : 'rgba(56, 189, 248, 0.16)';
    const badgeBorder = victoryRecordedForCurrentSpawn
      ? '#fbbf24'
      : fightTimerRunning
        ? '#f87171'
        : '#38bdf8';
    sbCtx.fillStyle = badgeBg;
    sbCtx.fillRect(badgeX, badgeY, badgeW, badgeH);
    sbCtx.strokeStyle = badgeBorder;
    sbCtx.lineWidth = 3;
    sbCtx.strokeRect(badgeX, badgeY, badgeW, badgeH);
    sbCtx.textAlign = 'center';
    sbCtx.fillStyle = badgeBorder;
    sbCtx.font = '800 24px "JetBrains Mono", monospace';
    sbCtx.fillText(statusLabel, badgeX + badgeW / 2, badgeY + 41);

    // Combatant HP panel (Guardian Spire & Minotaur only)
    sbCtx.fillStyle = 'rgba(10, 19, 34, 0.92)';
    sbCtx.fillRect(46, 172, w - 92, 270);
    sbCtx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    sbCtx.lineWidth = 3;
    sbCtx.strokeRect(46, 172, w - 92, 270);

    const barX = 78;
    const barW = w - 156;

    // Guardian Spire bar
    const enemyRatio = Math.max(0, Math.min(1, enemyHp / enemyMaxHp));
    sbCtx.textAlign = 'left';
    sbCtx.fillStyle = '#94a3b8';
    sbCtx.font = '700 22px "JetBrains Mono", monospace';
    sbCtx.fillText('GUARDIAN SPIRE (ENEMIGO)', barX, 220);
    sbCtx.textAlign = 'right';
    sbCtx.fillStyle = enemyAlive ? '#4ade80' : '#f59e0b';
    sbCtx.font = '900 28px "JetBrains Mono", monospace';
    sbCtx.fillText(
      enemyAlive ? `${Math.round(enemyHp)} / ${enemyMaxHp} HP` : 'DERRUMBADO',
      barX + barW,
      222
    );

    sbCtx.fillStyle = '#0f172a';
    sbCtx.fillRect(barX, 240, barW, 36);
    sbCtx.fillStyle = enemyRatio > 0.35 ? '#22c55e' : '#ef4444';
    sbCtx.fillRect(barX, 240, Math.round(barW * enemyRatio), 36);
    sbCtx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    sbCtx.lineWidth = 2;
    sbCtx.strokeRect(barX, 240, barW, 36);

    // Minotaur bar (locks to remaining HP at victory while boss is crumbled)
    const displayedPlayerHp =
      victoryRecordedForCurrentSpawn && lastVictoryHpRemaining !== null
        ? lastVictoryHpRemaining
        : Math.round(minotaurHp);
    const playerRatio = Math.max(0, Math.min(1, displayedPlayerHp / minotaurMaxHp));
    sbCtx.textAlign = 'left';
    sbCtx.fillStyle = '#94a3b8';
    sbCtx.font = '700 22px "JetBrains Mono", monospace';
    sbCtx.fillText(
      victoryRecordedForCurrentSpawn ? 'MINOTAUR (VIDA AL GANAR)' : 'MINOTAUR (JUGADOR)',
      barX,
      340
    );
    sbCtx.textAlign = 'right';
    sbCtx.fillStyle = playerRatio > 0.35 ? '#38bdf8' : '#f97316';
    sbCtx.font = '900 28px "JetBrains Mono", monospace';
    sbCtx.fillText(`${displayedPlayerHp} / ${minotaurMaxHp} HP`, barX + barW, 342);

    sbCtx.fillStyle = '#0f172a';
    sbCtx.fillRect(barX, 360, barW, 36);
    sbCtx.fillStyle = playerRatio > 0.35 ? '#38bdf8' : '#ef4444';
    sbCtx.fillRect(barX, 360, Math.round(barW * playerRatio), 36);
    sbCtx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    sbCtx.lineWidth = 2;
    sbCtx.strokeRect(barX, 360, barW, 36);

    // 3 Dedicated Fight Result Cards: VIDA SOBRANTE | TIEMPO | INTENTOS
    const cardY = 466;
    const cardH = 220;
    const cardGap = 22;
    const cardW = (w - 92 - cardGap * 2) / 3; // 296px each

    const displayedTimeSec =
      victoryRecordedForCurrentSpawn && lastVictoryTimeSeconds !== null
        ? lastVictoryTimeSeconds
        : fightElapsedSeconds;
    const displayedAttempts =
      victoryRecordedForCurrentSpawn && lastVictoryAttempts !== null
        ? lastVictoryAttempts
        : fightAttempts;

    const drawMetricCard = (
      x: number,
      title: string,
      value: string,
      sub: string,
      accentHex: string,
      borderRgba: string,
      valueFontSize: number
    ) => {
      sbCtx.fillStyle = 'rgba(10, 19, 34, 0.94)';
      sbCtx.fillRect(x, cardY, cardW, cardH);
      sbCtx.strokeStyle = borderRgba;
      sbCtx.lineWidth = 3;
      sbCtx.strokeRect(x, cardY, cardW, cardH);

      const cx = x + cardW / 2;
      sbCtx.textAlign = 'center';
      sbCtx.fillStyle = '#94a3b8';
      sbCtx.font = '700 20px "JetBrains Mono", monospace';
      sbCtx.fillText(title, cx, cardY + 46);

      sbCtx.fillStyle = accentHex;
      sbCtx.font = `900 ${valueFontSize}px "JetBrains Mono", monospace`;
      sbCtx.fillText(value, cx, cardY + 128);

      sbCtx.fillStyle = '#cbd5e1';
      sbCtx.font = '700 18px "JetBrains Mono", monospace';
      sbCtx.fillText(sub, cx, cardY + 184);
    };

    const hpPct = Math.round(playerRatio * 100);
    drawMetricCard(
      46,
      'VIDA SOBRANTE',
      `${displayedPlayerHp}/${minotaurMaxHp}`,
      victoryRecordedForCurrentSpawn ? `${hpPct}% AL DERROTAR` : `${hpPct}% INTEGRIDAD`,
      playerRatio > 0.35 ? '#38bdf8' : '#f97316',
      'rgba(56, 189, 248, 0.55)',
      42
    );

    drawMetricCard(
      46 + cardW + cardGap,
      'TIEMPO',
      formatFightTime(displayedTimeSec),
      victoryRecordedForCurrentSpawn
        ? 'PARA DERROTARLO'
        : fightTimerRunning
          ? 'EN CURSO'
          : 'INICIA EN ARENA',
      victoryRecordedForCurrentSpawn ? '#4ade80' : '#fbbf24',
      victoryRecordedForCurrentSpawn ? 'rgba(34, 197, 94, 0.65)' : 'rgba(245, 158, 11, 0.55)',
      44
    );

    drawMetricCard(
      46 + (cardW + cardGap) * 2,
      'INTENTOS',
      `${displayedAttempts}`,
      victoryRecordedForCurrentSpawn
        ? displayedAttempts === 1
          ? '1ER INTENTO'
          : 'PARA DERROTARLO'
        : displayedAttempts === 0
          ? 'SIN INICIAR'
          : 'INTENTO ACTUAL',
      '#fbbf24',
      'rgba(245, 158, 11, 0.55)',
      52
    );

    // Footer banner (exclusively Minotaur vs Guardian Spire info)
    sbCtx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    sbCtx.fillRect(46, 708, w - 92, 92);
    sbCtx.strokeStyle = victoryRecordedForCurrentSpawn
      ? 'rgba(245, 158, 11, 0.6)'
      : 'rgba(56, 189, 248, 0.45)';
    sbCtx.lineWidth = 3;
    sbCtx.strokeRect(46, 708, w - 92, 92);

    sbCtx.textAlign = 'center';
    sbCtx.fillStyle = victoryRecordedForCurrentSpawn ? '#fde68a' : '#bae6fd';
    sbCtx.font = '700 20px "JetBrains Mono", monospace';
    let footerText = 'ENTRA A LA ARENA PARA COMENZAR EL TIEMPO DE PELEA';
    if (victoryRecordedForCurrentSpawn) {
      footerText = 'GUARDIAN SPIRE DERROTADO · USA REDO BUTTON PARA REINTENTAR';
    } else if (fightTimerRunning) {
      footerText = 'COMBATE ACTIVO · SALIR DE LA ARENA REINICIA EL TIEMPO Y VIDA';
    } else if (lastVictoryTimeSeconds !== null && lastVictoryHpRemaining !== null && lastVictoryAttempts !== null) {
      footerText = `ULTIMA VICTORIA: ${formatFightTime(lastVictoryTimeSeconds)} · ${lastVictoryHpRemaining}/${minotaurMaxHp} HP · ${lastVictoryAttempts} INT.`;
    }
    sbCtx.fillText(footerText, w / 2, 762);
    sbCtx.restore();
    sbTex.needsUpdate = true;
  };

  // Individual brick debris pool rendered in 1 draw call via InstancedMesh with automatic expiration duration
  interface BrickDebrisChunk {
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    rot: THREE.Euler;
    angVel: THREE.Vector3;
    scale: THREE.Vector3;
    halfY: number;
    settled: boolean;
    age: number;
    maxLife: number;
    color: THREE.Color;
  }

  const MAX_BRICK_DEBRIS = 140;
  const BRICK_DEBRIS_MIN_LIFE = 4.4;
  const BRICK_DEBRIS_LIFE_VARIANCE = 0.6;
  const BRICK_DEBRIS_FADE_SEC = 0.8;
  const sharedBrickGeo = new THREE.BoxGeometry(1, 1, 1);
  ownedGeometries.push(sharedBrickGeo);

  const debrisInstancedMesh = new THREE.InstancedMesh(sharedBrickGeo, brickDebrisMat, MAX_BRICK_DEBRIS);
  debrisInstancedMesh.name = 'training_brick_debris_instanced';
  debrisInstancedMesh.count = 0;
  debrisInstancedMesh.castShadow = false;
  debrisInstancedMesh.receiveShadow = false;
  debrisInstancedMesh.frustumCulled = false;
  roomRoot.add(debrisInstancedMesh);

  const debrisChunks: BrickDebrisChunk[] = [];
  const debrisTintPalette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#f1d5cc'),
    new THREE.Color('#e6beb2'),
    new THREE.Color('#d9a899'),
    new THREE.Color('#f7e4dd'),
  ];

  roomRoot.updateMatrixWorld(true);
  const roomOriginWorld = new THREE.Vector3();
  roomRoot.getWorldPosition(roomOriginWorld);

  const brickNodes: THREE.Object3D[] = [];

  roomRoot.traverse((obj) => {
    const lower = (obj.name || '').toLowerCase();
    const compact = lower.replace(/[.\s_-]+/g, '');

    if (compact === 'dronespawn' || compact === 'dronespawn001') {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      spawnPos.set(wp.x, floorY, wp.z);
      obj.visible = false;
      return;
    }

    if (compact === 'enemyspawn') {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      enemySpawnPos = wp.clone();
      obj.visible = false;
      return;
    }

    if (compact === 'roomspawn') {
      obj.visible = false;
      return;
    }

    if (lower.includes('punching') && lower.includes('bag')) {
      punchingBagObj = obj;
    } else if (lower.startsWith('brick') && lower.includes('fix')) {
      brickFixObj = obj;
    } else if (lower.startsWith('brick')) {
      brickNodes.push(obj);
    } else if (compact === 'fightingscoreboard') {
      fightingScoreboardObj = obj;
    } else if (compact === 'redobutton') {
      redoButtonObj = obj;
    }

    if (obj instanceof THREE.Mesh && obj.visible) {
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (lower.includes('plane')) {
        obj.material = arenaMat;
        obj.castShadow = false;
        const box = new THREE.Box3().setFromObject(obj);
        if (!box.isEmpty()) {
          floorY = box.min.y;
          spawnPos.y = floorY;
          bounds.minX = box.min.x + 1.8;
          bounds.maxX = box.max.x - 1.8;
          bounds.minZ = box.min.z + 1.8;
          bounds.maxZ = box.max.z - 1.8;
        }
      } else if (compact === 'arena' || compact.startsWith('arena') || compact.startsWith('circle')) {
        obj.material = arenaMat;
        obj.castShadow = false;
        const box = new THREE.Box3().setFromObject(obj);
        if (!box.isEmpty()) {
          const c = new THREE.Vector3();
          const sz = new THREE.Vector3();
          box.getCenter(c);
          box.getSize(sz);
          hasCircularArena = true;
          arenaCenterX = c.x;
          arenaCenterZ = c.z;
          arenaRadius = Math.max(8, Math.min(sz.x, sz.z) * 0.5);
        }
      } else if (lower.includes('punching') && lower.includes('bag')) {
        obj.material = bagMat;
      } else if (lower.startsWith('brick') && lower.includes('fix')) {
        obj.material = brickFixPedestalMat;
        obj.userData.isBrickFixButton = true;
        brickFixMeshes.push(obj);
      } else if (compact === 'fightingscoreboard') {
        obj.material = brickFixPedestalMat;
      } else if (compact === 'redobutton') {
        obj.material = redoButtonMat;
        obj.userData.isRedoButton = true;
        redoButtonMeshes.push(obj);
        const rBox = new THREE.Box3().setFromObject(obj);
        if (!rBox.isEmpty()) rBox.getCenter(redoButtonCenter);
      }
    }
  });

  // Compute combined camera envelope spanning both main training bay & circular boss arena
  cameraBounds.minX = hasCircularArena ? Math.min(bounds.minX, arenaCenterX - arenaRadius + 1.2) : bounds.minX;
  cameraBounds.maxX = bounds.maxX;
  cameraBounds.minZ = hasCircularArena ? Math.min(bounds.minZ, arenaCenterZ - arenaRadius + 1.2) : bounds.minZ;
  cameraBounds.maxZ = hasCircularArena ? Math.max(bounds.maxZ, arenaCenterZ + arenaRadius - 1.2) : bounds.maxZ;

  // Mount illuminated screen onto "fighting scoreboard" in training room2.glb
  if (fightingScoreboardObj) {
    roomRoot.updateMatrixWorld(true);
    const sbBox = new THREE.Box3().setFromObject(fightingScoreboardObj);
    if (!sbBox.isEmpty()) {
      const sbCenter = new THREE.Vector3();
      const sbSize = new THREE.Vector3();
      sbBox.getCenter(sbCenter);
      sbBox.getSize(sbSize);
      const screenW = Math.max(4.5, sbSize.x * 0.91);
      const screenH = Math.max(3.5, sbSize.y * 0.89);
      const sbScreenGeo = new THREE.PlaneGeometry(screenW, screenH);
      const sbScreenMat = new THREE.MeshBasicMaterial({
        name: 'FightingScoreboardScreenMat',
        map: sbTex,
        color: new THREE.Color('#ffffff'),
      });
      ownedGeometries.push(sbScreenGeo);
      ownedMaterials.push(sbScreenMat);
      const sbPlane = new THREE.Mesh(sbScreenGeo, sbScreenMat);
      sbPlane.name = 'fighting_scoreboard_screen';
      const screenLocal = new THREE.Vector3(sbCenter.x, sbCenter.y, sbBox.max.z + 0.04);
      roomRoot.worldToLocal(screenLocal);
      sbPlane.position.copy(screenLocal);
      sbPlane.matrixAutoUpdate = false;
      sbPlane.updateMatrix();
      roomRoot.add(sbPlane);
    }
  }

  // Arena lighting config driven by constant scene-level room light rig (zero shader recompilation)
  let arenaLightConfig: { pos: THREE.Vector3; distance: number } | null = null;
  if (hasCircularArena) {
    const lightY = Math.min(13.5, Math.max(8.6, arenaRadius * 0.36));
    arenaLightConfig = {
      pos: new THREE.Vector3(arenaCenterX, lightY, arenaCenterZ),
      distance: Math.max(76, arenaRadius * 3.0),
    };
  }

  const clampPosition = (pos: THREE.Vector3, margin: number = 1.8) => {
    if (!hasCircularArena) {
      pos.x = THREE.MathUtils.clamp(pos.x, bounds.minX, bounds.maxX);
      pos.z = THREE.MathUtils.clamp(pos.z, bounds.minZ, bounds.maxZ);
      return;
    }

    // Union of 3 walkable zones: (A) main training bay, (B) circular boss arena, (C) archway connector
    const inRect =
      pos.x >= bounds.minX && pos.x <= bounds.maxX && pos.z >= bounds.minZ && pos.z <= bounds.maxZ;
    if (inRect) return;

    const effR = Math.max(4.0, arenaRadius - margin);
    const adx = pos.x - arenaCenterX;
    const adz = pos.z - arenaCenterZ;
    const arenaDistSq = adx * adx + adz * adz;
    if (arenaDistSq <= effR * effR) return;

    const archMinX = arenaCenterX + effR - 4.5;
    const archMaxX = bounds.minX + 2.5;
    const archHalfZ = Math.max(3.8, 5.4 - margin * 0.35);
    const archMinZ = arenaCenterZ - archHalfZ;
    const archMaxZ = arenaCenterZ + archHalfZ;
    if (pos.x >= archMinX && pos.x <= archMaxX && pos.z >= archMinZ && pos.z <= archMaxZ) return;

    // Outside all 3 zones -> snap cleanly to the nearest point across all 3 zones
    const rx = THREE.MathUtils.clamp(pos.x, bounds.minX, bounds.maxX);
    const rz = THREE.MathUtils.clamp(pos.z, bounds.minZ, bounds.maxZ);
    const rectDSq = (pos.x - rx) ** 2 + (pos.z - rz) ** 2;

    const aDist = Math.max(0.0001, Math.sqrt(arenaDistSq));
    const cx = arenaCenterX + (adx / aDist) * effR;
    const cz = arenaCenterZ + (adz / aDist) * effR;
    const circDSq = (pos.x - cx) ** 2 + (pos.z - cz) ** 2;

    const bx = THREE.MathUtils.clamp(pos.x, archMinX, archMaxX);
    const bz = THREE.MathUtils.clamp(pos.z, archMinZ, archMaxZ);
    const archDSq = (pos.x - bx) ** 2 + (pos.z - bz) ** 2;

    if (rectDSq <= circDSq && rectDSq <= archDSq) {
      pos.x = rx;
      pos.z = rz;
    } else if (circDSq <= archDSq) {
      pos.x = cx;
      pos.z = cz;
    } else {
      pos.x = bx;
      pos.z = bz;
    }
  };

  const mountGuardianSpireEnemy = (template: THREE.Group) => {
    const targetSpawn = enemySpawnPos ?? (hasCircularArena ? new THREE.Vector3(arenaCenterX, floorY, arenaCenterZ) : null);
    if (!targetSpawn) return;

    // Clean up any previous mounted enemy instance
    if (enemyGroup) {
      if (enemyGroup.parent) enemyGroup.parent.remove(enemyGroup);
      enemyOwnedMats.forEach((m) => m.dispose());
      enemyOwnedMats.length = 0;
      enemyGlowMats.length = 0;
      enemyGroup = null;
      enemyCoreLight = null;
    }

    const wrapper = new THREE.Group();
    wrapper.name = 'training_guardian_spire_enemy';

    const spireClone = template.clone(true);
    spireClone.position.set(0, 0, 0);
    spireClone.rotation.set(0, 0, 0);
    spireClone.scale.set(1, 1, 1);

    const tuneMat = (origMat: THREE.Material): THREE.Material => {
      const m = origMat.clone();
      m.side = THREE.DoubleSide;
      enemyOwnedMats.push(m);
      const matName = (m.name || '').toLowerCase();
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = 1.65;
        if (matName.includes('green')) {
          m.emissive = new THREE.Color(0x22c55e);
          m.emissiveIntensity = 1.85;
          m.roughness = 0.18;
          enemyGlowMats.push(m);
        } else if (matName.includes('gold')) {
          m.metalness = 0.78;
          m.roughness = 0.26;
        } else if (matName.includes('blue')) {
          m.metalness = 0.55;
          m.roughness = 0.28;
          m.emissive = new THREE.Color(0x1d4ed8);
          m.emissiveIntensity = 0.35;
        } else {
          m.roughness = 0.35;
        }
      }
      return m;
    };

    spireClone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        // High-poly (~19.4k tri) boss skips real-time shadow-map rasterization for smooth 60fps combat
        obj.castShadow = false;
        obj.receiveShadow = false;
        if (obj.material) {
          obj.material = Array.isArray(obj.material)
            ? obj.material.map(tuneMat)
            : tuneMat(obj.material);
        }
      }
    });

    // Scale imposing ~7.6m tall boss sentinel inside the 9.65m circular arena, planted firmly on floorY
    spireClone.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(spireClone);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const targetHeight = 7.6;
    const scaleFactor = rawSize.y > 0.1 ? targetHeight / rawSize.y : 0.38;
    spireClone.scale.setScalar(scaleFactor);
    spireClone.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(spireClone);
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
    // Center horizontally on X/Z and plant feet/base flush on Y=0 inside wrapper
    spireClone.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
    wrapper.add(spireClone);

    // Rely on Guardian Spire's bright emissive core materials instead of an extra moving PointLight
    enemyCoreLight = null;

    roomRoot.updateMatrixWorld(true);
    const localPos = new THREE.Vector3(targetSpawn.x, floorY, targetSpawn.z);
    roomRoot.worldToLocal(localPos);
    wrapper.position.copy(localPos);
    wrapper.rotation.set(0, enemyBaseYaw, 0);
    roomRoot.add(wrapper);
    wrapper.updateMatrixWorld(true);

    enemyRestPos.set(targetSpawn.x, floorY, targetSpawn.z);
    enemyLivePos.copy(enemyRestPos);
    enemyCurrentYaw = enemyBaseYaw;
    enemyGroup = wrapper;
    enemyHp = enemyMaxHp;
    enemyAlive = true;
    enemyCrumbled = false;
    enemyHitFlash = 0;
    enemyWobble = 0;
    enemyAttackCooldown = 1.6;
    enemyChargeKind = 'none';
    enemyChargeTimer = 0;
    drawFightingScoreboard();
  };

  const clearEnemyOrbs = () => {
    for (let i = 0; i < enemyOrbs.length; i++) {
      const o = enemyOrbs[i];
      if (o.mesh.parent) o.mesh.parent.remove(o.mesh);
    }
    enemyOrbs.length = 0;
    shockwaveRingMesh.visible = false;
    shockwaveBlastTimer = 0;
    enemyChargeKind = 'none';
    enemyChargeTimer = 0;
  };

  const clearEnemyDebris = () => {
    enemyDebrisChunks.length = 0;
    enemyDebrisMesh.count = 0;
    enemyDebrisMesh.instanceMatrix.needsUpdate = true;
  };

  const isInsideArena = (x: number, z: number): boolean => {
    if (!hasCircularArena) return false;
    const dx = x - arenaCenterX;
    const dz = z - arenaCenterZ;
    const eastEntryX = arenaCenterX + arenaRadius - 0.6;
    return dx * dx + dz * dz <= (arenaRadius - 0.6) ** 2 && x < eastEntryX;
  };

  const clampEnemyToArena = (pos: THREE.Vector3) => {
    if (!hasCircularArena) return;
    const maxR = Math.max(4.0, arenaRadius - 4.2);
    const dx = pos.x - arenaCenterX;
    const dz = pos.z - arenaCenterZ;
    const dSq = dx * dx + dz * dz;
    if (dSq > maxR * maxR && dSq > 0.0001) {
      const d = Math.sqrt(dSq);
      pos.x = arenaCenterX + (dx / d) * maxR;
      pos.z = arenaCenterZ + (dz / d) * maxR;
    }
    // Hard east barrier so Guardian Spire can NEVER step through the archway out of the circular arena
    const eastLimit = arenaCenterX + arenaRadius - 4.8;
    if (pos.x > eastLimit) {
      pos.x = eastLimit;
    }
  };

  const crumbleGuardianSpire = (impactOrigin: THREE.Vector3) => {
    enemyAlive = false;
    enemyCrumbled = true;
    enemyHp = 0;
    fightTimerRunning = false;
    if (fightAttempts === 0) fightAttempts = 1;
    lastVictoryHpRemaining = Math.round(minotaurHp);
    lastVictoryTimeSeconds = fightElapsedSeconds;
    lastVictoryAttempts = fightAttempts;
    victoryRecordedForCurrentSpawn = true;
    clearEnemyOrbs();
    clearEnemyDebris();

    if (enemyGroup) {
      enemyGroup.visible = false;
    }

    const baseLocal = enemyLivePos.clone();
    roomRoot.worldToLocal(baseLocal);
    const tempDummy = new THREE.Object3D();

    for (let i = 0; i < MAX_ENEMY_DEBRIS; i++) {
      const heightRatio = i / MAX_ENEMY_DEBRIS;
      const angle = (i * 2.39996) + (Math.random() - 0.5) * 0.4;
      const ringR = 0.4 + Math.random() * 2.2 * (1 - heightRatio * 0.35);
      const px = baseLocal.x + Math.cos(angle) * ringR;
      const py = baseLocal.y + 0.5 + heightRatio * 6.9 + (Math.random() - 0.5) * 0.5;
      const pz = baseLocal.z + Math.sin(angle) * ringR;

      const awayX = enemyLivePos.x - impactOrigin.x;
      const awayZ = enemyLivePos.z - impactOrigin.z;
      const awayLen = Math.max(0.01, Math.hypot(awayX, awayZ));
      const radialSpeed = 2.6 + Math.random() * 4.8;
      const pushSpeed = 2.0 + Math.random() * 3.2;
      const sx = 0.65 + Math.random() * 1.15;
      const sy = 0.55 + Math.random() * 1.05;
      const sz = 0.65 + Math.random() * 1.15;

      const tint = enemyDebrisPalette[i % enemyDebrisPalette.length];
      const chunk: CrumbleChunk = {
        pos: new THREE.Vector3(px, py, pz),
        vel: new THREE.Vector3(
          Math.cos(angle) * radialSpeed + (awayX / awayLen) * pushSpeed,
          1.2 + Math.random() * 4.5 + heightRatio * 2.2,
          Math.sin(angle) * radialSpeed + (awayZ / awayLen) * pushSpeed
        ),
        rot: new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 7.5,
          (Math.random() - 0.5) * 7.5,
          (Math.random() - 0.5) * 7.5
        ),
        scale: new THREE.Vector3(sx, sy, sz),
        halfY: Math.max(0.3, Math.min(sx, sy, sz) * 0.48),
        settled: false,
        age: 0,
        maxLife: ENEMY_DEBRIS_MIN_LIFE + Math.random() * ENEMY_DEBRIS_LIFE_VARIANCE,
        color: tint,
      };
      enemyDebrisChunks.push(chunk);

      enemyDebrisMesh.setColorAt(i, tint);
      tempDummy.position.copy(chunk.pos);
      tempDummy.rotation.copy(chunk.rot);
      tempDummy.scale.copy(chunk.scale);
      tempDummy.updateMatrix();
      enemyDebrisMesh.setMatrixAt(i, tempDummy.matrix);
    }

    if (enemyDebrisMesh.instanceColor) enemyDebrisMesh.instanceColor.needsUpdate = true;
    enemyDebrisMesh.count = enemyDebrisChunks.length;
    enemyDebrisMesh.instanceMatrix.needsUpdate = true;
    drawFightingScoreboard();
  };

  const respawnGuardianSpire = (): boolean => {
    if (!enemyGroup) return false;
    redoButtonFlash = 1.0;
    clearEnemyOrbs();
    clearEnemyDebris();

    enemyLivePos.copy(enemyRestPos);
    enemyCurrentYaw = enemyBaseYaw;
    const localPos = enemyRestPos.clone();
    roomRoot.worldToLocal(localPos);
    enemyGroup.position.copy(localPos);
    enemyGroup.rotation.set(0, enemyBaseYaw, 0);
    enemyGroup.visible = true;

    enemyHp = enemyMaxHp;
    enemyAlive = true;
    enemyCrumbled = false;
    enemyHitFlash = 0.6;
    enemyHitCooldown = 0;
    enemyWobble = 0;
    enemyAttackCooldown = 1.6;
    fightElapsedSeconds = 0;
    fightTimerRunning = false;
    fightAttempts = 0;
    victoryRecordedForCurrentSpawn = false;
    scoreboardTickAccum = 0;
    drawFightingScoreboard();
    return true;
  };

  // Mount glowing push-button cap + "BRICK FIX" indicator on top/front of "brick fix" pedestal
  if (brickFixObj) {
    const fixNode = brickFixObj as THREE.Object3D;
    roomRoot.updateMatrixWorld(true);
    const fixBox = new THREE.Box3().setFromObject(fixNode);
    if (!fixBox.isEmpty()) {
      fixBox.getCenter(brickFixCenter);

      const bezelGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.14, 24);
      const capGeo = new THREE.CylinderGeometry(0.26, 0.28, 0.22, 24);
      const plateGeo = new THREE.PlaneGeometry(0.62, 0.62);
      ownedGeometries.push(bezelGeo, capGeo, plateGeo);

      const topLocal = new THREE.Vector3(brickFixCenter.x, fixBox.max.y + 0.05, brickFixCenter.z);
      roomRoot.worldToLocal(topLocal);

      const bezel = new THREE.Mesh(bezelGeo, brickFixPedestalMat);
      bezel.name = 'brick_fix_bezel';
      bezel.position.copy(topLocal);
      bezel.userData.isBrickFixButton = true;
      roomRoot.add(bezel);
      brickFixMeshes.push(bezel);

      const cap = new THREE.Mesh(capGeo, brickFixCapMat);
      cap.name = 'brick_fix_button_cap';
      cap.position.set(topLocal.x, topLocal.y + 0.14, topLocal.z);
      cap.castShadow = true;
      cap.userData.isBrickFixButton = true;
      roomRoot.add(cap);
      brickFixButtonCap = cap;
      brickFixCapRestY = cap.position.y;
      brickFixMeshes.push(cap);

      // Front illuminated "BRICK FIX" badge facing +X into the training room
      const frontLocal = new THREE.Vector3(fixBox.max.x + 0.025, fixBox.max.y - 0.55, brickFixCenter.z);
      roomRoot.worldToLocal(frontLocal);
      const plate = new THREE.Mesh(plateGeo, brickFixLabelMat);
      plate.name = 'brick_fix_sign_plate';
      plate.position.copy(frontLocal);
      plate.rotation.y = Math.PI * 0.5;
      plate.userData.isBrickFixButton = true;
      roomRoot.add(plate);
      brickFixMeshes.push(plate);
    }
  }

  // Wrap punching bag in a ceiling-mounted pendulum pivot so punches swing it naturally
  if (punchingBagObj) {
    const bagNode = punchingBagObj as THREE.Object3D;
    roomRoot.updateMatrixWorld(true);
    const bagBox = new THREE.Box3().setFromObject(bagNode);
    bagBox.getCenter(punchingBagRestCenter);
    bagPivotHeight = Math.max(2.0, bagBox.max.y - punchingBagRestCenter.y);
    const pivotWorld = new THREE.Vector3(punchingBagRestCenter.x, bagBox.max.y, punchingBagRestCenter.z);

    const parent = bagNode.parent ?? roomRoot;
    const pivotLocal = pivotWorld.clone();
    parent.worldToLocal(pivotLocal);

    const pivot = new THREE.Group();
    pivot.name = 'punching_bag_pendulum_pivot';
    pivot.rotation.order = 'XZY';
    pivot.position.copy(pivotLocal);
    parent.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(bagNode);
    punchingBagRestScale.copy(bagNode.scale);
    punchingBagPivot = pivot;
  }

  // Setup brick wall targets with realistic terracotta masonry texture + bump map & DoubleSide
  // (critical because Blender exported bricks with negative scale!)
  for (const bNode of brickNodes) {
    const brickMat = new THREE.MeshStandardMaterial({
      name: `TrainingBrickMat_${bNode.name}`,
      map: brickTex,
      bumpMap: brickBumpTex,
      bumpScale: 0.065,
      color: new THREE.Color('#ffffff'),
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
      envMapIntensity: 0.95,
    });
    ownedMaterials.push(brickMat);

    bNode.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.material = brickMat;
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });

    roomRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(bNode);
    const center = new THREE.Vector3();
    box.getCenter(center);

    bricks.push({
      name: bNode.name,
      mesh: bNode,
      restPos: bNode.position.clone(),
      restQuat: bNode.quaternion.clone(),
      restWorldCenter: center,
      worldBox: box.clone(),
      hp: 100,
      maxHp: 100,
      broken: false,
      wobble: 0,
      hitFlash: 0,
      repairFlash: 0,
      material: brickMat,
      baseColor: new THREE.Color('#ffffff'),
    });
  }
  drawFightingScoreboard();

  // Freeze static matrices on immovable architectural room meshes
  roomRoot.updateMatrixWorld(true);
  roomRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const ln = (obj.name || '').toLowerCase();
    const cmp = ln.replace(/[.\s_-]+/g, '');
    if (
      ln.includes('plane') ||
      cmp === 'arena' ||
      cmp.startsWith('arena') ||
      cmp.startsWith('circle') ||
      cmp === 'fightingscoreboard' ||
      cmp === 'redobutton' ||
      ln === 'brick_fix_bezel' ||
      ln === 'brick_fix_sign_plate'
    ) {
      obj.matrixAutoUpdate = false;
      obj.updateMatrix();
    }
  });

  const _tmpDummy = new THREE.Object3D();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpAxis = new THREE.Vector3();
  const _tmpLocalPos = new THREE.Vector3();
  const _tmpEnemyLocal = new THREE.Vector3();
  const _tmpRingLocal = new THREE.Vector3();
  const _tmpOrbLocal = new THREE.Vector3();
  const _tmpPushDir = new THREE.Vector3();
  const _bagCurrentCenter = new THREE.Vector3();

  const clearDebris = () => {
    debrisChunks.length = 0;
    debrisInstancedMesh.count = 0;
    debrisInstancedMesh.instanceMatrix.needsUpdate = true;
  };

  let debrisColorSeed = 0;
  const spawnDebrisPiece = (
    worldPos: THREE.Vector3,
    sizeX: number,
    sizeY: number,
    sizeZ: number,
    velX: number,
    velY: number,
    velZ: number
  ) => {
    _tmpLocalPos.copy(worldPos);
    roomRoot.worldToLocal(_tmpLocalPos);

    const tint = debrisTintPalette[debrisColorSeed++ % debrisTintPalette.length];
    const maxLife = BRICK_DEBRIS_MIN_LIFE + Math.random() * BRICK_DEBRIS_LIFE_VARIANCE;

    let idx: number;
    let chunk: BrickDebrisChunk;
    if (debrisChunks.length >= MAX_BRICK_DEBRIS) {
      // Recycle the oldest chunk slot so burst shatters stay capped & responsive
      let oldestIdx = 0;
      let oldestAge = -1;
      for (let i = 0; i < debrisChunks.length; i++) {
        if (debrisChunks[i].age > oldestAge) {
          oldestAge = debrisChunks[i].age;
          oldestIdx = i;
        }
      }
      idx = oldestIdx;
      chunk = debrisChunks[idx];
      chunk.pos.copy(_tmpLocalPos);
      chunk.vel.set(velX, velY, velZ);
      chunk.rot.set(
        (Math.random() - 0.5) * 0.25,
        (Math.random() - 0.5) * 0.25,
        (Math.random() - 0.5) * 0.25
      );
      chunk.angVel.set(
        (Math.random() - 0.5) * 9.5,
        (Math.random() - 0.5) * 9.5,
        (Math.random() - 0.5) * 9.5
      );
      chunk.scale.set(sizeX, sizeY, sizeZ);
      chunk.halfY = Math.max(0.24, Math.min(sizeX, sizeY, sizeZ) * 0.5);
      chunk.settled = false;
      chunk.age = 0;
      chunk.maxLife = maxLife;
      chunk.color = tint;
    } else {
      idx = debrisChunks.length;
      chunk = {
        pos: _tmpLocalPos.clone(),
        vel: new THREE.Vector3(velX, velY, velZ),
        rot: new THREE.Euler(
          (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.25
        ),
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 9.5,
          (Math.random() - 0.5) * 9.5,
          (Math.random() - 0.5) * 9.5
        ),
        scale: new THREE.Vector3(sizeX, sizeY, sizeZ),
        halfY: Math.max(0.24, Math.min(sizeX, sizeY, sizeZ) * 0.5),
        settled: false,
        age: 0,
        maxLife,
        color: tint,
      };
      debrisChunks.push(chunk);
    }

    debrisInstancedMesh.setColorAt(idx, tint);
    if (debrisInstancedMesh.instanceColor) {
      debrisInstancedMesh.instanceColor.needsUpdate = true;
    }

    _tmpDummy.position.copy(chunk.pos);
    _tmpDummy.rotation.copy(chunk.rot);
    _tmpDummy.scale.copy(chunk.scale);
    _tmpDummy.updateMatrix();
    debrisInstancedMesh.setMatrixAt(idx, _tmpDummy.matrix);
    debrisInstancedMesh.count = debrisChunks.length;
    debrisInstancedMesh.instanceMatrix.needsUpdate = true;
  };

  const shatterBrickWall = (
    b: TrainingBrickState,
    impactOrigin: THREE.Vector3,
    impactDir: THREE.Vector3,
    impactSpeed: number
  ) => {
    if (b.broken) return;
    b.broken = true;
    b.hp = 0;
    b.wobble = 0;
    b.hitFlash = 0;
    b.mesh.visible = false;

    const min = b.worldBox.min;
    const max = b.worldBox.max;
    const sizeX = Math.max(0.5, max.x - min.x);
    const sizeY = Math.max(0.5, max.y - min.y);
    const sizeZ = Math.max(0.5, max.z - min.z);

    // Subdivide wall into staggered chunky 3D bricks (3 x 5 x 2 = 30 chunks for crisp impact + high FPS)
    const cols = 3;
    const rows = 5;
    const layers = 2;
    const brickW = (sizeX / cols) * 0.92;
    const brickH = (sizeY / rows) * 0.92;
    const brickD = (sizeZ / layers) * 0.90;

    const dirLen = Math.hypot(impactDir.x, impactDir.z);
    const dirX = dirLen > 0.01 ? impactDir.x / dirLen : 0;
    const dirZ = dirLen > 0.01 ? impactDir.z / dirLen : -1;
    const wp = new THREE.Vector3();

    for (let r = 0; r < rows; r++) {
      const stagger = (r % 2) * (sizeX / cols) * 0.25;
      const py = min.y + (r + 0.5) * (sizeY / rows);
      const heightRatio = (r + 0.5) / rows;
      for (let c = 0; c < cols; c++) {
        const rawPx = min.x + (c + 0.5) * (sizeX / cols) + stagger - (sizeX / cols) * 0.125;
        const px = THREE.MathUtils.clamp(rawPx, min.x + brickW * 0.5, max.x - brickW * 0.5);
        for (let l = 0; l < layers; l++) {
          const pz = min.z + (l + 0.5) * (sizeZ / layers);
          wp.set(px, py, pz);

          // Radial scatter outward from impact point + forward blast along Minotaur's vector
          const rx = px - impactOrigin.x;
          const rz = pz - impactOrigin.z;
          const dist = Math.max(0.6, Math.hypot(rx, rz));
          const proximity = THREE.MathUtils.clamp(1.35 - dist * 0.12, 0.45, 1.4);
          const forwardForce = impactSpeed * proximity * (0.78 + Math.random() * 0.52);
          const radialForce = (2.8 + Math.random() * 4.2) * proximity;
          const upPop = (2.6 + heightRatio * 5.2 + Math.random() * 3.4) * Math.min(1.35, impactSpeed / 12);

          spawnDebrisPiece(
            wp,
            brickW * (0.86 + Math.random() * 0.16),
            brickH * (0.86 + Math.random() * 0.16),
            brickD * (0.86 + Math.random() * 0.16),
            dirX * forwardForce + (rx / dist) * radialForce + (Math.random() - 0.5) * 3.2,
            upPop,
            dirZ * forwardForce + (rz / dist) * radialForce + (Math.random() - 0.5) * 3.2
          );
        }
      }
    }
  };

  const applyBagImpulse = (forwardDir: THREE.Vector3, kick: number, spinSign: number) => {
    if (!punchingBagPivot) return;
    // Right-handed pendulum hanging along -Y:
    // +angleX swings -Y toward -Z => subtract forwardDir.z to push bag along +forwardDir.z
    // +angleZ swings -Y toward +X => add forwardDir.x to push bag along +forwardDir.x
    bagVelX -= forwardDir.z * kick;
    bagVelZ += forwardDir.x * kick;
    bagVelY += spinSign * kick * 0.72;
    bagRecoil = Math.min(1.0, bagRecoil + 0.65);
    bagFlash = 1.0;
  };

  const pressBrickFixButton = (): boolean => {
    brickFixPressTimer = 0.42;
    brickFixFlash = 1.0;

    // Delete all shattered brick chunks and restore every intact brick wall (does NOT respawn enemy)
    clearDebris();
    for (const b of bricks) {
      b.hp = b.maxHp;
      b.broken = false;
      b.wobble = 0;
      b.hitFlash = 0;
      b.repairFlash = 1.0;
      b.material.emissive.setHex(0x38bdf8);
      b.material.emissiveIntensity = 0.85;
      b.mesh.visible = true;
      b.mesh.position.copy(b.restPos);
      b.mesh.quaternion.copy(b.restQuat);
    }
    return true;
  };

  const pressRedoButton = (): boolean => {
    return respawnGuardianSpire();
  };

  const isNearBrickFix = (pos: THREE.Vector3): boolean => {
    if (!brickFixObj) return false;
    const dist = Math.hypot(brickFixCenter.x - pos.x, brickFixCenter.z - pos.z);
    return dist <= 6.2;
  };

  const isNearRedoButton = (pos: THREE.Vector3): boolean => {
    if (!redoButtonObj) return false;
    const dist = Math.hypot(redoButtonCenter.x - pos.x, redoButtonCenter.z - pos.z);
    return dist <= 6.5;
  };

  const getBagLiveCenter = (out: THREE.Vector3) => {
    out.set(
      punchingBagRestCenter.x + Math.sin(bagAngleZ) * bagPivotHeight,
      punchingBagRestCenter.y,
      punchingBagRestCenter.z - Math.sin(bagAngleX) * bagPivotHeight
    );
    return out;
  };

  const applyStrike = (
    origin: THREE.Vector3,
    forwardDir: THREE.Vector3,
    range: number,
    power: number,
    isCharge: boolean
  ): TrainingStrikeResult => {
    let hitBag = false;
    let hitBrickName: string | null = null;
    let hitEnemy = false;
    let enemyDefeatedNow = false;
    let brokenNow = false;
    let repairedBricks = false;
    let respawnedEnemy = false;

    const checkBtn = (center: THREE.Vector3): boolean => {
      const dx = center.x - origin.x;
      const dz = center.z - origin.z;
      const dist = Math.hypot(dx, dz);
      const dot = dist > 0.01 ? (dx * forwardDir.x + dz * forwardDir.z) / dist : 1;
      return dist <= range + 2.4 && (dot > 0.15 || dist < 3.6);
    };

    // 0a. Check dedicated "redo button" -> respawns Guardian Spire at enemy spawn
    if (redoButtonObj && checkBtn(redoButtonCenter)) {
      respawnedEnemy = pressRedoButton();
    }

    // 0b. Check interactive "brick fix" button -> repairs brick walls
    if (!respawnedEnemy && brickFixObj && checkBtn(brickFixCenter)) {
      pressBrickFixButton();
      repairedBricks = true;
    }

    // 1. Check Guardian Spire boss enemy at live arena position
    // Use per-strike hit cooldown so a single Charge bull-rush (which sweeps every 0.08s for bricks)
    // hits Guardian Spire ONCE for balanced boss damage (55 HP) instead of multi-hitting to an instant kill.
    if (
      !repairedBricks &&
      !respawnedEnemy &&
      enemyGroup &&
      enemyAlive &&
      enemyHp > 0 &&
      enemyHitCooldown <= 0
    ) {
      const dx = enemyLivePos.x - origin.x;
      const dz = enemyLivePos.z - origin.z;
      const dist = Math.hypot(dx, dz);
      const dot = dist > 0.01 ? (dx * forwardDir.x + dz * forwardDir.z) / dist : 1;
      if (dist <= range + 3.6 && (dot > 0.08 || dist < 4.5)) {
        hitEnemy = true;
        enemyWobble = 1.0;
        enemyHitFlash = 1.0;
        enemyHitCooldown = isCharge ? 0.60 : 0.22;
        const bossDamage = isCharge ? 55 : Math.min(35, power);
        enemyHp = Math.max(0, enemyHp - bossDamage);
        if (enemyHp <= 0) {
          enemyDefeatedNow = true;
          crumbleGuardianSpire(origin);
        } else {
          drawFightingScoreboard();
        }
      }
    }

    // 2. Check punching bag hit (against live swung bag position for combo responsiveness!)
    if (punchingBagPivot) {
      getBagLiveCenter(_bagCurrentCenter);
      const dx = _bagCurrentCenter.x - origin.x;
      const dz = _bagCurrentCenter.z - origin.z;
      const dist = Math.hypot(dx, dz);
      const dot = dist > 0.01 ? (dx * forwardDir.x + dz * forwardDir.z) / dist : 1;
      if (dist <= range + 2.6 && (dot > 0.1 || dist < 3.4)) {
        hitBag = true;
        const kick = isCharge ? 9.2 : 6.4;
        const crossSpin = forwardDir.x * dz - forwardDir.z * dx;
        const spinSign = crossSpin >= 0 ? 1 : -1;
        applyBagImpulse(forwardDir, kick, spinSign);
      }
    }

    // 3. Check intact brick walls
    if (!repairedBricks) {
      for (const b of bricks) {
        if (b.broken) continue;
        // Distance to brick wall's XZ AABB for accurate collision regardless of angle
        const clampedX = THREE.MathUtils.clamp(origin.x, b.worldBox.min.x, b.worldBox.max.x);
        const clampedZ = THREE.MathUtils.clamp(origin.z, b.worldBox.min.z, b.worldBox.max.z);
        const dx = clampedX - origin.x;
        const dz = clampedZ - origin.z;
        const dist = Math.hypot(dx, dz);
        const toCenterX = b.restWorldCenter.x - origin.x;
        const toCenterZ = b.restWorldCenter.z - origin.z;
        const toCenterLen = Math.max(0.01, Math.hypot(toCenterX, toCenterZ));
        const dot = (toCenterX * forwardDir.x + toCenterZ * forwardDir.z) / toCenterLen;

        if (dist <= range + 1.1 && (dot > 0.05 || dist < 2.4)) {
          hitBrickName = b.name;
          b.wobble = 1.0;
          b.hitFlash = 1.0;
          b.hp = Math.max(0, b.hp - power);

          if (b.hp <= 0) {
            shatterBrickWall(b, origin, forwardDir, isCharge ? 19.5 : 13.5);
            brokenNow = true;
          } else {
            // Knock 4 loose brick chips off the struck face on non-lethal punch
            const chipBase = new THREE.Vector3(clampedX, origin.y + 2.3, clampedZ);
            for (let k = 0; k < 4; k++) {
              spawnDebrisPiece(
                new THREE.Vector3(
                  chipBase.x + (Math.random() - 0.5) * 1.4,
                  chipBase.y + (Math.random() - 0.5) * 1.4,
                  chipBase.z + (Math.random() - 0.5) * 0.6
                ),
                0.55 + Math.random() * 0.3,
                0.38 + Math.random() * 0.2,
                0.45 + Math.random() * 0.25,
                -forwardDir.x * (3.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 5.0,
                3.5 + Math.random() * 4.5,
                -forwardDir.z * (3.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 5.0
              );
            }
          }
        }
      }
    }

    const brokenCount = bricks.filter((b) => b.broken).length;
    return {
      hitBag,
      hitBrickName,
      hitEnemy,
      enemyDefeatedNow,
      enemyHp,
      enemyMaxHp,
      brokenNow,
      repairedBricks,
      respawnedEnemy,
      brokenCount,
      totalBricks: bricks.length,
    };
  };

  const checkMinotaurCollisions = (
    pos: THREE.Vector3,
    moveDir: THREE.Vector3,
    speed: number,
    isCharging: boolean
  ): TrainingCollisionResult => {
    let shatteredBrickName: string | null = null;
    let hitBag = false;

    const minotaurRadius = 1.45;

    // 1. Intact brick walls: only shatter on active bull-rush charge; normal walking is blocked solidly with zero damage
    for (const b of bricks) {
      if (b.broken) continue;
      const nearX = THREE.MathUtils.clamp(pos.x, b.worldBox.min.x, b.worldBox.max.x);
      const nearZ = THREE.MathUtils.clamp(pos.z, b.worldBox.min.z, b.worldBox.max.z);
      const dx = pos.x - nearX;
      const dz = pos.z - nearZ;
      const dist = Math.hypot(dx, dz);

      if (dist <= minotaurRadius) {
        if (isCharging) {
          const impactSpeed = Math.max(18.5, speed * 0.85);
          shatterBrickWall(b, pos, moveDir, impactSpeed);
          shatteredBrickName = b.name;
        } else if (dist > 0.0001) {
          // Push Minotaur cleanly outside the solid intact brick wall
          const push = minotaurRadius / dist;
          pos.x = nearX + dx * push;
          pos.z = nearZ + dz * push;
        } else {
          // If Minotaur ended up strictly inside a wall AABB (e.g. right after repair), push out via shortest axis
          const penLeft = pos.x - b.worldBox.min.x;
          const penRight = b.worldBox.max.x - pos.x;
          const penBack = pos.z - b.worldBox.min.z;
          const penFront = b.worldBox.max.z - pos.z;
          const minPen = Math.min(penLeft, penRight, penBack, penFront);
          if (minPen === penLeft) pos.x = b.worldBox.min.x - minotaurRadius;
          else if (minPen === penRight) pos.x = b.worldBox.max.x + minotaurRadius;
          else if (minPen === penBack) pos.z = b.worldBox.min.z - minotaurRadius;
          else pos.z = b.worldBox.max.z + minotaurRadius;
        }
      }
    }

    // 1b. Solid cylindrical collision against live Guardian Spire boss inside the arena
    if (enemyGroup && enemyAlive && enemyGroup.visible) {
      const dx = pos.x - enemyLivePos.x;
      const dz = pos.z - enemyLivePos.z;
      const minDist = minotaurRadius + 2.35;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        pos.x = enemyLivePos.x + (dx / d) * minDist;
        pos.z = enemyLivePos.z + (dz / d) * minDist;
      }
    }

    // 2. Body collision with punching bag pushes it physically
    if (punchingBagPivot && bagBodyHitCooldown <= 0 && (speed > 0.8 || isCharging)) {
      getBagLiveCenter(_bagCurrentCenter);
      const dx = _bagCurrentCenter.x - pos.x;
      const dz = _bagCurrentCenter.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 2.35) {
        _tmpPushDir.set(dx, 0, dz);
        if (_tmpPushDir.lengthSq() > 0.001) _tmpPushDir.normalize();
        else _tmpPushDir.copy(moveDir);
        const kick = isCharging ? 8.8 : Math.min(6.2, 2.8 + speed * 0.25);
        applyBagImpulse(_tmpPushDir, kick, Math.random() > 0.5 ? 1 : -1);
        bagBodyHitCooldown = 0.24;
        hitBag = true;
      }
    }

    // 3. Kick loose brick debris chunks on the floor as Minotaur walks or charges through them
    if (debrisChunks.length > 0 && (speed > 0.5 || isCharging)) {
      const localX = pos.x - roomOriginWorld.x;
      const localZ = pos.z - roomOriginWorld.z;
      const kickRadius = isCharging ? 2.6 : 1.85;
      const kickPower = isCharging ? 13.5 : Math.max(4.5, speed * 0.6);

      for (let i = 0; i < debrisChunks.length; i++) {
        const c = debrisChunks[i];
        const dx = c.pos.x - localX;
        const dz = c.pos.z - localZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < kickRadius * kickRadius && c.pos.y < floorY - roomOriginWorld.y + 3.2) {
          const d = Math.max(0.25, Math.sqrt(dSq));
          c.vel.x += (dx / d) * kickPower * 0.55 + moveDir.x * kickPower * 0.55;
          c.vel.y = Math.max(c.vel.y, isCharging ? 4.8 : 2.1);
          c.vel.z += (dz / d) * kickPower * 0.55 + moveDir.z * kickPower * 0.55;
          c.angVel.set(
            (Math.random() - 0.5) * 8.0,
            (Math.random() - 0.5) * 8.0,
            (Math.random() - 0.5) * 8.0
          );
          c.settled = false;
        }
      }
    }

    return {
      shatteredBrickName,
      hitBag,
      brokenCount: bricks.filter((b) => b.broken).length,
      totalBricks: bricks.length,
    };
  };

  const _knockDir = new THREE.Vector3();

  const applyDamageToMinotaur = (
    dmg: number,
    srcX: number,
    srcZ: number,
    playerPos: THREE.Vector3,
    callbacks?: TrainingUpdateCallbacks
  ) => {
    if (minotaurDamageCooldown > 0 || !playerInArenaNow) return;
    minotaurDamageCooldown = 0.55;
    minotaurHp = Math.max(0, minotaurHp - dmg);
    minotaurHitFlash = 1.0;

    const kx = playerPos.x - srcX;
    const kz = playerPos.z - srcZ;
    const kLen = Math.max(0.01, Math.hypot(kx, kz));
    _knockDir.set(kx / kLen, 0, kz / kLen);
    drawFightingScoreboard();

    if (minotaurHp <= 0) {
      clearEnemyOrbs();
      minotaurHp = minotaurMaxHp;
      if (enemyAlive) {
        enemyHp = enemyMaxHp;
        enemyLivePos.copy(enemyRestPos);
      }
      fightTimerRunning = false;
      fightElapsedSeconds = 0;
      scoreboardTickAccum = 0;
      wasPlayerInArena = false;
      playerInArenaNow = false;
      drawFightingScoreboard();
      callbacks?.onMinotaurDefeated?.();
    } else {
      callbacks?.onMinotaurDamaged?.(dmg, minotaurHp, minotaurMaxHp, _knockDir);
    }
  };

  const update = (delta: number, elapsedTime: number, callbacks?: TrainingUpdateCallbacks) => {
    const dt = Math.min(delta, 0.05);
    if (bagBodyHitCooldown > 0) {
      bagBodyHitCooldown = Math.max(0, bagBodyHitCooldown - dt);
    }
    if (minotaurDamageCooldown > 0) {
      minotaurDamageCooldown = Math.max(0, minotaurDamageCooldown - dt);
    }
    if (enemyHitCooldown > 0) {
      enemyHitCooldown = Math.max(0, enemyHitCooldown - dt);
    }
    if (minotaurHitFlash > 0) {
      minotaurHitFlash = Math.max(0, minotaurHitFlash - dt * 2.6);
    }

    // Animate Redo Button glow (pulses bright emerald-gold when Guardian Spire is crumbled!)
    if (redoButtonObj) {
      if (redoButtonFlash > 0) {
        redoButtonFlash = Math.max(0, redoButtonFlash - dt * 2.2);
      }
      const rPulse = 0.5 + 0.5 * Math.sin(elapsedTime * (enemyCrumbled ? 6.0 : 2.6));
      redoButtonMat.emissive.setHex(enemyCrumbled ? 0xfbbf24 : 0x22c55e);
      redoButtonMat.emissiveIntensity = (enemyCrumbled ? 1.55 + rPulse * 1.15 : 0.75 + rPulse * 0.35) + redoButtonFlash * 2.0;
    }

    // Track whether Minotaur is inside the circular arena & button proximity
    const mPos = callbacks?.minotaurPos;
    const mActive = Boolean(callbacks?.isMinotaurActive && mPos);
    nearRedoButtonNow = Boolean(mActive && mPos && isNearRedoButton(mPos));
    nearBrickFixNow = Boolean(mActive && mPos && isNearBrickFix(mPos));
    playerInArenaNow = Boolean(mActive && mPos && isInsideArena(mPos.x, mPos.z));

    // Start fight timer & increment attempts the instant Minotaur enters the circular arena while Guardian Spire is alive
    if (playerInArenaNow && !wasPlayerInArena && enemyAlive) {
      fightAttempts += 1;
      fightElapsedSeconds = 0;
      fightTimerRunning = true;
      scoreboardTickAccum = 0;
      drawFightingScoreboard();
    }

    // Tick fight timer while battling inside the arena (throttled to 4Hz canvas updates)
    if (playerInArenaNow && enemyAlive && fightTimerRunning) {
      fightElapsedSeconds += dt;
      scoreboardTickAccum += dt;
      if (scoreboardTickAccum >= 0.25) {
        scoreboardTickAccum = 0;
        drawFightingScoreboard();
      }
    }

    // Arena exit leash: leaving the arena restores full HP to BOTH Minotaur & alive Guardian Spire,
    // and cancels/resets the current fight timer if Guardian Spire was not defeated
    if (!playerInArenaNow) {
      const healedPlayer = minotaurHp < minotaurMaxHp;
      const healedEnemy = enemyAlive && enemyHp < enemyMaxHp;
      const stoppedTimer = fightTimerRunning;
      if (healedPlayer) minotaurHp = minotaurMaxHp;
      if (healedEnemy) enemyHp = enemyMaxHp;
      if (stoppedTimer) {
        fightTimerRunning = false;
        fightElapsedSeconds = 0;
        scoreboardTickAccum = 0;
      }
      if (enemyOrbs.length > 0 || enemyChargeKind !== 'none' || shockwaveRingMesh.visible) {
        clearEnemyOrbs();
      }
      if (healedPlayer || healedEnemy || stoppedTimer) {
        drawFightingScoreboard();
      }
      if (wasPlayerInArena && (healedPlayer || healedEnemy)) {
        callbacks?.onArenaExitReset?.(healedPlayer, healedEnemy);
      }
    }
    wasPlayerInArena = playerInArenaNow;

    // Guardian Spire Boss AI, Movement (strictly inside arena), & Telegraphed Attacks
    if (enemyGroup && enemyAlive) {
      if (enemyWobble > 0) enemyWobble = Math.max(0, enemyWobble - dt * 3.8);
      if (enemyHitFlash > 0) enemyHitFlash = Math.max(0, enemyHitFlash - dt * 3.5);

      if (playerInArenaNow && mPos) {
        // Face Minotaur smoothly
        const toPlayerX = mPos.x - enemyLivePos.x;
        const toPlayerZ = mPos.z - enemyLivePos.z;
        const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);
        const desiredYaw = Math.atan2(toPlayerX, toPlayerZ);
        let dYaw = desiredYaw - enemyCurrentYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        enemyCurrentYaw += dYaw * Math.min(1, dt * 5.2);

        // Stalk slowly toward Minotaur while strictly respecting arena boundary
        if (enemyChargeKind === 'none' && distToPlayer > 7.5 && distToPlayer > 0.01) {
          const moveStep = 4.2 * dt;
          enemyLivePos.x += (toPlayerX / distToPlayer) * moveStep;
          enemyLivePos.z += (toPlayerZ / distToPlayer) * moveStep;
          clampEnemyToArena(enemyLivePos);
        }

        // Attack state machine
        if (enemyChargeKind !== 'none') {
          enemyChargeTimer -= dt;
          const progress = 1 - Math.max(0, enemyChargeTimer / Math.max(0.01, enemyChargeDuration));

          if (enemyChargeKind === 'shockwave') {
            _tmpRingLocal.set(enemyLivePos.x, floorY + 0.14, enemyLivePos.z);
            roomRoot.worldToLocal(_tmpRingLocal);
            shockwaveRingMesh.position.copy(_tmpRingLocal);
            shockwaveRingMesh.visible = true;
            const telegraphR = 2.4 + progress * 7.8;
            shockwaveRingMesh.scale.set(telegraphR, telegraphR, 1);
            shockwaveRingMat.color.setHex(0xf97316);
            shockwaveRingMat.opacity = 0.35 + progress * 0.55;
          }

          if (enemyChargeTimer <= 0) {
            if (enemyChargeKind === 'orb') {
              // Fire glowing plasma orb toward Minotaur
              const orbMesh = new THREE.Mesh(enemyOrbGeo, enemyOrbMat);
              const startWorld = new THREE.Vector3(enemyLivePos.x, floorY + 4.0, enemyLivePos.z);
              const startLocal = startWorld.clone();
              roomRoot.worldToLocal(startLocal);
              orbMesh.position.copy(startLocal);
              roomRoot.add(orbMesh);

              const dirX = mPos.x - startWorld.x;
              const dirZ = mPos.z - startWorld.z;
              const dLen = Math.max(0.01, Math.hypot(dirX, dirZ));
              enemyOrbs.push({
                mesh: orbMesh,
                pos: startWorld,
                vel: new THREE.Vector3((dirX / dLen) * 24.0, -0.65, (dirZ / dLen) * 24.0),
                age: 0,
                maxAge: 2.8,
              });
              callbacks?.onEnemyAttack?.('orb');
            } else if (enemyChargeKind === 'shockwave') {
              // Detonate radial shockwave pulse
              shockwaveBlastTimer = 0.32;
              shockwaveRingMat.color.setHex(0xef4444);
              shockwaveRingMat.opacity = 0.92;
              callbacks?.onEnemyAttack?.('shockwave');
              if (distToPlayer <= 10.4) {
                applyDamageToMinotaur(20, enemyLivePos.x, enemyLivePos.z, mPos, callbacks);
              }
            }
            enemyChargeKind = 'none';
            enemyAttackCooldown = 2.15;
          }
        } else {
          enemyAttackCooldown -= dt;
          if (enemyAttackCooldown <= 0) {
            if (distToPlayer <= 9.6) {
              enemyChargeKind = 'shockwave';
              enemyChargeDuration = 0.78;
              enemyChargeTimer = enemyChargeDuration;
            } else {
              enemyChargeKind = 'orb';
              enemyChargeDuration = 0.58;
              enemyChargeTimer = enemyChargeDuration;
            }
          }
        }
      } else {
        // Player outside arena: glide calmly back to `enemy spawn`
        const rx = enemyRestPos.x - enemyLivePos.x;
        const rz = enemyRestPos.z - enemyLivePos.z;
        const rDist = Math.hypot(rx, rz);
        if (rDist > 0.1) {
          const step = Math.min(rDist, 6.5 * dt);
          enemyLivePos.x += (rx / rDist) * step;
          enemyLivePos.z += (rz / rDist) * step;
        }
        let dYaw = enemyBaseYaw - enemyCurrentYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        enemyCurrentYaw += dYaw * Math.min(1, dt * 4.0);
        enemyAttackCooldown = 1.2;
      }

      // Sync Guardian Spire transform & emissive core visuals (zero per-frame allocations)
      _tmpEnemyLocal.copy(enemyLivePos);
      roomRoot.worldToLocal(_tmpEnemyLocal);
      const hoverBob = enemyChargeKind !== 'none' ? 0.35 : Math.sin(elapsedTime * 2.2) * 0.08;
      enemyGroup.position.set(_tmpEnemyLocal.x, _tmpEnemyLocal.y + Math.max(0, hoverBob), _tmpEnemyLocal.z);

      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * (enemyChargeKind !== 'none' ? 12.0 : 3.2));
      const emissiveHex =
        enemyHitFlash > 0.15 ? 0xf97316 : enemyChargeKind !== 'none' ? 0xef4444 : 0x22c55e;
      for (let i = 0; i < enemyGlowMats.length; i++) {
        const gm = enemyGlowMats[i];
        gm.emissive.setHex(emissiveHex);
        gm.emissiveIntensity =
          (enemyChargeKind !== 'none' ? 2.4 : 1.45) + pulse * 0.85 + enemyHitFlash * 2.4;
      }
      if (enemyCoreLight) {
        enemyCoreLight.color.setHex(emissiveHex);
        enemyCoreLight.intensity =
          (enemyChargeKind !== 'none' ? 28 : 15) + pulse * 8 + enemyHitFlash * 18;
      }
      const jitter = Math.sin(elapsedTime * 44) * enemyWobble * 0.18;
      enemyGroup.rotation.set(0, enemyCurrentYaw + jitter * 0.4, jitter * 0.25);
    }

    // Fade shockwave blast ring
    if (shockwaveBlastTimer > 0) {
      shockwaveBlastTimer = Math.max(0, shockwaveBlastTimer - dt);
      const t = 1 - shockwaveBlastTimer / 0.32;
      const blastR = 10.2 + t * 2.4;
      shockwaveRingMesh.scale.set(blastR, blastR, 1);
      shockwaveRingMat.opacity = (1 - t) * 0.88;
      if (shockwaveBlastTimer <= 0) {
        shockwaveRingMesh.visible = false;
      }
    }

    // Step Guardian Spire plasma orbs (strictly contained inside circular arena)
    for (let i = enemyOrbs.length - 1; i >= 0; i--) {
      const o = enemyOrbs[i];
      o.age += dt;
      o.pos.addScaledVector(o.vel, dt);
      if (o.pos.y < floorY + 2.2) o.pos.y = floorY + 2.2;

      const outOfArena = !isInsideArena(o.pos.x, o.pos.z);
      let hitPlayer = false;
      if (playerInArenaNow && mPos && !outOfArena) {
        const dx = mPos.x - o.pos.x;
        const dz = mPos.z - o.pos.z;
        if (dx * dx + dz * dz <= 2.35 * 2.35) {
          hitPlayer = true;
          applyDamageToMinotaur(15, o.pos.x, o.pos.z, mPos, callbacks);
        }
      }

      if (hitPlayer || outOfArena || o.age >= o.maxAge) {
        if (o.mesh.parent) o.mesh.parent.remove(o.mesh);
        enemyOrbs.splice(i, 1);
      } else {
        _tmpOrbLocal.copy(o.pos);
        roomRoot.worldToLocal(_tmpOrbLocal);
        o.mesh.position.copy(_tmpOrbLocal);
      }
    }

    // Simulate Guardian Spire crumbled ruin physics with automatic expiration & smooth shrink-out
    if (enemyDebrisChunks.length > 0) {
      const localFloorY = floorY - roomOriginWorld.y;
      let anyCrumbleMatrixDirty = false;
      let anyCrumbleColorDirty = false;

      for (let i = enemyDebrisChunks.length - 1; i >= 0; i--) {
        const c = enemyDebrisChunks[i];
        c.age += dt;

        // Expire & delete rubble once its duration elapses (O(1) swap-with-last removal)
        if (c.age >= c.maxLife) {
          const lastIdx = enemyDebrisChunks.length - 1;
          if (i !== lastIdx) {
            const swapped = enemyDebrisChunks[lastIdx];
            enemyDebrisChunks[i] = swapped;
            const swRem = swapped.maxLife - swapped.age;
            const swFade = swRem < ENEMY_DEBRIS_FADE_SEC ? Math.max(0.001, swRem / ENEMY_DEBRIS_FADE_SEC) : 1;
            _tmpDummy.position.copy(swapped.pos);
            _tmpDummy.rotation.copy(swapped.rot);
            _tmpDummy.scale.set(swapped.scale.x * swFade, swapped.scale.y * swFade, swapped.scale.z * swFade);
            _tmpDummy.updateMatrix();
            enemyDebrisMesh.setMatrixAt(i, _tmpDummy.matrix);
            enemyDebrisMesh.setColorAt(i, swapped.color);
            anyCrumbleColorDirty = true;
          }
          enemyDebrisChunks.pop();
          enemyDebrisMesh.count = enemyDebrisChunks.length;
          anyCrumbleMatrixDirty = true;
          continue;
        }

        const remaining = c.maxLife - c.age;
        const isFading = remaining < ENEMY_DEBRIS_FADE_SEC;
        if (c.settled && !isFading) continue;

        anyCrumbleMatrixDirty = true;

        if (!c.settled) {
          c.vel.y -= 24.0 * dt;
          c.pos.addScaledVector(c.vel, dt);
          c.rot.x += c.angVel.x * dt;
          c.rot.y += c.angVel.y * dt;
          c.rot.z += c.angVel.z * dt;

          const floorTargetY = localFloorY + c.halfY;
          if (c.pos.y <= floorTargetY) {
            c.pos.y = floorTargetY;
            if (Math.abs(c.vel.y) > 1.4) {
              c.vel.y = -c.vel.y * 0.28;
            } else {
              c.vel.y = 0;
            }
            c.vel.x *= Math.pow(0.06, dt);
            c.vel.z *= Math.pow(0.06, dt);
            c.angVel.multiplyScalar(Math.pow(0.04, dt));

            if (c.vel.lengthSq() < 0.04 && c.angVel.lengthSq() < 0.05) {
              c.vel.set(0, 0, 0);
              c.angVel.set(0, 0, 0);
              c.settled = true;
            }
          }
        }

        const fadeScale = isFading ? Math.max(0.001, remaining / ENEMY_DEBRIS_FADE_SEC) : 1;
        _tmpDummy.position.set(c.pos.x, isFading ? Math.max(localFloorY, c.pos.y - (1 - fadeScale) * c.halfY * 0.7) : c.pos.y, c.pos.z);
        _tmpDummy.rotation.copy(c.rot);
        _tmpDummy.scale.set(c.scale.x * fadeScale, c.scale.y * fadeScale, c.scale.z * fadeScale);
        _tmpDummy.updateMatrix();
        enemyDebrisMesh.setMatrixAt(i, _tmpDummy.matrix);
      }

      if (anyCrumbleMatrixDirty) {
        enemyDebrisMesh.instanceMatrix.needsUpdate = true;
      }
      if (anyCrumbleColorDirty && enemyDebrisMesh.instanceColor) {
        enemyDebrisMesh.instanceColor.needsUpdate = true;
      }
    }

    // Animate interactive "brick fix" push-button cap depression & cyan glow
    if (brickFixObj) {
      if (brickFixPressTimer > 0) {
        brickFixPressTimer = Math.max(0, brickFixPressTimer - delta);
      }
      if (brickFixButtonCap) {
        const pressWave = brickFixPressTimer > 0 ? Math.sin((brickFixPressTimer / 0.42) * Math.PI) : 0;
        brickFixButtonCap.position.y = brickFixCapRestY - pressWave * 0.14;
      }
      if (brickFixFlash > 0) {
        brickFixFlash = Math.max(0, brickFixFlash - delta * 2.4);
        brickFixCapMat.emissiveIntensity = 0.72 + brickFixFlash * 1.9;
        brickFixLabelMat.emissiveIntensity = 0.55 + brickFixFlash * 1.2;
      } else {
        const pulse = Math.sin(elapsedTime * 2.8) * 0.16;
        brickFixCapMat.emissiveIntensity = 0.72 + pulse;
        brickFixLabelMat.emissiveIntensity = 0.55 + pulse * 0.5;
      }
    }

    // Realistic damped 3D pendulum + spin + leather recoil for punching bag
    if (punchingBagPivot) {
      const stiffness = 13.5;
      const damping = 1.65;
      bagVelX += (-stiffness * bagAngleX - damping * bagVelX) * delta;
      bagVelZ += (-stiffness * bagAngleZ - damping * bagVelZ) * delta;
      bagVelY += (-3.5 * bagAngleY - 2.2 * bagVelY) * delta;

      bagAngleX = THREE.MathUtils.clamp(bagAngleX + bagVelX * delta, -1.18, 1.18);
      bagAngleZ = THREE.MathUtils.clamp(bagAngleZ + bagVelZ * delta, -1.18, 1.18);
      bagAngleY = THREE.MathUtils.clamp(bagAngleY + bagVelY * delta, -1.8, 1.8);
      punchingBagPivot.rotation.set(bagAngleX, bagAngleY, bagAngleZ);

      if (bagRecoil > 0 && punchingBagObj) {
        bagRecoil = Math.max(0, bagRecoil - delta * 5.2);
        const bulge = Math.sin(bagRecoil * Math.PI) * 0.14;
        (punchingBagObj as THREE.Object3D).scale.set(
          punchingBagRestScale.x * (1 + bulge),
          punchingBagRestScale.y * (1 - bulge * 0.45),
          punchingBagRestScale.z * (1 + bulge)
        );
      } else if (punchingBagObj) {
        (punchingBagObj as THREE.Object3D).scale.copy(punchingBagRestScale);
      }

      if (bagFlash > 0) {
        bagFlash = Math.max(0, bagFlash - delta * 3.8);
        bagMat.emissive.setHex(0xf97316);
        bagMat.emissiveIntensity = bagFlash * 0.85;
      } else if (bagMat.emissiveIntensity > 0) {
        bagMat.emissiveIntensity = 0;
      }
    }

    // Update intact bricks wobble, hit flash, & cyan repair pulse
    for (const b of bricks) {
      if (b.broken) continue;
      if (b.wobble > 0) {
        b.wobble = Math.max(0, b.wobble - delta * 3.8);
      }
      if (b.repairFlash > 0) {
        b.repairFlash = Math.max(0, b.repairFlash - delta * 2.2);
        b.material.emissive.setHex(0x38bdf8);
        b.material.emissiveIntensity = b.repairFlash * 0.85;
      } else if (b.hitFlash > 0) {
        b.hitFlash = Math.max(0, b.hitFlash - delta * 3.6);
        b.material.emissive.setHex(0xf59e0b);
        b.material.emissiveIntensity = b.hitFlash * 0.85;
      } else if (b.material.emissiveIntensity > 0) {
        b.material.emissiveIntensity = 0;
      }

      const wobbleJitter = Math.sin(elapsedTime * 46) * b.wobble * 0.12;
      b.mesh.position.set(
        b.restPos.x + wobbleJitter,
        b.restPos.y,
        b.restPos.z
      );
      _tmpAxis.set(0, 0, 1);
      _tmpQuat.setFromAxisAngle(_tmpAxis, wobbleJitter * 0.25);
      b.mesh.quaternion.copy(b.restQuat).premultiply(_tmpQuat);
    }

    // Simulate rigid ballistic physics for shattered brick chunks with automatic expiration & cleanup
    if (debrisChunks.length > 0) {
      const localFloorY = floorY - roomOriginWorld.y;
      const localMinX = bounds.minX - 1.2 - roomOriginWorld.x;
      const localMaxX = bounds.maxX + 1.2 - roomOriginWorld.x;
      const localMinZ = bounds.minZ - 1.2 - roomOriginWorld.z;
      const localMaxZ = bounds.maxZ + 1.2 - roomOriginWorld.z;
      let anyMatrixDirty = false;
      let anyColorDirty = false;

      for (let i = debrisChunks.length - 1; i >= 0; i--) {
        const c = debrisChunks[i];
        c.age += dt;

        // Expire & delete brick debris chunk once its lifetime elapses (O(1) swap-with-last removal)
        if (c.age >= c.maxLife) {
          const lastIdx = debrisChunks.length - 1;
          if (i !== lastIdx) {
            const swapped = debrisChunks[lastIdx];
            debrisChunks[i] = swapped;
            const swRem = swapped.maxLife - swapped.age;
            const swFade = swRem < BRICK_DEBRIS_FADE_SEC ? Math.max(0.001, swRem / BRICK_DEBRIS_FADE_SEC) : 1;
            _tmpDummy.position.copy(swapped.pos);
            _tmpDummy.rotation.copy(swapped.rot);
            _tmpDummy.scale.set(swapped.scale.x * swFade, swapped.scale.y * swFade, swapped.scale.z * swFade);
            _tmpDummy.updateMatrix();
            debrisInstancedMesh.setMatrixAt(i, _tmpDummy.matrix);
            debrisInstancedMesh.setColorAt(i, swapped.color);
            anyColorDirty = true;
          }
          debrisChunks.pop();
          debrisInstancedMesh.count = debrisChunks.length;
          anyMatrixDirty = true;
          continue;
        }

        const remaining = c.maxLife - c.age;
        const isFading = remaining < BRICK_DEBRIS_FADE_SEC;
        if (c.settled && !isFading) continue;

        anyMatrixDirty = true;

        if (!c.settled) {
          c.vel.y -= 26.0 * dt;
          c.pos.addScaledVector(c.vel, dt);
          c.rot.x += c.angVel.x * dt;
          c.rot.y += c.angVel.y * dt;
          c.rot.z += c.angVel.z * dt;

          // Floor bounce & friction
          const floorTargetY = localFloorY + c.halfY;
          if (c.pos.y <= floorTargetY) {
            c.pos.y = floorTargetY;
            if (Math.abs(c.vel.y) > 1.35) {
              c.vel.y = -c.vel.y * 0.30;
            } else {
              c.vel.y = 0;
            }
            c.vel.x *= Math.pow(0.08, dt);
            c.vel.z *= Math.pow(0.08, dt);
            c.angVel.multiplyScalar(Math.pow(0.05, dt));

            if (c.vel.lengthSq() < 0.04 && c.angVel.lengthSq() < 0.06) {
              c.vel.set(0, 0, 0);
              c.angVel.set(0, 0, 0);
              c.settled = true;
            }
          }

          // Room wall bounds ricochet
          if (c.pos.x < localMinX) {
            c.pos.x = localMinX;
            c.vel.x = Math.abs(c.vel.x) * 0.45;
          } else if (c.pos.x > localMaxX) {
            c.pos.x = localMaxX;
            c.vel.x = -Math.abs(c.vel.x) * 0.45;
          }
          if (c.pos.z < localMinZ) {
            c.pos.z = localMinZ;
            c.vel.z = Math.abs(c.vel.z) * 0.45;
          } else if (c.pos.z > localMaxZ) {
            c.pos.z = localMaxZ;
            c.vel.z = -Math.abs(c.vel.z) * 0.45;
          }
        }

        const fadeScale = isFading ? Math.max(0.001, remaining / BRICK_DEBRIS_FADE_SEC) : 1;
        _tmpDummy.position.set(c.pos.x, isFading ? Math.max(localFloorY, c.pos.y - (1 - fadeScale) * c.halfY * 0.7) : c.pos.y, c.pos.z);
        _tmpDummy.rotation.copy(c.rot);
        _tmpDummy.scale.set(c.scale.x * fadeScale, c.scale.y * fadeScale, c.scale.z * fadeScale);
        _tmpDummy.updateMatrix();
        debrisInstancedMesh.setMatrixAt(i, _tmpDummy.matrix);
      }

      if (anyMatrixDirty) {
        debrisInstancedMesh.instanceMatrix.needsUpdate = true;
      }
      if (anyColorDirty && debrisInstancedMesh.instanceColor) {
        debrisInstancedMesh.instanceColor.needsUpdate = true;
      }
    }
  };

  const reset = () => {
    bagAngleX = 0;
    bagAngleY = 0;
    bagAngleZ = 0;
    bagVelX = 0;
    bagVelY = 0;
    bagVelZ = 0;
    bagRecoil = 0;
    bagFlash = 0;
    if (punchingBagPivot) punchingBagPivot.rotation.set(0, 0, 0);
    if (punchingBagObj) (punchingBagObj as THREE.Object3D).scale.copy(punchingBagRestScale);

    clearDebris();

    for (const b of bricks) {
      b.hp = b.maxHp;
      b.broken = false;
      b.wobble = 0;
      b.hitFlash = 0;
      b.repairFlash = 0;
      b.material.emissiveIntensity = 0;
      b.mesh.visible = true;
      b.mesh.position.copy(b.restPos);
      b.mesh.quaternion.copy(b.restQuat);
    }
    minotaurHp = minotaurMaxHp;
    minotaurHitFlash = 0;
    minotaurDamageCooldown = 0;
    wasPlayerInArena = false;
    playerInArenaNow = false;
    fightElapsedSeconds = 0;
    fightTimerRunning = false;
    fightAttempts = 0;
    victoryRecordedForCurrentSpawn = false;
    scoreboardTickAccum = 0;
    clearEnemyOrbs();
    if (enemyGroup) {
      respawnGuardianSpire();
    } else {
      drawFightingScoreboard();
    }
  };

  const getCombatState = (): TrainingCombatState => ({
    minotaurHp,
    minotaurMaxHp,
    enemyHp,
    enemyMaxHp,
    enemyAlive,
    enemyCrumbled,
    playerInArena: playerInArenaNow,
    nearRedoButton: nearRedoButtonNow,
    nearBrickFix: nearBrickFixNow,
    enemyAttacking: enemyChargeKind !== 'none',
    minotaurHitFlash,
    fightElapsedSeconds,
    fightAttempts,
    victoryRecorded: victoryRecordedForCurrentSpawn,
    victoryHpRemaining: lastVictoryHpRemaining,
    victoryTimeSeconds: lastVictoryTimeSeconds,
    victoryAttempts: lastVictoryAttempts,
  });

  const dispose = () => {
    clearDebris();
    clearEnemyOrbs();
    clearEnemyDebris();
    if (debrisInstancedMesh.parent) {
      debrisInstancedMesh.parent.remove(debrisInstancedMesh);
    }
    if (enemyDebrisMesh.parent) {
      enemyDebrisMesh.parent.remove(enemyDebrisMesh);
    }
    if (shockwaveRingMesh.parent) {
      shockwaveRingMesh.parent.remove(shockwaveRingMesh);
    }
    if (enemyGroup && enemyGroup.parent) {
      enemyGroup.parent.remove(enemyGroup);
    }
    enemyOwnedMats.forEach((m) => m.dispose());
    enemyOwnedMats.length = 0;
    ownedMaterials.forEach((m) => m.dispose());
    ownedTextures.forEach((t) => t.dispose());
    ownedGeometries.forEach((g) => g.dispose());
  };

  return {
    root: roomRoot,
    spawnPos,
    enemySpawnPos,
    floorY,
    bounds,
    cameraBounds,
    arenaLightConfig,
    clampPosition,
    mountGuardianSpireEnemy,
    hasGuardianSpireEnemy: () => Boolean(enemyGroup),
    applyStrike,
    checkMinotaurCollisions,
    pressBrickFixButton,
    pressRedoButton,
    isNearBrickFix,
    isNearRedoButton,
    getBrickFixMeshes: () => brickFixMeshes,
    getRedoButtonMeshes: () => redoButtonMeshes,
    getCombatState,
    update,
    reset,
    getBrokenCount: () => bricks.filter((b) => b.broken).length,
    getTotalBricks: () => bricks.length,
    dispose,
  };
}

export function prepareTrashCollectionRoom(
  roomRoot: THREE.Object3D,
  roomSpawnerWorldPos: THREE.Vector3,
  parentRoot: THREE.Object3D
): TrashCollectionController {
  roomRoot.name = 'trash_collection_spawned_model';
  roomRoot.userData.isSpawnedExternalModel = true;
  roomRoot.userData.roomId = 'trash-collection';

  alignRoomByAnchor(roomRoot, roomSpawnerWorldPos, parentRoot);

  const MAX_TRASH_CUBES = 5;
  const TRASH_GRAVITY = 18.5;
  const SPIT_LAUNCH_SPEED = 30.5;
  const SPIT_UPWARD_BOOST = 3.4;
  const EAT_REACH_RANGE = 8.2;

  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];

  const chamberTex = createProceduralConcreteTexture('#1f242c', '#facc15', 'rgba(250, 204, 21, 0.14)');
  ownedTextures.push(chamberTex);
  const chamberMat = new THREE.MeshStandardMaterial({
    name: 'TrashChamberShellMat',
    map: chamberTex,
    roughness: 0.72,
    metalness: 0.28,
    side: THREE.DoubleSide,
    envMapIntensity: 1.25,
  });
  ownedMaterials.push(chamberMat);

  const hopperMat = new THREE.MeshStandardMaterial({
    name: 'TrashHopperSteelMat',
    color: new THREE.Color('#334155'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 0.12,
    roughness: 0.42,
    metalness: 0.68,
    side: THREE.DoubleSide,
    envMapIntensity: 1.4,
  });
  ownedMaterials.push(hopperMat);

  const chuteRampMat = new THREE.MeshStandardMaterial({
    name: 'TrashChuteRampMat',
    color: new THREE.Color('#27272a'),
    roughness: 0.48,
    metalness: 0.62,
    side: THREE.DoubleSide,
    envMapIntensity: 1.35,
  });
  ownedMaterials.push(chuteRampMat);

  const scrapHoleMat = new THREE.MeshBasicMaterial({
    name: 'ScrapHoleDisposalMat',
    color: new THREE.Color('#000000'),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  ownedMaterials.push(scrapHoleMat);

  const scrapTex = createScrapCubeTexture();
  ownedTextures.push(scrapTex);
  const scrapCubeMat = new THREE.MeshStandardMaterial({
    name: 'CompactedTrashBaleMat',
    map: scrapTex,
    roughness: 0.58,
    metalness: 0.46,
    side: THREE.FrontSide,
    envMapIntensity: 1.25,
  });
  ownedMaterials.push(scrapCubeMat);

  let floorY = 0.134;
  let ceilingY = 9.2;
  const wallBox = { minX: -2.06, maxX: 22.05, minZ: -52.51, maxZ: -12.7 };
  const bounds = { minX: -0.4, maxX: 20.4, minZ: -50.2, maxZ: -14.6 };
  const spawnPos = new THREE.Vector3(9.89, floorY, -20.76);
  const trashSpawnerPos = new THREE.Vector3(18.73, 8.2, -28.19);
  const scrapHoleCenter = new THREE.Vector3(7.91, 2.03, -52.31);
  let scrapHoleWallBox = new THREE.Box3(
    new THREE.Vector3(3.8, 0.0, -53.8),
    new THREE.Vector3(12.0, 6.4, -50.9)
  );

  const scoreboardBodyMat = new THREE.MeshStandardMaterial({
    name: 'TrashScoreboardBodyMat',
    color: new THREE.Color('#1e293b'),
    roughness: 0.44,
    metalness: 0.62,
    envMapIntensity: 1.25,
  });
  ownedMaterials.push(scoreboardBodyMat);

  const trashSbCanvas = document.createElement('canvas');
  trashSbCanvas.width = 512;
  trashSbCanvas.height = 424;
  const trashSbCtx = trashSbCanvas.getContext('2d')!;
  const trashSbTex = new THREE.CanvasTexture(trashSbCanvas);
  trashSbTex.colorSpace = THREE.SRGBColorSpace;
  trashSbTex.anisotropy = 4;
  ownedTextures.push(trashSbTex);

  const trashSbScreenMat = new THREE.MeshBasicMaterial({
    name: 'TrashScoreboardScreenMat',
    map: trashSbTex,
    color: new THREE.Color('#ffffff'),
  });
  ownedMaterials.push(trashSbScreenMat);

  // Soft radial contact shadow texture for grounded trash models (zero dynamic shadow-map overhead)
  const contactShadowCanvas = document.createElement('canvas');
  contactShadowCanvas.width = 64;
  contactShadowCanvas.height = 64;
  const csCtx = contactShadowCanvas.getContext('2d')!;
  const csGrad = csCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  csGrad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  csGrad.addColorStop(0.58, 'rgba(2, 6, 23, 0.34)');
  csGrad.addColorStop(1, 'rgba(2, 6, 23, 0.0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 64, 64);
  const contactShadowTex = new THREE.CanvasTexture(contactShadowCanvas);
  ownedTextures.push(contactShadowTex);

  const contactShadowGeo = new THREE.CircleGeometry(1.22, 16);
  contactShadowGeo.rotateX(-Math.PI / 2);
  ownedGeometries.push(contactShadowGeo);

  const contactShadowMat = new THREE.MeshBasicMaterial({
    name: 'TrashContactShadowMat',
    map: contactShadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  ownedMaterials.push(contactShadowMat);

  let trashScoreboardObj: THREE.Object3D | null = null;
  let trashScoreboardScreen: THREE.Mesh | null = null;
  let trashChuteObj: THREE.Object3D | null = null;
  let trashChuteHoleMesh: THREE.Mesh | null = null;
  let lastTrashSbSig = '';

  const trashChuteMeshes: THREE.Object3D[] = [];
  const trashCubes: DynamicTrashCube[] = [];
  let sharedTrashGeo: THREE.BufferGeometry | null = null;
  const originalTrashScale = new THREE.Vector3(1, 1, 1);
  const initialTrashLocalPos = new THREE.Vector3(18.65, 1.73, -28.15);
  let recycledCount = 0;
  const storedScrapVariants: number[] = [];
  let nextVariantCursor = 0;
  let scrapHoleFlash = 0;
  let chuteDispenseFlash = 0;
  const CHUTE_AUTO_SPAWN_INTERVAL = 1.8;
  let autoSpawnTimer = 0.9;

  roomRoot.updateMatrixWorld(true);
  const roomOriginWorld = new THREE.Vector3();
  roomRoot.getWorldPosition(roomOriginWorld);

  const staticRoomMeshes: THREE.Object3D[] = [];

  roomRoot.traverse((obj) => {
    const lower = (obj.name || '').toLowerCase();
    const compact = lower.replace(/[^a-z0-9]/g, '');

    if (lower === 'drone-spawn' || lower === 'drone_spawn') {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      spawnPos.set(wp.x, floorY, wp.z);
      obj.visible = false;
      return;
    }

    if (lower === 'room spawn' || lower === 'room_spawn' || lower === 'room-spawn') {
      obj.visible = false;
      return;
    }

    if (lower === 'trash spawner' || lower === 'trash_spawner' || lower === 'trash-spawner') {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      trashSpawnerPos.copy(wp);
      trashSpawnerPos.y -= 0.45;
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      return;
    }

    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;

    obj.castShadow = false;
    obj.receiveShadow = true;

    if (lower.includes('plane')) {
      obj.material = chamberMat;
      const box = new THREE.Box3().setFromObject(obj);
      if (!box.isEmpty()) {
        floorY = box.min.y;
        ceilingY = box.max.y;
        spawnPos.y = floorY;
        wallBox.minX = box.min.x;
        wallBox.maxX = box.max.x;
        wallBox.minZ = box.min.z;
        wallBox.maxZ = box.max.z;
        bounds.minX = box.min.x + 1.6;
        bounds.maxX = box.max.x - 1.6;
        bounds.minZ = box.min.z + 2.0;
        bounds.maxZ = box.max.z - 1.8;
      }
      staticRoomMeshes.push(obj);
    } else if (lower.includes('scrap dump') || lower.includes('scrap_dump') || lower === 'cube005' || lower === 'cube.005') {
      obj.material = chuteRampMat;
      staticRoomMeshes.push(obj);
    } else if (lower === 'scrap_hole' || lower === 'scrap hole' || (lower.includes('scrap') && lower.includes('hole'))) {
      obj.material = scrapHoleMat;
      const box = new THREE.Box3().setFromObject(obj);
      if (!box.isEmpty()) {
        box.getCenter(scrapHoleCenter);
        // Slightly forgiving scrap hole wall panel so aimed throws register cleanly
        scrapHoleWallBox = new THREE.Box3(
          new THREE.Vector3(box.min.x - 0.55, box.min.y - 0.55, box.min.z - 1.6),
          new THREE.Vector3(box.max.x + 0.55, box.max.y + 0.55, box.max.z + 1.45)
        );
      }
      staticRoomMeshes.push(obj);
    } else if (lower === 'trash') {
      const clonedGeo = obj.geometry.clone();
      sharedTrashGeo = clonedGeo;
      ownedGeometries.push(clonedGeo);
      originalTrashScale.copy(obj.scale);
      initialTrashLocalPos.copy(obj.position);
      // Hide raw placeholder cube; replaced by our 5 distinct low-poly scrap variants
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
    } else if (lower.includes('trash chute') || lower.includes('trash_chute') || lower.includes('chute')) {
      obj.material = hopperMat;
      obj.userData.isTrashChute = true;
      trashChuteObj = obj;
      trashChuteMeshes.push(obj);
      staticRoomMeshes.push(obj);
    } else if (compact === 'trashscoreboard' || (lower.includes('trash') && lower.includes('scoreboard')) || lower.includes('scoreboard')) {
      obj.material = scoreboardBodyMat;
      trashScoreboardObj = obj;
      staticRoomMeshes.push(obj);
    } else {
      obj.material = hopperMat;
      staticRoomMeshes.push(obj);
    }
  });

  // Mount pure-black interior void cap inside the ceiling "trash chute" throat
  if (trashChuteObj) {
    roomRoot.updateMatrixWorld(true);
    const chuteBox = new THREE.Box3().setFromObject(trashChuteObj);
    if (!chuteBox.isEmpty()) {
      const chuteCenter = new THREE.Vector3();
      const chuteSize = new THREE.Vector3();
      chuteBox.getCenter(chuteCenter);
      chuteBox.getSize(chuteSize);
      const holeW = Math.max(1.2, chuteSize.x * 0.78);
      const holeD = Math.max(1.2, chuteSize.z * 0.78);
      const chuteHoleGeo = new THREE.PlaneGeometry(holeW, holeD);
      chuteHoleGeo.rotateX(Math.PI / 2);
      ownedGeometries.push(chuteHoleGeo);
      const chuteHoleMesh = new THREE.Mesh(chuteHoleGeo, scrapHoleMat);
      chuteHoleMesh.name = 'trash_chute_hole';
      const holeWorldPos = new THREE.Vector3(
        chuteCenter.x,
        Math.min(ceilingY - 0.22, chuteBox.max.y - 0.92),
        chuteCenter.z
      );
      roomRoot.worldToLocal(holeWorldPos);
      chuteHoleMesh.position.copy(holeWorldPos);
      chuteHoleMesh.castShadow = false;
      chuteHoleMesh.receiveShadow = false;
      chuteHoleMesh.userData.isTrashChute = true;
      chuteHoleMesh.matrixAutoUpdate = false;
      chuteHoleMesh.updateMatrix();
      roomRoot.add(chuteHoleMesh);
      trashChuteHoleMesh = chuteHoleMesh;
    }
  }

  // Mount illuminated screen onto "trash scoreboard" facing +X into the recycling bay
  if (trashScoreboardObj) {
    roomRoot.updateMatrixWorld(true);
    const sbBox = new THREE.Box3().setFromObject(trashScoreboardObj);
    if (!sbBox.isEmpty()) {
      const sbCenter = new THREE.Vector3();
      const sbSize = new THREE.Vector3();
      sbBox.getCenter(sbCenter);
      sbBox.getSize(sbSize);
      const screenW = Math.max(4.5, sbSize.z * 0.91);
      const screenH = Math.max(3.5, sbSize.y * 0.89);
      const sbScreenGeo = new THREE.PlaneGeometry(screenW, screenH);
      ownedGeometries.push(sbScreenGeo);
      const sbPlane = new THREE.Mesh(sbScreenGeo, trashSbScreenMat);
      sbPlane.name = 'trash_scoreboard_screen';
      const screenLocal = new THREE.Vector3(sbBox.max.x + 0.04, sbCenter.y, sbCenter.z);
      roomRoot.worldToLocal(screenLocal);
      sbPlane.position.copy(screenLocal);
      sbPlane.rotation.y = Math.PI / 2;
      sbPlane.userData.isHighlightHelper = true;
      sbPlane.matrixAutoUpdate = false;
      sbPlane.updateMatrix();
      roomRoot.add(sbPlane);
      trashScoreboardScreen = sbPlane;
    }
  }

  // Freeze static room geometry matrices to skip redundant per-frame matrix updates
  for (let i = 0; i < staticRoomMeshes.length; i++) {
    staticRoomMeshes[i].updateMatrix();
    staticRoomMeshes[i].matrixAutoUpdate = false;
  }

  const resolvedTrashGeo: THREE.BufferGeometry = sharedTrashGeo ?? new THREE.BoxGeometry(2, 2, 2);
  if (!sharedTrashGeo) {
    ownedGeometries.push(resolvedTrashGeo);
  }
  resolvedTrashGeo.computeBoundingBox();
  resolvedTrashGeo.computeBoundingSphere();

  // Shared materials & low-poly geometries for the 5 distinct Trash variants (zero per-spawn GPU leaks)
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#27272a'),
    roughness: 0.55,
    metalness: 0.72,
    envMapIntensity: 1.25,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eab308'),
    roughness: 0.48,
    metalness: 0.25,
    envMapIntensity: 1.2,
  });
  const barrelOrangeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ea580c'),
    roughness: 0.46,
    metalness: 0.42,
    envMapIntensity: 1.25,
  });
  const techSlateMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1e293b'),
    roughness: 0.42,
    metalness: 0.65,
    envMapIntensity: 1.35,
  });
  const techCyanGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#38bdf8'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.2,
  });
  const tireRubberMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#18181b'),
    roughness: 0.88,
    metalness: 0.08,
  });
  const rustedBronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b45309'),
    roughness: 0.62,
    metalness: 0.58,
    envMapIntensity: 1.15,
  });
  const canisterOliveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#65a30d'),
    roughness: 0.44,
    metalness: 0.35,
    envMapIntensity: 1.2,
  });
  const valveRedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dc2626'),
    roughness: 0.4,
    metalness: 0.35,
  });
  ownedMaterials.push(
    darkIronMat,
    hazardYellowMat,
    barrelOrangeMat,
    techSlateMat,
    techCyanGlowMat,
    tireRubberMat,
    rustedBronzeMat,
    canisterOliveMat,
    valveRedMat
  );

  // Reusable low-poly primitives across all 5 trash variants
  const baleBandGeo = new THREE.BoxGeometry(1.94, 0.16, 1.94);
  const balePipeGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.35, 8);
  const balePlateGeo = new THREE.BoxGeometry(1.05, 0.95, 0.14);

  const barrelBodyGeo = new THREE.CylinderGeometry(0.86, 0.84, 2.05, 10);
  const barrelRimGeo = new THREE.TorusGeometry(0.85, 0.09, 6, 12);
  const barrelStripeGeo = new THREE.CylinderGeometry(0.89, 0.89, 0.42, 10);
  const barrelCapGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.18, 8);

  const crateBodyGeo = new THREE.BoxGeometry(1.78, 1.48, 1.78);
  const crateLidGeo = new THREE.BoxGeometry(1.88, 0.22, 1.88);
  const crateCoreStripGeo = new THREE.BoxGeometry(1.84, 0.24, 0.42);
  const crateRailGeo = new THREE.BoxGeometry(0.24, 1.56, 0.24);
  const crateAntennaGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.95, 6);

  const tireTorusGeo = new THREE.TorusGeometry(0.82, 0.34, 8, 12);
  const tireHubGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.42, 8);
  const tireAxleGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.55, 8);
  const cogDiscGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 8);
  const cogToothGeo = new THREE.BoxGeometry(0.24, 0.18, 0.26);

  const canisterTankGeo = new THREE.CylinderGeometry(0.46, 0.46, 1.95, 8);
  const canisterCollarGeo = new THREE.CylinderGeometry(0.49, 0.49, 0.22, 8);
  const canisterClampGeo = new THREE.TorusGeometry(0.95, 0.08, 6, 12);
  const canisterValveGeo = new THREE.TorusGeometry(0.24, 0.05, 6, 8);

  ownedGeometries.push(
    baleBandGeo,
    balePipeGeo,
    balePlateGeo,
    barrelBodyGeo,
    barrelRimGeo,
    barrelStripeGeo,
    barrelCapGeo,
    crateBodyGeo,
    crateLidGeo,
    crateCoreStripGeo,
    crateRailGeo,
    crateAntennaGeo,
    tireTorusGeo,
    tireHubGeo,
    tireAxleGeo,
    cogDiscGeo,
    cogToothGeo,
    canisterTankGeo,
    canisterCollarGeo,
    canisterClampGeo,
    canisterValveGeo
  );

  const TRASH_VARIANT_DEFS: Array<{ label: string; halfHeight: number; build: () => THREE.Group }> = [
    {
      label: 'Fardo de Chatarra',
      halfHeight: 1.0,
      build: () => {
        const g = new THREE.Group();
        const core = new THREE.Mesh(resolvedTrashGeo, scrapCubeMat);
        core.scale.set(0.92, 0.92, 0.92);
        g.add(core);

        for (const yOff of [-0.48, 0.48]) {
          const band = new THREE.Mesh(baleBandGeo, darkIronMat);
          band.position.y = yOff;
          g.add(band);
        }
        const pipe = new THREE.Mesh(balePipeGeo, rustedBronzeMat);
        pipe.position.set(0.55, 0.68, 0.35);
        pipe.rotation.set(0.5, 0.2, -0.75);
        g.add(pipe);

        const sidePlate = new THREE.Mesh(balePlateGeo, hazardYellowMat);
        sidePlate.position.set(0, 0.05, 0.94);
        sidePlate.rotation.z = 0.28;
        g.add(sidePlate);
        return g;
      },
    },
    {
      label: 'Barril Industrial',
      halfHeight: 1.02,
      build: () => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(barrelBodyGeo, barrelOrangeMat);
        g.add(body);

        const stripe = new THREE.Mesh(barrelStripeGeo, hazardYellowMat);
        g.add(stripe);

        for (const yOff of [-0.94, -0.35, 0.35, 0.94]) {
          const rim = new THREE.Mesh(barrelRimGeo, darkIronMat);
          rim.rotation.x = Math.PI * 0.5;
          rim.position.y = yOff;
          g.add(rim);
        }
        const cap = new THREE.Mesh(barrelCapGeo, darkIronMat);
        cap.position.set(0.38, 1.05, 0.22);
        g.add(cap);
        g.rotation.z = 0.16;
        return g;
      },
    },
    {
      label: 'Caja de Circuitos Rota',
      halfHeight: 0.95,
      build: () => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(crateBodyGeo, techSlateMat);
        g.add(body);

        const stripX = new THREE.Mesh(crateCoreStripGeo, techCyanGlowMat);
        stripX.position.y = 0.15;
        g.add(stripX);

        const stripZ = new THREE.Mesh(crateCoreStripGeo, techCyanGlowMat);
        stripZ.position.y = -0.25;
        stripZ.rotation.y = Math.PI * 0.5;
        g.add(stripZ);

        for (const sx of [-0.82, 0.82]) {
          for (const sz of [-0.82, 0.82]) {
            const rail = new THREE.Mesh(crateRailGeo, darkIronMat);
            rail.position.set(sx, 0, sz);
            g.add(rail);
          }
        }
        const lid = new THREE.Mesh(crateLidGeo, darkIronMat);
        lid.position.set(0.08, 0.86, 0.05);
        lid.rotation.set(0.16, 0.12, -0.22);
        g.add(lid);

        const antenna = new THREE.Mesh(crateAntennaGeo, techCyanGlowMat);
        antenna.position.set(-0.55, 1.15, -0.45);
        antenna.rotation.set(0.35, 0, 0.42);
        g.add(antenna);
        return g;
      },
    },
    {
      label: 'Rueda y Engranaje',
      halfHeight: 1.05,
      build: () => {
        const g = new THREE.Group();
        const tire = new THREE.Mesh(tireTorusGeo, tireRubberMat);
        g.add(tire);

        const hub = new THREE.Mesh(tireHubGeo, darkIronMat);
        hub.rotation.x = Math.PI * 0.5;
        g.add(hub);

        const axle = new THREE.Mesh(tireAxleGeo, rustedBronzeMat);
        axle.rotation.x = Math.PI * 0.5;
        axle.position.z = 0.12;
        g.add(axle);

        const cogGroup = new THREE.Group();
        cogGroup.position.set(0.25, 0.18, 0.52);
        cogGroup.rotation.set(0.35, 0.25, 0);
        const cogDisc = new THREE.Mesh(cogDiscGeo, hazardYellowMat);
        cogDisc.rotation.x = Math.PI * 0.5;
        cogGroup.add(cogDisc);
        for (let t = 0; t < 6; t++) {
          const ang = (t / 6) * Math.PI * 2;
          const tooth = new THREE.Mesh(cogToothGeo, rustedBronzeMat);
          tooth.position.set(Math.cos(ang) * 0.68, Math.sin(ang) * 0.68, 0);
          tooth.rotation.z = ang;
          cogGroup.add(tooth);
        }
        g.add(cogGroup);
        return g;
      },
    },
    {
      label: 'Tanques Químicos',
      halfHeight: 1.0,
      build: () => {
        const g = new THREE.Group();
        const offsets: Array<[number, number]> = [
          [0, 0.52],
          [-0.48, -0.34],
          [0.48, -0.34],
        ];
        for (const [ox, oz] of offsets) {
          const tank = new THREE.Mesh(canisterTankGeo, canisterOliveMat);
          tank.position.set(ox, 0, oz);
          g.add(tank);
          const collar = new THREE.Mesh(canisterCollarGeo, hazardYellowMat);
          collar.position.set(ox, 0.66, oz);
          g.add(collar);
        }
        for (const yOff of [-0.45, 0.35]) {
          const clamp = new THREE.Mesh(canisterClampGeo, darkIronMat);
          clamp.rotation.x = Math.PI * 0.5;
          clamp.position.y = yOff;
          g.add(clamp);
        }
        const valve = new THREE.Mesh(canisterValveGeo, valveRedMat);
        valve.rotation.x = Math.PI * 0.5;
        valve.position.set(0, 1.08, 0.52);
        g.add(valve);
        return g;
      },
    },
  ];

  // Pre-build a fixed 5-slot reusable object pool (1 per detailed variant, castShadow = false + contact shadow disc)
  for (let vIdx = 0; vIdx < TRASH_VARIANT_DEFS.length; vIdx++) {
    const def = TRASH_VARIANT_DEFS[vIdx];
    const modelGroup = def.build();
    modelGroup.name = `trash_variant_pool_${vIdx}`;
    modelGroup.scale.copy(originalTrashScale);
    modelGroup.visible = false;
    modelGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.receiveShadow = true;
        child.frustumCulled = true;
        child.userData.isTrashPoolItem = true;
        if (child.geometry && !child.geometry.boundingSphere) {
          child.geometry.computeBoundingSphere();
        }
      }
    });
    roomRoot.add(modelGroup);

    const shadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    shadowMesh.name = `trash_contact_shadow_${vIdx}`;
    shadowMesh.visible = false;
    shadowMesh.castShadow = false;
    shadowMesh.receiveShadow = false;
    shadowMesh.userData.isHighlightHelper = true;
    roomRoot.add(shadowMesh);

    trashCubes.push({
      mesh: modelGroup,
      shadowMesh,
      active: false,
      isOriginal: false,
      variantId: vIdx,
      variantLabel: def.label,
      restPos: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      prevWorldPos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      halfHeight: def.halfHeight,
      eating: false,
      eatProgress: 0,
      isSpatProjectile: false,
      edibleCooldown: 0,
    });
  }

  // World position & intensity state for the shared scene-level room lights (kept dark at the black scrap hole)
  const holeLightPos = new THREE.Vector3(scrapHoleCenter.x, scrapHoleCenter.y + 0.55, scrapHoleCenter.z + 2.3);
  let holeLightIntensity = 0;

  // Diegetic 3D Gameplay Helpers (zero HUD clutter, zero runtime allocations):
  // 1) Proximity floor ring highlighting the nearest edible trash item within reach
  const edibleRingGeo = new THREE.RingGeometry(1.18, 1.46, 28);
  edibleRingGeo.rotateX(-Math.PI / 2);
  ownedGeometries.push(edibleRingGeo);
  const edibleRingMat = new THREE.MeshBasicMaterial({
    name: 'TrashEdibleTargetRingMat',
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ownedMaterials.push(edibleRingMat);
  const edibleRingMesh = new THREE.Mesh(edibleRingGeo, edibleRingMat);
  edibleRingMesh.name = 'trash_edible_target_ring';
  edibleRingMesh.visible = false;
  edibleRingMesh.userData.isHighlightHelper = true;
  roomRoot.add(edibleRingMesh);

  // Reusable scratch vectors (zero per-frame GC allocations)
  const _cubeWorld = new THREE.Vector3();
  const _sampleWorld = new THREE.Vector3();
  const _mouthLocal = new THREE.Vector3();
  const _localSpawnTmp = new THREE.Vector3();
  const _dropPosTmp = new THREE.Vector3();
  const _velTmp = new THREE.Vector3();
  const _angVelTmp = new THREE.Vector3();
  const _dirTmp = new THREE.Vector3();
  const _toHoleTmp = new THREE.Vector3();
  const _mouthSpawnTmp = new THREE.Vector3();

  const getActiveTrashCount = (): number => {
    let count = 0;
    for (let i = 0; i < trashCubes.length; i++) {
      if (trashCubes[i].active && !trashCubes[i].eating) count += 1;
    }
    return count;
  };

  const getTotalTrashCount = (): number => getActiveTrashCount() + storedScrapVariants.length;

  const pickNextTrashVariant = (): number => {
    // 1. Prefer a variant not currently active in the room AND not stored in Trash-Man (guarantees 5 unique models!)
    for (let step = 0; step < trashCubes.length; step++) {
      const idx = (nextVariantCursor + step) % trashCubes.length;
      if (!trashCubes[idx].active && !storedScrapVariants.includes(idx)) {
        nextVariantCursor = (idx + 1) % trashCubes.length;
        return idx;
      }
    }
    // 2. Fallback: any inactive slot
    for (let step = 0; step < trashCubes.length; step++) {
      const idx = (nextVariantCursor + step) % trashCubes.length;
      if (!trashCubes[idx].active) {
        nextVariantCursor = (idx + 1) % trashCubes.length;
        return idx;
      }
    }
    const chosen = nextVariantCursor % trashCubes.length;
    nextVariantCursor = (chosen + 1) % trashCubes.length;
    return chosen;
  };

  const deactivateSlot = (slot: DynamicTrashCube) => {
    slot.active = false;
    slot.eating = false;
    slot.eatProgress = 0;
    slot.isSpatProjectile = false;
    slot.edibleCooldown = 0;
    slot.mesh.visible = false;
    slot.shadowMesh.visible = false;
  };

  const activateTrashSlotAtWorld = (
    worldPos: THREE.Vector3,
    vel: THREE.Vector3,
    angVel: THREE.Vector3,
    isSpatProjectile: boolean,
    explicitVariantId?: number
  ): DynamicTrashCube | null => {
    roomRoot.updateMatrixWorld(true);
    roomRoot.getWorldPosition(roomOriginWorld);
    _localSpawnTmp.copy(worldPos);
    roomRoot.worldToLocal(_localSpawnTmp);

    let chosenIdx =
      explicitVariantId !== undefined
        ? ((explicitVariantId % trashCubes.length) + trashCubes.length) % trashCubes.length
        : pickNextTrashVariant();

    if (trashCubes[chosenIdx].active) {
      const fallbackIdx = trashCubes.findIndex((s) => !s.active);
      if (fallbackIdx === -1) return null;
      chosenIdx = fallbackIdx;
    }

    const slot = trashCubes[chosenIdx];
    slot.active = true;
    slot.restPos.copy(_localSpawnTmp);
    slot.pos.copy(_localSpawnTmp);
    slot.prevWorldPos.copy(worldPos);
    slot.vel.copy(vel);
    slot.angVel.copy(angVel);
    slot.eating = false;
    slot.eatProgress = 0;
    slot.isSpatProjectile = isSpatProjectile;
    slot.edibleCooldown = isSpatProjectile ? 0.22 : 0;

    slot.mesh.scale.copy(originalTrashScale);
    slot.mesh.position.copy(_localSpawnTmp);
    slot.mesh.rotation.set(0, 0, slot.variantId === 1 ? 0.16 : 0);
    slot.mesh.visible = true;

    const localFloorY = floorY - roomOriginWorld.y;
    slot.shadowMesh.position.set(_localSpawnTmp.x, localFloorY + 0.03, _localSpawnTmp.z);
    slot.shadowMesh.scale.setScalar(1);
    slot.shadowMesh.visible = true;

    return slot;
  };

  // Subtle magnetic aim-assist when the player aims near the scrap hole opening
  const computeAssistedSpitDir = (
    mouthOrigin: THREE.Vector3,
    rawAimDir: THREE.Vector3,
    outDir: THREE.Vector3
  ): void => {
    outDir.copy(rawAimDir);
    if (outDir.lengthSq() < 0.001) outDir.set(0, 0, -1);
    outDir.normalize();

    _toHoleTmp.subVectors(scrapHoleCenter, mouthOrigin);
    const distToHole = _toHoleTmp.length();
    if (distToHole > 1.5 && distToHole < 52) {
      // Compensate slightly for ballistic drop over flight time
      const flightTime = distToHole / SPIT_LAUNCH_SPEED;
      _toHoleTmp.y += Math.max(0, 0.5 * TRASH_GRAVITY * flightTime * flightTime - SPIT_UPWARD_BOOST * flightTime);
      _toHoleTmp.normalize();
      const alignment = outDir.dot(_toHoleTmp);
      if (alignment > 0.935) {
        const assistWeight = THREE.MathUtils.clamp((alignment - 0.935) / 0.065, 0, 1) * 0.45;
        outDir.lerp(_toHoleTmp, assistWeight).normalize();
      }
    }
  };

  const drawTrashScoreboard = (force = false) => {
    const activeCount = getActiveTrashCount();
    const charges = storedScrapVariants.length;
    const targetGoal = 5;
    const sig = `${recycledCount}|${charges}|${activeCount}`;
    if (!force && sig === lastTrashSbSig) return;
    lastTrashSbSig = sig;

    const w = 1024;
    const h = 848;
    const goalMet = recycledCount >= targetGoal;

    trashSbCtx.save();
    trashSbCtx.scale(trashSbCanvas.width / w, trashSbCanvas.height / h);

    // Background & outer border
    trashSbCtx.fillStyle = '#090d16';
    trashSbCtx.fillRect(0, 0, w, h);
    trashSbCtx.strokeStyle = goalMet ? '#f59e0b' : '#eab308';
    trashSbCtx.lineWidth = 6;
    trashSbCtx.strokeRect(24, 24, w - 48, h - 48);

    // Header banner
    trashSbCtx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    trashSbCtx.fillRect(46, 44, w - 92, 108);
    trashSbCtx.strokeStyle = goalMet ? 'rgba(245, 158, 11, 0.7)' : 'rgba(234, 179, 8, 0.55)';
    trashSbCtx.lineWidth = 3;
    trashSbCtx.strokeRect(46, 44, w - 92, 108);

    trashSbCtx.textAlign = 'left';
    trashSbCtx.fillStyle = '#f8fafc';
    trashSbCtx.font = '800 38px "JetBrains Mono", monospace';
    trashSbCtx.fillText('TRASH SCOREBOARD', 74, 95);
    trashSbCtx.fillStyle = '#fde047';
    trashSbCtx.font = '600 20px "JetBrains Mono", monospace';
    trashSbCtx.fillText('TRASH-MAN · PLANTA DE RECICLAJE', 74, 132);

    // Status badge
    const badgeX = 710;
    const badgeY = 66;
    const badgeW = 244;
    const badgeH = 64;
    const statusLabel = goalMet ? 'CERTIFICADO' : charges > 0 ? 'CARGADO' : 'EN SERVICIO';
    const badgeBg = goalMet
      ? 'rgba(245, 158, 11, 0.24)'
      : charges > 0
        ? 'rgba(56, 189, 248, 0.22)'
        : 'rgba(34, 197, 94, 0.16)';
    const badgeBorder = goalMet ? '#fbbf24' : charges > 0 ? '#38bdf8' : '#4ade80';
    trashSbCtx.fillStyle = badgeBg;
    trashSbCtx.fillRect(badgeX, badgeY, badgeW, badgeH);
    trashSbCtx.strokeStyle = badgeBorder;
    trashSbCtx.lineWidth = 3;
    trashSbCtx.strokeRect(badgeX, badgeY, badgeW, badgeH);
    trashSbCtx.textAlign = 'center';
    trashSbCtx.fillStyle = badgeBorder;
    trashSbCtx.font = '800 23px "JetBrains Mono", monospace';
    trashSbCtx.fillText(statusLabel, badgeX + badgeW / 2, badgeY + 41);

    // Recycling Quota Progress Panel
    trashSbCtx.fillStyle = 'rgba(10, 19, 34, 0.92)';
    trashSbCtx.fillRect(46, 172, w - 92, 260);
    trashSbCtx.strokeStyle = 'rgba(234, 179, 8, 0.45)';
    trashSbCtx.lineWidth = 3;
    trashSbCtx.strokeRect(46, 172, w - 92, 260);

    const barX = 78;
    const barW = w - 156;
    const goalRatio = Math.max(0, Math.min(1, recycledCount / targetGoal));

    trashSbCtx.textAlign = 'left';
    trashSbCtx.fillStyle = '#94a3b8';
    trashSbCtx.font = '700 22px "JetBrains Mono", monospace';
    trashSbCtx.fillText('META DE CERTIFICACIÓN (SCRAP HOLE)', barX, 218);
    trashSbCtx.textAlign = 'right';
    trashSbCtx.fillStyle = goalMet ? '#fbbf24' : '#fde047';
    trashSbCtx.font = '900 30px "JetBrains Mono", monospace';
    trashSbCtx.fillText(`${recycledCount} / ${targetGoal} DESECHOS`, barX + barW, 220);

    trashSbCtx.fillStyle = '#0f172a';
    trashSbCtx.fillRect(barX, 238, barW, 38);
    trashSbCtx.fillStyle = goalMet ? '#f59e0b' : '#eab308';
    trashSbCtx.fillRect(barX, 238, Math.round(barW * goalRatio), 38);
    trashSbCtx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    trashSbCtx.lineWidth = 2;
    trashSbCtx.strokeRect(barX, 238, barW, 38);

    // 5-Slot Chamber Capacity Visualizer
    trashSbCtx.textAlign = 'left';
    trashSbCtx.fillStyle = '#94a3b8';
    trashSbCtx.font = '700 20px "JetBrains Mono", monospace';
    trashSbCtx.fillText('CAPACIDAD DE CÁMARA (MÁX. 5 CUBOS)', barX, 322);

    const slotGap = 16;
    const slotW = Math.floor((barW - slotGap * (MAX_TRASH_CUBES - 1)) / MAX_TRASH_CUBES);
    const slotY = 342;
    const slotH = 62;
    for (let i = 0; i < MAX_TRASH_CUBES; i++) {
      const sx = barX + i * (slotW + slotGap);
      let fill = '#0f172a';
      let stroke = 'rgba(148, 163, 184, 0.35)';
      let label = 'LIBRE';
      let txtColor = '#64748b';
      if (i < charges) {
        fill = 'rgba(56, 189, 248, 0.25)';
        stroke = '#38bdf8';
        label = 'EN BOCA';
        txtColor = '#7dd3fc';
      } else if (i < charges + activeCount) {
        fill = 'rgba(234, 179, 8, 0.22)';
        stroke = '#facc15';
        label = 'EN PISO';
        txtColor = '#fde047';
      }
      trashSbCtx.fillStyle = fill;
      trashSbCtx.fillRect(sx, slotY, slotW, slotH);
      trashSbCtx.strokeStyle = stroke;
      trashSbCtx.lineWidth = 2.5;
      trashSbCtx.strokeRect(sx, slotY, slotW, slotH);
      trashSbCtx.textAlign = 'center';
      trashSbCtx.fillStyle = txtColor;
      trashSbCtx.font = '800 18px "JetBrains Mono", monospace';
      trashSbCtx.fillText(label, sx + slotW / 2, slotY + 38);
    }

    // 3 Telemetry Cards: RECICLADOS | EN BOCA | EN SALA
    const cardY = 456;
    const cardH = 224;
    const cardGap = 24;
    const cardW = Math.floor((w - 92 - cardGap * 2) / 3);
    const cards = [
      {
        title: 'RECICLADOS',
        value: `${recycledCount}`,
        sub: goalMet ? '¡META CUMPLIDA!' : `OBJETIVO: ${targetGoal}`,
        accent: goalMet ? '#fbbf24' : '#4ade80',
      },
      {
        title: 'CARGA EN BOCA',
        value: `${charges}`,
        sub: charges > 0 ? 'LISTO PARA [F]' : 'COME BASURA [G]',
        accent: charges > 0 ? '#38bdf8' : '#94a3b8',
      },
      {
        title: 'EN SALA',
        value: `${activeCount}/${MAX_TRASH_CUBES}`,
        sub: activeCount + charges >= MAX_TRASH_CUBES ? 'CHUTE LLENO' : 'CHUTE ACTIVO [E]',
        accent: '#facc15',
      },
    ];

    cards.forEach((c, idx) => {
      const cx = 46 + idx * (cardW + cardGap);
      trashSbCtx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      trashSbCtx.fillRect(cx, cardY, cardW, cardH);
      trashSbCtx.strokeStyle = c.accent;
      trashSbCtx.lineWidth = 3;
      trashSbCtx.strokeRect(cx, cardY, cardW, cardH);

      trashSbCtx.textAlign = 'center';
      trashSbCtx.fillStyle = '#94a3b8';
      trashSbCtx.font = '700 20px "JetBrains Mono", monospace';
      trashSbCtx.fillText(c.title, cx + cardW / 2, cardY + 46);

      trashSbCtx.fillStyle = c.accent;
      trashSbCtx.font = '900 74px "JetBrains Mono", monospace';
      trashSbCtx.fillText(c.value, cx + cardW / 2, cardY + 140);

      trashSbCtx.fillStyle = '#cbd5e1';
      trashSbCtx.font = '600 18px "JetBrains Mono", monospace';
      trashSbCtx.fillText(c.sub, cx + cardW / 2, cardY + 194);
    });

    // Footer control bar
    trashSbCtx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    trashSbCtx.fillRect(46, 704, w - 92, 92);
    trashSbCtx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    trashSbCtx.lineWidth = 2;
    trashSbCtx.strokeRect(46, 704, w - 92, 92);

    trashSbCtx.textAlign = 'center';
    trashSbCtx.fillStyle = '#e2e8f0';
    trashSbCtx.font = '700 22px "JetBrains Mono", monospace';
    trashSbCtx.fillText(
      'CLIC / [G] COMER  ·  CLIC DER. / [F] ESCUPIR AL SCRAP HOLE  ·  [E] TRASH CHUTE',
      w / 2,
      758
    );

    trashSbCtx.restore();
    trashSbTex.needsUpdate = true;
  };

  // Spawn the initial Variant 0 trash object right where the original "trash" marker sits
  const spawnInitialTrash = () => {
    roomRoot.updateMatrixWorld(true);
    _dropPosTmp.copy(initialTrashLocalPos);
    roomRoot.localToWorld(_dropPosTmp);
    _velTmp.set(0, 0, 0);
    _angVelTmp.set(0, 0, 0);
    activateTrashSlotAtWorld(_dropPosTmp, _velTmp, _angVelTmp, false, 0);
    nextVariantCursor = 1;
  };
  spawnInitialTrash();
  drawTrashScoreboard(true);

  // Trash chute dispenses up to 5 total trash objects in existence at any moment (each a distinct pooled model)
  const spawnTrashCube = (): boolean => {
    if (getTotalTrashCount() >= MAX_TRASH_CUBES) return false;

    _dropPosTmp.copy(trashSpawnerPos);
    _dropPosTmp.x += (Math.random() - 0.5) * 0.7 - 0.55;
    _dropPosTmp.y = Math.min(trashSpawnerPos.y - 1.1, ceilingY - 1.35);
    _dropPosTmp.z += (Math.random() - 0.5) * 0.9;

    // Eject cleanly into the central playable bay so trash never piles in tight corners
    const outwardSpeedX = -(4.0 + Math.random() * 4.5);
    const spreadSpeedZ = (Math.random() - 0.5) * 7.2 - 1.2;

    _velTmp.set(outwardSpeedX, -2.4, spreadSpeedZ);
    _angVelTmp.set((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 4.5);

    const activated = activateTrashSlotAtWorld(_dropPosTmp, _velTmp, _angVelTmp, false);
    if (!activated) return false;

    chuteDispenseFlash = 1.0;
    autoSpawnTimer = CHUTE_AUTO_SPAWN_INTERVAL;
    drawTrashScoreboard();
    return true;
  };

  const findNearestEdibleTrash = (
    origin: THREE.Vector3,
    forwardDir: THREE.Vector3,
    range: number
  ): DynamicTrashCube | null => {
    let bestCube: DynamicTrashCube | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < trashCubes.length; i++) {
      const c = trashCubes[i];
      if (!c.active || c.eating || c.edibleCooldown > 0) continue;
      _cubeWorld.set(
        c.pos.x + roomOriginWorld.x,
        c.pos.y + roomOriginWorld.y,
        c.pos.z + roomOriginWorld.z
      );
      const dx = _cubeWorld.x - origin.x;
      const dz = _cubeWorld.z - origin.z;
      const dist = Math.hypot(dx, dz);
      const dot = dist > 0.01 ? (dx * forwardDir.x + dz * forwardDir.z) / dist : 1;

      if (dist <= range && (dot > -0.15 || dist < 3.8)) {
        const score = dist - dot * 1.5;
        if (score < bestScore) {
          bestScore = score;
          bestCube = c;
        }
      }
    }
    return bestCube;
  };

  // Trash-Man eats the closest edible trash object in front/nearby -> stores its exact model variant (+1 scrap charge)
  const eatNearbyTrash = (
    origin: THREE.Vector3,
    forwardDir: THREE.Vector3,
    range: number
  ): TrashEatResult => {
    roomRoot.getWorldPosition(roomOriginWorld);
    const bestCube = findNearestEdibleTrash(origin, forwardDir, Math.max(range, EAT_REACH_RANGE));

    if (bestCube) {
      bestCube.eating = true;
      bestCube.eatProgress = 0;
      bestCube.isSpatProjectile = false;
      bestCube.vel.set(0, 0, 0);
      bestCube.shadowMesh.visible = false;
      storedScrapVariants.push(bestCube.variantId);
      drawTrashScoreboard();
      return {
        ate: true,
        variantLabel: bestCube.variantLabel,
        scrapCharges: storedScrapVariants.length,
        activeTrashCount: getActiveTrashCount(),
        totalTrashCount: getTotalTrashCount(),
        maxTrashCount: MAX_TRASH_CUBES,
      };
    }

    return {
      ate: false,
      scrapCharges: storedScrapVariants.length,
      activeTrashCount: getActiveTrashCount(),
      totalTrashCount: getTotalTrashCount(),
      maxTrashCount: MAX_TRASH_CUBES,
    };
  };

  // Trash-Man spits the stored scrap model forward along the crosshair-assisted trajectory
  const spitScrapCube = (
    origin: THREE.Vector3,
    aimDir: THREE.Vector3
  ): TrashSpitResult => {
    if (storedScrapVariants.length <= 0) {
      return {
        spat: false,
        scrapCharges: 0,
        activeTrashCount: getActiveTrashCount(),
      };
    }

    const spatVariantId = storedScrapVariants.shift() ?? 0;
    _mouthSpawnTmp.copy(origin);
    _mouthSpawnTmp.y += 2.85;

    computeAssistedSpitDir(_mouthSpawnTmp, aimDir, _dirTmp);
    _mouthSpawnTmp.addScaledVector(_dirTmp, 2.95);

    _velTmp.copy(_dirTmp).multiplyScalar(SPIT_LAUNCH_SPEED);
    _velTmp.y += SPIT_UPWARD_BOOST;
    _angVelTmp.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);

    const spawned = activateTrashSlotAtWorld(
      _mouthSpawnTmp,
      _velTmp,
      _angVelTmp,
      true,
      spatVariantId
    );
    drawTrashScoreboard();

    return {
      spat: Boolean(spawned),
      variantLabel: spawned?.variantLabel,
      scrapCharges: storedScrapVariants.length,
      activeTrashCount: getActiveTrashCount(),
    };
  };

  // Swept test against the "scrap hole" wall panel so high-speed spat cubes never tunnel past it
  const segmentTouchesScrapHoleWall = (a: THREE.Vector3, b: THREE.Vector3): boolean => {
    const steps = 6;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      _sampleWorld.lerpVectors(a, b, t);
      if (scrapHoleWallBox.containsPoint(_sampleWorld)) {
        return true;
      }
    }
    return false;
  };

  const update = (
    delta: number,
    elapsedTime: number,
    callbacks?: {
      onScrapHoleDelete?: () => void;
      onWallBounce?: () => void;
      onChuteAutoSpawn?: () => void;
      trashManMouthWorldPos?: THREE.Vector3;
      trashManWorldPos?: THREE.Vector3;
      trashManForwardDir?: THREE.Vector3;
      spitAimDir?: THREE.Vector3;
      isPilotingTrashMan?: boolean;
    }
  ) => {
    roomRoot.getWorldPosition(roomOriginWorld);

    // Automatic trash chute dispensing whenever fewer than 5 total trash cubes exist
    const totalCount = getTotalTrashCount();
    if (totalCount < MAX_TRASH_CUBES) {
      if (getActiveTrashCount() === 0 && autoSpawnTimer > 0.55) {
        autoSpawnTimer = 0.55;
      }
      autoSpawnTimer -= delta;
      if (autoSpawnTimer <= 0) {
        if (spawnTrashCube()) {
          callbacks?.onChuteAutoSpawn?.();
        }
      }
    } else {
      autoSpawnTimer = CHUTE_AUTO_SPAWN_INTERVAL;
    }

    if (scrapHoleFlash > 0) {
      scrapHoleFlash = Math.max(0, scrapHoleFlash - delta * 2.6);
    }
    if (chuteDispenseFlash > 0) {
      chuteDispenseFlash = Math.max(0, chuteDispenseFlash - delta * 2.5);
    }

    holeLightIntensity = 0;
    hopperMat.emissiveIntensity = 0.12 + chuteDispenseFlash * 1.1;

    const localFloorY = floorY - roomOriginWorld.y;
    const localCeilingY = ceilingY - roomOriginWorld.y;
    const localMinX = wallBox.minX + 1.0 - roomOriginWorld.x;
    const localMaxX = wallBox.maxX - 1.0 - roomOriginWorld.x;
    const localMinZ = wallBox.minZ + 1.0 - roomOriginWorld.z;
    const localMaxZ = wallBox.maxZ - 1.0 - roomOriginWorld.z;

    for (let i = 0; i < trashCubes.length; i++) {
      const c = trashCubes[i];
      if (!c.active) continue;

      if (c.edibleCooldown > 0) {
        c.edibleCooldown = Math.max(0, c.edibleCooldown - delta);
      }

      // 1. Eating suction animation straight into Trash-Man's mouth
      if (c.eating) {
        c.eatProgress = Math.min(1, c.eatProgress + delta * 5.6);
        if (callbacks?.trashManMouthWorldPos) {
          _mouthLocal.copy(callbacks.trashManMouthWorldPos);
          roomRoot.worldToLocal(_mouthLocal);
          c.pos.lerp(_mouthLocal, Math.min(1, delta * 18.0));
        }
        c.mesh.position.copy(c.pos);
        const s = Math.max(0.05, 1 - c.eatProgress);
        c.mesh.scale.set(
          originalTrashScale.x * s,
          originalTrashScale.y * s,
          originalTrashScale.z * s
        );
        c.mesh.rotation.x += delta * 14;
        c.mesh.rotation.y += delta * 16;

        if (c.eatProgress >= 1) {
          deactivateSlot(c);
        }
        continue;
      }

      // Capture previous world position for swept scrap-hole wall collision
      c.prevWorldPos.set(
        c.pos.x + roomOriginWorld.x,
        c.pos.y + roomOriginWorld.y,
        c.pos.z + roomOriginWorld.z
      );

      // 2. Gravity & ballistic motion
      c.vel.y -= TRASH_GRAVITY * delta;
      c.pos.addScaledVector(c.vel, delta);

      _cubeWorld.set(
        c.pos.x + roomOriginWorld.x,
        c.pos.y + roomOriginWorld.y,
        c.pos.z + roomOriginWorld.z
      );

      // 3. Check if cube touches the "scrap hole" wall -> delete immediately (return to pool)
      if (segmentTouchesScrapHoleWall(c.prevWorldPos, _cubeWorld)) {
        deactivateSlot(c);
        recycledCount += 1;
        scrapHoleFlash = 1.0;
        drawTrashScoreboard();
        callbacks?.onScrapHoleDelete?.();
        continue;
      }

      // 4. Non-scrap-hole wall collisions: bounce off & become a normal edible trash cube again
      let hitNonHoleWall = false;
      if (c.pos.x < localMinX) {
        c.pos.x = localMinX;
        c.vel.x = Math.abs(c.vel.x) * 0.42;
        c.vel.z *= 0.72;
        hitNonHoleWall = true;
      } else if (c.pos.x > localMaxX) {
        c.pos.x = localMaxX;
        c.vel.x = -Math.abs(c.vel.x) * 0.42;
        c.vel.z *= 0.72;
        hitNonHoleWall = true;
      }
      if (c.pos.z > localMaxZ) {
        c.pos.z = localMaxZ;
        c.vel.z = -Math.abs(c.vel.z) * 0.42;
        c.vel.x *= 0.72;
        hitNonHoleWall = true;
      } else if (c.pos.z < localMinZ) {
        c.pos.z = localMinZ;
        c.vel.z = Math.abs(c.vel.z) * 0.42;
        c.vel.x *= 0.72;
        hitNonHoleWall = true;
      }
      if (c.pos.y > localCeilingY - c.halfHeight) {
        c.pos.y = localCeilingY - c.halfHeight;
        c.vel.y = -Math.abs(c.vel.y) * 0.35;
        hitNonHoleWall = true;
      }

      if (hitNonHoleWall && c.isSpatProjectile) {
        c.isSpatProjectile = false;
        c.edibleCooldown = 0;
        c.angVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
        callbacks?.onWallBounce?.();
      }

      // 5. Floor collision & friction
      const minLocalY = localFloorY + c.halfHeight;
      if (c.pos.y <= minLocalY) {
        c.pos.y = minLocalY;
        if (Math.abs(c.vel.y) > 2.0) {
          c.vel.y = -c.vel.y * 0.28;
        } else {
          c.vel.y = 0;
        }
        const damp = Math.exp(-4.4 * delta);
        c.vel.x *= damp;
        c.vel.z *= damp;
        c.angVel.multiplyScalar(Math.exp(-5.0 * delta));
        if (c.isSpatProjectile && c.vel.lengthSq() < 16) {
          c.isSpatProjectile = false;
          c.edibleCooldown = 0;
        }
      }

      c.mesh.position.copy(c.pos);
      c.mesh.rotation.x += c.angVel.x * delta;
      c.mesh.rotation.y += c.angVel.y * delta;
      c.mesh.rotation.z += c.angVel.z * delta;

      // Sync lightweight grounded contact shadow directly beneath the item
      const heightAboveFloor = Math.max(0, c.pos.y - minLocalY);
      const shadowScale = Math.max(0.35, 1 - heightAboveFloor * 0.11);
      c.shadowMesh.position.set(c.pos.x, localFloorY + 0.03, c.pos.z);
      c.shadowMesh.scale.setScalar(shadowScale);
      c.shadowMesh.visible = heightAboveFloor < 6.5;
    }

    // 6. Pairwise horizontal separation so dispensed models never overlap
    const minSep = 2.15;
    for (let i = 0; i < trashCubes.length; i++) {
      const a = trashCubes[i];
      if (!a.active || a.eating) continue;
      for (let j = i + 1; j < trashCubes.length; j++) {
        const b = trashCubes[j];
        if (!b.active || b.eating) continue;
        if (Math.abs(a.pos.y - b.pos.y) > 1.85) continue;

        let dx = b.pos.x - a.pos.x;
        let dz = b.pos.z - a.pos.z;
        let distSq = dx * dx + dz * dz;
        if (distSq < minSep * minSep) {
          if (distSq < 0.0001) {
            dx = -1;
            dz = 0.35;
            distSq = dx * dx + dz * dz;
          }
          const dist = Math.sqrt(distSq);
          const overlap = (minSep - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.pos.x = THREE.MathUtils.clamp(a.pos.x - nx * overlap, localMinX, localMaxX);
          a.pos.z = THREE.MathUtils.clamp(a.pos.z - nz * overlap, localMinZ, localMaxZ);
          b.pos.x = THREE.MathUtils.clamp(b.pos.x + nx * overlap, localMinX, localMaxX);
          b.pos.z = THREE.MathUtils.clamp(b.pos.z + nz * overlap, localMinZ, localMaxZ);
          a.mesh.position.copy(a.pos);
          b.mesh.position.copy(b.pos);
          a.shadowMesh.position.set(a.pos.x, localFloorY + 0.03, a.pos.z);
          b.shadowMesh.position.set(b.pos.x, localFloorY + 0.03, b.pos.z);
        }
      }
    }

    // 7. Update diegetic 3D nearest-edible highlight ring
    if (callbacks?.isPilotingTrashMan && callbacks.trashManWorldPos && callbacks.trashManForwardDir) {
      const nearest = findNearestEdibleTrash(
        callbacks.trashManWorldPos,
        callbacks.trashManForwardDir,
        EAT_REACH_RANGE
      );
      if (nearest) {
        edibleRingMesh.visible = true;
        edibleRingMesh.position.set(nearest.pos.x, localFloorY + 0.045, nearest.pos.z);
        const ringPulse = 1 + Math.sin(elapsedTime * 5.2) * 0.06;
        edibleRingMesh.scale.setScalar(ringPulse);
        edibleRingMat.opacity = 0.58 + Math.sin(elapsedTime * 5.2) * 0.16;
      } else {
        edibleRingMesh.visible = false;
      }
    } else {
      edibleRingMesh.visible = false;
    }

    drawTrashScoreboard();
  };

  const reset = () => {
    recycledCount = 0;
    storedScrapVariants.length = 0;
    nextVariantCursor = 0;
    scrapHoleFlash = 0;
    chuteDispenseFlash = 0;
    autoSpawnTimer = 0.9;
    for (let i = 0; i < trashCubes.length; i++) {
      deactivateSlot(trashCubes[i]);
    }
    edibleRingMesh.visible = false;
    spawnInitialTrash();
    drawTrashScoreboard(true);
  };

  const dispose = () => {
    for (let i = 0; i < trashCubes.length; i++) {
      roomRoot.remove(trashCubes[i].mesh);
      roomRoot.remove(trashCubes[i].shadowMesh);
    }
    trashCubes.length = 0;
    storedScrapVariants.length = 0;
    roomRoot.remove(edibleRingMesh);
    if (trashScoreboardScreen && trashScoreboardScreen.parent) {
      trashScoreboardScreen.parent.remove(trashScoreboardScreen);
    }
    if (trashChuteHoleMesh && trashChuteHoleMesh.parent) {
      trashChuteHoleMesh.parent.remove(trashChuteHoleMesh);
    }
    ownedMaterials.forEach((m) => m.dispose());
    ownedTextures.forEach((t) => t.dispose());
    ownedGeometries.forEach((g) => g.dispose());
  };

  return {
    root: roomRoot,
    spawnPos,
    scrapHoleCenter,
    floorY,
    bounds,
    spawnTrashCube,
    eatNearbyTrash,
    spitScrapCube,
    getTrashChuteMeshes: () => trashChuteMeshes,
    update,
    reset,
    getRecycledCount: () => recycledCount,
    getScrapCharges: () => storedScrapVariants.length,
    getActiveTrashCount,
    getTotalTrashCount,
    getMaxTrashCount: () => MAX_TRASH_CUBES,
    holeLightPos,
    getHoleLightIntensity: () => holeLightIntensity,
    dispose,
  };
}

export function createWaterBotScoreboardController(
  roomRoot: THREE.Object3D
): WaterBotScoreboardController {
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    name: 'ShootingScoreboardBodyMat',
    color: new THREE.Color('#1e293b'),
    roughness: 0.44,
    metalness: 0.62,
    envMapIntensity: 1.25,
  });
  ownedMaterials.push(bodyMat);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 424;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  ownedTextures.push(tex);

  const screenMat = new THREE.MeshBasicMaterial({
    name: 'ShootingScoreboardScreenMat',
    map: tex,
    color: new THREE.Color('#ffffff'),
  });
  ownedMaterials.push(screenMat);

  let scoreboardObj: THREE.Object3D | null = null;
  let screenMesh: THREE.Mesh | null = null;
  let lastSig = '';

  roomRoot.traverse((obj) => {
    const lower = (obj.name || '').toLowerCase();
    const compact = lower.replace(/[^a-z0-9]/g, '');
    if (
      compact === 'shootingscoreboard' ||
      (lower.includes('shooting') && lower.includes('scoreboard')) ||
      lower.includes('scoreboard')
    ) {
      scoreboardObj = obj;
      if (obj instanceof THREE.Mesh) {
        obj.material = bodyMat;
      }
    }
  });

  if (scoreboardObj) {
    roomRoot.updateMatrixWorld(true);
    const sbBox = new THREE.Box3().setFromObject(scoreboardObj);
    if (!sbBox.isEmpty()) {
      const sbCenter = new THREE.Vector3();
      const sbSize = new THREE.Vector3();
      sbBox.getCenter(sbCenter);
      sbBox.getSize(sbSize);
      const screenW = Math.max(4.5, sbSize.z * 0.91);
      const screenH = Math.max(3.5, sbSize.y * 0.89);
      const geo = new THREE.PlaneGeometry(screenW, screenH);
      ownedGeometries.push(geo);
      const plane = new THREE.Mesh(geo, screenMat);
      plane.name = 'shooting_scoreboard_screen';
      const localPos = new THREE.Vector3(sbBox.max.x + 0.04, sbCenter.y, sbCenter.z);
      roomRoot.worldToLocal(localPos);
      plane.position.copy(localPos);
      plane.rotation.y = Math.PI / 2; // Face +X toward the water-bot-range bay & lab observation window
      plane.userData.isHighlightHelper = true;
      plane.matrixAutoUpdate = false;
      plane.updateMatrix();
      roomRoot.add(plane);
      screenMesh = plane;
    }
  }

  const update = (snap: WaterBotScoreboardSnapshot) => {
    const total = Math.max(1, snap.totalDummies);
    const goalScore = Math.min(total, Math.max(snap.dummiesDown, snap.totalKnockdowns));
    const sig = `${goalScore}|${total}|${snap.totalKnockdowns}|${snap.attackMode}|${snap.certified ? 1 : 0}`;
    if (sig === lastSig) return;
    lastSig = sig;

    const w = 1024;
    const h = 848;
    const allCompleted = goalScore >= total;
    const accentMain = allCompleted || snap.certified ? '#fbbf24' : '#38bdf8';

    ctx.save();
    ctx.scale(canvas.width / w, canvas.height / h);

    // Background & outer border
    ctx.fillStyle = '#070d19';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accentMain;
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Header banner
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fillRect(46, 44, w - 92, 108);
    ctx.strokeStyle = allCompleted || snap.certified ? 'rgba(251, 191, 36, 0.7)' : 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(46, 44, w - 92, 108);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 38px "JetBrains Mono", monospace';
    ctx.fillText('SHOOTING SCOREBOARD', 74, 95);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText('WATERING BOT · CAMPO DE TIRO', 74, 132);

    // Status badge
    const badgeX = 710;
    const badgeY = 66;
    const badgeW = 244;
    const badgeH = 64;
    const statusLabel = allCompleted
      ? '¡COMPLETADO!'
      : snap.certified
        ? 'CERTIFICADO'
        : snap.totalKnockdowns > 0
          ? 'EN PRUEBA'
          : 'LISTO';
    const badgeBg = allCompleted || snap.certified
      ? 'rgba(245, 158, 11, 0.22)'
      : snap.totalKnockdowns > 0
        ? 'rgba(34, 197, 94, 0.2)'
        : 'rgba(56, 189, 248, 0.16)';
    const badgeBorder = allCompleted || snap.certified
      ? '#fbbf24'
      : snap.totalKnockdowns > 0
        ? '#4ade80'
        : '#38bdf8';
    ctx.fillStyle = badgeBg;
    ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    ctx.strokeStyle = badgeBorder;
    ctx.lineWidth = 3;
    ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);
    ctx.textAlign = 'center';
    ctx.fillStyle = badgeBorder;
    ctx.font = '800 23px "JetBrains Mono", monospace';
    ctx.fillText(statusLabel, badgeX + badgeW / 2, badgeY + 41);

    // Cumulative Objectives Panel
    ctx.fillStyle = 'rgba(10, 19, 34, 0.92)';
    ctx.fillRect(46, 172, w - 92, 260);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(46, 172, w - 92, 260);

    const barX = 78;
    const barW = w - 156;
    const progressRatio = Math.max(0, Math.min(1, goalScore / total));

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('OBJETIVOS DE TIRO COMPLETADOS', barX, 218);
    ctx.textAlign = 'right';
    ctx.fillStyle = allCompleted ? '#fbbf24' : '#38bdf8';
    ctx.font = '900 30px "JetBrains Mono", monospace';
    ctx.fillText(`${goalScore} / ${total} PUNTOS`, barX + barW, 220);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(barX, 238, barW, 34);
    ctx.fillStyle = allCompleted ? '#f59e0b' : '#06b6d4';
    ctx.fillRect(barX, 238, Math.round(barW * progressRatio), 34);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, 238, barW, 34);

    // Persistent objective milestone cards (never revert when targets stand back up)
    const milestoneCount = Math.min(3, total);
    const tGap = 20;
    const tW = Math.floor((barW - tGap * (milestoneCount - 1)) / milestoneCount);
    const tY = 294;
    const tH = 114;

    for (let idx = 0; idx < milestoneCount; idx++) {
      const achieved = goalScore >= idx + 1;
      const tx = barX + idx * (tW + tGap);
      ctx.fillStyle = achieved ? 'rgba(34, 197, 94, 0.16)' : 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(tx, tY, tW, tH);
      ctx.strokeStyle = achieved ? '#4ade80' : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(tx, tY, tW, tH);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.fillText(`OBJETIVO ${idx + 1}`, tx + tW / 2, tY + 34);

      ctx.fillStyle = achieved ? '#4ade80' : '#64748b';
      ctx.font = '900 30px "JetBrains Mono", monospace';
      ctx.fillText(achieved ? 'LOGRADO' : 'PENDIENTE', tx + tW / 2, tY + 74);

      ctx.fillStyle = achieved ? '#bbf7d0' : '#94a3b8';
      ctx.font = '600 15px "JetBrains Mono", monospace';
      ctx.fillText(
        achieved ? '+1 PUNTO CONSERVADO' : 'DERROTA UN BLANCO',
        tx + tW / 2,
        tY + 101
      );
    }

    // 3 Telemetry Cards
    const cardY = 456;
    const cardH = 224;
    const cardGap = 24;
    const cardW = Math.floor((w - 92 - cardGap * 2) / 3);
    const cards = [
      {
        title: 'OBJETIVO',
        value: `${goalScore}/${total}`,
        sub: allCompleted ? '¡META CUMPLIDA!' : `DERROTA ${total} BLANCOS`,
        accent: allCompleted ? '#fbbf24' : '#38bdf8',
      },
      {
        title: 'PUNTOS TOTALES',
        value: `${snap.totalKnockdowns}`,
        sub: snap.totalKnockdowns >= total ? 'META SUPERADA' : 'ACUMULADOS',
        accent: snap.totalKnockdowns >= total ? '#4ade80' : '#7dd3fc',
      },
      {
        title: 'MODO DE DISPARO',
        value: snap.attackMode === 'hose' ? 'CHORRO' : 'GLOBOS',
        sub: 'PULSA [Q] PARA CAMBIAR',
        accent: snap.attackMode === 'hose' ? '#22d3ee' : '#a78bfa',
      },
    ];

    cards.forEach((c, idx) => {
      const cx = 46 + idx * (cardW + cardGap);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.fillRect(cx, cardY, cardW, cardH);
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(cx, cardY, cardW, cardH);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.fillText(c.title, cx + cardW / 2, cardY + 46);

      ctx.fillStyle = c.accent;
      ctx.font = idx === 2 ? '900 50px "JetBrains Mono", monospace' : '900 70px "JetBrains Mono", monospace';
      ctx.fillText(c.value, cx + cardW / 2, cardY + 138);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText(c.sub, cx + cardW / 2, cardY + 194);
    });

    // Footer instruction bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(46, 704, w - 92, 92);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 704, w - 92, 92);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(
      'CLIC / [G] DISPARAR AGUA  ·  [Q] CHORRO / GLOBOS  ·  [R] REINICIAR MARCADOR',
      w / 2,
      758
    );

    ctx.restore();
    tex.needsUpdate = true;
  };

  // Initial render so screen is immediately crisp on mount
  update({
    targets: [],
    dummiesDown: 0,
    totalDummies: 3,
    totalKnockdowns: 0,
    attackMode: 'hose',
    certified: false,
  });

  const dispose = () => {
    if (screenMesh && screenMesh.parent) {
      screenMesh.parent.remove(screenMesh);
    }
    ownedMaterials.forEach((m) => m.dispose());
    ownedTextures.forEach((t) => t.dispose());
    ownedGeometries.forEach((g) => g.dispose());
  };

  return { update, dispose };
}
