import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ModelItem } from '../data/models';
import { sound } from '../utils/audio';
import { getSharedGltfLoader, loadGlbCached } from '../utils/fastGltfLoader';
import { computeAdaptiveFov, subscribeDprChange } from '../utils/viewport';
import {
  resolveAndPairSpawners,
  alignObjectToWorldPosition,
  SpawnerEntry,
} from '../utils/spawnerSystem';
import { buildOverheadRailAssembly } from '../utils/railGeometry';
import {
  createDeskSelectButton,
  DeskSelectButtonRig,
  createWaterJetRig,
  WaterJetRig,
  createPedestalBeacon,
  PedestalBeaconRig,
} from '../utils/deskControls';
import {
  CERTIFIABLE_UNIT_MAP,
  CertifiableUnitId,
  LabCertificationState,
  createEmptyCertificationState,
  getLabRankInfo,
  isCertifiableUnitId,
} from '../utils/certificationProgress';
import {
  createDeskCalibrationRig,
  DeskCalibrationRig,
  createFloorEnergyConduit,
  FloorEnergyConduitRig,
  createCertificationTrophyRack,
  CertificationTrophyRackRig,
  createRailCertifiedHalos,
  RailCertifiedHalosRig,
  createDeskGuideArrows,
  DeskGuideArrowsRig,
} from '../utils/labGamification3D';
import type { DataSlateScreenController } from '../utils/dataSlateTextures';
import { buildBallBotQuadrupedRig, BallBotQuadrupedRig } from '../utils/ballBotQuadruped';
import { createBallBotRaceSphereMaterial } from '../utils/ballBotRaceTexture';
import { applyDoorTouchScreenTexture, DoorTouchScreenController } from '../utils/doorTouchScreen';
import { createCautionScreenAssembly, CautionScreenAssembly } from '../utils/cautionScreen';
import {
  createUnderConstructionSign,
  UnderConstructionSignAssembly,
} from '../utils/underConstructionSign';
import {
  FPS_SCAN_SAMPLE_MS,
  FPS_SCAN_WARMUP_MS,
  FPS_SCAN_ZONES,
  FpsScanProgress,
  FpsScanZoneResult,
  summarizeFpsSamples,
} from '../utils/fpsScanner';
import { applyWhiteBoardTexturesAndUVs } from '../utils/whiteBoardTextures';
import {
  createCyberpunkCableMaterial,
  createIntactLavaLampMaterial,
  createDeskDirectionButtonMaterial,
  createFanPropMaterials,
} from '../utils/cyberpunkTextures';
import {
  applyCyberpunkGrimeToMaterial,
  createMainLabGrimeDecor,
  type GrimeSurfaceRole,
} from '../utils/cyberpunkGrime';
import { createRailPortalMaterial } from '../utils/railPortalShader';
import {
  ActiveWaterBalloon,
  ActiveWaterSplash,
  TargetDummyState,
  WaterHoseDropletSystem,
  createWaterBalloonMesh,
  createWaterSplashBurst,
  createWaterHoseDropletSystem,
  updateWaterHoseDroplets,
  spawnWaterBalloonBurstDroplets,
  spawnWaterBalloonTrailDroplet,
  disposeBalloonGroup,
  disposeSplashBurst,
  disposeWaterHoseDroplets,
  buildTargetDummyState,
  updateTargetDummyTransform,
} from '../utils/waterAttacks';

import {
  TrainingRoomController,
  TrashCollectionController,
  WaterBotScoreboardController,
  prepareTrainingRoom,
  prepareTrashCollectionRoom,
  createWaterBotScoreboardController,
} from '../utils/roomInteractions';
import {
  rigWateringBotRotors,
  updateWateringBotRotors,
  WateringBotRotorRig,
} from '../utils/wateringBotRig';
import { applyWateringBotTextures } from '../utils/wateringBotTexture';
import {
  buildLevelCollisionWorld,
  movePlayerWithCollisions,
  LevelCollisionWorld,
  DynamicCylinderObstacle,
} from '../utils/levelCollision';
import {
  prepareRacingRoom,
  RacingRoomController,
} from '../utils/racingRoom';
import {
  createWindowLoadingScreenController,
  WindowLoadingScreenController,
} from '../utils/windowLoadingScreen';
import { StartupLoadState } from './StartupLoadingScreen';

function isObjectEffectivelyVisible(obj: THREE.Object3D | null): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (!curr.visible) return false;
    curr = curr.parent;
  }
  return true;
}

export type RoomUnitId = 'watering-bot' | 'minotaur' | 'trash-man' | 'ball-bot';

const MODEL_TO_ROOM_MAP: Record<string, { roomId: string; roomLabel: string }> = {
  'watering-bot': { roomId: 'water-bot-range', roomLabel: 'water-bot-range' },
  'minotaur': { roomId: 'training-room', roomLabel: 'training room2' },
  'trash-man': { roomId: 'trash-collection', roomLabel: 'trash collection' },
  'ball-bot': { roomId: 'racing-room', roomLabel: 'racing room' },
};

function isWalkableFloorMesh(mesh: THREE.Mesh): boolean {
  const lowerName = mesh.name.toLowerCase();
  const compact = lowerName.replace(/[.\s_-]+/g, '');
  if (compact === 'floor003' || compact === 'floor004' || lowerName.includes('roof')) {
    return false;
  }
  const matchesFloorName =
    compact === 'cube002' ||
    lowerName.includes('floor') ||
    lowerName.includes('ground');
  if (!matchesFloorName) return false;

  (mesh.parent ?? mesh).updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh);
  return box.max.y < 3.0;
}

// Consistent elevated camera eye height matching the 3x-scaled laboratory architecture
const PLAYER_EYE_HEIGHT = 5.8;

/**
 * Counts the total triangles across all visible meshes currently active in the scene,
 * independent of camera frustum/orientation so the HUD Poly counter remains stable
 * while rotating the camera and only changes when models or rooms are loaded/toggled.
 */
function countTotalVisiblePolys(rootObj: THREE.Object3D): number {
  let total = 0;
  rootObj.traverseVisible((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry;
    if (!geom) return;
    const tris = geom.index
      ? geom.index.count / 3
      : geom.attributes?.position
        ? geom.attributes.position.count / 3
        : 0;
    if (tris <= 0) return;
    const instances = obj instanceof THREE.InstancedMesh ? obj.count : 1;
    total += tris * instances;
  });
  return Math.round(total);
}

export type LightingPreset = 'standard' | 'alert' | 'sterile' | 'amber';
export type MaterialFinish = 'default' | 'titanium' | 'gold' | 'stealth' | 'wireframe';
export type ViewMode = 'walk' | 'orbit';
export type DoorAnimationStyle = 'downward' | 'iris';
export type ControlMode = 'lab' | 'bot';
export type BotAttackMode = 'hose' | 'balloon';

export interface CameraPreset {
  name: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface RailState {
  isMoving: boolean;
  direction: 'left' | 'right' | 'idle';
  totalClicks: number;
  currentProgress: number;
  targetProgress: number;
  holdingDirection: 'left' | 'right' | null;
}

export interface WateringBotState {
  active: boolean;
  loading: boolean;
  docked: boolean;
  targetPulli: 'pulli-1' | 'pulli-2';
}

export interface DockedUnitState {
  active: boolean;
  loading: boolean;
  docked: boolean;
}

export interface DeskSelectionState {
  frontModelId: string | null;
  frontModelLabel: string;
  selectedTargetId: string | null;
  selectedTargetLabel: string | null;
  activeRoomId: string | null;
  activeRoomLabel: string | null;
}

export interface PilotState {
  controlMode: ControlMode;
  canUsePedestal: boolean;
  nearPedestal: boolean;
  spraying: boolean;
  attackMode: BotAttackMode;
  targetsHit: number;
  dummiesDown: number;
  totalDummies: number;
  activeUnitId?: RoomUnitId | null;
  activeRoomLabel?: string | null;
  primaryCounterLabel?: string;
  primaryCounterValue?: number;
  primaryCounterTotal?: number;
  scrapCharges?: number;
  totalTrashCount?: number;
  maxTrashCount?: number;
  raceLap?: number;
  raceSpeedKmh?: number;
  raceOnTrack?: boolean;
  raceBoosts?: number;
  ballOnTeleporter?: boolean;
  minotaurEnemyDefeated?: boolean;
  nearRedoButton?: boolean;
  nearBrickFix?: boolean;
}

export interface RailController {
  triggerStep: (dir: 'left' | 'right') => void;
  startHold: (dir: 'left' | 'right') => void;
  stopHold: () => void;
  focusControlPanel: () => void;
  callWateringBot: (pulliTarget?: 'pulli-1' | 'pulli-2') => void;
  dismissWateringBot: () => void;
  callBallBot: () => void;
  dismissBallBot: () => void;
  callMinotaur: () => void;
  dismissMinotaur: () => void;
  callGuardianSpire: () => void;
  dismissGuardianSpire: () => void;
  callTrashMan: () => void;
  dismissTrashMan: () => void;
  callWhiteBoard: () => void;
  dismissWhiteBoard: () => void;
  focusWhiteBoard: () => void;
  selectFrontModel: () => void;
  startCalibrationHold: (source?: 'pointer' | 'key') => void;
  stopCalibrationHold: () => void;
  clearTargetSelection: () => void;
  enterBotControlMode: () => void;
  exitBotControlMode: () => void;
  setBotAttackMode: (mode: BotAttackMode) => void;
  resetTargetDummies: () => void;
  dispenseTrashChute: () => void;
  teleportBallBot: () => void;
  setMobileMove: (x: number, y: number, sprint?: boolean) => void;
  setMobileVertical: (v: number) => void;
  applyMobileLook: (dx: number, dy: number) => void;
  triggerMobileJump: () => void;
  triggerMobilePrimaryDown: () => void;
  triggerMobilePrimaryUp: () => void;
  triggerMobileSecondary: () => void;
  triggerMobileContextAction: () => void;
  startFpsScan: () => void;
  cancelFpsScan: () => void;
}

export interface RailItem {
  name: string;
  mesh: THREE.Object3D;
  initialU: number;
  baseElevation: number;
  baseRotY: number;
}

export interface ButtonItem {
  mesh: THREE.Object3D;
  restingPos: THREE.Vector3;
  mat?: THREE.MeshStandardMaterial;
}

interface LabCanvasProps {
  currentModel: ModelItem;
  viewMode: ViewMode;
  onToggleViewMode: () => void;
  lightingPreset: LightingPreset;
  materialFinish: MaterialFinish;
  wireframe: boolean;
  explodedProgress: number; // 0 to 1
  autoRotate: boolean;
  rotateSpeed: number;
  doorOpen: boolean;
  onSetDoorOpen?: (open: boolean) => void;
  doorAnimationStyle?: DoorAnimationStyle;
  onToggleDoorAnimationStyle?: () => void;
  cameraPresetTarget: CameraPreset | null;
  onModelLoaded?: (stats: { polyCount: number; meshCount: number; vertexCount: number; dimensions: string }) => void;
  onObjectSelected?: (name: string, info: string) => void;
  onClearCameraPreset?: () => void;
  respawnTrigger?: number;
  railControllerRef?: React.MutableRefObject<RailController | null>;
  onRailStateChange?: (state: RailState) => void;
  onWateringBotStateChange?: (state: WateringBotState) => void;
  onBallBotStateChange?: (state: DockedUnitState) => void;
  onMinotaurStateChange?: (state: DockedUnitState) => void;
  onGuardianSpireStateChange?: (state: DockedUnitState) => void;
  onTrashManStateChange?: (state: DockedUnitState) => void;
  onWhiteBoardStateChange?: (state: DockedUnitState) => void;
  onDeskSelectionStateChange?: (state: DeskSelectionState) => void;
  onPilotStateChange?: (state: PilotState) => void;
  certificationState?: LabCertificationState;
  onUnitCalibrated?: (unitId: CertifiableUnitId) => void;
  onStartupLoadStateChange?: (state: StartupLoadState) => void;
  mobileControlsEnabled?: boolean;
  onFpsScanProgress?: (progress: FpsScanProgress) => void;
  onFpsScanComplete?: (results: FpsScanZoneResult[]) => void;
}

export const LabCanvas: React.FC<LabCanvasProps> = ({
  currentModel,
  viewMode,
  onToggleViewMode,
  lightingPreset,
  materialFinish,
  wireframe,
  explodedProgress,
  autoRotate,
  rotateSpeed,
  doorOpen,
  onSetDoorOpen,
  doorAnimationStyle = 'iris',
  onToggleDoorAnimationStyle,
  cameraPresetTarget,
  onModelLoaded,
  onObjectSelected,
  onClearCameraPreset,
  respawnTrigger = 0,
  railControllerRef,
  onRailStateChange,
  onWateringBotStateChange,
  onBallBotStateChange,
  onMinotaurStateChange,
  onGuardianSpireStateChange,
  onTrashManStateChange,
  onWhiteBoardStateChange,
  onDeskSelectionStateChange,
  onPilotStateChange,
  certificationState,
  onUnitCalibrated,
  onStartupLoadStateChange,
  mobileControlsEnabled = false,
  onFpsScanProgress,
  onFpsScanComplete,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [, setLoading] = useState<boolean>(true);
  const loadingRef = useRef<boolean>(true);
  const onStartupLoadStateChangeRef = useRef(onStartupLoadStateChange);
  onStartupLoadStateChangeRef.current = onStartupLoadStateChange;
  const onFpsScanProgressRef = useRef(onFpsScanProgress);
  onFpsScanProgressRef.current = onFpsScanProgress;
  const onFpsScanCompleteRef = useRef(onFpsScanComplete);
  onFpsScanCompleteRef.current = onFpsScanComplete;
  const mobileControlsEnabledRef = useRef<boolean>(mobileControlsEnabled);
  mobileControlsEnabledRef.current = mobileControlsEnabled;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [, setSpawnerEntries] = useState<SpawnerEntry[]>([]);
  const [isPointerLocked, setIsPointerLocked] = useState<boolean>(false);
  const [activeZoneName, setActiveZoneName] = useState<string>('Arrival Corridor');
  const [isBotControlMode, setIsBotControlMode] = useState<boolean>(false);
  const [botAttackModeUi, setBotAttackModeUi] = useState<BotAttackMode>('hose');
  const [pilotUnitUi, setPilotUnitUi] = useState<RoomUnitId | null>(null);
  const [trashScrapChargesUi, setTrashScrapChargesUi] = useState<number>(0);
  const [trashTotalCountUi, setTrashTotalCountUi] = useState<number>(1);
  const [raceSpeedUi, setRaceSpeedUi] = useState<number>(0);
  const [raceLapUi, setRaceLapUi] = useState<number>(1);
  const [raceOnTrackUi, setRaceOnTrackUi] = useState<boolean>(false);
  const [ballOnTeleporterUi, setBallOnTeleporterUi] = useState<boolean>(false);
  const [raceBoostsUi, setRaceBoostsUi] = useState<number>(0);
  const [racingRoomLoadingUi, setRacingRoomLoadingUi] = useState<boolean>(false);
  const [minotaurCombatUi, setMinotaurCombatUi] = useState<{
    minotaurHp: number;
    minotaurMaxHp: number;
    enemyHp: number;
    enemyMaxHp: number;
    enemyAlive: boolean;
    enemyCrumbled: boolean;
    playerInArena: boolean;
    nearRedoButton: boolean;
    nearBrickFix: boolean;
    minotaurHitFlash: number;
    fightElapsedSeconds: number;
    fightAttempts: number;
    victoryRecorded: boolean;
    victoryHpRemaining: number | null;
    victoryTimeSeconds: number | null;
    victoryAttempts: number | null;
  }>({
    minotaurHp: 100,
    minotaurMaxHp: 100,
    enemyHp: 500,
    enemyMaxHp: 500,
    enemyAlive: true,
    enemyCrumbled: false,
    playerInArena: false,
    nearRedoButton: false,
    nearBrickFix: false,
    minotaurHitFlash: 0,
    fightElapsedSeconds: 0,
    fightAttempts: 0,
    victoryRecorded: false,
    victoryHpRemaining: null,
    victoryTimeSeconds: null,
    victoryAttempts: null,
  });
  const trainingHudSyncTimerRef = useRef<number>(0);

  // Three.js core references
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loadedModelGroupRef = useRef<THREE.Group | null>(null);
  const raceTrackCulledLabChildrenRef = useRef<Set<THREE.Object3D>>(new Set());
  const originalMeshTransformsRef = useRef<Map<THREE.Mesh, { pos: THREE.Vector3; origMat: THREE.Material | THREE.Material[] }>>(new Map());
  const doorPanelsRef = useRef<Map<string, { mesh: THREE.Object3D; closedPos: THREE.Vector3; openOffset: THREE.Vector3 }>>(new Map());
  const floorMeshesRef = useRef<THREE.Mesh[]>([]);
  const levelCollisionRef = useRef<LevelCollisionWorld | null>(null);
  const targetDummiesRef = useRef<THREE.Object3D[]>([]);
  const playerModelNodesRef = useRef<THREE.Object3D[]>([]);
  const spawnerEntriesRef = useRef<SpawnerEntry[]>([]);

  // Player state and spawn reference
  // Default fallback is grounded at corridor floor level below player-spawn
  const playerSpawnPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0.86027, 0.0073, 39.47035));
  const playerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0.86027, 0.0073, 39.47035));
  const lastGroundYRef = useRef<number>(0.0073);
  const playerVelocityRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const playerYawRef = useRef<number>(0); // Yaw 0 looks along -Z down the corridor toward the door
  const playerPitchRef = useRef<number>(0);
  const keysDownRef = useRef<{ [k: string]: boolean }>({});
  const mobileInputRef = useRef<{
    moveX: number;
    moveY: number;
    sprint: boolean;
    vertical: number;
    boostHeld: boolean;
  }>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    vertical: 0,
    boostHeld: false,
  });
  const isGroundedRef = useRef<boolean>(true);
  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;

  // Proximity door trigger tracking
  const autoDoorStateRef = useRef<boolean>(false);
  const triggerBoxRef = useRef<THREE.Box3 | null>(null);
  const triggerMeshRef = useRef<THREE.Object3D | null>(null);
  const doorOpenRef = useRef<boolean>(doorOpen);
  doorOpenRef.current = doorOpen;
  const onSetDoorOpenRef = useRef(onSetDoorOpen);
  onSetDoorOpenRef.current = onSetDoorOpen;
  const doorAnimationStyleRef = useRef<DoorAnimationStyle>(doorAnimationStyle);
  doorAnimationStyleRef.current = doorAnimationStyle;

  // Lighting references (lean shader budget: 1 Hemi + 2 Dir + 3 Spot + 2 Room Point)
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const roomPrimaryLightRef = useRef<THREE.PointLight | null>(null);
  const roomSecondaryLightRef = useRef<THREE.PointLight | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const playerFlashlightRef = useRef<THREE.SpotLight | null>(null);
  const overheadSpotsRef = useRef<THREE.SpotLight[]>([]);
  const shadowDirtyRef = useRef<boolean>(true);
  const shadowTargetModeRef = useRef<'lab' | 'room' | null>(null);
  const animatedPropEffectsRef = useRef<{
    timeUniforms: Array<{ value: number }>;
    fanBlades: Array<{ obj: THREE.Object3D; speed: number; phase: number; sputter: boolean }>;
    disposables: Array<THREE.Material | THREE.Texture | THREE.BufferGeometry>;
  }>({
    timeUniforms: [],
    fanBlades: [],
    disposables: [],
  });
  const railPortalPulsesRef = useRef<{
    entry: { value: number } | null;
    exit: { value: number } | null;
  }>({ entry: null, exit: null });

  // Animation transition state
  const targetCamPosRef = useRef<THREE.Vector3 | null>(null);
  const targetLookAtRef = useRef<THREE.Vector3 | null>(null);
  const doorAnimStateRef = useRef<number>(0);

  // GPU Bio-Dust Particles (zero CPU buffer uploads per frame)
  const particlesRef = useRef<THREE.Points | null>(null);
  const particleTimeUniformRef = useRef<{ value: number }>({ value: 0 });

  // Automatic 7-zone FPS Scanner state
  const fpsScanPilotOverrideRef = useRef<boolean>(false);
  const fpsScanRef = useRef<{
    active: boolean;
    zoneIndex: number;
    phase: 'loading' | 'warmup' | 'sampling';
    phaseStartMs: number;
    lastFrameMs: number;
    frameDeltasMs: number[];
    trianglesSum: number;
    drawCallsSum: number;
    results: FpsScanZoneResult[];
    savedState: {
      controlMode: ControlMode;
      activeRoomId: string | null;
      camPos: THREE.Vector3;
      camQuat: THREE.Quaternion;
      controlsTarget: THREE.Vector3;
      playerPos: THREE.Vector3;
      playerYaw: number;
      playerPitch: number;
    } | null;
  }>({
    active: false,
    zoneIndex: 0,
    phase: 'warmup',
    phaseStartMs: 0,
    lastFrameMs: 0,
    frameDeltasMs: [],
    trianglesSum: 0,
    drawCallsSum: 0,
    results: [],
    savedState: null,
  });

  // =========================================================================
  // RAIL CAROUSEL DEFINITION & REFS (start chain -> end chain)
  // =========================================================================
  const RAIL_CURVE_POINTS = [
    new THREE.Vector3(41.234, 0, -8.524), // start chain
    new THREE.Vector3(40.067, 0, -8.731), // pulli-3
    new THREE.Vector3(39.159, 0, -8.619), // lab-tube.1
    new THREE.Vector3(35.453, 0, -7.435), // pulli-2
    new THREE.Vector3(33.902, 0, -1.329), // pulli-1
    new THREE.Vector3(35.113, 0, 4.014),  // lab-tube.3
    new THREE.Vector3(39.816, 0, 5.212),  // lab-tube.4
    new THREE.Vector3(41.977, 0, 5.269),  // end chain
  ];
  const railCurveRef = useRef<THREE.CatmullRomCurve3>(
    new THREE.CatmullRomCurve3(RAIL_CURVE_POINTS, false, 'catmullrom', 0.5)
  );

  const RAIL_STEP_DURATION = 0.85; // Snappy, smooth ~0.85s glide per station
  const DEFAULT_RAIL_STEP_DELTA = 1 / 5; // 5 evenly spaced carriers along the rail loop

  const railObjectsRef = useRef<RailItem[]>([]);
  const deskFocusURef = useRef<number>(0.5);
  const deskFocusPointRef = useRef<THREE.Vector3>(new THREE.Vector3(33.902, 0, -0.656));
  const leftButtonRef = useRef<ButtonItem | null>(null);
  const rightButtonRef = useRef<ButtonItem | null>(null);
  const railTargetProgressRef = useRef<number>(0);
  const railCurrentProgressRef = useRef<number>(0);
  const holdingButtonRef = useRef<'left' | 'right' | null>(null);
  const holdDurationRef = useRef<number>(0);
  const lastCompletedHoldClicksRef = useRef<number>(0);
  const totalClicksRef = useRef<number>(0);
  const railHumCooldownRef = useRef<number>(0);

  // Watering Bot attachment to ONE pulli (follows pulli rules without rotation)
  const wateringBotGroupRef = useRef<THREE.Group | null>(null);
  const wateringBotCacheRef = useRef<THREE.Group | null>(null);
  const wateringBotActiveRef = useRef<boolean>(false);
  const wateringBotLoadingRef = useRef<boolean>(false);
  const wateringBotDockedRef = useRef<boolean>(false);
  const wateringBotReturningHomeRef = useRef<boolean>(false);
  const wateringBotTargetPulliRef = useRef<'pulli-1' | 'pulli-2'>('pulli-1');
  const wateringBotApproachRef = useRef<number>(0);
  const wateringBotHomePosRef = useRef<THREE.Vector3>(new THREE.Vector3(9.891, 4.406, -20.756));
  const wateringBotStartPosRef = useRef<THREE.Vector3>(new THREE.Vector3(9.891, 4.406, -20.756));
  // Dynamically computed centered clamp offset below pulli bottom yoke (no clipping or off-center hang)
  const wateringBotHookOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, -3.0, 0));
  const botTargetPosTempRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const dockedWateringBotRotorRigRef = useRef<WateringBotRotorRig | null>(null);

  // Ball Bot attachment to pulli-2
  const ballBotGroupRef = useRef<THREE.Group | null>(null);
  const ballBotCacheRef = useRef<THREE.Group | null>(null);
  const ballBotActiveRef = useRef<boolean>(false);
  const ballBotLoadingRef = useRef<boolean>(false);
  const ballBotDockedRef = useRef<boolean>(false);
  const ballBotApproachRef = useRef<number>(0);
  const ballBotStartPosRef = useRef<THREE.Vector3>(new THREE.Vector3(24.0, 4.8, -4.0));
  const ballBotHookOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, -3.0, 0));
  const ballBotTargetPosTempRef = useRef<THREE.Vector3>(new THREE.Vector3());

  // Minotaur containment attachment inside lab-tube.3
  const minotaurGroupRef = useRef<THREE.Group | null>(null);
  const minotaurCacheRef = useRef<THREE.Group | null>(null);
  const minotaurActiveRef = useRef<boolean>(false);
  const minotaurLoadingRef = useRef<boolean>(false);
  const minotaurDockedRef = useRef<boolean>(false);
  const minotaurApproachRef = useRef<number>(0);
  const minotaurStartPosRef = useRef<THREE.Vector3>(new THREE.Vector3(26.0, 3.8, 3.0));
  const minotaurTubeOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const minotaurTargetPosTempRef = useRef<THREE.Vector3>(new THREE.Vector3());

  // Guardian Spire containment attachment inside lab-tube.4
  const guardianSpireGroupRef = useRef<THREE.Group | null>(null);
  const guardianSpireCacheRef = useRef<THREE.Group | null>(null);
  const guardianSpireActiveRef = useRef<boolean>(false);
  const guardianSpireLoadingRef = useRef<boolean>(false);
  const guardianSpireDockedRef = useRef<boolean>(false);
  const guardianSpireApproachRef = useRef<number>(0);
  const guardianSpireStartPosRef = useRef<THREE.Vector3>(new THREE.Vector3(26.5, 4.0, 5.0));
  const guardianSpireTubeOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.38, 0));
  const guardianSpireTargetPosTempRef = useRef<THREE.Vector3>(new THREE.Vector3());

  // Trash-Man attachment to pulli-3
  const trashManGroupRef = useRef<THREE.Group | null>(null);
  const trashManCacheRef = useRef<THREE.Group | null>(null);
  const trashManActiveRef = useRef<boolean>(false);
  const trashManLoadingRef = useRef<boolean>(false);
  const trashManDockedRef = useRef<boolean>(false);
  const trashManApproachRef = useRef<number>(0);
  const trashManStartPosRef = useRef<THREE.Vector3>(new THREE.Vector3(25.5, 4.5, -7.5));
  const trashManHookOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, -3.0, 0));
  const trashManTargetPosTempRef = useRef<THREE.Vector3>(new THREE.Vector3());

  // White Board ("white board.glb" at "white board spawner") refs & state
  const whiteBoardGroupRef = useRef<THREE.Object3D | null>(null);
  const whiteBoardCacheRef = useRef<THREE.Group | null>(null);
  const whiteBoardSpawnerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(-6.300248, -0.087666, 5.659487));
  const whiteBoardActiveRef = useRef<boolean>(false);
  const whiteBoardLoadingRef = useRef<boolean>(false);
  const whiteBoardDockedRef = useRef<boolean>(false);
  const onWhiteBoardStateChangeRef = useRef(onWhiteBoardStateChange);
  onWhiteBoardStateChangeRef.current = onWhiteBoardStateChange;

  // Desk Selection Button & Model <-> Room Registry ("cuando no hay modelos seleccionados, la sala está vacía")
  const selectButtonRigRef = useRef<DeskSelectButtonRig | null>(null);
  const deskCalibrationRigRef = useRef<DeskCalibrationRig | null>(null);
  const floorConduitRigRef = useRef<FloorEnergyConduitRig | null>(null);
  const deskGuideArrowsRigRef = useRef<DeskGuideArrowsRig | null>(null);
  const trophyRackRigRef = useRef<CertificationTrophyRackRig | null>(null);
  const railCertifiedHalosRef = useRef<RailCertifiedHalosRig | null>(null);
  const calibrationHoldActiveRef = useRef<boolean>(false);
  const calibrationAutoChargeRef = useRef<boolean>(false);
  const calibrationHoldStartTimeRef = useRef<number>(0);
  const calibrationProgressRef = useRef<number>(0);
  const calibrationLastTickBucketRef = useRef<number>(-1);
  const lastAlignedUnitIdRef = useRef<string | null>(null);
  const certificationStateRef = useRef<LabCertificationState>(
    certificationState ?? createEmptyCertificationState()
  );
  certificationStateRef.current = certificationState ?? certificationStateRef.current;
  const onUnitCalibratedRef = useRef(onUnitCalibrated);
  onUnitCalibratedRef.current = onUnitCalibrated;
  const deskCenterZRef = useRef<number>(-0.551);
  const roomRegistryRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const waterRangeScoreboardCtrlRef = useRef<WaterBotScoreboardController | null>(null);
  const waterRangeKnockdownsRef = useRef<number>(0);
  const selectedTargetIdRef = useRef<string | null>(null);
  const selectedTargetLabelRef = useRef<string | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const lastFrontModelIdRef = useRef<string | null>(null);

  // Generated Room Model + Control Pedestal Pilot System
  const onPilotStateChangeRef = useRef(onPilotStateChange);
  onPilotStateChangeRef.current = onPilotStateChange;
  const onObjectSelectedRef = useRef(onObjectSelected);
  onObjectSelectedRef.current = onObjectSelected;

  const roomBotGroupRef = useRef<THREE.Group | null>(null);
  const roomBotWaterJetRef = useRef<WaterJetRig | null>(null);
  const roomBotRotorRigRef = useRef<WateringBotRotorRig | null>(null);
  const roomBotCacheRef = useRef<
    Partial<
      Record<
        RoomUnitId,
        {
          group: THREE.Group;
          waterJetRig?: WaterJetRig | null;
          rotorRig?: WateringBotRotorRig | null;
          minotaurRefs?: {
            inner: THREE.Object3D;
            innerRestY: number;
            leftArmPivot: THREE.Group | null;
            rightArmPivot: THREE.Group | null;
            leftArmRestPos: THREE.Vector3;
            rightArmRestPos: THREE.Vector3;
            leftLegPivot: THREE.Group | null;
            rightLegPivot: THREE.Group | null;
            leftLegRestPos: THREE.Vector3;
            rightLegRestPos: THREE.Vector3;
            legSpanLocal: number;
          };
          trashRefs?: {
            saws: THREE.Object3D[];
            faceNode: THREE.Object3D | null;
            faceRestRotX: number;
            mouthNode: THREE.Object3D | null;
            mouthRestRotX: number;
            inner: THREE.Object3D;
            innerRestY: number;
            lHip: THREE.Object3D | null;
            rHip: THREE.Object3D | null;
            lKnee: THREE.Object3D | null;
            rKnee: THREE.Object3D | null;
            lFoot: THREE.Object3D | null;
            rFoot: THREE.Object3D | null;
            legRestRotX: {
              lHip: number;
              rHip: number;
              lKnee: number;
              rKnee: number;
              lFoot: number;
              rFoot: number;
            };
          };
          ballRefs?: {
            spinPivot: THREE.Group;
            quadrupedRig: BallBotQuadrupedRig | null;
          };
        }
      >
    >
  >({});
  const wateringBotFlightInputRef = useRef<{
    forward: number;
    strafe: number;
    vertical: number;
    yawRate: number;
  }>({ forward: 0, strafe: 0, vertical: 0, yawRate: 0 });
  const wateringBotPrevYawRef = useRef<number>(Math.PI);
  const roomBotSpawnedRef = useRef<boolean>(false);
  const roomUnitKindRef = useRef<RoomUnitId | null>(null);
  const roomUnitVelYRef = useRef<number>(0);
  const roomUnitActionTimerRef = useRef<number>(0);
  const roomUnitActionKindRef = useRef<'primary' | 'secondary'>('primary');
  const roomUnitActionCooldownRef = useRef<number>(0);
  const roomUnitSawNodesRef = useRef<THREE.Object3D[]>([]);
  const roomUnitFaceNodeRef = useRef<THREE.Object3D | null>(null);
  const roomUnitFaceRestRotXRef = useRef<number>(0);
  const roomUnitMouthNodeRef = useRef<THREE.Object3D | null>(null);
  const roomUnitMouthRestRotXRef = useRef<number>(0);
  const trashActionDurationRef = useRef<number>(0.48);
  const trashInnerRef = useRef<THREE.Object3D | null>(null);
  const trashInnerRestYRef = useRef<number>(0);
  const trashLeftHipRef = useRef<THREE.Object3D | null>(null);
  const trashRightHipRef = useRef<THREE.Object3D | null>(null);
  const trashLeftKneeRef = useRef<THREE.Object3D | null>(null);
  const trashRightKneeRef = useRef<THREE.Object3D | null>(null);
  const trashLeftFootRef = useRef<THREE.Object3D | null>(null);
  const trashRightFootRef = useRef<THREE.Object3D | null>(null);
  const trashLegRestRotXRef = useRef({
    lHip: 0,
    rHip: 0,
    lKnee: 0,
    rKnee: 0,
    lFoot: 0,
    rFoot: 0,
  });
  const trashWalkCycleRef = useRef<number>(0);
  const trashWalkBlendRef = useRef<number>(0);
  const trashIsMovingRef = useRef<boolean>(false);
  const trashIsSprintingRef = useRef<boolean>(false);
  const minotaurInnerRef = useRef<THREE.Object3D | null>(null);
  const minotaurInnerRestYRef = useRef<number>(0);
  const minotaurLeftArmPivotRef = useRef<THREE.Group | null>(null);
  const minotaurRightArmPivotRef = useRef<THREE.Group | null>(null);
  const minotaurLeftArmRestPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const minotaurRightArmRestPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const minotaurLeftLegPivotRef = useRef<THREE.Group | null>(null);
  const minotaurRightLegPivotRef = useRef<THREE.Group | null>(null);
  const minotaurLeftLegRestPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const minotaurRightLegRestPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const minotaurLegSpanLocalRef = useRef<number>(7.0);
  const minotaurPunchHandRef = useRef<'right' | 'left'>('right');
  const minotaurActionDurationRef = useRef<number>(0.36);
  const minotaurSurgeTimerRef = useRef<number>(0);
  const minotaurSurgeDurationRef = useRef<number>(0.48);
  const minotaurSurgeSpeedRef = useRef<number>(0);
  const minotaurSurgeDirRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, -1));
  const minotaurSurgeIsDashRef = useRef<boolean>(false);
  const minotaurSurgeHitCooldownRef = useRef<number>(0);
  const minotaurWalkCycleRef = useRef<number>(0);
  const minotaurWalkBlendRef = useRef<number>(0);
  const minotaurIsMovingRef = useRef<boolean>(false);
  const minotaurIsSprintingRef = useRef<boolean>(false);
  const trainingRoomCtrlRef = useRef<TrainingRoomController | null>(null);
  const trashCollectionCtrlRef = useRef<TrashCollectionController | null>(null);
  const trashRoomLoadingRef = useRef<boolean>(false);
  const trashRoomReadyCallbacksRef = useRef<Array<() => void>>([]);
  const roomSpawnerWorldPosRef = useRef<THREE.Vector3>(new THREE.Vector3(10.11, 0.26, -13.73));
  const trashAimCamDirRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, -1));
  const trashAimTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const trashAimMouthRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const trashForwardTmpRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, -1));
  const trashSpitAimTmpRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, -1));
  const racingRoomCtrlRef = useRef<RacingRoomController | null>(null);
  const racingRoomLoadingRef = useRef<boolean>(false);
  const racingRoomReadyCallbacksRef = useRef<Array<() => void>>([]);
  const lastRaceHudRef = useRef<{
    speed: number;
    lap: number;
    onTrack: boolean;
    onTeleporter: boolean;
    boosts: number;
  }>({ speed: -1, lap: -1, onTrack: false, onTeleporter: false, boosts: -1 });
  const lastTrainingHudKeyRef = useRef<string>('');
  const ballRoomVelRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const ballSpinPivotRef = useRef<THREE.Object3D | null>(null);
  const ballQuadrupedRigRef = useRef<BallBotQuadrupedRig | null>(null);
  const ballIsGroundedRef = useRef<boolean>(true);
  const ballBoostDashQueuedRef = useRef<boolean>(false);
  const ballJumpQueuedRef = useRef<boolean>(false);
  const ballHudSyncTimerRef = useRef<number>(0);
  const fpsValueRef = useRef<HTMLSpanElement | null>(null);
  const polyValueRef = useRef<HTMLSpanElement | null>(null);
  const polyCountDirtyRef = useRef<boolean>(true);
  const cachedTotalPolysRef = useRef<number>(0);
  const lastPolyRootChildCountRef = useRef<number>(-1);
  const roomBotPosRef = useRef<THREE.Vector3>(new THREE.Vector3(9.891, 4.406, -20.756));
  const roomBotYawRef = useRef<number>(Math.PI); // Facing -Z toward targets in testing room
  const roomBotPitchRef = useRef<number>(0);
  const lastManualBotLookMsRef = useRef<number>(0);
  const botCamLookAtRef = useRef<THREE.Vector3>(new THREE.Vector3(9.891, 4.406, -32.0));

  const controlModeRef = useRef<ControlMode>('lab');
  const controlPedestalObjRef = useRef<THREE.Object3D | null>(null);
  const pedestalWorldPosRef = useRef<THREE.Vector3>(new THREE.Vector3(10.83, 1.32, -9.60));
  const pedestalBeaconRigRef = useRef<PedestalBeaconRig | null>(null);
  const dataSlateBeaconRef = useRef<THREE.Object3D | null>(null);
  const dataSlateControllerRef = useRef<DataSlateScreenController | null>(null);
  const doorTouchScreenControllerRef = useRef<DoorTouchScreenController | null>(null);
  const cautionScreenRef = useRef<CautionScreenAssembly | null>(null);
  const underConstructionSignRef = useRef<UnderConstructionSignAssembly | null>(null);
  const windowLoadingScreenRef = useRef<WindowLoadingScreenController | null>(null);
  const nearPedestalRef = useRef<boolean>(false);
  const savedLabPlayerPosRef = useRef<THREE.Vector3>(new THREE.Vector3(10.83, 1.0, -7.2));
  const savedLabPlayerYawRef = useRef<number>(0);
  const savedLabPlayerPitchRef = useRef<number>(0);

  const waterSprayActiveRef = useRef<boolean>(false);
  const botAttackModeRef = useRef<BotAttackMode>('hose');
  const balloonCooldownRef = useRef<number>(0);
  const activeBalloonsRef = useRef<ActiveWaterBalloon[]>([]);
  const activeSplashesRef = useRef<ActiveWaterSplash[]>([]);
  const waterDropletSysRef = useRef<WaterHoseDropletSystem | null>(null);
  const targetsHitRef = useRef<number>(0);
  const sprayHitCooldownRef = useRef<number>(0);
  const dummyHitMeshesRef = useRef<THREE.Mesh[]>([]);
  const roomColliderMeshesRef = useRef<THREE.Mesh[]>([]);
  const dummyStatesRef = useRef<Map<THREE.Object3D, TargetDummyState>>(new Map());

  const notifyRailState = useCallback(() => {
    if (!onRailStateChange) return;
    const diff = railTargetProgressRef.current - railCurrentProgressRef.current;
    const isMoving = Math.abs(diff) > 0.0005;
    let dir: 'left' | 'right' | 'idle' = 'idle';
    if (holdingButtonRef.current) {
      dir = holdingButtonRef.current;
    } else if (isMoving) {
      dir = diff > 0 ? 'right' : 'left';
    }
    onRailStateChange({
      isMoving,
      direction: dir,
      totalClicks: totalClicksRef.current,
      currentProgress: railCurrentProgressRef.current,
      targetProgress: railTargetProgressRef.current,
      holdingDirection: holdingButtonRef.current,
    });
  }, [onRailStateChange]);

  const getRailStepDelta = useCallback(() => {
    const count = railObjectsRef.current.length;
    return count > 0 ? 1 / count : DEFAULT_RAIL_STEP_DELTA;
  }, []);

  const triggerStep = useCallback((dir: 'left' | 'right') => {
    const dirSign = dir === 'right' ? 1 : -1;
    const step = getRailStepDelta();
    const currentStationIdx = Math.round(railTargetProgressRef.current / step);
    railTargetProgressRef.current = (currentStationIdx + dirSign) * step;
    totalClicksRef.current += 1;
    sound.playButtonPress(true);
    setTimeout(() => sound.playButtonPress(false), 120);
    sound.playRailHum(dir);
    notifyRailState();
  }, [getRailStepDelta, notifyRailState]);

  const startHold = useCallback((dir: 'left' | 'right') => {
    if (holdingButtonRef.current === dir) return;
    holdingButtonRef.current = dir;
    holdDurationRef.current = 0;
    lastCompletedHoldClicksRef.current = 0;
    const dirSign = dir === 'right' ? 1 : -1;
    const step = getRailStepDelta();
    const currentStationIdx = Math.round(railTargetProgressRef.current / step);
    railTargetProgressRef.current = (currentStationIdx + dirSign) * step;
    totalClicksRef.current += 1;
    sound.playButtonPress(true);
    sound.playRailHum(dir);
    notifyRailState();
  }, [getRailStepDelta, notifyRailState]);

  const stopHold = useCallback(() => {
    if (!holdingButtonRef.current) return;
    sound.playButtonPress(false);
    holdingButtonRef.current = null;
    // Snap cleanly to the nearest station so a model always stops dead-center in front of the desk
    const step = getRailStepDelta();
    railTargetProgressRef.current = Math.round(railTargetProgressRef.current / step) * step;
    notifyRailState();
  }, [getRailStepDelta, notifyRailState]);

  const getModelInFrontOfDesk = useCallback((): { id: string | null; label: string } => {
    const items = railObjectsRef.current;
    if (items.length === 0) return { id: null, label: 'Ninguno' };

    const focusPt = deskFocusPointRef.current;
    let closestItem: RailItem | null = null;
    let bestDist = Infinity;
    for (const item of items) {
      const dx = item.mesh.position.x - focusPt.x;
      const dz = item.mesh.position.z - focusPt.z;
      const dist = Math.hypot(dx, dz);
      if (dist < bestDist) {
        bestDist = dist;
        closestItem = item;
      }
    }
    if (!closestItem || bestDist > 4.2) {
      return { id: null, label: 'Ninguno frente a la mesa' };
    }

    const lower = closestItem.name.toLowerCase();
    const isPulli1 = /pulli[-_.]?1/.test(lower);
    const isPulli2 = /pulli[-_.]?2/.test(lower);
    const isPulli3 = /pulli[-_.]?3/.test(lower);
    const isTube3 = /lab[-_]?tube[._]?0*3/.test(lower);
    if (
      wateringBotActiveRef.current &&
      ((isPulli1 && wateringBotTargetPulliRef.current === 'pulli-1') ||
        (isPulli2 && wateringBotTargetPulliRef.current === 'pulli-2'))
    ) {
      return { id: 'watering-bot', label: `watering bot (en ${closestItem.name})` };
    }
    if (isPulli2 && ballBotActiveRef.current) {
      return { id: 'ball-bot', label: `ball bot (en ${closestItem.name})` };
    }
    if (isPulli3 && trashManActiveRef.current) {
      return { id: 'trash-man', label: `trash-man (en ${closestItem.name})` };
    }
    if (isTube3 && minotaurActiveRef.current) {
      return { id: 'minotaur', label: `minotaur (en ${closestItem.name})` };
    }

    return { id: lower, label: closestItem.name };
  }, []);

  const detectRailCarrierHit = useCallback(
    (hitObj: THREE.Object3D): 'pulli-1' | 'pulli-2' | 'pulli-3' | 'lab-tube.3' | 'lab-tube.1' | null => {
      if (controlModeRef.current !== 'lab') return null;
      let cur: THREE.Object3D | null = hitObj;
      // Ignore anything inside active testing rooms or the playable room bot
      let walk: THREE.Object3D | null = hitObj;
      while (walk && walk !== loadedModelGroupRef.current) {
        if (walk === roomBotGroupRef.current) return null;
        for (const roomObj of roomRegistryRef.current.values()) {
          if (walk === roomObj) return null;
        }
        walk = walk.parent;
      }

      while (cur && cur !== loadedModelGroupRef.current) {
        if (cur === wateringBotGroupRef.current) {
          return wateringBotTargetPulliRef.current;
        }
        if (cur === ballBotGroupRef.current) return 'pulli-2';
        if (cur === trashManGroupRef.current) return 'pulli-3';
        if (cur === minotaurGroupRef.current) return 'lab-tube.3';

        const n = (cur.name || '').toLowerCase();
        if (/pulli[-_.]?1/.test(n)) return 'pulli-1';
        if (/pulli[-_.]?2/.test(n) || n === 'ball' || n.includes('ball_bot') || n.includes('ball bot')) {
          return 'pulli-2';
        }
        if (/pulli[-_.]?3/.test(n) || (n.includes('trash') && !n.includes('chute'))) {
          return 'pulli-3';
        }
        if (/lab[-_]?tube[._]?0*3/.test(n) || n.includes('minotaur')) return 'lab-tube.3';
        if (/lab[-_]?tube[._]?0*1/.test(n)) return 'lab-tube.1';
        cur = cur.parent;
      }
      return null;
    },
    []
  );

  const focusRailCarrierRef = useRef<
    (carrier: 'pulli-1' | 'pulli-2' | 'pulli-3' | 'lab-tube.3' | 'lab-tube.1') => void
  >(() => {});

  const notifyPilotState = useCallback(() => {
    const selectedId = selectedTargetIdRef.current;
    const mappedRoom = selectedId ? MODEL_TO_ROOM_MAP[selectedId] : undefined;
    const canUsePedestal = Boolean(
      mappedRoom &&
      activeRoomIdRef.current === mappedRoom.roomId &&
      roomBotSpawnedRef.current &&
      roomBotGroupRef.current
    );

    const totalDummies = dummyStatesRef.current.size || 3;
    const dummiesDown = Math.min(totalDummies, waterRangeKnockdownsRef.current);

    const unitKind = roomUnitKindRef.current;
    let primaryCounterLabel = 'Objetivos';
    let primaryCounterValue = dummiesDown;
    let primaryCounterTotal = totalDummies;

    let scrapCharges = 0;
    let totalTrashCount = 0;
    let maxTrashCount = 5;
    let raceLap = 1;
    let raceSpeedKmh = 0;
    let raceOnTrack = false;
    let raceBoosts = 0;

    let minotaurEnemyDefeated = false;

    if (unitKind === 'minotaur') {
      primaryCounterLabel = 'Bloques';
      primaryCounterValue = trainingRoomCtrlRef.current?.getBrokenCount() ?? 0;
      primaryCounterTotal = trainingRoomCtrlRef.current?.getTotalBricks() ?? 3;
      const combatState = trainingRoomCtrlRef.current?.getCombatState();
      minotaurEnemyDefeated = Boolean(combatState?.enemyCrumbled || combatState?.victoryRecorded);
    } else if (unitKind === 'trash-man') {
      primaryCounterLabel = 'Eliminados';
      primaryCounterValue = trashCollectionCtrlRef.current?.getRecycledCount() ?? 0;
      primaryCounterTotal = trashCollectionCtrlRef.current?.getMaxTrashCount() ?? 5;
      scrapCharges = trashCollectionCtrlRef.current?.getScrapCharges() ?? 0;
      totalTrashCount = trashCollectionCtrlRef.current?.getTotalTrashCount() ?? 0;
      maxTrashCount = trashCollectionCtrlRef.current?.getMaxTrashCount() ?? 5;
    } else if (unitKind === 'ball-bot') {
      raceLap = racingRoomCtrlRef.current?.getLapCount() ?? 1;
      raceSpeedKmh = Math.round(racingRoomCtrlRef.current?.getCurrentSpeedKmh() ?? 0);
      raceOnTrack = racingRoomCtrlRef.current?.isOnTrack() ?? false;
      raceBoosts = racingRoomCtrlRef.current?.getBoostsHit() ?? 0;
      primaryCounterLabel = 'Vuelta';
      primaryCounterValue = raceLap;
      primaryCounterTotal = 3;
    }

    setIsBotControlMode(controlModeRef.current === 'bot');
    setBotAttackModeUi(botAttackModeRef.current);
    setPilotUnitUi(unitKind);
    setTrashScrapChargesUi(scrapCharges);
    setTrashTotalCountUi(totalTrashCount);
    setRaceLapUi(raceLap);
    setRaceSpeedUi(raceSpeedKmh);
    setRaceOnTrackUi(raceOnTrack);
    const ballOnTeleporter = Boolean(
      controlModeRef.current === 'bot' &&
        unitKind === 'ball-bot' &&
        !raceOnTrack &&
        racingRoomCtrlRef.current?.isOnTeleporter(roomBotPosRef.current)
    );
    const nearRedoButton = Boolean(
      controlModeRef.current === 'bot' &&
        unitKind === 'minotaur' &&
        trainingRoomCtrlRef.current?.isNearRedoButton(roomBotPosRef.current)
    );
    const nearBrickFix = Boolean(
      controlModeRef.current === 'bot' &&
        unitKind === 'minotaur' &&
        trainingRoomCtrlRef.current?.isNearBrickFix(roomBotPosRef.current)
    );
    setBallOnTeleporterUi(ballOnTeleporter);
    setRaceBoostsUi(raceBoosts);

    onPilotStateChangeRef.current?.({
      controlMode: controlModeRef.current,
      canUsePedestal,
      nearPedestal: nearPedestalRef.current,
      spraying: waterSprayActiveRef.current,
      attackMode: botAttackModeRef.current,
      targetsHit: targetsHitRef.current,
      dummiesDown: unitKind === 'watering-bot' || !unitKind ? dummiesDown : primaryCounterValue,
      totalDummies: unitKind === 'watering-bot' || !unitKind ? totalDummies : primaryCounterTotal,
      activeUnitId: unitKind,
      activeRoomLabel: mappedRoom?.roomLabel ?? null,
      primaryCounterLabel,
      primaryCounterValue,
      primaryCounterTotal,
      scrapCharges,
      totalTrashCount,
      maxTrashCount,
      raceLap,
      raceSpeedKmh,
      raceOnTrack,
      raceBoosts,
      ballOnTeleporter,
      minotaurEnemyDefeated,
      nearRedoButton,
      nearBrickFix,
    });

    if (waterRangeScoreboardCtrlRef.current) {
      waterRangeScoreboardCtrlRef.current.update({
        targets: [],
        dummiesDown,
        totalDummies,
        totalKnockdowns: waterRangeKnockdownsRef.current,
        attackMode: botAttackModeRef.current,
        certified: Boolean(certificationStateRef.current.units['watering-bot']?.certified),
      });
    }
  }, []);

  const applyDamageToDummy = useCallback(
    (dummyRoot: THREE.Object3D, damage: number) => {
      const st = dummyStatesRef.current.get(dummyRoot);
      if (!st) return;
      st.wobble = 1.0;
      if (st.knocked) return;
      st.hp = Math.max(0, st.hp - damage);
      if (st.hp <= 0) {
        st.knocked = true;
        st.downTimer = 0;
        waterRangeKnockdownsRef.current += 1;
        sound.playDummyKnockdown();
        notifyPilotState();
        onObjectSelectedRef.current?.(
          `Blanco Derrotado: ${st.name}`,
          st.isMiddle
            ? '+1 punto registrado en el marcador (el blanco volverá a subir en 5s sin quitar el punto).'
            : '+1 punto registrado en el marcador (el blanco volverá a subir en 5s sin quitar el punto).'
        );
      }
    },
    [notifyPilotState]
  );

  const resetTargetDummies = useCallback(() => {
    if (activeRoomIdRef.current === 'training-room' && trainingRoomCtrlRef.current) {
      trainingRoomCtrlRef.current.reset();
      sound.playClick(1050);
      notifyPilotState();
      onObjectSelectedRef.current?.(
        'Training Room Reiniciado',
        'El saco de boxeo y los 3 bloques reforzados volvieron a su posición inicial (100% HP).'
      );
      return;
    }

    if (activeRoomIdRef.current === 'trash-collection' && trashCollectionCtrlRef.current) {
      trashCollectionCtrlRef.current.reset();
      sound.playClick(1050);
      notifyPilotState();
      onObjectSelectedRef.current?.(
        'Trash Collection Reiniciado',
        'Los cubos de basura se restauraron en la cámara y el contador de reciclaje volvió a 0.'
      );
      return;
    }

    if (activeRoomIdRef.current === 'racing-room' && racingRoomCtrlRef.current) {
      const nextYaw = racingRoomCtrlRef.current.resetRace(
        roomBotPosRef.current,
        ballRoomVelRef.current,
        racingRoomCtrlRef.current.isOnTrack()
      );
      roomBotYawRef.current = nextYaw;
      roomBotPitchRef.current = -0.08;
      ballSpinPivotRef.current?.quaternion.identity();
      const onTrackNow = racingRoomCtrlRef.current.isOnTrack();
      if (ballSpinPivotRef.current) {
        ballSpinPivotRef.current.visible = onTrackNow || !ballQuadrupedRigRef.current;
      }
      if (ballQuadrupedRigRef.current) {
        ballQuadrupedRigRef.current.root.visible = !onTrackNow;
        ballQuadrupedRigRef.current.setFacingYaw(nextYaw);
      }
      lastRaceHudRef.current.onTrack = onTrackNow;
      lastRaceHudRef.current.onTeleporter = false;
      setRaceOnTrackUi(onTrackNow);
      setBallOnTeleporterUi(false);
      ballIsGroundedRef.current = true;
      sound.playClick(1050);
      notifyPilotState();
      onObjectSelectedRef.current?.(
        'Racing Room Reiniciado',
        racingRoomCtrlRef.current.isOnTrack()
          ? 'Ball Bot volvió al arco de salida de la pista y el cronómetro se reinició.'
          : 'Ball Bot volvió al centro de la bahía de Racing Room y el marcador se reinició.'
      );
      return;
    }

    dummyStatesRef.current.forEach((st) => {
      st.hp = st.maxHp;
      st.knocked = false;
      st.foldProgress = 0;
      st.downTimer = 0;
      st.wobble = 0;
      st.root.position.copy(st.restPos);
      st.root.quaternion.copy(st.restQuat);
    });
    waterRangeKnockdownsRef.current = 0;
    sound.playClick(1050);
    notifyPilotState();
    onObjectSelectedRef.current?.(
      'Marcador y Blancos Reiniciados',
      'Los 3 blancos volvieron a su posición vertical inicial y el marcador volvió a 0.'
    );
  }, [notifyPilotState]);

  const setBotAttackMode = useCallback(
    (mode: BotAttackMode) => {
      botAttackModeRef.current = mode;
      if (mode === 'balloon') {
        waterSprayActiveRef.current = false;
      }
      sound.playClick(mode === 'hose' ? 1150 : 920);
      notifyPilotState();
    },
    [notifyPilotState]
  );

  const launchWaterBalloon = useCallback(() => {
    if (
      controlModeRef.current !== 'bot' ||
      !roomBotGroupRef.current ||
      !sceneRef.current ||
      balloonCooldownRef.current > 0
    ) {
      return;
    }
    const yaw = roomBotYawRef.current;
    const pitch = roomBotPitchRef.current;
    const fallbackAimDir = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)
    ).normalize();

    roomBotGroupRef.current.updateMatrixWorld(true);
    const nozzleMarker = roomBotGroupRef.current.userData?.nozzleMarker as THREE.Object3D | undefined;
    const spawnPos = new THREE.Vector3();
    if (nozzleMarker) {
      nozzleMarker.getWorldPosition(spawnPos);
    } else {
      spawnPos.copy(roomBotPosRef.current).addScaledVector(fallbackAimDir, 1.15);
      spawnPos.y -= 0.42;
    }

    // Converge balloon aim from the nozzle tip onto the exact camera crosshair target
    const targetPoint = spawnPos.clone().addScaledVector(fallbackAimDir, 24.0);
    const cam = cameraRef.current;
    if (cam) {
      const camDir = new THREE.Vector3();
      cam.getWorldDirection(camDir);
      const aimRay = new THREE.Raycaster(cam.position, camDir, 1.5, 55);
      const visibleDummies = dummyHitMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));
      const roomWalls = roomColliderMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));
      const dHit = visibleDummies.length > 0 ? aimRay.intersectObjects(visibleDummies, false)[0] : undefined;
      const wHit = roomWalls.length > 0 ? aimRay.intersectObjects(roomWalls, false)[0] : undefined;
      let hitDist = 26.0;
      if (dHit && (!wHit || dHit.distance <= wHit.distance)) {
        hitDist = Math.max(4.0, dHit.distance);
      } else if (wHit) {
        hitDist = Math.max(4.0, wHit.distance);
      }
      targetPoint.copy(cam.position).addScaledVector(camDir, hitDist);
    }

    const toTarget = targetPoint.clone().sub(spawnPos);
    const targetDist = Math.max(2.0, toTarget.length());
    const launchSpeed = 30.0;
    const flightTime = Math.min(0.95, targetDist / launchSpeed);
    const aimDir = toTarget.normalize();
    if (aimDir.dot(fallbackAimDir) < 0.15) {
      aimDir.copy(fallbackAimDir);
    }

    const balloonGroup = createWaterBalloonMesh();
    balloonGroup.position.copy(spawnPos);
    sceneRef.current.add(balloonGroup);

    const velocity = aimDir.clone().multiplyScalar(launchSpeed);
    // Gentle gravity lead so the balloon arcs from the spout onto the crosshair
    velocity.y += 0.5 * 13.5 * flightTime * 0.65;

    activeBalloonsRef.current.push({
      group: balloonGroup,
      position: spawnPos,
      velocity,
      age: 0,
      maxAge: 4.0,
    });
    balloonCooldownRef.current = 0.42;
    sound.playBalloonThrow();
  }, []);

  const triggerBrickFixButton = useCallback(() => {
    const ctrl = trainingRoomCtrlRef.current;
    if (!ctrl || activeRoomIdRef.current !== 'training-room') return false;
    ctrl.pressBrickFixButton();
    sound.playClick(1150);
    sound.playDoorServo(true);
    notifyPilotState();
    return true;
  }, [notifyPilotState]);

  const triggerRedoEnemyButton = useCallback(() => {
    const ctrl = trainingRoomCtrlRef.current;
    if (!ctrl || activeRoomIdRef.current !== 'training-room') return false;
    if (!ctrl.hasGuardianSpireEnemy() && guardianSpireCacheRef.current) {
      ctrl.mountGuardianSpireEnemy(guardianSpireCacheRef.current);
      sound.playClick(1250);
      sound.playEnergySurge();
      notifyPilotState();
      onObjectSelectedRef.current?.(
        'Redo Button Activado: Guardian Spire',
        'El Guardian Spire ha reaparecido en enemy spawn con toda su vida (500/500 HP).'
      );
      return true;
    }
    const respawned = ctrl.pressRedoButton();
    if (respawned) {
      sound.playClick(1250);
      sound.playEnergySurge();
      notifyPilotState();
      onObjectSelectedRef.current?.(
        'Redo Button Activado: Guardian Spire',
        'El Guardian Spire ha reaparecido en enemy spawn con toda su vida (500/500 HP).'
      );
    }
    return respawned;
  }, [notifyPilotState]);

  const handleMinotaurStrikeResult = useCallback(
    (
      result: {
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
      },
      isCharge: boolean
    ) => {
      if (result.respawnedEnemy) {
        sound.playClick(1250);
        sound.playEnergySurge();
        notifyPilotState();
        onObjectSelectedRef.current?.(
          'Redo Button Activado: Guardian Spire',
          'El Guardian Spire ha reaparecido en enemy spawn con toda su vida (500/500 HP).'
        );
        return;
      }

      if (result.repairedBricks) {
        sound.playClick(1150);
        sound.playDoorServo(true);
        notifyPilotState();
        return;
      }

      if (result.hitEnemy) {
        targetsHitRef.current += 1;
        sound.playDummyKnockdown();
        if (result.enemyDefeatedNow) {
          sound.playEnergySurge();
          onObjectSelectedRef.current?.(
            '¡Guardian Spire Derrotado!',
            'El Guardian Spire se derrumbó en escombros. Presiona el "redo button" junto a la entrada para reaparecerlo.'
          );
        } else {
          onObjectSelectedRef.current?.(
            'Impacto en Guardian Spire',
            `Vida restante del enemigo: ${Math.round(result.enemyHp ?? 0)} / ${result.enemyMaxHp ?? 500} HP.`
          );
        }
        notifyPilotState();
        return;
      }

      if (result.hitBag || result.hitBrickName) {
        targetsHitRef.current += 1;
        sound.playDummyKnockdown();
        notifyPilotState();
        if (result.brokenNow && result.hitBrickName) {
          onObjectSelectedRef.current?.(
            `Muro Destruido: ${result.hitBrickName}`,
            `El muro ${result.hitBrickName} se rompió en pedazos individuales (${result.brokenCount}/${result.totalBricks}). Presiona "brick fix" para repararlo.`
          );
        } else if (result.hitBag) {
          onObjectSelectedRef.current?.(
            'Impacto en Punching Bag',
            isCharge
              ? '¡Avance con ímpetu directo contra el punching bag!'
              : 'Puñetazo físico contra el punching bag en Training Room 2.'
          );
        }
      }
    },
    [notifyPilotState]
  );

  const triggerMinotaurAction = useCallback(
    (isCharge: boolean) => {
      if (
        controlModeRef.current !== 'bot' ||
        roomUnitKindRef.current !== 'minotaur' ||
        !trainingRoomCtrlRef.current ||
        roomUnitActionCooldownRef.current > 0
      ) {
        return;
      }

      const yaw = roomBotYawRef.current;
      const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();

      roomUnitActionKindRef.current = isCharge ? 'secondary' : 'primary';

      if (isCharge) {
        // Smooth high-momentum forward bull rush (avanzar con ímpetu) — grounded, no teleport
        minotaurActionDurationRef.current = 0.54;
        roomUnitActionTimerRef.current = 0.54;
        roomUnitActionCooldownRef.current = 0.62;
        minotaurSurgeDirRef.current.copy(forward);
        minotaurSurgeDurationRef.current = 0.48;
        minotaurSurgeTimerRef.current = 0.48;
        minotaurSurgeSpeedRef.current = 32.0;
        minotaurSurgeIsDashRef.current = true;
        minotaurSurgeHitCooldownRef.current = 0.08;
        sound.playEnergySurge();
      } else {
        // Alternate right/left arm punches with a weighty forward step impulse
        minotaurPunchHandRef.current = minotaurPunchHandRef.current === 'right' ? 'left' : 'right';
        minotaurActionDurationRef.current = 0.36;
        roomUnitActionTimerRef.current = 0.36;
        roomUnitActionCooldownRef.current = 0.28;
        minotaurSurgeDirRef.current.copy(forward);
        minotaurSurgeDurationRef.current = 0.16;
        minotaurSurgeTimerRef.current = 0.16;
        minotaurSurgeSpeedRef.current = 9.5;
        minotaurSurgeIsDashRef.current = false;
        minotaurSurgeHitCooldownRef.current = 0.16;
        sound.playBalloonThrow();
      }

      const result = trainingRoomCtrlRef.current.applyStrike(
        roomBotPosRef.current,
        forward,
        isCharge ? 7.2 : 6.6,
        isCharge ? 100 : 48,
        isCharge
      );
      handleMinotaurStrikeResult(result, isCharge);
    },
    [handleMinotaurStrikeResult]
  );

  const dispenseTrashChute = useCallback(() => {
    const ctrl = trashCollectionCtrlRef.current;
    if (!ctrl || activeRoomIdRef.current !== 'trash-collection') return false;
    const spawned = ctrl.spawnTrashCube();
    if (spawned) {
      sound.playDoorServo(true);
      notifyPilotState();
      onObjectSelectedRef.current?.(
        `Trash Chute (${ctrl.getTotalTrashCount()}/${ctrl.getMaxTrashCount()})`,
        'El trash chute soltó un nuevo cubo de basura compactada.'
      );
    } else {
      sound.playClick(460);
      notifyPilotState();
      onObjectSelectedRef.current?.(
        `Trash Chute al Máximo (${ctrl.getTotalTrashCount()}/${ctrl.getMaxTrashCount()})`,
        'Ya existen 5 cubos de basura en total. Escupe chatarra hacia el muro del scrap hole para eliminarlos y liberar espacio.'
      );
    }
    return spawned;
  }, [notifyPilotState]);

  // Compute Trash-Man spit direction converged from mouth onto the exact camera crosshair point inside trash collection
  const computeTrashSpitAimDir = useCallback((outDir: THREE.Vector3): THREE.Vector3 => {
    const yaw = roomBotYawRef.current;
    const pitch = roomBotPitchRef.current;
    const fallbackX = Math.sin(yaw) * Math.cos(pitch);
    const fallbackY = Math.sin(pitch);
    const fallbackZ = Math.cos(yaw) * Math.cos(pitch);
    outDir.set(fallbackX, fallbackY, fallbackZ).normalize();

    const cam = cameraRef.current;
    const ctrl = trashCollectionCtrlRef.current;
    if (!cam || !ctrl) return outDir;

    const camDir = trashAimCamDirRef.current;
    cam.getWorldDirection(camDir);

    // Analytical ray-box exit distance against the recycling bay envelope (0 raycaster cost)
    const b = ctrl.bounds;
    const minX = b.minX - 1.6;
    const maxX = b.maxX + 1.6;
    const minY = ctrl.floorY;
    const maxY = ctrl.floorY + 9.1;
    const minZ = b.minZ - 2.2;
    const maxZ = b.maxZ + 1.8;

    let hitDist = 34.0;
    const testAxis = (orig: number, dir: number, lo: number, hi: number) => {
      if (Math.abs(dir) < 1e-4) return;
      const t = dir > 0 ? (hi - orig) / dir : (lo - orig) / dir;
      if (t > 2.5 && t < hitDist) {
        hitDist = t;
      }
    };
    testAxis(cam.position.x, camDir.x, minX, maxX);
    testAxis(cam.position.y, camDir.y, minY, maxY);
    testAxis(cam.position.z, camDir.z, minZ, maxZ);
    hitDist = THREE.MathUtils.clamp(hitDist, 6.0, 48.0);

    const targetPt = trashAimTargetRef.current.copy(cam.position).addScaledVector(camDir, hitDist);
    const mouthPos = trashAimMouthRef.current.set(
      roomBotPosRef.current.x,
      roomBotPosRef.current.y + 2.85,
      roomBotPosRef.current.z
    );

    const aimVec = outDir.subVectors(targetPt, mouthPos);
    if (aimVec.lengthSq() < 0.01) {
      outDir.copy(camDir);
    } else {
      aimVec.normalize();
      if (aimVec.dot(camDir) < 0.35) {
        outDir.copy(camDir);
      }
    }
    return outDir;
  }, []);

  const triggerTrashManAction = useCallback(
    (isSpit: boolean) => {
      if (
        controlModeRef.current !== 'bot' ||
        roomUnitKindRef.current !== 'trash-man' ||
        !trashCollectionCtrlRef.current ||
        roomUnitActionCooldownRef.current > 0
      ) {
        return;
      }

      const yaw = roomBotYawRef.current;

      if (isSpit) {
        // Spit a stored scrap charge aligned with the camera crosshair
        const aimDir = computeTrashSpitAimDir(trashSpitAimTmpRef.current);
        const res = trashCollectionCtrlRef.current.spitScrapCube(roomBotPosRef.current, aimDir);
        if (res.spat) {
          roomUnitActionKindRef.current = 'secondary';
          trashActionDurationRef.current = 0.44;
          roomUnitActionTimerRef.current = 0.44;
          roomUnitActionCooldownRef.current = 0.26;
          sound.playBalloonThrow();
          notifyPilotState();
          onObjectSelectedRef.current?.(
            `Escupido: ${res.variantLabel ?? 'Chatarra'} (Cargas: ${res.scrapCharges})`,
            'Si choca con el muro del scrap hole se elimina; si choca con otro muro rebota y puedes volver a comerlo.'
          );
        } else {
          roomUnitActionCooldownRef.current = 0.2;
          sound.playClick(420);
          onObjectSelectedRef.current?.(
            'Sin Carga de Chatarra',
            'Acércate a un objeto de basura y pulsa Clic / [G] para comerlo primero (o [E] para sacar basura del trash chute).'
          );
        }
        return;
      }

      // Eat the closest trash object in front of Trash-Man to gain +1 scrap charge
      const forward = trashForwardTmpRef.current.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
      roomUnitActionKindRef.current = 'primary';
      trashActionDurationRef.current = 0.48;
      roomUnitActionTimerRef.current = 0.48;
      roomUnitActionCooldownRef.current = 0.24;

      const eatRes = trashCollectionCtrlRef.current.eatNearbyTrash(
        roomBotPosRef.current,
        forward,
        8.2
      );
      if (eatRes.ate) {
        targetsHitRef.current += 1;
        sound.playEnergySurge();
        notifyPilotState();
        onObjectSelectedRef.current?.(
          `Consumido: ${eatRes.variantLabel ?? 'Basura'} · Cargas: ${eatRes.scrapCharges}`,
          'Pulsa Clic Der. / [F] para escupir la chatarra hacia el muro del scrap hole.'
        );
      } else {
        sound.playRailHum('right');
      }
    },
    [computeTrashSpitAimDir, notifyPilotState]
  );

  const syncRoomAndDroneVisibility = useCallback(() => {
    const activeRoom = activeRoomIdRef.current;
    const isPilotIsolated =
      controlModeRef.current === 'bot' || fpsScanPilotOverrideRef.current;
    const isOnRaceTrack =
      isPilotIsolated &&
      activeRoom === 'racing-room' &&
      Boolean(racingRoomCtrlRef.current?.isOnTrack());

    // Restore any main-lab children that were culled during deep rollercoaster race track runs.
    // Note: dynamic rooms (including racing-room) and room bots are mounted as children of
    // loadedModelGroupRef, so loadedModelGroupRef itself must stay visible at all times.
    if (loadedModelGroupRef.current) {
      loadedModelGroupRef.current.visible = true;
    }
    if (!isOnRaceTrack && raceTrackCulledLabChildrenRef.current.size > 0) {
      raceTrackCulledLabChildrenRef.current.forEach((child) => {
        child.visible = true;
      });
      raceTrackCulledLabChildrenRef.current.clear();
    }

    roomRegistryRef.current.forEach((roomObj, roomKey) => {
      roomObj.visible = activeRoom === roomKey;
    });

    // Selective lab-only prop & FX culling while piloting inside any testing room
    if (cautionScreenRef.current) {
      cautionScreenRef.current.group.visible = !isPilotIsolated;
    }
    if (particlesRef.current) {
      particlesRef.current.visible = !isPilotIsolated;
    }
    if (pedestalBeaconRigRef.current) {
      pedestalBeaconRigRef.current.group.visible = !isPilotIsolated;
    }
    if (dataSlateBeaconRef.current) {
      dataSlateBeaconRef.current.visible = !isPilotIsolated;
    }
    if (floorConduitRigRef.current) {
      floorConduitRigRef.current.group.visible = !isPilotIsolated;
    }
    if (deskGuideArrowsRigRef.current) {
      deskGuideArrowsRigRef.current.group.visible = !isPilotIsolated;
    }

    if (wateringBotGroupRef.current) {
      // Pulli/rail display bot is visible only while attached/returning along the rail
      const shouldShowRailBot =
        !isPilotIsolated &&
        (wateringBotActiveRef.current || wateringBotReturningHomeRef.current);
      wateringBotGroupRef.current.visible = shouldShowRailBot;
    }

    if (roomBotGroupRef.current) {
      const unitKind = roomUnitKindRef.current;
      const unitRoomId = unitKind ? MODEL_TO_ROOM_MAP[unitKind]?.roomId : null;
      roomBotGroupRef.current.visible = Boolean(
        activeRoom && unitRoomId === activeRoom && roomBotSpawnedRef.current
      );
    }

    const shouldShowUnderConstruction = Boolean(
      !isPilotIsolated && selectedTargetIdRef.current && !activeRoom
    );
    if (underConstructionSignRef.current) {
      underConstructionSignRef.current.group.visible = shouldShowUnderConstruction;
      if (shouldShowUnderConstruction) {
        underConstructionSignRef.current.setModelLabel(selectedTargetLabelRef.current);
      }
    }

    // Full main-lab geometry culling during deep rollercoaster race track runs (track is 17m below lab),
    // keeping racing-room and the active ball-bot visible.
    if (isOnRaceTrack && loadedModelGroupRef.current) {
      const keepVisible = new Set<THREE.Object3D>();
      roomRegistryRef.current.forEach((roomObj) => keepVisible.add(roomObj));
      if (roomBotGroupRef.current) keepVisible.add(roomBotGroupRef.current);
      if (roomBotWaterJetRef.current?.group) keepVisible.add(roomBotWaterJetRef.current.group);

      for (const child of loadedModelGroupRef.current.children) {
        if (keepVisible.has(child)) continue;
        if (child.visible) {
          child.visible = false;
          raceTrackCulledLabChildrenRef.current.add(child);
        }
      }
    }

    shadowDirtyRef.current = true;
    polyCountDirtyRef.current = true;

    // Re-aim the 2 permanent scene-level room PointLights without adding/removing lights
    // (keeps NUM_POINT_LIGHTS strictly constant -> zero WebGL shader recompilations on room switch)
    const primaryRoomLight = roomPrimaryLightRef.current;
    const secondaryRoomLight = roomSecondaryLightRef.current;
    if (primaryRoomLight && secondaryRoomLight) {
      if (activeRoom === 'training-room' && trainingRoomCtrlRef.current) {
        const tCtrl = trainingRoomCtrlRef.current;
        primaryRoomLight.color.setHex(0xe0f2fe);
        primaryRoomLight.position.set(10.0, 8.6, -31.5);
        primaryRoomLight.distance = 64;
        primaryRoomLight.decay = 1.25;
        primaryRoomLight.intensity = 46;
        if (tCtrl.arenaLightConfig) {
          secondaryRoomLight.color.setHex(0x86efac);
          secondaryRoomLight.position.copy(tCtrl.arenaLightConfig.pos);
          secondaryRoomLight.distance = tCtrl.arenaLightConfig.distance;
          secondaryRoomLight.decay = 1.1;
          secondaryRoomLight.intensity = 64;
        } else {
          secondaryRoomLight.intensity = 0;
        }
      } else if (activeRoom === 'trash-collection' && trashCollectionCtrlRef.current) {
        const tcCtrl = trashCollectionCtrlRef.current;
        primaryRoomLight.color.setHex(0xfefce8);
        primaryRoomLight.position.set(10.0, 8.2, -31.5);
        primaryRoomLight.distance = 62;
        primaryRoomLight.decay = 1.3;
        primaryRoomLight.intensity = 46;

        secondaryRoomLight.color.setHex(0xf59e0b);
        secondaryRoomLight.position.copy(tcCtrl.holeLightPos);
        secondaryRoomLight.distance = 24;
        secondaryRoomLight.decay = 1.45;
        secondaryRoomLight.intensity = tcCtrl.getHoleLightIntensity();
      } else if (activeRoom === 'racing-room' && racingRoomCtrlRef.current) {
        const rCtrl = racingRoomCtrlRef.current;
        primaryRoomLight.color.setHex(0x7dd3fc);
        primaryRoomLight.position.set(11.0, 7.2, -22.0);
        primaryRoomLight.distance = 36;
        primaryRoomLight.decay = 1.3;
        primaryRoomLight.intensity = rCtrl.isOnTrack() ? 0 : 2.6;

        secondaryRoomLight.color.setHex(0xe0f2fe);
        secondaryRoomLight.position.copy(rCtrl.trackLightPos);
        secondaryRoomLight.distance = 260;
        secondaryRoomLight.decay = 0.7;
        secondaryRoomLight.intensity = 6.2;
      } else if (shouldShowUnderConstruction && underConstructionSignRef.current) {
        const signPos = underConstructionSignRef.current.group.position;
        primaryRoomLight.color.setHex(0xfde68a);
        primaryRoomLight.position.set(signPos.x, signPos.y + 6.2, signPos.z + 4.8);
        primaryRoomLight.distance = 26;
        primaryRoomLight.decay = 1.25;
        primaryRoomLight.intensity = 4.2;
        secondaryRoomLight.intensity = 0;
      } else {
        primaryRoomLight.intensity = 0;
        secondaryRoomLight.intensity = 0;
      }
    }

    if (windowLoadingScreenRef.current) {
      const hasSelectedWithoutRoom = Boolean(selectedTargetIdRef.current && !activeRoom);
      const activeRoomLoaded = Boolean(activeRoom && roomRegistryRef.current.has(activeRoom));
      if (!activeRoom && !hasSelectedWithoutRoom) {
        windowLoadingScreenRef.current.setState({
          visible: true,
          mode: 'standby',
          roomLabel: null,
        });
      } else if (activeRoom && !activeRoomLoaded) {
        const mappedLabel =
          (selectedTargetIdRef.current && MODEL_TO_ROOM_MAP[selectedTargetIdRef.current]?.roomLabel) ||
          activeRoom;
        windowLoadingScreenRef.current.setState({
          visible: true,
          mode: 'loading',
          roomLabel: mappedLabel,
        });
      } else {
        windowLoadingScreenRef.current.setState({
          visible: false,
        });
      }
    }

    if (selectButtonRigRef.current) {
      const rig = selectButtonRigRef.current;
      if (activeRoom) {
        rig.plungerMat.color.setHex(0x10b981);
        rig.plungerMat.emissive.setHex(0x059669);
        rig.haloMat.color.setHex(0x34d399);
        rig.haloMat.emissive.setHex(0x10b981);
      } else if (selectedTargetIdRef.current) {
        rig.plungerMat.color.setHex(0xf59e0b);
        rig.plungerMat.emissive.setHex(0xd97706);
        rig.haloMat.color.setHex(0xfbbf24);
        rig.haloMat.emissive.setHex(0xf59e0b);
      } else {
        rig.plungerMat.color.setHex(0x0ea5e9);
        rig.plungerMat.emissive.setHex(0x0369a1);
        rig.haloMat.color.setHex(0x38bdf8);
        rig.haloMat.emissive.setHex(0x0284c7);
      }
    }
  }, []);

  const notifyDeskSelectionState = useCallback(() => {
    const front = getModelInFrontOfDesk();
    lastFrontModelIdRef.current = front.id;
    const roomInfo = activeRoomIdRef.current
      ? MODEL_TO_ROOM_MAP[selectedTargetIdRef.current || '']?.roomLabel ?? activeRoomIdRef.current
      : null;

    dataSlateControllerRef.current?.updateScreen({
      selectedId: selectedTargetIdRef.current,
      selectedLabel: selectedTargetLabelRef.current,
      activeRoomId: activeRoomIdRef.current,
      activeRoomLabel: roomInfo,
      wateringBotDockedPulli: wateringBotTargetPulliRef.current,
      wateringBotActive: wateringBotActiveRef.current,
      ballBotActive: ballBotActiveRef.current,
      minotaurActive: minotaurActiveRef.current,
      guardianSpireActive: guardianSpireActiveRef.current,
      trashManActive: trashManActiveRef.current,
    });

    if (onDeskSelectionStateChange) {
      onDeskSelectionStateChange({
        frontModelId: front.id,
        frontModelLabel: front.label,
        selectedTargetId: selectedTargetIdRef.current,
        selectedTargetLabel: selectedTargetLabelRef.current,
        activeRoomId: activeRoomIdRef.current,
        activeRoomLabel: roomInfo,
      });
    }
  }, [getModelInFrontOfDesk, onDeskSelectionStateChange]);

  // Hide the active cached room bot without tearing down geometry/materials/shaders (instant O(1) room switching)
  const disposeRoomBot = useCallback(() => {
    if (roomBotGroupRef.current) {
      roomBotGroupRef.current.visible = false;
      roomBotGroupRef.current = null;
    }
    if (roomBotWaterJetRef.current) {
      roomBotWaterJetRef.current.group.visible = false;
      roomBotWaterJetRef.current = null;
    }
    roomBotRotorRigRef.current = null;
    wateringBotFlightInputRef.current.forward = 0;
    wateringBotFlightInputRef.current.strafe = 0;
    wateringBotFlightInputRef.current.vertical = 0;
    wateringBotFlightInputRef.current.yawRate = 0;
    roomBotSpawnedRef.current = false;
    roomUnitKindRef.current = null;
    roomUnitVelYRef.current = 0;
    roomUnitActionTimerRef.current = 0;
    roomUnitActionCooldownRef.current = 0;
    roomUnitSawNodesRef.current = [];
    roomUnitFaceNodeRef.current = null;
    roomUnitMouthNodeRef.current = null;
    trashInnerRef.current = null;
    trashLeftHipRef.current = null;
    trashRightHipRef.current = null;
    trashLeftKneeRef.current = null;
    trashRightKneeRef.current = null;
    trashLeftFootRef.current = null;
    trashRightFootRef.current = null;
    trashWalkBlendRef.current = 0;
    trashIsMovingRef.current = false;
    trashIsSprintingRef.current = false;
    minotaurInnerRef.current = null;
    minotaurInnerRestYRef.current = 0;
    minotaurLeftArmPivotRef.current = null;
    minotaurRightArmPivotRef.current = null;
    minotaurLeftLegPivotRef.current = null;
    minotaurRightLegPivotRef.current = null;
    minotaurSurgeTimerRef.current = 0;
    minotaurSurgeSpeedRef.current = 0;
    minotaurSurgeIsDashRef.current = false;
    minotaurWalkBlendRef.current = 0;
    minotaurIsMovingRef.current = false;
    minotaurIsSprintingRef.current = false;
    if (roomUnitKindRef.current === 'ball-bot' && racingRoomCtrlRef.current) {
      racingRoomCtrlRef.current.teleportToStaging(roomBotPosRef.current, ballRoomVelRef.current);
      lastRaceHudRef.current.onTrack = false;
      lastRaceHudRef.current.onTeleporter = false;
      setRaceOnTrackUi(false);
      setBallOnTeleporterUi(false);
    }
    ballSpinPivotRef.current = null;
    ballQuadrupedRigRef.current = null;
    ballIsGroundedRef.current = true;
    ballRoomVelRef.current.set(0, 0, 0);
    ballBoostDashQueuedRef.current = false;
    ballJumpQueuedRef.current = false;
    waterSprayActiveRef.current = false;
  }, []);

  // Full GPU disposal of every cached room bot rig (called only on model reload / unmount)
  const disposeAllCachedRoomBots = useCallback(() => {
    const cache = roomBotCacheRef.current;
    (Object.keys(cache) as RoomUnitId[]).forEach((key) => {
      const entry = cache[key];
      if (!entry) return;
      entry.ballRefs?.quadrupedRig?.dispose();
      if (entry.group.parent) {
        entry.group.parent.remove(entry.group);
      }
      entry.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          originalMeshTransformsRef.current.delete(obj);
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      if (entry.waterJetRig) {
        if (entry.waterJetRig.group.parent) {
          entry.waterJetRig.group.parent.remove(entry.waterJetRig.group);
        }
        entry.waterJetRig.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        entry.waterJetRig.coreTex.dispose();
        entry.waterJetRig.outerTex.dispose();
        entry.waterJetRig.mistTex.dispose();
        entry.waterJetRig.splashTex.dispose();
      }
      delete cache[key];
    });
    disposeRoomBot();
  }, [disposeRoomBot]);

  // Asynchronously pre-compile shaders for a detached room/bot object using the active scene's lighting
  const warmDetachedObjectShaders = useCallback(async (obj: THREE.Object3D): Promise<void> => {
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!renderer || !camera || !scene || isSoftwareGlRef.current) return;
    try {
      const prevVisible = obj.visible;
      obj.visible = true;
      if (typeof renderer.compileAsync === 'function') {
        await renderer.compileAsync(obj, camera, scene);
      } else {
        renderer.compile(obj, camera, scene);
      }
      obj.visible = prevVisible;
    } catch {
      // Ignore WebGL driver edge cases during background pre-warm
    }
  }, []);

  const exitBotControlMode = useCallback(() => {
    if (controlModeRef.current !== 'bot') return;
    if (
      viewModeRef.current !== 'walk' &&
      document.pointerLockElement === rendererRef.current?.domElement
    ) {
      document.exitPointerLock?.();
    }
    waterSprayActiveRef.current = false;
    wateringBotFlightInputRef.current.forward = 0;
    wateringBotFlightInputRef.current.strafe = 0;
    wateringBotFlightInputRef.current.vertical = 0;
    wateringBotFlightInputRef.current.yawRate = 0;
    minotaurIsMovingRef.current = false;
    minotaurIsSprintingRef.current = false;
    minotaurSurgeTimerRef.current = 0;
    minotaurSurgeIsDashRef.current = false;
    ballRoomVelRef.current.set(0, 0, 0);
    ballBoostDashQueuedRef.current = false;
    ballJumpQueuedRef.current = false;
    if (roomBotWaterJetRef.current) {
      roomBotWaterJetRef.current.group.visible = false;
    }

    const unitKind = roomUnitKindRef.current;
    const unitTitle =
      unitKind === 'minotaur'
        ? 'Minotaur'
        : unitKind === 'trash-man'
          ? 'Trash-Man'
          : unitKind === 'ball-bot'
            ? 'Ball Bot'
            : 'Watering Bot';
    const roomTitle =
      unitKind === 'minotaur'
        ? 'training room'
        : unitKind === 'trash-man'
          ? 'trash collection'
          : unitKind === 'ball-bot'
            ? 'racing room'
            : 'water-bot-range';

    // Return camera and player back to pedestal pose in the lab, leaving the room unit behind!
    controlModeRef.current = 'lab';
    playerPosRef.current.copy(savedLabPlayerPosRef.current);
    playerYawRef.current = savedLabPlayerYawRef.current;
    playerPitchRef.current = savedLabPlayerPitchRef.current;
    playerVelocityRef.current.set(0, 0, 0);

    if (cameraRef.current) {
      cameraRef.current.position.set(
        playerPosRef.current.x,
        playerPosRef.current.y + PLAYER_EYE_HEIGHT,
        playerPosRef.current.z
      );
    }

    sound.playDoorServo(false);
    syncRoomAndDroneVisibility();
    notifyPilotState();
    onObjectSelectedRef.current?.(
      'Regreso al Laboratorio',
      `Volviste al laboratorio. ${unitTitle} quedó estacionado en ${roomTitle} en su última posición.`
    );
  }, [notifyPilotState, syncRoomAndDroneVisibility]);

  const enterBotControlMode = useCallback(() => {
    const selectedId = selectedTargetIdRef.current;
    const mappedRoom = selectedId ? MODEL_TO_ROOM_MAP[selectedId] : undefined;
    if (
      !mappedRoom ||
      activeRoomIdRef.current !== mappedRoom.roomId ||
      !roomBotSpawnedRef.current ||
      !roomBotGroupRef.current
    ) {
      sound.playClick(550);
      onObjectSelectedRef.current?.(
        'Control Pedestal en Espera',
        'Primero selecciona Watering Bot, Ball Bot, Minotaur o Trash-Man en el botón de la mesa [F] para abrir su cuarto asignado.'
      );
      return;
    }

    // Save current lab pose so "Volver al Lab" returns right back to pedestal
    savedLabPlayerPosRef.current.copy(playerPosRef.current);
    savedLabPlayerYawRef.current = playerYawRef.current;
    savedLabPlayerPitchRef.current = playerPitchRef.current;

    if (cameraRef.current) {
      const forward = new THREE.Vector3();
      cameraRef.current.getWorldDirection(forward);
      botCamLookAtRef.current.copy(cameraRef.current.position).addScaledVector(forward, 10);
    }

    holdingButtonRef.current = null;
    waterSprayActiveRef.current = false;
    controlModeRef.current = 'bot';
    roomBotGroupRef.current.visible = true;
    syncRoomAndDroneVisibility();
    sound.playDoorServo(true);
    sound.playEnergySurge();
    notifyPilotState();

    const unitKind = roomUnitKindRef.current;
    if (unitKind === 'minotaur') {
      onObjectSelectedRef.current?.(
        'Control Pedestal Activo: Minotaur',
        'Pilotando Minotaur en training room. WASD mover · Mouse girar · Clic/G golpear saco y bloques · Der/F embestida · R reiniciar.'
      );
    } else if (unitKind === 'trash-man') {
      onObjectSelectedRef.current?.(
        'Control Pedestal Activo: Trash-Man',
        'Pilotando Trash-Man en trash collection. WASD mover · Clic/G comer basura (+1 chatarra) · Der/F escupir al scrap hole · [E] sacar de trash chute (máx. 5).'
      );
    } else if (unitKind === 'ball-bot') {
      onObjectSelectedRef.current?.(
        'Control Pedestal Activo: Ball Bot',
        'Pilotando Ball Bot en racing room. WASD rodar · Shift/Clic Turbo · Space Saltar · Rueda al teleporter o pulsa [T] para saltar al circuito.'
      );
    } else {
      onObjectSelectedRef.current?.(
        'Control Pedestal Activo: Watering Bot',
        'Pilotando Watering Bot en water-bot-range. WASD mover · Mouse apuntar · Clic/G regar · Space/Shift altura.'
      );
    }
  }, [notifyPilotState, syncRoomAndDroneVisibility]);

  const clearTargetSelection = useCallback(() => {
    if (controlModeRef.current === 'bot') {
      exitBotControlMode();
    }
    if (selectButtonRigRef.current) {
      selectButtonRigRef.current.pressTimer = 0.18;
    }
    selectedTargetIdRef.current = null;
    selectedTargetLabelRef.current = null;
    activeRoomIdRef.current = null;
    disposeRoomBot();
    syncRoomAndDroneVisibility();
    notifyDeskSelectionState();
    notifyPilotState();
    sound.playClick(700);
  }, [
    disposeRoomBot,
    exitBotControlMode,
    notifyDeskSelectionState,
    notifyPilotState,
    syncRoomAndDroneVisibility,
  ]);

  const notifyWateringBotState = useCallback(() => {
    if (!onWateringBotStateChange) return;
    onWateringBotStateChange({
      active: wateringBotActiveRef.current,
      loading: wateringBotLoadingRef.current,
      docked: wateringBotDockedRef.current,
      targetPulli: wateringBotTargetPulliRef.current,
    });
  }, [onWateringBotStateChange]);

  const findSingleTargetPulli = useCallback(
    (preferred: 'pulli-1' | 'pulli-2' | 'pulli-3'): RailItem | null => {
      const preferredNorm = preferred.toLowerCase();
      const match = railObjectsRef.current.find((item) => {
        const lower = item.name.toLowerCase();
        if (preferredNorm === 'pulli-1') return /pulli[-_.]?1/.test(lower);
        if (preferredNorm === 'pulli-2') return /pulli[-_.]?2/.test(lower);
        return /pulli[-_.]?3/.test(lower);
      });
      if (match) return match;
      return railObjectsRef.current.find((item) => /pulli/i.test(item.name)) ?? null;
    },
    []
  );

  const createPreparedWateringBotInstance = useCallback(
    (template: THREE.Group, name: string, includeAccentLight: boolean = true): THREE.Group => {
    const instance = new THREE.Group();
    instance.name = name;

    const inner = template.clone(true);
    inner.name = `${name}_inner`;
    const modelAnchor = inner.getObjectByName('model');
    if (modelAnchor) {
      modelAnchor.visible = false;
    }

    // Center the raw GLB geometry cleanly at (0, 0, 0) so the pivot sits at the bot's body center
    // (fixes updated watering bot.glb whose root node is authored ~13.3 units above origin)
    inner.position.set(0, 0, 0);
    inner.rotation.set(0, 0, 0);
    inner.scale.set(1, 1, 1);
    inner.updateMatrixWorld(true);
    const rawBox = new THREE.Box3();
    inner.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        rawBox.expandByObject(obj);
      }
    });
    const rawCenter = new THREE.Vector3();
    if (!rawBox.isEmpty()) {
      rawBox.getCenter(rawCenter);
      inner.position.set(-rawCenter.x, -rawCenter.y, -rawCenter.z);
    }
    instance.add(inner);

    // Dynamically detect the front-most watering spout tip in centered unscaled instance coordinates
    instance.updateMatrixWorld(true);
    const invInstanceMat = instance.matrixWorld.clone().invert();
    let maxNozzleZ = -Infinity;
    const tmpVert = new THREE.Vector3();
    const meshToInst = new THREE.Matrix4();
    inner.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.visible || !obj.geometry) return;
      const posAttr = obj.geometry.getAttribute('position');
      if (!posAttr) return;
      meshToInst.multiplyMatrices(invInstanceMat, obj.matrixWorld);
      for (let i = 0; i < posAttr.count; i++) {
        tmpVert.fromBufferAttribute(posAttr, i).applyMatrix4(meshToInst);
        if (tmpVert.z > maxNozzleZ) maxNozzleZ = tmpVert.z;
      }
    });

    const nozzleLocal = new THREE.Vector3(0, -1.65, 4.35);
    if (Number.isFinite(maxNozzleZ)) {
      let sumX = 0;
      let sumY = 0;
      let sumZ = 0;
      let count = 0;
      inner.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.visible || !obj.geometry) return;
        const posAttr = obj.geometry.getAttribute('position');
        if (!posAttr) return;
        meshToInst.multiplyMatrices(invInstanceMat, obj.matrixWorld);
        for (let i = 0; i < posAttr.count; i++) {
          tmpVert.fromBufferAttribute(posAttr, i).applyMatrix4(meshToInst);
          if (tmpVert.z >= maxNozzleZ - 0.35) {
            sumX += tmpVert.x;
            sumY += tmpVert.y;
            sumZ += tmpVert.z;
            count++;
          }
        }
      });
      if (count > 0) {
        nozzleLocal.set(sumX / count, sumY / count, sumZ / count + 0.12);
      }
    }

    const nozzleMarker = new THREE.Object3D();
    nozzleMarker.name = `${name}_nozzle_marker`;
    nozzleMarker.position.copy(nozzleLocal);
    instance.add(nozzleMarker);
    instance.userData.nozzleMarker = nozzleMarker;
    instance.userData.nozzleLocalPos = nozzleLocal.clone();

    // Scale down from raw 20.59m wingspan to ~5.35m x 1.12m x 2.27m so it fits within pulli yoke & clears tubes/walls
    instance.scale.setScalar(0.26);

    // Split side duct nacelles & circular propeller blades into uniform-scale directional pivots
    const rotorRig = rigWateringBotRotors(instance);
    if (rotorRig) {
      instance.userData.rotorRig = rotorRig;
    }

    // Apply procedural Cyberpunk Hydro-Bot PBR texture suite (hull livery, AQUA-01 decals,
    // calibrated H2O glass tank, glowing OLED eyes, hazard-striped ducts & carbon rotor blades)
    applyWateringBotTextures(instance, (mesh, mat) => {
      originalMeshTransformsRef.current.set(mesh, {
        pos: mesh.position.clone(),
        origMat: mat,
      });
    });

    // Rely on bright emissive eyes/halo + overhead diagnostics spotlight (avoids per-pixel PointLight bloat)
    void includeAccentLight;

    // Measure centered clamp offset in the docked orientation (-Math.PI / 2 -> front +Z points -X toward the desk)
    instance.position.set(0, 0, 0);
    instance.rotation.set(0, -Math.PI / 2, 0);
    instance.updateMatrixWorld(true);
    const botBox = new THREE.Box3();
    instance.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        botBox.expandByObject(obj);
      }
    });
    if (!botBox.isEmpty()) {
      const boxCenter = new THREE.Vector3();
      botBox.getCenter(boxCenter);
      wateringBotHookOffsetRef.current.set(
        -boxCenter.x,
        -2.69 - botBox.max.y,
        -boxCenter.z
      );
    }

    return instance;
  }, []);

  const spawnOrMoveWateringBot = useCallback(
    (
      template: THREE.Group,
      targetPulli: 'pulli-1' | 'pulli-2',
      attachImmediately: boolean = true,
      dockImmediately: boolean = false
    ) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      let currentWorldPos: THREE.Vector3 | null = null;
      if (wateringBotGroupRef.current) {
        currentWorldPos = wateringBotGroupRef.current.position.clone();
        if (wateringBotGroupRef.current.parent) {
          wateringBotGroupRef.current.parent.remove(wateringBotGroupRef.current);
        }
        wateringBotGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            originalMeshTransformsRef.current.delete(obj);
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        wateringBotGroupRef.current = null;
        dockedWateringBotRotorRigRef.current = null;
      }

      const instance = createPreparedWateringBotInstance(template, `watering_bot_${targetPulli}`);
      const targetItem = dockImmediately ? findSingleTargetPulli(targetPulli) : null;
      const startPos = targetItem
        ? targetItem.mesh.position.clone().add(wateringBotHookOffsetRef.current)
        : (currentWorldPos ?? wateringBotHomePosRef.current);
      wateringBotStartPosRef.current.copy(startPos);
      instance.position.copy(startPos);
      instance.rotation.set(0, attachImmediately ? -Math.PI / 2 : 0, 0);
      root.add(instance);

      wateringBotGroupRef.current = instance;
      dockedWateringBotRotorRigRef.current =
        (instance.userData.rotorRig as WateringBotRotorRig | null) ?? null;
      wateringBotLoadingRef.current = false;
      wateringBotReturningHomeRef.current = false;

      if (attachImmediately) {
        wateringBotActiveRef.current = true;
        wateringBotDockedRef.current = Boolean(dockImmediately && targetItem);
        wateringBotApproachRef.current = dockImmediately && targetItem ? 1 : 0;
        wateringBotTargetPulliRef.current = targetPulli;
      } else {
        wateringBotActiveRef.current = false;
        wateringBotDockedRef.current = false;
        wateringBotApproachRef.current = 1;
      }
      syncRoomAndDroneVisibility();
      notifyWateringBotState();
      notifyDeskSelectionState();
    },
    [
      createPreparedWateringBotInstance,
      findSingleTargetPulli,
      notifyDeskSelectionState,
      notifyWateringBotState,
      syncRoomAndDroneVisibility,
    ]
  );

  const callWateringBot = useCallback((pulliTarget?: 'pulli-1' | 'pulli-2') => {
    const currentPulli = wateringBotTargetPulliRef.current ?? 'pulli-1';
    const nextPulli: 'pulli-1' | 'pulli-2' = currentPulli === 'pulli-1' ? 'pulli-2' : 'pulli-1';
    // When called without an explicit target while already active on a pulli, advance to the next pulli
    const chosenPulli: 'pulli-1' | 'pulli-2' =
      pulliTarget ?? (wateringBotActiveRef.current ? nextPulli : currentPulli);
    wateringBotTargetPulliRef.current = chosenPulli;

    const targetItem = findSingleTargetPulli(chosenPulli);
    if (!targetItem) return;

    // If bot mesh is already in scene (either hovering at drone-spawn or on the other pulli), fly smoothly to chosenPulli
    if (wateringBotGroupRef.current) {
      wateringBotStartPosRef.current.copy(wateringBotGroupRef.current.position);
      wateringBotGroupRef.current.name = `watering_bot_attached_${chosenPulli}`;
      wateringBotGroupRef.current.visible = true;
      wateringBotActiveRef.current = true;
      wateringBotReturningHomeRef.current = false;
      wateringBotDockedRef.current = false;
      wateringBotApproachRef.current = 0;
      sound.playDoorServo(true);
      notifyWateringBotState();
      notifyDeskSelectionState();
      return;
    }

    if (wateringBotCacheRef.current) {
      sound.playDoorServo(true);
      spawnOrMoveWateringBot(wateringBotCacheRef.current, chosenPulli, true);
      return;
    }

    if (wateringBotLoadingRef.current) return;
    wateringBotLoadingRef.current = true;
    notifyWateringBotState();

    loadGlbCached([`/models/watering%20bot.glb`, `/watering%20bot.glb`])
      .then(({ gltf }) => {
        wateringBotCacheRef.current = gltf.scene;
        sound.playDoorServo(true);
        spawnOrMoveWateringBot(gltf.scene, chosenPulli, true);
      })
      .catch(() => {
        wateringBotLoadingRef.current = false;
        wateringBotActiveRef.current = false;
        notifyWateringBotState();
      });
  }, [findSingleTargetPulli, notifyWateringBotState, spawnOrMoveWateringBot]);

  const dismissWateringBot = useCallback(() => {
    if (wateringBotGroupRef.current) {
      wateringBotStartPosRef.current.copy(wateringBotGroupRef.current.position);
      wateringBotReturningHomeRef.current = true;
      wateringBotApproachRef.current = 0;
    } else {
      wateringBotReturningHomeRef.current = false;
    }
    wateringBotActiveRef.current = false;
    wateringBotLoadingRef.current = false;
    wateringBotDockedRef.current = false;
    sound.playClick(750);
    syncRoomAndDroneVisibility();
    notifyWateringBotState();
    notifyDeskSelectionState();
  }, [notifyDeskSelectionState, notifyWateringBotState, syncRoomAndDroneVisibility]);

  const notifyBallBotState = useCallback(() => {
    onBallBotStateChange?.({
      active: ballBotActiveRef.current,
      loading: ballBotLoadingRef.current,
      docked: ballBotDockedRef.current,
    });
  }, [onBallBotStateChange]);

  const notifyMinotaurState = useCallback(() => {
    onMinotaurStateChange?.({
      active: minotaurActiveRef.current,
      loading: minotaurLoadingRef.current,
      docked: minotaurDockedRef.current,
    });
  }, [onMinotaurStateChange]);

  const notifyGuardianSpireState = useCallback(() => {
    onGuardianSpireStateChange?.({
      active: guardianSpireActiveRef.current,
      loading: guardianSpireLoadingRef.current,
      docked: guardianSpireDockedRef.current,
    });
  }, [onGuardianSpireStateChange]);

  const notifyTrashManState = useCallback(() => {
    onTrashManStateChange?.({
      active: trashManActiveRef.current,
      loading: trashManLoadingRef.current,
      docked: trashManDockedRef.current,
    });
  }, [onTrashManStateChange]);

  const findTargetTube3 = useCallback((): RailItem | null => {
    return (
      railObjectsRef.current.find((item) => /lab[-_]?tube[._]?0*3/i.test(item.name)) ?? null
    );
  }, []);

  const findTargetTube4 = useCallback((): RailItem | null => {
    return (
      railObjectsRef.current.find((item) => /lab[-_]?tube[._]?0*4/i.test(item.name)) ?? null
    );
  }, []);

  const createPreparedBallBotInstance = useCallback(
    (template: THREE.Group, name: string, includeAccentLight: boolean = true): THREE.Group => {
    const wrapper = new THREE.Group();
    wrapper.name = name;

    const cloned = template.clone(true);
    // Keep only the sphere 'ball' model; hide unpacked robot and split halves in ball bot.glb
    const hasBallSphere = Boolean(cloned.getObjectByName('ball'));
    if (hasBallSphere) {
      for (const spareName of ['ball_bot', 'half_ball_L', 'half_ball_R']) {
        const spare = cloned.getObjectByName(spareName);
        if (spare) spare.visible = false;
      }
    }

    // Scale down raw Blender ball dimensions (~39m x 39m x 48.5m -> ~2.65m x 2.65m x 3.30m) under pulli-2
    cloned.scale.setScalar(0.068);
    cloned.position.set(0, 0, 0);
    cloned.rotation.set(0, 0, 0);

    const tuneBallBotMaterial = (): THREE.Material => {
      return createBallBotRaceSphereMaterial();
    };

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!obj.visible) return;
        // High-poly overhead showcase ball skips shadow rasterization for 60 FPS
        obj.castShadow = false;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material = Array.isArray(obj.material)
            ? obj.material.map(() => tuneBallBotMaterial())
            : tuneBallBotMaterial();
        }
      }
    });

    wrapper.add(cloned);
    wrapper.updateMatrixWorld(true);
    const localBox = new THREE.Box3();
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        localBox.expandByObject(obj);
      }
    });
    if (!localBox.isEmpty()) {
      const localCenter = new THREE.Vector3();
      localBox.getCenter(localCenter);
      cloned.position.sub(localCenter);
    }

    // Rely on emissive pinstripes + overhead diagnostics spotlight (keeps NUM_POINT_LIGHTS lean)
    void includeAccentLight;

    // Measure clamp offset below pulli-2 bottom yoke in desk-facing orientation (-Math.PI / 2)
    wrapper.position.set(0, 0, 0);
    wrapper.rotation.set(0, -Math.PI / 2, 0);
    wrapper.updateMatrixWorld(true);
    const worldBox = new THREE.Box3();
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        worldBox.expandByObject(obj);
      }
    });
    if (!worldBox.isEmpty()) {
      const worldCenter = new THREE.Vector3();
      worldBox.getCenter(worldCenter);
      ballBotHookOffsetRef.current.set(
        -worldCenter.x,
        -2.69 - worldBox.max.y,
        -worldCenter.z
      );
    }

    return wrapper;
  }, []);

  const spawnOrMoveBallBot = useCallback(
    (template: THREE.Group, dockImmediately: boolean = false) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      let prevWorldPos: THREE.Vector3 | null = null;
      if (ballBotGroupRef.current) {
        prevWorldPos = ballBotGroupRef.current.position.clone();
        if (ballBotGroupRef.current.parent) {
          ballBotGroupRef.current.parent.remove(ballBotGroupRef.current);
        }
        ballBotGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        ballBotGroupRef.current = null;
      }

      const instance = createPreparedBallBotInstance(template, 'ball_bot_pulli-2');
      const pulli2 = findSingleTargetPulli('pulli-2');
      const targetPos = pulli2
        ? pulli2.mesh.position.clone().add(ballBotHookOffsetRef.current)
        : new THREE.Vector3(35.45, 3.68, -7.44);
      const startPos = dockImmediately ? targetPos : (prevWorldPos ?? ballBotStartPosRef.current);

      ballBotStartPosRef.current.copy(startPos);
      instance.position.copy(startPos);
      instance.rotation.set(0, -Math.PI / 2, 0);
      instance.visible = true;
      root.add(instance);

      ballBotGroupRef.current = instance;
      ballBotLoadingRef.current = false;
      ballBotActiveRef.current = true;
      ballBotDockedRef.current = Boolean(dockImmediately && pulli2);
      ballBotApproachRef.current = dockImmediately && pulli2 ? 1 : 0;

      notifyBallBotState();
      notifyDeskSelectionState();
    },
    [createPreparedBallBotInstance, findSingleTargetPulli, notifyBallBotState, notifyDeskSelectionState]
  );

  const callBallBot = useCallback(() => {
    const pulli2 = findSingleTargetPulli('pulli-2');
    if (!pulli2) return;

    if (ballBotGroupRef.current) {
      if (!ballBotGroupRef.current.visible) {
        ballBotStartPosRef.current.set(24.5, 4.5, -5.0);
        ballBotGroupRef.current.position.copy(ballBotStartPosRef.current);
      } else {
        ballBotStartPosRef.current.copy(ballBotGroupRef.current.position);
      }
      ballBotGroupRef.current.visible = true;
      ballBotActiveRef.current = true;
      ballBotDockedRef.current = false;
      ballBotApproachRef.current = 0;
      sound.playDoorServo(true);
      notifyBallBotState();
      notifyDeskSelectionState();
      return;
    }

    if (ballBotCacheRef.current) {
      sound.playDoorServo(true);
      spawnOrMoveBallBot(ballBotCacheRef.current, false);
      return;
    }

    if (ballBotLoadingRef.current) return;
    ballBotLoadingRef.current = true;
    notifyBallBotState();

    loadGlbCached([`/models/ball%20bot.glb`, `/ball%20bot.glb`])
      .then(({ gltf }) => {
        ballBotCacheRef.current = gltf.scene;
        sound.playDoorServo(true);
        spawnOrMoveBallBot(gltf.scene, false);
      })
      .catch(() => {
        ballBotLoadingRef.current = false;
        ballBotActiveRef.current = false;
        notifyBallBotState();
      });
  }, [findSingleTargetPulli, notifyBallBotState, notifyDeskSelectionState, spawnOrMoveBallBot]);

  const dismissBallBot = useCallback(() => {
    ballBotActiveRef.current = false;
    ballBotLoadingRef.current = false;
    ballBotDockedRef.current = false;
    if (ballBotGroupRef.current) {
      ballBotGroupRef.current.visible = false;
    }
    sound.playClick(750);
    notifyBallBotState();
    notifyDeskSelectionState();
  }, [notifyBallBotState, notifyDeskSelectionState]);

  const createPreparedMinotaurInstance = useCallback(
    (template: THREE.Group, name: string, includeAccentLight: boolean = true): THREE.Group => {
    const wrapper = new THREE.Group();
    wrapper.name = name;

    // Support both clean multi-part minotaur.glb (horns + minotaur-3.002/003/007/009/011)
    // and legacy single-node minotaur-3006 exports containing stray lab-tube/Cube helpers.
    const hasLegacySingleNode = Boolean(
      template.getObjectByName('minotaur-3006') &&
      (template.getObjectByName('lab-tube.3') || template.getObjectByName('lab-tube3') || template.getObjectByName('Cube'))
    );
    const minotaurClone = new THREE.Group();
    minotaurClone.name = 'minotaur_geometry_root';

    if (hasLegacySingleNode) {
      const legacyBody = template.getObjectByName('minotaur-3006');
      if (legacyBody) {
        const clonedBody = legacyBody.clone(true);
        clonedBody.position.set(0, 0, 0);
        clonedBody.rotation.set(0, 0, 0);
        minotaurClone.add(clonedBody);
      }
      const legacyHorns = template.getObjectByName('horns');
      if (legacyHorns) {
        minotaurClone.add(legacyHorns.clone(true));
      }
    } else {
      const fullClone = template.clone(true);
      const toRemove: THREE.Object3D[] = [];
      fullClone.traverse((child) => {
        if (child === fullClone) return;
        const ln = (child.name || '').toLowerCase();
        if (
          ln === 'cube' ||
          ln.includes('lab-tube') ||
          ln.includes('lab_tube') ||
          ln.includes('bio-model') ||
          ln.includes('empty') ||
          ln.includes('bézier') ||
          ln.includes('bezier')
        ) {
          toRemove.push(child);
        }
      });
      toRemove.forEach((n) => n.parent?.remove(n));
      minotaurClone.add(fullClone);
    }

    const tuneMinotaurMat = (origMat: THREE.Material, meshName: string): THREE.Material => {
      const m = origMat.clone();
      m.side = THREE.DoubleSide;
      const matName = (m.name || '').toLowerCase();
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = 1.45;
        if (meshName.endsWith('_2') || matName.includes('003')) {
          m.emissive = new THREE.Color(0xef4444);
          m.emissiveIntensity = 0.55;
          m.roughness = 0.25;
        } else if (meshName.endsWith('_3') || matName.includes('004')) {
          m.metalness = 0.65;
          m.roughness = 0.28;
        } else {
          m.roughness = 0.42;
        }
      }
      return m;
    };

    minotaurClone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material = Array.isArray(obj.material)
            ? obj.material.map((m) => tuneMinotaurMat(m, obj.name))
            : tuneMinotaurMat(obj.material, obj.name);
        }
      }
    });

    wrapper.add(minotaurClone);
    wrapper.updateMatrixWorld(true);
    const rawBox = new THREE.Box3();
    minotaurClone.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        rawBox.expandByObject(obj);
      }
    });
    if (!rawBox.isEmpty()) {
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      // Normalize height (~4.6m) & keep width <= 3.3m so full Minotaur fits cleanly inside lab-tube.3 glass chamber
      const scaleByHeight = rawSize.y > 0.01 ? 4.6 / rawSize.y : 1;
      const scaleByWidth = rawSize.x > 0.01 ? 3.3 / rawSize.x : 1;
      const uniformScale = Math.min(scaleByHeight, scaleByWidth);
      minotaurClone.scale.setScalar(uniformScale);
      wrapper.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3();
      minotaurClone.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          scaledBox.expandByObject(obj);
        }
      });
      if (!scaledBox.isEmpty()) {
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        // Place feet flush at local y = 0 and center horizontally on X/Z so Minotaur never floats
        minotaurClone.position.x -= scaledCenter.x;
        minotaurClone.position.y -= scaledBox.min.y;
        minotaurClone.position.z -= scaledCenter.z;
      }
    }

    // Stand directly on lab-tube.3 interior floor pedestal (world Y = 0.72, tube3 origin Y = 3.886 -> offset = -3.166)
    minotaurTubeOffsetRef.current.set(0, 0.72 - 3.886, 0);

    // Rely on tubeLight + bio-containment emissive glass (keeps NUM_POINT_LIGHTS lean)
    void includeAccentLight;

    wrapper.rotation.set(0, -Math.PI / 2, 0);
    return wrapper;
  }, []);

  const spawnOrMoveMinotaur = useCallback(
    (template: THREE.Group, dockImmediately: boolean = false) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      let prevWorldPos: THREE.Vector3 | null = null;
      if (minotaurGroupRef.current) {
        prevWorldPos = minotaurGroupRef.current.position.clone();
        if (minotaurGroupRef.current.parent) {
          minotaurGroupRef.current.parent.remove(minotaurGroupRef.current);
        }
        minotaurGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        minotaurGroupRef.current = null;
      }

      const instance = createPreparedMinotaurInstance(template, 'minotaur_lab-tube.3');
      const tube3 = findTargetTube3();
      const targetPos = tube3
        ? tube3.mesh.position.clone().add(minotaurTubeOffsetRef.current)
        : new THREE.Vector3(35.113, 0.72, 4.014);
      const startPos = dockImmediately ? targetPos : (prevWorldPos ?? minotaurStartPosRef.current);

      minotaurStartPosRef.current.copy(startPos);
      instance.position.copy(startPos);
      instance.rotation.set(0, -Math.PI / 2, 0);
      instance.visible = true;
      root.add(instance);

      minotaurGroupRef.current = instance;
      minotaurLoadingRef.current = false;
      minotaurActiveRef.current = true;
      minotaurDockedRef.current = Boolean(dockImmediately && tube3);
      minotaurApproachRef.current = dockImmediately && tube3 ? 1 : 0;

      notifyMinotaurState();
      notifyDeskSelectionState();
    },
    [createPreparedMinotaurInstance, findTargetTube3, notifyDeskSelectionState, notifyMinotaurState]
  );

  const callMinotaur = useCallback(() => {
    const tube3 = findTargetTube3();
    if (!tube3) return;

    if (minotaurGroupRef.current) {
      if (!minotaurGroupRef.current.visible) {
        minotaurStartPosRef.current.set(25.5, 4.0, 2.5);
        minotaurGroupRef.current.position.copy(minotaurStartPosRef.current);
      } else {
        minotaurStartPosRef.current.copy(minotaurGroupRef.current.position);
      }
      minotaurGroupRef.current.visible = true;
      minotaurActiveRef.current = true;
      minotaurDockedRef.current = false;
      minotaurApproachRef.current = 0;
      sound.playEnergySurge();
      notifyMinotaurState();
      notifyDeskSelectionState();
      return;
    }

    if (minotaurCacheRef.current) {
      sound.playEnergySurge();
      spawnOrMoveMinotaur(minotaurCacheRef.current, false);
      return;
    }

    if (minotaurLoadingRef.current) return;
    minotaurLoadingRef.current = true;
    notifyMinotaurState();

    loadGlbCached([`/models/minotaur.glb`, `/minotaur.glb`])
      .then(({ gltf }) => {
        minotaurCacheRef.current = gltf.scene;
        sound.playEnergySurge();
        spawnOrMoveMinotaur(gltf.scene, false);
      })
      .catch(() => {
        minotaurLoadingRef.current = false;
        minotaurActiveRef.current = false;
        notifyMinotaurState();
      });
  }, [findTargetTube3, notifyDeskSelectionState, notifyMinotaurState, spawnOrMoveMinotaur]);

  const dismissMinotaur = useCallback(() => {
    minotaurActiveRef.current = false;
    minotaurLoadingRef.current = false;
    minotaurDockedRef.current = false;
    if (minotaurGroupRef.current) {
      minotaurGroupRef.current.visible = false;
    }
    sound.playClick(750);
    notifyMinotaurState();
    notifyDeskSelectionState();
  }, [notifyDeskSelectionState, notifyMinotaurState]);

  const createPreparedGuardianSpireInstance = useCallback(
    (template: THREE.Group, name: string): THREE.Group => {
      const wrapper = new THREE.Group();
      wrapper.name = name;

      const spireClone = template.clone(true);
      // Scale raw world bounds (~15.35m x 20.15m x 8.80m -> ~2.99m x 3.93m x 1.72m) cleanly inside lab-tube.4
      spireClone.scale.setScalar(0.195);
      spireClone.position.set(0, 0, 0);
      spireClone.rotation.set(0, 0, 0);

      const tuneSpireMat = (origMat: THREE.Material): THREE.Material => {
        const m = origMat.clone();
        m.side = THREE.DoubleSide;
        const matName = (m.name || '').toLowerCase();
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMapIntensity = 1.65;
          if (matName.includes('green')) {
            m.emissive = new THREE.Color(0x22c55e);
            m.emissiveIntensity = 1.65;
            m.roughness = 0.18;
          } else if (matName.includes('gold')) {
            m.metalness = 0.78;
            m.roughness = 0.26;
          } else if (matName.includes('blue')) {
            m.metalness = 0.55;
            m.roughness = 0.28;
            m.emissive = new THREE.Color(0x1d4ed8);
            m.emissiveIntensity = 0.28;
          } else {
            m.roughness = 0.35;
          }
        }
        return m;
      };

      spireClone.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = true;
          if (obj.material) {
            obj.material = Array.isArray(obj.material)
              ? obj.material.map(tuneSpireMat)
              : tuneSpireMat(obj.material);
          }
        }
      });

      wrapper.add(spireClone);
      wrapper.updateMatrixWorld(true);
      const localBox = new THREE.Box3().setFromObject(spireClone);
      if (!localBox.isEmpty()) {
        const localCenter = new THREE.Vector3();
        localBox.getCenter(localCenter);
        spireClone.position.sub(localCenter);
      }

      guardianSpireTubeOffsetRef.current.set(0, 0.38, 0);

      wrapper.rotation.set(0, -Math.PI / 2, 0);
      return wrapper;
    },
    []
  );

  const spawnOrMoveGuardianSpire = useCallback(
    (template: THREE.Group, dockImmediately: boolean = false) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      let prevWorldPos: THREE.Vector3 | null = null;
      if (guardianSpireGroupRef.current) {
        prevWorldPos = guardianSpireGroupRef.current.position.clone();
        if (guardianSpireGroupRef.current.parent) {
          guardianSpireGroupRef.current.parent.remove(guardianSpireGroupRef.current);
        }
        guardianSpireGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        guardianSpireGroupRef.current = null;
      }

      const instance = createPreparedGuardianSpireInstance(template, 'guardian_spire_lab-tube.4');
      const tube4 = findTargetTube4();
      const targetPos = tube4
        ? tube4.mesh.position.clone().add(guardianSpireTubeOffsetRef.current)
        : new THREE.Vector3(39.816, 3.886 + 0.38, 5.212);
      const startPos = dockImmediately ? targetPos : (prevWorldPos ?? guardianSpireStartPosRef.current);

      guardianSpireStartPosRef.current.copy(startPos);
      instance.position.copy(startPos);
      instance.rotation.set(0, -Math.PI / 2, 0);
      instance.visible = true;
      root.add(instance);

      guardianSpireGroupRef.current = instance;
      guardianSpireLoadingRef.current = false;
      guardianSpireActiveRef.current = true;
      guardianSpireDockedRef.current = Boolean(dockImmediately && tube4);
      guardianSpireApproachRef.current = dockImmediately && tube4 ? 1 : 0;

      notifyGuardianSpireState();
      notifyDeskSelectionState();
    },
    [createPreparedGuardianSpireInstance, findTargetTube4, notifyDeskSelectionState, notifyGuardianSpireState]
  );

  const callGuardianSpire = useCallback(() => {
    const tube4 = findTargetTube4();
    if (!tube4) return;

    if (guardianSpireGroupRef.current) {
      if (!guardianSpireGroupRef.current.visible) {
        guardianSpireStartPosRef.current.set(26.5, 4.0, 4.5);
        guardianSpireGroupRef.current.position.copy(guardianSpireStartPosRef.current);
      } else {
        guardianSpireStartPosRef.current.copy(guardianSpireGroupRef.current.position);
      }
      guardianSpireGroupRef.current.visible = true;
      guardianSpireActiveRef.current = true;
      guardianSpireDockedRef.current = false;
      guardianSpireApproachRef.current = 0;
      sound.playEnergySurge();
      notifyGuardianSpireState();
      notifyDeskSelectionState();
      return;
    }

    if (guardianSpireCacheRef.current) {
      sound.playEnergySurge();
      spawnOrMoveGuardianSpire(guardianSpireCacheRef.current, false);
      return;
    }

    if (guardianSpireLoadingRef.current) return;
    guardianSpireLoadingRef.current = true;
    notifyGuardianSpireState();

    loadGlbCached([`/models/guardian_spire.glb`, `/guardian_spire.glb`])
      .then(({ gltf }) => {
        guardianSpireCacheRef.current = gltf.scene;
        sound.playEnergySurge();
        spawnOrMoveGuardianSpire(gltf.scene, false);
      })
      .catch(() => {
        guardianSpireLoadingRef.current = false;
        guardianSpireActiveRef.current = false;
        notifyGuardianSpireState();
      });
  }, [findTargetTube4, notifyDeskSelectionState, notifyGuardianSpireState, spawnOrMoveGuardianSpire]);

  const dismissGuardianSpire = useCallback(() => {
    guardianSpireActiveRef.current = false;
    guardianSpireLoadingRef.current = false;
    guardianSpireDockedRef.current = false;
    if (guardianSpireGroupRef.current) {
      guardianSpireGroupRef.current.visible = false;
    }
    sound.playClick(750);
    notifyGuardianSpireState();
    notifyDeskSelectionState();
  }, [notifyDeskSelectionState, notifyGuardianSpireState]);

  const createPreparedTrashManInstance = useCallback(
    (template: THREE.Group, name: string, includeAccentLight: boolean = true): THREE.Group => {
      const wrapper = new THREE.Group();
      wrapper.name = name;

      const cloned = template.clone(true);
      // Scale raw bounds (~41.06m x 32.33m x 23.19m -> ~3.49m x 2.75m x 1.97m) cleanly under pulli-3 clamp
      cloned.scale.setScalar(0.085);
      cloned.position.set(0, 0, 0);
      cloned.rotation.set(0, 0, 0);

      const tuneTrashMat = (origMat: THREE.Material): THREE.Material => {
        const m = origMat.clone();
        m.side = THREE.DoubleSide;
        const matName = (m.name || '').toLowerCase();
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMapIntensity = 1.6;
          if (matName.includes('eye')) {
            m.color.setHex(0x050810);
            m.metalness = 0.25;
            m.roughness = 0.12;
          } else if (matName.includes('standardsurface2')) {
            m.metalness = 0.38;
            m.roughness = 0.35;
          } else {
            m.metalness = 0.62;
            m.roughness = 0.34;
          }
        }
        return m;
      };

      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          // High-poly overhead showcase unit skips shadow rasterization for 60 FPS
          obj.castShadow = false;
          obj.receiveShadow = true;
          if (obj.material) {
            obj.material = Array.isArray(obj.material)
              ? obj.material.map(tuneTrashMat)
              : tuneTrashMat(obj.material);
          }
        }
      });

      wrapper.add(cloned);
      wrapper.updateMatrixWorld(true);
      const localBox = new THREE.Box3().setFromObject(cloned);
      if (!localBox.isEmpty()) {
        const localCenter = new THREE.Vector3();
        localBox.getCenter(localCenter);
        cloned.position.sub(localCenter);
      }

      // Rely on overhead diagnostics spotlight (keeps NUM_POINT_LIGHTS lean)
      void includeAccentLight;

      // Measure clamp offset below pulli-3 bottom yoke in desk-facing orientation (-Math.PI / 2)
      wrapper.position.set(0, 0, 0);
      wrapper.rotation.set(0, -Math.PI / 2, 0);
      wrapper.updateMatrixWorld(true);
      const worldBox = new THREE.Box3();
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          worldBox.expandByObject(obj);
        }
      });
      if (!worldBox.isEmpty()) {
        const worldCenter = new THREE.Vector3();
        worldBox.getCenter(worldCenter);
        trashManHookOffsetRef.current.set(
          -worldCenter.x,
          -2.65 - worldBox.max.y,
          -worldCenter.z
        );
      }

      return wrapper;
    },
    []
  );

  const spawnOrMoveTrashMan = useCallback(
    (template: THREE.Group, dockImmediately: boolean = false) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      let prevWorldPos: THREE.Vector3 | null = null;
      if (trashManGroupRef.current) {
        prevWorldPos = trashManGroupRef.current.position.clone();
        if (trashManGroupRef.current.parent) {
          trashManGroupRef.current.parent.remove(trashManGroupRef.current);
        }
        trashManGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        trashManGroupRef.current = null;
      }

      const instance = createPreparedTrashManInstance(template, 'trash_man_pulli-3');
      const pulli3 = findSingleTargetPulli('pulli-3');
      const targetPos = pulli3
        ? pulli3.mesh.position.clone().add(trashManHookOffsetRef.current)
        : new THREE.Vector3(40.067, 3.63, -8.731);
      const startPos = dockImmediately ? targetPos : (prevWorldPos ?? trashManStartPosRef.current);

      trashManStartPosRef.current.copy(startPos);
      instance.position.copy(startPos);
      instance.rotation.set(0, -Math.PI / 2, 0);
      instance.visible = true;
      root.add(instance);

      trashManGroupRef.current = instance;
      trashManLoadingRef.current = false;
      trashManActiveRef.current = true;
      trashManDockedRef.current = Boolean(dockImmediately && pulli3);
      trashManApproachRef.current = dockImmediately && pulli3 ? 1 : 0;

      notifyTrashManState();
      notifyDeskSelectionState();
    },
    [createPreparedTrashManInstance, findSingleTargetPulli, notifyDeskSelectionState, notifyTrashManState]
  );

  const callTrashMan = useCallback(() => {
    const pulli3 = findSingleTargetPulli('pulli-3');
    if (!pulli3) return;

    if (trashManGroupRef.current) {
      if (!trashManGroupRef.current.visible) {
        trashManStartPosRef.current.set(25.5, 4.5, -7.5);
        trashManGroupRef.current.position.copy(trashManStartPosRef.current);
      } else {
        trashManStartPosRef.current.copy(trashManGroupRef.current.position);
      }
      trashManGroupRef.current.visible = true;
      trashManActiveRef.current = true;
      trashManDockedRef.current = false;
      trashManApproachRef.current = 0;
      sound.playDoorServo(true);
      notifyTrashManState();
      notifyDeskSelectionState();
      return;
    }

    if (trashManCacheRef.current) {
      sound.playDoorServo(true);
      spawnOrMoveTrashMan(trashManCacheRef.current, false);
      return;
    }

    if (trashManLoadingRef.current) return;
    trashManLoadingRef.current = true;
    notifyTrashManState();

    loadGlbCached([`/models/trash%20man.glb`, `/trash%20man.glb`])
      .then(({ gltf }) => {
        trashManCacheRef.current = gltf.scene;
        sound.playDoorServo(true);
        spawnOrMoveTrashMan(gltf.scene, false);
      })
      .catch(() => {
        trashManLoadingRef.current = false;
        trashManActiveRef.current = false;
        notifyTrashManState();
      });
  }, [findSingleTargetPulli, notifyDeskSelectionState, notifyTrashManState, spawnOrMoveTrashMan]);

  const dismissTrashMan = useCallback(() => {
    trashManActiveRef.current = false;
    trashManLoadingRef.current = false;
    trashManDockedRef.current = false;
    if (trashManGroupRef.current) {
      trashManGroupRef.current.visible = false;
    }
    sound.playClick(750);
    notifyTrashManState();
    notifyDeskSelectionState();
  }, [notifyDeskSelectionState, notifyTrashManState]);

  const focusControlPanel = useCallback(() => {
    targetCamPosRef.current = new THREE.Vector3(19.2, 0.0073 + PLAYER_EYE_HEIGHT, -0.65);
    targetLookAtRef.current = new THREE.Vector3(26.5, 3.0, -0.65);
    if (controlsRef.current) {
      controlsRef.current.target.set(26.5, 3.0, -0.65);
    }
    playerPosRef.current.set(19.2, lastGroundYRef.current, -0.65);
    playerVelocityRef.current.set(0, 0, 0);
    isGroundedRef.current = true;
    playerYawRef.current = -Math.PI / 2; // Facing +X toward desk and rail
    playerPitchRef.current = -0.32;
    sound.playClick(1050);
  }, []);

  const notifyWhiteBoardState = useCallback(() => {
    onWhiteBoardStateChangeRef.current?.({
      active: whiteBoardActiveRef.current,
      loading: whiteBoardLoadingRef.current,
      docked: whiteBoardDockedRef.current,
    });
  }, []);

  const spawnOrActivateWhiteBoard = useCallback(
    (template: THREE.Group, announce: boolean = false) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      if (!whiteBoardGroupRef.current) {
        const existingInRoot = root.children.filter(
          (child) =>
            child.userData?.isWhiteBoard ||
            (child.userData?.isSpawnedExternalModel && /white[_\s-]*board/i.test(child.name))
        );
        if (existingInRoot.length > 0) {
          whiteBoardGroupRef.current = existingInRoot[0];
          for (let i = 1; i < existingInRoot.length; i++) {
            root.remove(existingInRoot[i]);
          }
        }
      }

      if (!whiteBoardGroupRef.current) {
        const instance = template.clone(true);
        instance.name = 'white_board_spawned_model';
        instance.userData.isSpawnedExternalModel = true;
        instance.userData.isWhiteBoard = true;
        instance.updateMatrixWorld(true);

        let anchor: THREE.Object3D | null = null;
        instance.traverse((child) => {
          if (child === instance || !child.name) return;
          if (/white[_\s.-]*board[_\s.-]*(spawn|model|hold)/i.test(child.name)) {
            anchor = child;
          }
        });

        const targetLocalPos = whiteBoardSpawnerPosRef.current.clone();
        root.worldToLocal(targetLocalPos);
        if (anchor) {
          const anchorWorldPos = new THREE.Vector3();
          (anchor as THREE.Object3D).getWorldPosition(anchorWorldPos);
          instance.position.add(targetLocalPos.clone().sub(anchorWorldPos));
          (anchor as THREE.Object3D).visible = false;
        } else {
          instance.position.copy(targetLocalPos);
        }

        applyWhiteBoardTexturesAndUVs(instance);
        instance.traverse((obj) => {
          if (obj.userData?.isHighlightHelper) return;
          if (obj instanceof THREE.Mesh && obj.visible) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (!roomColliderMeshesRef.current.includes(obj)) {
              roomColliderMeshesRef.current.push(obj);
            }
            if (!originalMeshTransformsRef.current.has(obj)) {
              originalMeshTransformsRef.current.set(obj, {
                pos: obj.position.clone(),
                origMat: obj.material,
              });
            }
          }
        });

        root.add(instance);
        instance.updateMatrixWorld(true);
        whiteBoardGroupRef.current = instance;
      }

      whiteBoardGroupRef.current.visible = true;
      whiteBoardActiveRef.current = true;
      whiteBoardLoadingRef.current = false;
      whiteBoardDockedRef.current = true;
      notifyWhiteBoardState();

      if (announce) {
        sound.playClick(1300);
        onObjectSelectedRef.current?.(
          'Luis A. O’Neill Echevarría — Artista y Diseñador 3D',
          "Soy Luis O'Neill, Resuelvo el colapso de rendimiento en los motores gráficos a través de los pilares Spark y System, en un laboratorio de experimentación interactivo donde el usuario es el sujeto de pruebas que valida el rendimiento absoluto de assets 3D, a través de juegos accesibles a través de cualquier móvil o navegador. Con dominio técnico en Maya, Blender, Unreal Engine y con espacio para aprender más, desarrollo desde unidades robóticas y maquinaria hasta criaturas y armas modulares."
        );
      }
    },
    [notifyWhiteBoardState]
  );

  const callWhiteBoard = useCallback(() => {
    if (whiteBoardGroupRef.current) {
      spawnOrActivateWhiteBoard(whiteBoardGroupRef.current as THREE.Group, true);
      return;
    }
    if (whiteBoardCacheRef.current) {
      spawnOrActivateWhiteBoard(whiteBoardCacheRef.current, true);
      return;
    }
    if (whiteBoardLoadingRef.current) return;

    whiteBoardLoadingRef.current = true;
    notifyWhiteBoardState();

    loadGlbCached([`/models/white%20board.glb`, `/white%20board.glb`])
      .then(({ gltf }) => {
        whiteBoardCacheRef.current = gltf.scene;
        spawnOrActivateWhiteBoard(gltf.scene, true);
      })
      .catch(() => {
        whiteBoardLoadingRef.current = false;
        notifyWhiteBoardState();
      });
  }, [notifyWhiteBoardState, spawnOrActivateWhiteBoard]);

  const dismissWhiteBoard = useCallback(() => {
    whiteBoardActiveRef.current = false;
    whiteBoardLoadingRef.current = false;
    whiteBoardDockedRef.current = false;
    if (whiteBoardGroupRef.current) {
      whiteBoardGroupRef.current.visible = false;
    }
    sound.playClick(750);
    notifyWhiteBoardState();
  }, [notifyWhiteBoardState]);

  const focusWhiteBoard = useCallback(() => {
    if (!whiteBoardActiveRef.current || !whiteBoardGroupRef.current || !whiteBoardGroupRef.current.visible) {
      callWhiteBoard();
    }
    targetCamPosRef.current = new THREE.Vector3(1.2, 0.0073 + PLAYER_EYE_HEIGHT, 5.65);
    targetLookAtRef.current = new THREE.Vector3(-6.16, 4.9, 5.65);
    if (controlsRef.current) {
      controlsRef.current.target.set(-6.16, 4.9, 5.65);
    }
    playerPosRef.current.set(1.2, lastGroundYRef.current, 5.65);
    playerVelocityRef.current.set(0, 0, 0);
    isGroundedRef.current = true;
    playerYawRef.current = Math.PI / 2; // Facing -X straight toward the White Board
    playerPitchRef.current = -0.12;
    sound.playClick(1150);
  }, [callWhiteBoard]);

  const generateRoomBotAtSpawn = useCallback(
    (template: THREE.Group) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      disposeRoomBot();
      const cached = roomBotCacheRef.current['watering-bot'];
      let roomInstance: THREE.Group;
      let jetRig: WaterJetRig;

      if (cached && cached.group.parent === root && cached.waterJetRig) {
        roomInstance = cached.group;
        jetRig = cached.waterJetRig;
      } else {
        roomInstance = createPreparedWateringBotInstance(template, 'watering_bot_room_active', false);
        roomInstance.rotation.order = 'YXZ';
        jetRig = createWaterJetRig();
        jetRig.group.scale.setScalar(0.26);
        root.add(jetRig.group);
        root.add(roomInstance);
        roomBotCacheRef.current['watering-bot'] = {
          group: roomInstance,
          waterJetRig: jetRig,
          rotorRig: (roomInstance.userData.rotorRig as WateringBotRotorRig | null) ?? null,
        };
      }

      roomBotPosRef.current.copy(wateringBotHomePosRef.current);
      roomBotYawRef.current = Math.PI; // Facing -Z toward the target dummies in water-bot-range
      roomBotPitchRef.current = 0;

      roomInstance.position.copy(roomBotPosRef.current);
      roomInstance.rotation.set(0, roomBotYawRef.current, 0);
      roomInstance.visible = true;
      jetRig.group.visible = false;

      roomBotWaterJetRef.current = jetRig;
      roomBotGroupRef.current = roomInstance;
      roomBotRotorRigRef.current =
        (roomInstance.userData.rotorRig as WateringBotRotorRig | null) ?? null;
      wateringBotPrevYawRef.current = roomBotYawRef.current;
      wateringBotFlightInputRef.current.forward = 0;
      wateringBotFlightInputRef.current.strafe = 0;
      wateringBotFlightInputRef.current.vertical = 0;
      wateringBotFlightInputRef.current.yawRate = 0;
      roomUnitKindRef.current = 'watering-bot';
      roomBotSpawnedRef.current = true;
      syncRoomAndDroneVisibility();
      notifyPilotState();
    },
    [createPreparedWateringBotInstance, disposeRoomBot, notifyPilotState, syncRoomAndDroneVisibility]
  );

  const generateRoomMinotaurAtSpawn = useCallback(
    (template: THREE.Group) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      disposeRoomBot();
      const cached = roomBotCacheRef.current['minotaur'];
      if (cached && cached.group.parent === root && cached.minotaurRefs) {
        const mRefs = cached.minotaurRefs;
        minotaurInnerRef.current = mRefs.inner;
        minotaurInnerRestYRef.current = mRefs.innerRestY;
        minotaurInnerRef.current.position.y = mRefs.innerRestY;
        minotaurLeftArmPivotRef.current = mRefs.leftArmPivot;
        minotaurRightArmPivotRef.current = mRefs.rightArmPivot;
        minotaurLeftArmRestPosRef.current.copy(mRefs.leftArmRestPos);
        minotaurRightArmRestPosRef.current.copy(mRefs.rightArmRestPos);
        minotaurLeftLegPivotRef.current = mRefs.leftLegPivot;
        minotaurRightLegPivotRef.current = mRefs.rightLegPivot;
        minotaurLeftLegRestPosRef.current.copy(mRefs.leftLegRestPos);
        minotaurRightLegRestPosRef.current.copy(mRefs.rightLegRestPos);
        minotaurLegSpanLocalRef.current = mRefs.legSpanLocal;
        minotaurWalkBlendRef.current = 0;
        minotaurWalkCycleRef.current = 0;
        minotaurSurgeTimerRef.current = 0;
        minotaurSurgeIsDashRef.current = false;

        const ctrl = trainingRoomCtrlRef.current;
        const floorY = ctrl?.floorY ?? 0.301;
        const spawn = ctrl ? ctrl.spawnPos.clone() : new THREE.Vector3(9.89, floorY, -20.76);
        spawn.y = floorY;
        roomBotPosRef.current.copy(spawn);
        roomBotYawRef.current = Math.PI;
        roomBotPitchRef.current = -0.05;
        roomUnitVelYRef.current = 0;

        cached.group.position.copy(roomBotPosRef.current);
        cached.group.rotation.set(0, roomBotYawRef.current, 0);
        cached.group.visible = true;
        roomBotGroupRef.current = cached.group;
        roomUnitKindRef.current = 'minotaur';
        roomBotSpawnedRef.current = true;
        syncRoomAndDroneVisibility();
        notifyPilotState();
        return;
      }

      const roomRig = new THREE.Group();
      roomRig.name = 'minotaur_room_active';
      roomRig.rotation.order = 'YXZ';

      const minotaurInner = createPreparedMinotaurInstance(template, 'minotaur_room_mesh', false);
      // Orient model so its front faces +Z in local rig space (then rig yaw=Math.PI faces -Z into the room)
      minotaurInner.rotation.set(0, 0, 0);
      // Imposing room scale for Minotaur inside training room (feet remain strictly planted on floorY)
      minotaurInner.scale.setScalar(1.48);
      roomRig.add(minotaurInner);
      roomRig.updateMatrixWorld(true);
      const meshBox = new THREE.Box3();
      minotaurInner.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          meshBox.expandByObject(obj);
        }
      });
      if (!meshBox.isEmpty()) {
        minotaurInner.position.y -= meshBox.min.y;
      }

      // Rig Minotaur's right arm (minotaur-3.002 on -X) and left arm (minotaur-3.007 on +X)
      // inside anatomical shoulder pivots so both arms punch cleanly without detaching.
      roomRig.updateMatrixWorld(true);
      let rightArmNode: THREE.Object3D | null = null;
      let leftArmNode: THREE.Object3D | null = null;
      minotaurInner.traverse((obj) => {
        const name = obj.name || '';
        if (!rightArmNode && /minotaur[-_.]?3[._]?002/i.test(name)) {
          rightArmNode = obj;
        } else if (!leftArmNode && /minotaur[-_.]?3[._]?007/i.test(name)) {
          leftArmNode = obj;
        }
      });

      const mountShoulderPivot = (
        armNode: THREE.Object3D | null,
        side: 'right' | 'left'
      ): { pivot: THREE.Group; restPos: THREE.Vector3 } | null => {
        if (!armNode || !armNode.parent) return null;
        roomRig.updateMatrixWorld(true);
        const armBox = new THREE.Box3().setFromObject(armNode);
        if (armBox.isEmpty()) return null;

        const armW = armBox.max.x - armBox.min.x;
        const armH = armBox.max.y - armBox.min.y;
        const armCenterZ = (armBox.min.z + armBox.max.z) * 0.5;
        const shoulderWorld = new THREE.Vector3(
          side === 'right' ? armBox.max.x - armW * 0.14 : armBox.min.x + armW * 0.14,
          armBox.max.y - armH * 0.08,
          armCenterZ
        );

        const armParent = armNode.parent;
        const pivotLocal = shoulderWorld.clone();
        armParent.worldToLocal(pivotLocal);

        const pivot = new THREE.Group();
        pivot.name = `minotaur_${side}_shoulder_pivot`;
        pivot.rotation.order = 'YXZ';
        pivot.position.copy(pivotLocal);
        armParent.add(pivot);
        pivot.updateMatrixWorld(true);
        pivot.attach(armNode);
        return { pivot, restPos: pivot.position.clone() };
      };

      const rightMount = mountShoulderPivot(rightArmNode, 'right');
      const leftMount = mountShoulderPivot(leftArmNode, 'left');
      minotaurInnerRef.current = minotaurInner;
      minotaurInnerRestYRef.current = minotaurInner.position.y;
      minotaurRightArmPivotRef.current = rightMount?.pivot ?? null;
      minotaurLeftArmPivotRef.current = leftMount?.pivot ?? null;
      if (rightMount) minotaurRightArmRestPosRef.current.copy(rightMount.restPos);
      if (leftMount) minotaurLeftArmRestPosRef.current.copy(leftMount.restPos);

      // Partition Minotaur's disconnected left & right leg+foot components out of the main body mesh
      // (minotaur-3.009 primitive 0 has clean, non-overlapping leg islands for y <= 7.8) and mount them
      // inside anatomical hip pivots tucked neatly inside the waist armor/loincloth for a grounded walk cycle.
      const buildCompactSubGeometry = (
        src: THREE.BufferGeometry,
        triIndices: number[]
      ): THREE.BufferGeometry => {
        const sub = new THREE.BufferGeometry();
        const vertMap = new Map<number, number>();
        const uniqueOldVerts: number[] = [];
        const newIndices = new Uint32Array(triIndices.length);

        for (let i = 0; i < triIndices.length; i++) {
          const oldIdx = triIndices[i];
          let mapped = vertMap.get(oldIdx);
          if (mapped === undefined) {
            mapped = uniqueOldVerts.length;
            vertMap.set(oldIdx, mapped);
            uniqueOldVerts.push(oldIdx);
          }
          newIndices[i] = mapped;
        }

        const attrNames = Object.keys(src.attributes);
        for (const attrName of attrNames) {
          const srcAttr = src.getAttribute(attrName);
          if (!(srcAttr instanceof THREE.BufferAttribute)) continue;
          const itemSize = srcAttr.itemSize;
          const outArray = new Float32Array(uniqueOldVerts.length * itemSize);
          for (let i = 0; i < uniqueOldVerts.length; i++) {
            const oldV = uniqueOldVerts[i];
            for (let k = 0; k < itemSize; k++) {
              outArray[i * itemSize + k] = srcAttr.array[oldV * itemSize + k];
            }
          }
          sub.setAttribute(attrName, new THREE.BufferAttribute(outArray, itemSize, srcAttr.normalized));
        }

        if (uniqueOldVerts.length <= 65535) {
          sub.setIndex(new THREE.BufferAttribute(new Uint16Array(newIndices), 1));
        } else {
          sub.setIndex(new THREE.BufferAttribute(newIndices, 1));
        }
        sub.computeBoundingBox();
        sub.computeBoundingSphere();
        return sub;
      };

      let bodyMeshForLegs: THREE.Mesh | null = null;
      minotaurInner.traverse((obj) => {
        if (bodyMeshForLegs || !(obj instanceof THREE.Mesh) || !obj.geometry) return;
        const g = obj.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const bb = g.boundingBox;
        if (!bb) return;
        // Main Minotaur body+legs mesh spans from feet (min.y < 1.0) up to head (max.y > 12.0)
        if (bb.min.y < 1.0 && bb.max.y > 12.0) {
          bodyMeshForLegs = obj;
        }
      });

      minotaurLeftLegPivotRef.current = null;
      minotaurRightLegPivotRef.current = null;
      minotaurWalkBlendRef.current = 0;
      minotaurWalkCycleRef.current = 0;

      if (bodyMeshForLegs && (bodyMeshForLegs as THREE.Mesh).parent) {
        const bodyMesh = bodyMeshForLegs as THREE.Mesh;
        const srcGeom = bodyMesh.geometry;
        const posAttr = srcGeom.getAttribute('position');
        const idxAttr = srcGeom.index;
        if (posAttr) {
          const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
          const upperIdx: number[] = [];
          const leftLegIdx: number[] = [];
          const rightLegIdx: number[] = [];

          for (let t = 0; t < triCount; t++) {
            const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
            const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
            const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
            const maxY = Math.max(posAttr.getY(a), posAttr.getY(b), posAttr.getY(c));
            const avgX = (posAttr.getX(a) + posAttr.getX(b) + posAttr.getX(c)) / 3;

            if (maxY <= 7.8) {
              if (avgX > 0) {
                leftLegIdx.push(a, b, c);
              } else {
                rightLegIdx.push(a, b, c);
              }
            } else {
              upperIdx.push(a, b, c);
            }
          }

          if (leftLegIdx.length > 0 && rightLegIdx.length > 0 && upperIdx.length > 0) {
            const upperGeom = buildCompactSubGeometry(srcGeom, upperIdx);
            const leftLegGeom = buildCompactSubGeometry(srcGeom, leftLegIdx);
            const rightLegGeom = buildCompactSubGeometry(srcGeom, rightLegIdx);

            // Keep srcGeom intact (shared with cached Minotaur template); only swap this instance's geometry.
            bodyMesh.geometry = upperGeom;

            const legParent = bodyMesh.parent!;
            const createLegMesh = (geom: THREE.BufferGeometry, legName: string): THREE.Mesh => {
              const legMat = Array.isArray(bodyMesh.material)
                ? bodyMesh.material.map((m) => m.clone())
                : bodyMesh.material.clone();
              const mesh = new THREE.Mesh(geom, legMat);
              mesh.name = legName;
              mesh.position.copy(bodyMesh.position);
              mesh.quaternion.copy(bodyMesh.quaternion);
              mesh.scale.copy(bodyMesh.scale);
              mesh.castShadow = bodyMesh.castShadow;
              mesh.receiveShadow = bodyMesh.receiveShadow;
              legParent.add(mesh);
              return mesh;
            };

            const leftLegMesh = createLegMesh(leftLegGeom, 'minotaur_left_leg_mesh');
            const rightLegMesh = createLegMesh(rightLegGeom, 'minotaur_right_leg_mesh');

            const mountHipPivot = (
              legMesh: THREE.Mesh,
              side: 'left' | 'right'
            ): { pivot: THREE.Group; restPos: THREE.Vector3; spanLocal: number } | null => {
              roomRig.updateMatrixWorld(true);
              const legBox = new THREE.Box3().setFromObject(legMesh);
              if (legBox.isEmpty()) return null;

              const legH = legBox.max.y - legBox.min.y;
              const legD = legBox.max.z - legBox.min.z;
              // Hip pivot sits high inside the shorts/loincloth & centered on the thigh shaft
              const hipWorld = new THREE.Vector3(
                (legBox.min.x + legBox.max.x) * 0.5,
                legBox.max.y - legH * 0.08,
                (legBox.min.z + legBox.max.z) * 0.5 + legD * 0.14
              );
              const footWorld = new THREE.Vector3(hipWorld.x, legBox.min.y, hipWorld.z);

              const pivotLocal = hipWorld.clone();
              legParent.worldToLocal(pivotLocal);
              const footLocal = footWorld.clone();
              legParent.worldToLocal(footLocal);
              const spanLocal = Math.max(0.5, Math.abs(pivotLocal.y - footLocal.y));

              const pivot = new THREE.Group();
              pivot.name = `minotaur_${side}_hip_pivot`;
              pivot.rotation.order = 'YXZ';
              pivot.position.copy(pivotLocal);
              legParent.add(pivot);
              pivot.updateMatrixWorld(true);
              pivot.attach(legMesh);
              return { pivot, restPos: pivot.position.clone(), spanLocal };
            };

            const leftLegMount = mountHipPivot(leftLegMesh, 'left');
            const rightLegMount = mountHipPivot(rightLegMesh, 'right');
            minotaurLeftLegPivotRef.current = leftLegMount?.pivot ?? null;
            minotaurRightLegPivotRef.current = rightLegMount?.pivot ?? null;
            if (leftLegMount) {
              minotaurLeftLegRestPosRef.current.copy(leftLegMount.restPos);
              minotaurLegSpanLocalRef.current = leftLegMount.spanLocal;
            }
            if (rightLegMount) {
              minotaurRightLegRestPosRef.current.copy(rightLegMount.restPos);
            }
          }
        }
      }

      const ctrl = trainingRoomCtrlRef.current;
      const floorY = ctrl?.floorY ?? 0.301;
      const spawn = ctrl ? ctrl.spawnPos.clone() : new THREE.Vector3(9.89, floorY, -20.76);
      spawn.y = floorY;
      roomBotPosRef.current.copy(spawn);
      roomBotYawRef.current = Math.PI;
      roomBotPitchRef.current = -0.05;
      roomUnitVelYRef.current = 0;

      roomRig.position.copy(roomBotPosRef.current);
      roomRig.rotation.set(0, roomBotYawRef.current, 0);

      root.add(roomRig);
      roomBotCacheRef.current['minotaur'] = {
        group: roomRig,
        minotaurRefs: {
          inner: minotaurInner,
          innerRestY: minotaurInnerRestYRef.current,
          leftArmPivot: minotaurLeftArmPivotRef.current,
          rightArmPivot: minotaurRightArmPivotRef.current,
          leftArmRestPos: minotaurLeftArmRestPosRef.current.clone(),
          rightArmRestPos: minotaurRightArmRestPosRef.current.clone(),
          leftLegPivot: minotaurLeftLegPivotRef.current,
          rightLegPivot: minotaurRightLegPivotRef.current,
          leftLegRestPos: minotaurLeftLegRestPosRef.current.clone(),
          rightLegRestPos: minotaurRightLegRestPosRef.current.clone(),
          legSpanLocal: minotaurLegSpanLocalRef.current,
        },
      };
      roomBotGroupRef.current = roomRig;
      roomUnitKindRef.current = 'minotaur';
      roomBotSpawnedRef.current = true;
      syncRoomAndDroneVisibility();
      notifyPilotState();
    },
    [createPreparedMinotaurInstance, disposeRoomBot, notifyPilotState, syncRoomAndDroneVisibility]
  );

  const generateRoomTrashManAtSpawn = useCallback(
    (template: THREE.Group) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      disposeRoomBot();
      const cached = roomBotCacheRef.current['trash-man'];
      if (cached && cached.group.parent === root && cached.trashRefs) {
        const tRefs = cached.trashRefs;
        roomUnitSawNodesRef.current = tRefs.saws;
        roomUnitFaceNodeRef.current = tRefs.faceNode;
        roomUnitFaceRestRotXRef.current = tRefs.faceRestRotX;
        roomUnitMouthNodeRef.current = tRefs.mouthNode;
        roomUnitMouthRestRotXRef.current = tRefs.mouthRestRotX;
        trashInnerRef.current = tRefs.inner;
        trashInnerRestYRef.current = tRefs.innerRestY;
        trashLeftHipRef.current = tRefs.lHip;
        trashRightHipRef.current = tRefs.rHip;
        trashLeftKneeRef.current = tRefs.lKnee;
        trashRightKneeRef.current = tRefs.rKnee;
        trashLeftFootRef.current = tRefs.lFoot;
        trashRightFootRef.current = tRefs.rFoot;
        trashLegRestRotXRef.current = { ...tRefs.legRestRotX };
        trashWalkCycleRef.current = 0;
        trashWalkBlendRef.current = 0;
        trashIsMovingRef.current = false;
        trashIsSprintingRef.current = false;

        const ctrl = trashCollectionCtrlRef.current;
        const floorY = ctrl?.floorY ?? 0.134;
        const spawn = ctrl ? ctrl.spawnPos.clone() : new THREE.Vector3(10.0, floorY, -21.0);
        spawn.y = floorY;
        roomBotPosRef.current.copy(spawn);
        roomBotYawRef.current = Math.PI;
        roomBotPitchRef.current = -0.05;
        roomUnitVelYRef.current = 0;

        cached.group.position.copy(roomBotPosRef.current);
        cached.group.rotation.set(0, roomBotYawRef.current, 0);
        cached.group.visible = true;
        roomBotGroupRef.current = cached.group;
        roomUnitKindRef.current = 'trash-man';
        roomBotSpawnedRef.current = true;
        syncRoomAndDroneVisibility();
        notifyPilotState();
        return;
      }

      const roomRig = new THREE.Group();
      roomRig.name = 'trash_man_room_active';
      roomRig.rotation.order = 'YXZ';

      const trashInner = createPreparedTrashManInstance(template, 'trash_man_room_mesh', false);
      // Orient model so its front face/mouth faces +Z in local rig space (then rig yaw=Math.PI faces -Z into the room)
      trashInner.rotation.set(0, 0, 0);
      // Imposing room scale for Trash-Man inside trash collection (feet remain strictly planted on floorY)
      trashInner.scale.setScalar(1.56);
      roomRig.add(trashInner);
      roomRig.updateMatrixWorld(true);
      const meshBox = new THREE.Box3();
      trashInner.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          meshBox.expandByObject(obj);
        }
      });
      if (!meshBox.isEmpty()) {
        trashInner.position.y -= meshBox.min.y;
      }

      const saws: THREE.Object3D[] = [];
      let faceNode: THREE.Object3D | null = null;
      let mouthNode: THREE.Object3D | null = null;
      let lHipNode: THREE.Object3D | null = null;
      let rHipNode: THREE.Object3D | null = null;
      let lKneeNode: THREE.Object3D | null = null;
      let rKneeNode: THREE.Object3D | null = null;
      let lFootNode: THREE.Object3D | null = null;
      let rFootNode: THREE.Object3D | null = null;
      trashInner.traverse((obj) => {
        const ln = (obj.name || '').toLowerCase();
        if (ln.includes('pcylinder43') || ln.includes('pcylinder46') || ln.includes('pcylinder48')) {
          saws.push(obj);
        } else if (ln === 'face') {
          faceNode = obj;
        } else if (ln === 'lower_mouth' || ln === 'lower mouth') {
          mouthNode = obj;
        } else if (ln === 'l_joint' || ln === 'l joint') {
          lHipNode = obj;
        } else if (ln === 'r_joint' || ln === 'r joint') {
          rHipNode = obj;
        } else if (ln === 'l_leg_joint' || ln === 'l leg joint') {
          lKneeNode = obj;
        } else if (ln === 'r_leg_joint' || ln === 'r leg joint') {
          rKneeNode = obj;
        } else if (ln === 'l_feet' || ln === 'l feet') {
          lFootNode = obj;
        } else if (ln === 'r_feet' || ln === 'r feet') {
          rFootNode = obj;
        }
      });
      roomUnitSawNodesRef.current = saws;
      roomUnitFaceNodeRef.current = faceNode;
      roomUnitFaceRestRotXRef.current = faceNode ? (faceNode as THREE.Object3D).rotation.x : 0;
      roomUnitMouthNodeRef.current = mouthNode;
      roomUnitMouthRestRotXRef.current = mouthNode ? (mouthNode as THREE.Object3D).rotation.x : 0;
      trashInnerRef.current = trashInner;
      trashInnerRestYRef.current = trashInner.position.y;
      trashLeftHipRef.current = lHipNode;
      trashRightHipRef.current = rHipNode;
      trashLeftKneeRef.current = lKneeNode;
      trashRightKneeRef.current = rKneeNode;
      trashLeftFootRef.current = lFootNode;
      trashRightFootRef.current = rFootNode;
      trashLegRestRotXRef.current = {
        lHip: lHipNode ? (lHipNode as THREE.Object3D).rotation.x : 0,
        rHip: rHipNode ? (rHipNode as THREE.Object3D).rotation.x : 0,
        lKnee: lKneeNode ? (lKneeNode as THREE.Object3D).rotation.x : 0,
        rKnee: rKneeNode ? (rKneeNode as THREE.Object3D).rotation.x : 0,
        lFoot: lFootNode ? (lFootNode as THREE.Object3D).rotation.x : 0,
        rFoot: rFootNode ? (rFootNode as THREE.Object3D).rotation.x : 0,
      };
      trashWalkCycleRef.current = 0;
      trashWalkBlendRef.current = 0;
      trashIsMovingRef.current = false;
      trashIsSprintingRef.current = false;

      const ctrl = trashCollectionCtrlRef.current;
      const floorY = ctrl?.floorY ?? 0.134;
      const spawn = ctrl ? ctrl.spawnPos.clone() : new THREE.Vector3(10.0, floorY, -21.0);
      spawn.y = floorY;
      roomBotPosRef.current.copy(spawn);
      roomBotYawRef.current = Math.PI;
      roomBotPitchRef.current = -0.05;
      roomUnitVelYRef.current = 0;

      roomRig.position.copy(roomBotPosRef.current);
      roomRig.rotation.set(0, roomBotYawRef.current, 0);

      root.add(roomRig);
      roomBotCacheRef.current['trash-man'] = {
        group: roomRig,
        trashRefs: {
          saws,
          faceNode,
          faceRestRotX: roomUnitFaceRestRotXRef.current,
          mouthNode,
          mouthRestRotX: roomUnitMouthRestRotXRef.current,
          inner: trashInner,
          innerRestY: trashInnerRestYRef.current,
          lHip: lHipNode,
          rHip: rHipNode,
          lKnee: lKneeNode,
          rKnee: rKneeNode,
          lFoot: lFootNode,
          rFoot: rFootNode,
          legRestRotX: { ...trashLegRestRotXRef.current },
        },
      };
      roomBotGroupRef.current = roomRig;
      roomUnitKindRef.current = 'trash-man';
      roomBotSpawnedRef.current = true;
      syncRoomAndDroneVisibility();
      notifyPilotState();
    },
    [createPreparedTrashManInstance, disposeRoomBot, notifyPilotState, syncRoomAndDroneVisibility]
  );

  // On-demand / background pre-warm loader for trash collection.glb with callback queueing
  const ensureTrashCollectionRoomLoaded = useCallback(
    (onReady?: () => void, silent = false) => {
      if (trashCollectionCtrlRef.current && roomRegistryRef.current.has('trash-collection')) {
        onReady?.();
        return;
      }
      if (onReady) {
        trashRoomReadyCallbacksRef.current.push(onReady);
      }
      if (trashRoomLoadingRef.current) return;

      const root = loadedModelGroupRef.current;
      if (!root) return;

      trashRoomLoadingRef.current = true;
      const urls = [`/models/trash%20collection.glb`, `/trash%20collection.glb`];

      const flushCallbacks = () => {
        const cbs = trashRoomReadyCallbacksRef.current.splice(0);
        for (let i = 0; i < cbs.length; i++) {
          cbs[i]();
        }
      };

      const mountTrashScene = async (trashScene: THREE.Group) => {
        const activeRoot = loadedModelGroupRef.current;
        if (!activeRoot) {
          trashRoomLoadingRef.current = false;
          trashRoomReadyCallbacksRef.current.length = 0;
          return;
        }
        const ctrl = prepareTrashCollectionRoom(trashScene, roomSpawnerWorldPosRef.current, activeRoot);
        trashScene.updateMatrixWorld(true);

        // Pre-compile shaders while detached from scene if user hasn't opened the room yet (zero frame stutter)
        if (activeRoomIdRef.current !== 'trash-collection') {
          await warmDetachedObjectShaders(trashScene);
          if (loadedModelGroupRef.current !== activeRoot) {
            ctrl.dispose();
            trashRoomLoadingRef.current = false;
            trashRoomReadyCallbacksRef.current.length = 0;
            return;
          }
        }

        trashRoomLoadingRef.current = false;
        activeRoot.add(trashScene);
        trashCollectionCtrlRef.current?.dispose();
        trashCollectionCtrlRef.current = ctrl;
        trashScene.updateMatrixWorld(true);
        roomRegistryRef.current.set('trash-collection', trashScene);
        trashScene.visible = activeRoomIdRef.current === 'trash-collection';

        if (roomUnitKindRef.current === 'trash-man' && roomBotGroupRef.current) {
          roomBotPosRef.current.copy(ctrl.spawnPos);
          roomBotPosRef.current.y = ctrl.floorY;
          roomBotGroupRef.current.position.copy(roomBotPosRef.current);
        }

        // Register only static structural room meshes for raycast/collision (skip pooled trash & helpers)
        trashScene.traverse((rObj) => {
          if (
            rObj instanceof THREE.Mesh &&
            rObj.visible &&
            !rObj.userData?.isHighlightHelper &&
            !rObj.userData?.isTrashPoolItem
          ) {
            if (!roomColliderMeshesRef.current.includes(rObj)) {
              roomColliderMeshesRef.current.push(rObj);
            }
            if (!originalMeshTransformsRef.current.has(rObj)) {
              originalMeshTransformsRef.current.set(rObj, {
                pos: rObj.position.clone(),
                origMat: rObj.material,
              });
            }
          }
        });

        syncRoomAndDroneVisibility();
        notifyPilotState();
        flushCallbacks();
      };

      loadGlbCached(urls)
        .then(({ gltf }) => {
          void mountTrashScene(gltf.scene);
        })
        .catch(() => {
          trashRoomLoadingRef.current = false;
          trashRoomReadyCallbacksRef.current.length = 0;
          if (!silent) {
            onObjectSelectedRef.current?.(
              'Error al cargar Trash Collection',
              'No se pudo cargar trash collection.glb. Verifica que el archivo esté disponible.'
            );
          }
        });
    },
    [notifyPilotState, syncRoomAndDroneVisibility, warmDetachedObjectShaders]
  );

  // Preload / on-demand loader for racing room.glb with callback queueing & zero Draco worker overhead
  const ensureRacingRoomLoaded = useCallback(
    (onReady?: () => void, silent = false) => {
      if (racingRoomCtrlRef.current && roomRegistryRef.current.has('racing-room')) {
        onReady?.();
        return;
      }
      if (onReady) {
        racingRoomReadyCallbacksRef.current.push(onReady);
      }
      if (racingRoomLoadingRef.current) {
        if (!silent) setRacingRoomLoadingUi(true);
        return;
      }
      const root = loadedModelGroupRef.current;
      if (!root) return;

      racingRoomLoadingRef.current = true;
      if (!silent) setRacingRoomLoadingUi(true);

      const urls = [
        `/models/racing%20room2.glb`,
        `/racing%20room2.glb`,
      ];

      const flushCallbacks = () => {
        const cbs = racingRoomReadyCallbacksRef.current.splice(0);
        for (let i = 0; i < cbs.length; i++) {
          cbs[i]();
        }
      };

      const mountRacingScene = async (racingScene: THREE.Group) => {
        const activeRoot = loadedModelGroupRef.current;
        if (!activeRoot) {
          racingRoomLoadingRef.current = false;
          setRacingRoomLoadingUi(false);
          racingRoomReadyCallbacksRef.current.length = 0;
          return;
        }
        racingScene.name = 'racing_room_instance';
        racingScene.position.set(0, 0, 0);
        racingScene.rotation.set(0, 0, 0);
        racingScene.updateMatrixWorld(true);

        const ctrl = prepareRacingRoom(racingScene);

        // Pre-compile racing room shaders asynchronously while detached if not currently selected
        if (activeRoomIdRef.current !== 'racing-room') {
          await warmDetachedObjectShaders(racingScene);
          if (loadedModelGroupRef.current !== activeRoot) {
            ctrl.dispose();
            racingRoomLoadingRef.current = false;
            setRacingRoomLoadingUi(false);
            racingRoomReadyCallbacksRef.current.length = 0;
            return;
          }
        }

        racingRoomLoadingRef.current = false;
        setRacingRoomLoadingUi(false);
        racingRoomCtrlRef.current?.dispose();
        racingRoomCtrlRef.current = ctrl;

        activeRoot.add(racingScene);
        roomRegistryRef.current.set('racing-room', racingScene);
        syncRoomAndDroneVisibility();
        flushCallbacks();
      };

      loadGlbCached(urls)
        .then(({ gltf }) => {
          void mountRacingScene(gltf.scene);
        })
        .catch(() => {
          racingRoomLoadingRef.current = false;
          setRacingRoomLoadingUi(false);
          racingRoomReadyCallbacksRef.current.length = 0;
          if (!silent) {
            onObjectSelectedRef.current?.(
              'Error al cargar Racing Room 2',
              'No se pudo cargar racing room2.glb. Verifica que el archivo esté disponible.'
            );
          }
        });
    },
    [syncRoomAndDroneVisibility, warmDetachedObjectShaders]
  );

  const generateRoomBallBotAtSpawn = useCallback(
    (template: THREE.Group) => {
      const root = loadedModelGroupRef.current;
      if (!root) return;

      disposeRoomBot();
      const ctrl = racingRoomCtrlRef.current;
      const cached = roomBotCacheRef.current['ball-bot'];

      // Always return Ball Bot to its main staging bay in 4-legged quadruped form on spawn/re-select
      const spawnYaw = ctrl
        ? ctrl.teleportToStaging(roomBotPosRef.current, ballRoomVelRef.current)
        : Math.PI;
      if (!ctrl) {
        roomBotPosRef.current.set(10.5, 0.91, -21.2);
        ballRoomVelRef.current.set(0, 0, 0);
      }
      roomBotYawRef.current = spawnYaw;
      roomBotPitchRef.current = -0.08;
      ballIsGroundedRef.current = true;
      ballBoostDashQueuedRef.current = false;
      ballJumpQueuedRef.current = false;
      lastRaceHudRef.current.onTrack = false;
      lastRaceHudRef.current.onTeleporter = false;
      setRaceOnTrackUi(false);
      setBallOnTeleporterUi(false);

      if (cached && cached.group.parent === root && cached.ballRefs) {
        const { spinPivot, quadrupedRig } = cached.ballRefs;
        if (quadrupedRig) {
          quadrupedRig.root.visible = true;
          quadrupedRig.setFacingYaw(roomBotYawRef.current);
        }
        spinPivot.visible = !quadrupedRig;
        spinPivot.quaternion.identity();

        cached.group.position.copy(roomBotPosRef.current);
        cached.group.rotation.set(0, 0, 0);
        cached.group.visible = true;

        roomBotGroupRef.current = cached.group;
        ballSpinPivotRef.current = spinPivot;
        ballQuadrupedRigRef.current = quadrupedRig;
        roomUnitKindRef.current = 'ball-bot';
        roomBotSpawnedRef.current = true;
        syncRoomAndDroneVisibility();
        notifyPilotState();
        return;
      }

      const roomRig = new THREE.Group();
      roomRig.name = 'ball_bot_room_rig';

      const spinPivot = new THREE.Group();
      spinPivot.name = 'ball_bot_spin_pivot';

      const ballInner = createPreparedBallBotInstance(template, 'ball_bot_room_mesh', false);
      // Clone visible mesh geometries so disposal never disposes the cached/pulli-2 sphere geometry
      let primarySphereMesh: THREE.Mesh | null = null;
      ballInner.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible && obj.geometry) {
          obj.geometry = obj.geometry.clone();
          obj.castShadow = false;
          obj.receiveShadow = true;
          if (!primarySphereMesh) {
            primarySphereMesh = obj;
          }
        }
      });
      const ballRadius = ctrl?.ballRadius ?? 1.05;

      // Match racingRoom.ts ballRadius (1.05m) using the true spherical shell radius (ignoring
      // the twin symmetric side hub caps along the rotated local-Y axis) and center the exact
      // mathematical sphere center on spinPivot (0, 0, 0) for zero rolling wobble.
      ballInner.scale.setScalar(1);
      ballInner.position.set(0, 0, 0);
      ballInner.rotation.set(0, 0, 0);
      spinPivot.add(ballInner);
      spinPivot.updateMatrixWorld(true);

      const unscaledSphereBox = new THREE.Box3();
      ballInner.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible) {
          unscaledSphereBox.expandByObject(obj);
        }
      });
      if (!unscaledSphereBox.isEmpty()) {
        const boxSize = new THREE.Vector3();
        unscaledSphereBox.getSize(boxSize);
        const trueSphereRadius = Math.min(boxSize.x, boxSize.y, boxSize.z) * 0.5;
        if (trueSphereRadius > 0.001) {
          ballInner.scale.setScalar(ballRadius / trueSphereRadius);
        }
        spinPivot.updateMatrixWorld(true);

        if (primarySphereMesh && /^ball/i.test((primarySphereMesh as THREE.Mesh).name)) {
          // Exact outer-shell sphere center in ball.005 local space is (0, 0.1024, 0)
          const exactCenterWorld = new THREE.Vector3(0, 0.1024, 0).applyMatrix4(
            (primarySphereMesh as THREE.Mesh).matrixWorld
          );
          const exactCenterInPivot = spinPivot.worldToLocal(exactCenterWorld.clone());
          ballInner.position.sub(exactCenterInPivot);
        } else {
          const scaledBox = new THREE.Box3();
          ballInner.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.visible) {
              scaledBox.expandByObject(obj);
            }
          });
          if (!scaledBox.isEmpty()) {
            const visCenter = new THREE.Vector3();
            scaledBox.getCenter(visCenter);
            ballInner.position.sub(spinPivot.worldToLocal(visCenter.clone()));
          }
        }
      }
      roomRig.add(spinPivot);

      // Build articulated quadruped rig (shown inside Racing Room bay; switches to sphere ONLY on Racecourse)
      const quadrupedRig = buildBallBotQuadrupedRig(template, -ballRadius);
      if (quadrupedRig) {
        quadrupedRig.root.visible = true;
        quadrupedRig.setFacingYaw(roomBotYawRef.current);
        roomRig.add(quadrupedRig.root);
      }
      spinPivot.visible = !quadrupedRig;
      spinPivot.quaternion.identity();

      roomRig.position.copy(roomBotPosRef.current);
      roomRig.rotation.set(0, 0, 0);

      root.add(roomRig);
      roomBotCacheRef.current['ball-bot'] = {
        group: roomRig,
        ballRefs: { spinPivot, quadrupedRig },
      };
      roomBotGroupRef.current = roomRig;
      ballSpinPivotRef.current = spinPivot;
      ballQuadrupedRigRef.current = quadrupedRig;
      roomUnitKindRef.current = 'ball-bot';
      roomBotSpawnedRef.current = true;
      syncRoomAndDroneVisibility();
      notifyPilotState();
    },
    [createPreparedBallBotInstance, disposeRoomBot, notifyPilotState, syncRoomAndDroneVisibility]
  );

  const toggleBallBotTrackWarp = useCallback(() => {
    const ctrl = racingRoomCtrlRef.current;
    if (!ctrl || roomUnitKindRef.current !== 'ball-bot' || !roomBotGroupRef.current) return;
    if (ctrl.isOnTrack()) {
      const yaw = ctrl.teleportToStaging(roomBotPosRef.current, ballRoomVelRef.current);
      roomBotYawRef.current = yaw;
      roomBotPitchRef.current = -0.08;
      ballSpinPivotRef.current?.quaternion.identity();
      ballIsGroundedRef.current = true;
      if (ballSpinPivotRef.current) ballSpinPivotRef.current.visible = !ballQuadrupedRigRef.current;
      if (ballQuadrupedRigRef.current) {
        ballQuadrupedRigRef.current.root.visible = true;
        ballQuadrupedRigRef.current.setFacingYaw(yaw);
      }
      lastRaceHudRef.current.onTrack = false;
      lastRaceHudRef.current.onTeleporter = false;
      setRaceOnTrackUi(false);
      setBallOnTeleporterUi(false);
      syncRoomAndDroneVisibility();
      sound.playEnergySurge();
      notifyPilotState();
      onObjectSelectedRef.current?.(
        'Teleporter: Bahía de Racing Room',
        'Ball Bot regresó a la bahía en modo cuadrúpedo frente al marcador.'
      );
    } else {
      const yaw = ctrl.teleportToTrack(roomBotPosRef.current, ballRoomVelRef.current);
      roomBotYawRef.current = yaw;
      roomBotPitchRef.current = -0.08;
      ballSpinPivotRef.current?.quaternion.identity();
      ballIsGroundedRef.current = true;
      if (ballSpinPivotRef.current) ballSpinPivotRef.current.visible = true;
      if (ballQuadrupedRigRef.current) ballQuadrupedRigRef.current.root.visible = false;
      lastRaceHudRef.current.onTrack = true;
      lastRaceHudRef.current.onTeleporter = false;
      setRaceOnTrackUi(true);
      setBallOnTeleporterUi(false);
      syncRoomAndDroneVisibility();
      sound.playEnergySurge();
      notifyPilotState();
      onObjectSelectedRef.current?.(
        'Teleporter: Circuito de Carreras Activo',
        '¡Ball Bot desplegado en forma esférica en el Racecourse! Usa WASD para rodar, Shift/Clic para Turbo, Space para saltar y [T] para volver a la bahía.'
      );
    }
  }, [notifyPilotState, syncRoomAndDroneVisibility]);

  const selectFrontModel = useCallback(() => {
    if (selectButtonRigRef.current) {
      selectButtonRigRef.current.pressTimer = 0.22;
    }

    const front = getModelInFrontOfDesk();
    if (!front.id) {
      if (controlModeRef.current === 'bot') exitBotControlMode();
      selectedTargetIdRef.current = null;
      selectedTargetLabelRef.current = null;
      activeRoomIdRef.current = null;
      disposeRoomBot();
      syncRoomAndDroneVisibility();
      notifyDeskSelectionState();
      notifyPilotState();
      sound.playClick(650);
      return;
    }

    // Pressing select again while the same target is already active clears the selection (room becomes empty)
    if (selectedTargetIdRef.current === front.id) {
      if (controlModeRef.current === 'bot') exitBotControlMode();
      selectedTargetIdRef.current = null;
      selectedTargetLabelRef.current = null;
      activeRoomIdRef.current = null;
      disposeRoomBot();
      syncRoomAndDroneVisibility();
      notifyDeskSelectionState();
      notifyPilotState();
      sound.playClick(700);
      onObjectSelectedRef.current?.(
        'Selección de Mesa: Sala Vacía',
        'Se quitó la selección actual. La sala de pruebas está vacía hasta seleccionar un modelo frente a la mesa.'
      );
      return;
    }

    if (controlModeRef.current === 'bot') exitBotControlMode();

    selectedTargetIdRef.current = front.id;
    selectedTargetLabelRef.current = front.label;
    const roomMapping = MODEL_TO_ROOM_MAP[front.id] ?? null;
    activeRoomIdRef.current = roomMapping ? roomMapping.roomId : null;
    botAttackModeRef.current = 'hose';

    if (front.id === 'watering-bot') {
      if (wateringBotCacheRef.current) {
        generateRoomBotAtSpawn(wateringBotCacheRef.current);
      } else {
        loadGlbCached([`/models/watering%20bot.glb`, `/watering%20bot.glb`])
          .then(({ gltf }) => {
            wateringBotCacheRef.current = gltf.scene;
            if (selectedTargetIdRef.current === 'watering-bot') {
              generateRoomBotAtSpawn(gltf.scene);
            }
          })
          .catch(() => {});
      }
    } else if (front.id === 'minotaur') {
      if (minotaurCacheRef.current) {
        generateRoomMinotaurAtSpawn(minotaurCacheRef.current);
      } else {
        loadGlbCached([`/models/minotaur.glb`, `/minotaur.glb`])
          .then(({ gltf }) => {
            minotaurCacheRef.current = gltf.scene;
            if (selectedTargetIdRef.current === 'minotaur') {
              generateRoomMinotaurAtSpawn(gltf.scene);
            }
          })
          .catch(() => {});
      }
      // Guarantee Guardian Spire boss is mounted inside training room2 whenever Minotaur is selected
      if (trainingRoomCtrlRef.current && !trainingRoomCtrlRef.current.hasGuardianSpireEnemy()) {
        if (guardianSpireCacheRef.current) {
          trainingRoomCtrlRef.current.mountGuardianSpireEnemy(guardianSpireCacheRef.current);
        } else {
          loadGlbCached([`/models/guardian_spire.glb`, `/guardian_spire.glb`])
            .then(({ gltf }) => {
              guardianSpireCacheRef.current = gltf.scene;
              if (trainingRoomCtrlRef.current && !trainingRoomCtrlRef.current.hasGuardianSpireEnemy()) {
                trainingRoomCtrlRef.current.mountGuardianSpireEnemy(gltf.scene);
              }
            })
            .catch(() => {});
        }
      }
    } else if (front.id === 'trash-man') {
      const spawnTrashManWhenReady = () => {
        if (selectedTargetIdRef.current !== 'trash-man') return;
        if (trashManCacheRef.current) {
          generateRoomTrashManAtSpawn(trashManCacheRef.current);
        } else {
          loadGlbCached([`/models/trash%20man.glb`, `/trash%20man.glb`])
            .then(({ gltf }) => {
              trashManCacheRef.current = gltf.scene;
              if (selectedTargetIdRef.current === 'trash-man') {
                generateRoomTrashManAtSpawn(gltf.scene);
              }
            })
            .catch(() => {});
        }
      };

      // Load trash collection.glb on demand on first Trash-Man selection
      ensureTrashCollectionRoomLoaded(() => {
        if (selectedTargetIdRef.current !== 'trash-man') return;
        if (roomUnitKindRef.current === 'trash-man' && roomBotGroupRef.current && trashCollectionCtrlRef.current) {
          roomBotPosRef.current.copy(trashCollectionCtrlRef.current.spawnPos);
          roomBotPosRef.current.y = trashCollectionCtrlRef.current.floorY;
          roomBotGroupRef.current.position.copy(roomBotPosRef.current);
          syncRoomAndDroneVisibility();
          notifyPilotState();
        } else {
          spawnTrashManWhenReady();
        }
      });

      if (trashManCacheRef.current && trashCollectionCtrlRef.current) {
        generateRoomTrashManAtSpawn(trashManCacheRef.current);
      } else {
        spawnTrashManWhenReady();
      }
    } else if (front.id === 'ball-bot') {
      const spawnBallWhenReady = () => {
        if (selectedTargetIdRef.current !== 'ball-bot') return;
        if (ballBotCacheRef.current) {
          generateRoomBallBotAtSpawn(ballBotCacheRef.current);
        } else {
          loadGlbCached([`/models/ball%20bot.glb`, `/ball%20bot.glb`])
            .then(({ gltf }) => {
              ballBotCacheRef.current = gltf.scene;
              if (selectedTargetIdRef.current === 'ball-bot') {
                generateRoomBallBotAtSpawn(gltf.scene);
              }
            })
            .catch(() => {});
        }
      };

      // Lazy-load racing room.glb on first Ball Bot selection
      ensureRacingRoomLoaded(() => {
        if (selectedTargetIdRef.current !== 'ball-bot') return;
        if (roomUnitKindRef.current === 'ball-bot' && roomBotGroupRef.current && racingRoomCtrlRef.current) {
          const nextYaw = racingRoomCtrlRef.current.teleportToStaging(
            roomBotPosRef.current,
            ballRoomVelRef.current
          );
          roomBotYawRef.current = nextYaw;
          roomBotPitchRef.current = -0.08;
          ballIsGroundedRef.current = true;
          ballSpinPivotRef.current?.quaternion.identity();
          if (ballSpinPivotRef.current) {
            ballSpinPivotRef.current.visible = !ballQuadrupedRigRef.current;
          }
          if (ballQuadrupedRigRef.current) {
            ballQuadrupedRigRef.current.root.visible = true;
            ballQuadrupedRigRef.current.setFacingYaw(nextYaw);
          }
          lastRaceHudRef.current.onTrack = false;
          lastRaceHudRef.current.onTeleporter = false;
          setRaceOnTrackUi(false);
          setBallOnTeleporterUi(false);
          roomBotGroupRef.current.position.copy(roomBotPosRef.current);
          syncRoomAndDroneVisibility();
          notifyPilotState();
        } else {
          spawnBallWhenReady();
        }
      });

      if (ballBotCacheRef.current && racingRoomCtrlRef.current) {
        generateRoomBallBotAtSpawn(ballBotCacheRef.current);
      } else {
        spawnBallWhenReady();
      }
    } else {
      disposeRoomBot();
    }

    syncRoomAndDroneVisibility();
    notifyDeskSelectionState();
    notifyPilotState();

    if (roomMapping) {
      sound.playTransferConfirm();
      floorConduitRigRef.current?.triggerSurge();
      if (isCertifiableUnitId(front.id)) {
        onUnitCalibratedRef.current?.(front.id);
      }
      onObjectSelectedRef.current?.(
        `Modelo Calibrado en ${roomMapping.roomLabel}`,
        front.id === 'ball-bot' && !racingRoomCtrlRef.current
          ? 'Cargando racing room2.glb bajo demanda (optimizado). Sigue el conducto luminoso al "control pedestal" (clic o [E]) para pilotar Ball Bot.'
          : `${front.label} calibrado y enrutado a ${roomMapping.roomLabel}. Sigue el conducto luminoso al "control pedestal" (clic o [E]) para pilotarlo.`
      );
    } else {
      sound.playClick(950);
      onObjectSelectedRef.current?.(
        `Sala [BAJO CONSTRUCCION]: ${front.label}`,
        'Este modelo aún no tiene un cuarto asignado. Se muestra la cartelera [BAJO CONSTRUCCION] en la bahía de pruebas.'
      );
    }
  }, [
    disposeRoomBot,
    ensureRacingRoomLoaded,
    ensureTrashCollectionRoomLoaded,
    exitBotControlMode,
    generateRoomBallBotAtSpawn,
    generateRoomBotAtSpawn,
    generateRoomMinotaurAtSpawn,
    generateRoomTrashManAtSpawn,
    getModelInFrontOfDesk,
    notifyDeskSelectionState,
    notifyPilotState,
    syncRoomAndDroneVisibility,
  ]);

  const selectFrontModelRef = useRef(selectFrontModel);
  selectFrontModelRef.current = selectFrontModel;

  const startCalibrationHold = useCallback((_source: 'pointer' | 'key' = 'pointer') => {
    if (controlModeRef.current === 'bot') return;
    if (calibrationAutoChargeRef.current) return;
    const front = getModelInFrontOfDesk();
    if (!front.id || selectedTargetIdRef.current === front.id) {
      calibrationHoldActiveRef.current = false;
      calibrationAutoChargeRef.current = false;
      calibrationProgressRef.current = 0;
      selectFrontModelRef.current();
      return;
    }
    calibrationHoldActiveRef.current = false;
    calibrationAutoChargeRef.current = true;
    calibrationHoldStartTimeRef.current = performance.now();
    calibrationLastTickBucketRef.current = -1;
    if (selectButtonRigRef.current) {
      selectButtonRigRef.current.pressTimer = 0.24;
    }
    sound.playButtonPress(true);
  }, [getModelInFrontOfDesk]);

  const stopCalibrationHold = useCallback(() => {
    // Single-click auto-calibration runs to completion without needing to hold
    calibrationHoldActiveRef.current = false;
  }, []);

  const triggerDockCalibrateSelect = useCallback(() => {
    if (controlModeRef.current === 'bot') return;
    const front = getModelInFrontOfDesk();
    if (!front.id || selectedTargetIdRef.current === front.id) {
      selectFrontModelRef.current();
      return;
    }
    calibrationAutoChargeRef.current = true;
    calibrationHoldActiveRef.current = false;
    calibrationLastTickBucketRef.current = -1;
    sound.playButtonPress(true);
  }, [getModelInFrontOfDesk]);

  const startCalibrationHoldRef = useRef(startCalibrationHold);
  startCalibrationHoldRef.current = startCalibrationHold;
  const stopCalibrationHoldRef = useRef(stopCalibrationHold);
  stopCalibrationHoldRef.current = stopCalibrationHold;

  const focusRailCarrier = useCallback(
    (carrier: 'pulli-1' | 'pulli-2' | 'pulli-3' | 'lab-tube.3' | 'lab-tube.1') => {
      if (controlModeRef.current !== 'lab') return;

      // Ensure the corresponding robot is docked onto its carrier if not active yet
      if (carrier === 'pulli-1' && !wateringBotActiveRef.current) {
        callWateringBot('pulli-1');
      } else if (carrier === 'pulli-2' && !ballBotActiveRef.current) {
        callBallBot();
      } else if (carrier === 'pulli-3' && !trashManActiveRef.current) {
        callTrashMan();
      } else if (carrier === 'lab-tube.3' && !minotaurActiveRef.current) {
        callMinotaur();
      }

      const matcher = (name: string): boolean => {
        const ln = name.toLowerCase();
        if (carrier === 'pulli-1') return /pulli[-_.]?1/.test(ln);
        if (carrier === 'pulli-2') return /pulli[-_.]?2/.test(ln);
        if (carrier === 'pulli-3') return /pulli[-_.]?3/.test(ln);
        if (carrier === 'lab-tube.3') return /lab[-_]?tube[._]?0*3/.test(ln);
        return /lab[-_]?tube[._]?0*1/.test(ln);
      };

      const item = railObjectsRef.current.find((it) => matcher(it.name));
      if (!item) return;

      const wrap01 = (v: number) => ((v % 1.0) + 1.0) % 1.0;
      const currentTargetU = wrap01(item.initialU + railTargetProgressRef.current);
      let deltaU = deskFocusURef.current - currentTargetU;
      deltaU = ((((deltaU + 0.5) % 1.0) + 1.0) % 1.0) - 0.5;

      const isAlreadyAtDesk =
        Math.abs(deltaU) < 0.025 &&
        Math.abs(railTargetProgressRef.current - railCurrentProgressRef.current) < 0.03;

      if (isAlreadyAtDesk) {
        startCalibrationHoldRef.current('pointer');
        return;
      }

      holdingButtonRef.current = null;
      const step = getRailStepDelta();
      const rawTarget = railTargetProgressRef.current + deltaU;
      railTargetProgressRef.current = Math.round(rawTarget / step) * step;
      totalClicksRef.current += 1;
      sound.playButtonPress(true);
      setTimeout(() => sound.playButtonPress(false), 120);
      sound.playRailHum(deltaU >= 0 ? 'right' : 'left');
      notifyRailState();

      const labelMap: Record<typeof carrier, string> = {
        'pulli-1': 'Watering Bot',
        'pulli-2': 'Ball Bot',
        'pulli-3': 'Trash-Man',
        'lab-tube.3': 'Minotaur',
        'lab-tube.1': 'Tubo de Contención 1',
      };
      onObjectSelectedRef.current?.(
        `Riel: Centrando ${labelMap[carrier]}`,
        'Moviendo el modelo frente a la mesa de selección. Haz clic de nuevo sobre el modelo o pulsa el botón central para cargarlo en el cuarto.'
      );
    },
    [callBallBot, callMinotaur, callTrashMan, callWateringBot, getRailStepDelta, notifyRailState]
  );
  focusRailCarrierRef.current = focusRailCarrier;

  const setMobileMove = useCallback((x: number, y: number, sprint = false) => {
    mobileInputRef.current.moveX = Math.max(-1, Math.min(1, x));
    mobileInputRef.current.moveY = Math.max(-1, Math.min(1, y));
    mobileInputRef.current.sprint = sprint;
  }, []);

  const setMobileVertical = useCallback((v: number) => {
    mobileInputRef.current.vertical = Math.max(-1, Math.min(1, v));
  }, []);

  const applyMobileLook = useCallback((dx: number, dy: number) => {
    if (loadingRef.current) return;
    if (controlModeRef.current === 'bot') {
      const sens = 0.0048;
      roomBotYawRef.current -= dx * sens;
      roomBotPitchRef.current = Math.max(
        -Math.PI / 3.2,
        Math.min(Math.PI / 3.2, roomBotPitchRef.current - dy * sens)
      );
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        lastManualBotLookMsRef.current = performance.now();
      }
      return;
    }
    if (viewModeRef.current === 'walk') {
      const sens = 0.0044;
      playerYawRef.current -= dx * sens;
      playerPitchRef.current = Math.max(
        -Math.PI / 2.2,
        Math.min(Math.PI / 2.2, playerPitchRef.current - dy * sens)
      );
    }
  }, []);

  const triggerMobileJump = useCallback(() => {
    if (loadingRef.current) return;
    if (controlModeRef.current === 'bot') {
      if (roomUnitKindRef.current === 'ball-bot') {
        ballJumpQueuedRef.current = true;
      }
      return;
    }
    if (viewModeRef.current === 'walk' && isGroundedRef.current) {
      playerVelocityRef.current.y = 5.5;
      isGroundedRef.current = false;
      sound.playClick(800);
    }
  }, []);

  const triggerMobilePrimaryDown = useCallback(() => {
    if (loadingRef.current) return;
    if (controlModeRef.current === 'bot') {
      const unitKind = roomUnitKindRef.current;
      if (unitKind === 'minotaur') {
        triggerMinotaurAction(botAttackModeRef.current === 'balloon');
      } else if (unitKind === 'trash-man') {
        triggerTrashManAction(botAttackModeRef.current === 'balloon');
      } else if (unitKind === 'ball-bot') {
        mobileInputRef.current.boostHeld = true;
        ballBoostDashQueuedRef.current = true;
        sound.playEnergySurge();
      } else if (botAttackModeRef.current === 'hose') {
        waterSprayActiveRef.current = true;
        sound.playEnergySurge();
        notifyPilotState();
      } else {
        launchWaterBalloon();
      }
      return;
    }

    // Lab Walk Mode: interact with the 3D object aimed at by the center crosshair (skipping decorative overlays)
    if (cameraRef.current && loadedModelGroupRef.current) {
      const centerRay = new THREE.Raycaster();
      centerRay.setFromCamera(new THREE.Vector2(0, 0), cameraRef.current);
      const rawHits = centerRay.intersectObjects(loadedModelGroupRef.current.children, true);
      const visibleHits = rawHits.filter(
        (hit) =>
          isObjectEffectivelyVisible(hit.object) &&
          !hit.object.userData?.ignoreRaycast &&
          !hit.object.userData?.isHighlightHelper
      );
      if (visibleHits.length > 0) {
        const firstDist = visibleHits[0].distance;
        // Inspect the frontmost hit, and also allow resolving an interactive control hitbox up to 0.9m
        // behind a thin trim/bezel/frame edge so mobile center-crosshair aiming inside the lab never misfires
        for (let i = 0; i < visibleHits.length; i++) {
          const hit = visibleHits[i];
          if (i > 0 && hit.distance - firstDist > 0.9) break;
          const hitObj = hit.object;
          let cur: THREE.Object3D | null = hitObj;
          let isLeft = false;
          let isRight = false;
          let isSelect = false;
          let isPedestal = false;
          let isDoor = false;
          let isWhiteBoard = false;
          let isCautionScreen = false;
          while (cur && cur !== loadedModelGroupRef.current) {
            const n = (cur.name || '').toLowerCase();
            if (cur.userData?.isLeftButton || n.includes('left-button') || n.includes('left_button')) {
              isLeft = true;
              break;
            }
            if (cur.userData?.isRightButton || n.includes('right-button') || n.includes('right_button')) {
              isRight = true;
              break;
            }
            if (cur.userData?.isSelectButton || n.includes('select-button') || n.includes('select_button')) {
              isSelect = true;
              break;
            }
            if (
              cur.userData?.isControlPedestal ||
              n.includes('control pedestal') ||
              n.includes('control_pedestal') ||
              n.includes('control-pedestal')
            ) {
              isPedestal = true;
              break;
            }
            if (
              cur.userData?.isDoorTouchScreen ||
              (n.includes('door') && !n.includes('frame') && !n.includes('wall'))
            ) {
              isDoor = true;
              break;
            }
            if (cur.userData?.isWhiteBoard || n.includes('white board')) {
              isWhiteBoard = true;
              break;
            }
            if (cur.userData?.isCautionScreen) {
              isCautionScreen = true;
              break;
            }
            cur = cur.parent;
          }

          if (isDoor) {
            const nextDoor = !doorOpenRef.current;
            doorOpenRef.current = nextDoor;
            sound.playDoorServo(nextDoor);
            onSetDoorOpenRef.current?.(nextDoor);
            cautionScreenRef.current?.updateDoorState(nextDoor);
            return;
          }
          if (isLeft) {
            startHold('left');
            return;
          }
          if (isRight) {
            startHold('right');
            return;
          }
          if (isSelect) {
            startCalibrationHoldRef.current('pointer');
            return;
          }
          if (isPedestal) {
            enterBotControlMode();
            return;
          }
          if (isWhiteBoard) {
            sound.playScanTone();
            onObjectSelectedRef.current?.(
              'Luis A. O’Neill Echevarría — Artista y Diseñador 3D',
              "Soy Luis O'Neill, Resuelvo el colapso de rendimiento en los motores gráficos a través de los pilares Spark y System, en un laboratorio de experimentación interactivo donde el usuario es el sujeto de pruebas que valida el rendimiento absoluto de assets 3D, a través de juegos accesibles a través de cualquier móvil o navegador. Con dominio técnico en Maya, Blender, Unreal Engine y con espacio para aprender más, desarrollo desde unidades robóticas y maquinaria hasta criaturas y armas modulares."
            );
            return;
          }
          if (isCautionScreen) {
            return;
          }
          const railCarrier = detectRailCarrierHit(hitObj);
          if (railCarrier) {
            focusRailCarrierRef.current(railCarrier);
            return;
          }
        }
      }
    }
  }, [
    triggerMinotaurAction,
    triggerTrashManAction,
    notifyPilotState,
    launchWaterBalloon,
    enterBotControlMode,
    startHold,
    detectRailCarrierHit,
  ]);

  const triggerMobilePrimaryUp = useCallback(() => {
    mobileInputRef.current.boostHeld = false;
    if (waterSprayActiveRef.current) {
      waterSprayActiveRef.current = false;
      notifyPilotState();
    }
    stopHold();
    stopCalibrationHoldRef.current();
  }, [notifyPilotState, stopHold]);

  const triggerMobileSecondary = useCallback(() => {
    if (loadingRef.current) return;
    if (controlModeRef.current === 'bot') {
      const unitKind = roomUnitKindRef.current;
      if (unitKind === 'minotaur') {
        triggerMinotaurAction(true);
      } else if (unitKind === 'trash-man') {
        triggerTrashManAction(true);
      } else if (unitKind === 'ball-bot') {
        toggleBallBotTrackWarp();
      } else {
        launchWaterBalloon();
      }
      return;
    }

    // Lab Walk Mode: focus control panel / desk
    focusControlPanel();
  }, [
    triggerMinotaurAction,
    triggerTrashManAction,
    toggleBallBotTrackWarp,
    launchWaterBalloon,
    focusControlPanel,
  ]);

  const triggerMobileContextAction = useCallback(() => {
    if (loadingRef.current) return;
    if (controlModeRef.current === 'bot') {
      const unitKind = roomUnitKindRef.current;
      if (unitKind === 'minotaur') {
        if (trainingRoomCtrlRef.current?.isNearRedoButton(roomBotPosRef.current)) {
          triggerRedoEnemyButton();
        } else if (trainingRoomCtrlRef.current?.isNearBrickFix(roomBotPosRef.current)) {
          triggerBrickFixButton();
        } else {
          resetTargetDummies();
        }
      } else if (unitKind === 'trash-man') {
        dispenseTrashChute();
      } else if (unitKind === 'ball-bot') {
        toggleBallBotTrackWarp();
      } else {
        setBotAttackMode(botAttackModeRef.current === 'hose' ? 'balloon' : 'hose');
      }
      return;
    }

    // Lab Walk Mode: toggle Airlock Door
    const nextDoor = !doorOpenRef.current;
    doorOpenRef.current = nextDoor;
    sound.playDoorServo(nextDoor);
    onSetDoorOpenRef.current?.(nextDoor);
  }, [
    triggerRedoEnemyButton,
    triggerBrickFixButton,
    resetTargetDummies,
    dispenseTrashChute,
    toggleBallBotTrackWarp,
    setBotAttackMode,
  ]);

  const restoreAfterFpsScan = useCallback(() => {
    const scan = fpsScanRef.current;
    scan.active = false;
    fpsScanPilotOverrideRef.current = false;

    const saved = scan.savedState;
    if (saved) {
      controlModeRef.current = saved.controlMode;
      activeRoomIdRef.current = saved.activeRoomId;
      playerPosRef.current.copy(saved.playerPos);
      playerYawRef.current = saved.playerYaw;
      playerPitchRef.current = saved.playerPitch;
      if (cameraRef.current) {
        cameraRef.current.position.copy(saved.camPos);
        cameraRef.current.quaternion.copy(saved.camQuat);
      }
      if (controlsRef.current) {
        controlsRef.current.target.copy(saved.controlsTarget);
        controlsRef.current.update();
      }
      scan.savedState = null;
    }

    syncRoomAndDroneVisibility();
    notifyPilotState();
  }, [notifyPilotState, syncRoomAndDroneVisibility]);

  const enterFpsScanZone = useCallback(
    (index: number) => {
      const scan = fpsScanRef.current;
      const zone = FPS_SCAN_ZONES[index];
      if (!zone) return;

      scan.zoneIndex = index;
      scan.frameDeltasMs = [];
      scan.trianglesSum = 0;
      scan.drawCallsSum = 0;
      scan.lastFrameMs = 0;

      fpsScanPilotOverrideRef.current = zone.simulatePilotMode;
      activeRoomIdRef.current = zone.roomId;

      const needsTrashLoad =
        zone.roomId === 'trash-collection' && !roomRegistryRef.current.has('trash-collection');
      const needsRacingLoad =
        zone.roomId === 'racing-room' && !roomRegistryRef.current.has('racing-room');

      if (needsTrashLoad || needsRacingLoad) {
        scan.phase = 'loading';
        scan.phaseStartMs = performance.now();
        syncRoomAndDroneVisibility();
        onFpsScanProgressRef.current?.({
          active: true,
          currentIndex: index,
          totalZones: FPS_SCAN_ZONES.length,
          currentZoneLabel: zone.label,
          loadingRoom: true,
        });

        const onReady = () => {
          if (!fpsScanRef.current.active || fpsScanRef.current.zoneIndex !== index) return;
          activeRoomIdRef.current = zone.roomId;
          fpsScanPilotOverrideRef.current = zone.simulatePilotMode;
          syncRoomAndDroneVisibility();
          fpsScanRef.current.phase = 'warmup';
          fpsScanRef.current.phaseStartMs = performance.now();
          fpsScanRef.current.lastFrameMs = 0;
          onFpsScanProgressRef.current?.({
            active: true,
            currentIndex: index,
            totalZones: FPS_SCAN_ZONES.length,
            currentZoneLabel: zone.label,
            loadingRoom: false,
          });
        };

        if (needsTrashLoad) {
          ensureTrashCollectionRoomLoaded(onReady, true);
        } else {
          ensureRacingRoomLoaded(onReady, true);
        }
        return;
      }

      syncRoomAndDroneVisibility();
      scan.phase = 'warmup';
      scan.phaseStartMs = performance.now();
      onFpsScanProgressRef.current?.({
        active: true,
        currentIndex: index,
        totalZones: FPS_SCAN_ZONES.length,
        currentZoneLabel: zone.label,
        loadingRoom: false,
      });
    },
    [ensureRacingRoomLoaded, ensureTrashCollectionRoomLoaded, syncRoomAndDroneVisibility]
  );

  const startFpsScan = useCallback(() => {
    if (fpsScanRef.current.active || loadingRef.current) return;
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }

    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    fpsScanRef.current.savedState = {
      controlMode: controlModeRef.current,
      activeRoomId: activeRoomIdRef.current,
      camPos: cam ? cam.position.clone() : new THREE.Vector3(),
      camQuat: cam ? cam.quaternion.clone() : new THREE.Quaternion(),
      controlsTarget: ctrl ? ctrl.target.clone() : new THREE.Vector3(),
      playerPos: playerPosRef.current.clone(),
      playerYaw: playerYawRef.current,
      playerPitch: playerPitchRef.current,
    };
    fpsScanRef.current.active = true;
    fpsScanRef.current.results = [];
    enterFpsScanZone(0);
  }, [enterFpsScanZone]);

  const cancelFpsScan = useCallback(() => {
    if (!fpsScanRef.current.active) return;
    restoreAfterFpsScan();
    onFpsScanProgressRef.current?.({
      active: false,
      currentIndex: 0,
      totalZones: FPS_SCAN_ZONES.length,
      currentZoneLabel: '',
      loadingRoom: false,
    });
  }, [restoreAfterFpsScan]);

  const enterFpsScanZoneRef = useRef<(index: number) => void>(enterFpsScanZone);
  enterFpsScanZoneRef.current = enterFpsScanZone;
  const restoreAfterFpsScanRef = useRef<() => void>(restoreAfterFpsScan);
  restoreAfterFpsScanRef.current = restoreAfterFpsScan;

  // Expose controller methods to parent ref
  useEffect(() => {
    if (railControllerRef) {
      railControllerRef.current = {
        triggerStep,
        startHold,
        stopHold,
        focusControlPanel,
        callWateringBot,
        dismissWateringBot,
        callBallBot,
        dismissBallBot,
        callMinotaur,
        dismissMinotaur,
        callGuardianSpire,
        dismissGuardianSpire,
        callTrashMan,
        dismissTrashMan,
        callWhiteBoard,
        dismissWhiteBoard,
        focusWhiteBoard,
        selectFrontModel: triggerDockCalibrateSelect,
        startCalibrationHold,
        stopCalibrationHold,
        clearTargetSelection,
        enterBotControlMode,
        exitBotControlMode,
        setBotAttackMode,
        resetTargetDummies,
        dispenseTrashChute,
        teleportBallBot: toggleBallBotTrackWarp,
        setMobileMove,
        setMobileVertical,
        applyMobileLook,
        triggerMobileJump,
        triggerMobilePrimaryDown,
        triggerMobilePrimaryUp,
        triggerMobileSecondary,
        triggerMobileContextAction,
        startFpsScan,
        cancelFpsScan,
      };
    }
    return () => {
      if (railControllerRef) railControllerRef.current = null;
    };
  }, [
    railControllerRef,
    triggerStep,
    startHold,
    stopHold,
    focusControlPanel,
    callWateringBot,
    dismissWateringBot,
    callBallBot,
    dismissBallBot,
    callMinotaur,
    dismissMinotaur,
    callGuardianSpire,
    dismissGuardianSpire,
    callTrashMan,
    dismissTrashMan,
    callWhiteBoard,
    dismissWhiteBoard,
    focusWhiteBoard,
    triggerDockCalibrateSelect,
    startCalibrationHold,
    stopCalibrationHold,
    clearTargetSelection,
    enterBotControlMode,
    exitBotControlMode,
    setBotAttackMode,
    resetTargetDummies,
    dispenseTrashChute,
    toggleBallBotTrackWarp,
    setMobileMove,
    setMobileVertical,
    applyMobileLook,
    triggerMobileJump,
    triggerMobilePrimaryDown,
    triggerMobilePrimaryUp,
    triggerMobileSecondary,
    triggerMobileContextAction,
    startFpsScan,
    cancelFpsScan,
  ]);

  // Respawn player at player-spawn helper
  const respawnAtPlayerSpawn = useCallback(() => {
    if (controlModeRef.current === 'bot') {
      exitBotControlMode();
    }
    const spawnPos = playerSpawnPosRef.current;
    playerPosRef.current.copy(spawnPos);
    lastGroundYRef.current = spawnPos.y;
    playerVelocityRef.current.set(0, 0, 0);
    isGroundedRef.current = true;
    playerYawRef.current = 0; // Yaw 0 looks along -Z toward the airlock door
    playerPitchRef.current = 0;
    cautionScreenRef.current?.updateDoorState(doorOpenRef.current);

    if (cameraRef.current) {
      if (viewModeRef.current === 'walk') {
        cameraRef.current.position.set(spawnPos.x, spawnPos.y + PLAYER_EYE_HEIGHT, spawnPos.z);
        const lookDir = new THREE.Vector3(0, 0, -1);
        cameraRef.current.lookAt(cameraRef.current.position.clone().add(lookDir));
      } else if (controlsRef.current) {
        controlsRef.current.target.set(spawnPos.x, spawnPos.y + 2.0, spawnPos.z);
        cameraRef.current.position.set(spawnPos.x, spawnPos.y + 5.0, spawnPos.z + 6.0);
        controlsRef.current.update();
      }
    }
    sound.playClick(1200);
  }, []);

  // Trigger respawn whenever prop changes
  useEffect(() => {
    if (respawnTrigger > 0) {
      respawnAtPlayerSpawn();
    }
  }, [respawnTrigger, respawnAtPlayerSpawn]);

  // Set up Three.js scene once
  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    let frameId = 0;
    let isDisposed = false;

    // Detect software WebGL
    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();
    isSoftwareGlRef.current = isSoftwareGl;

    // Setup Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090e);
    scene.fog = new THREE.FogExp2(0x07090e, 0.012);
    sceneRef.current = scene;

    // Setup Camera
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const initialAspect = height > 0 ? width / height : 16 / 9;
    const camera = new THREE.PerspectiveCamera(
      computeAdaptiveFov(initialAspect),
      initialAspect,
      0.1,
      250
    );
    // Initial position grounded at player-spawn with consistent elevated camera height
    camera.position.set(0.86, 0.0073 + PLAYER_EYE_HEIGHT, 39.47);
    camera.lookAt(0.86, 0.0073 + PLAYER_EYE_HEIGHT, 29.47);
    cameraRef.current = camera;

    // Setup Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    let lastCanvasWidth = width;
    let lastCanvasHeight = height;
    let targetCanvasWidth = width;
    let targetCanvasHeight = height;
    let cameraAspectDirty = false;
    let backbufferResizeDirty = false;
    let backbufferSettleAtMs = 0;

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    let maxDynamicDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    const minDynamicDpr = isSoftwareGl ? 1 : 0.95;
    let currentDynamicDpr = maxDynamicDpr;
    let pendingDynamicDpr: number | null = null;
    renderer.setPixelRatio(currentDynamicDpr);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Setup RoomEnvironment for physical studio reflection
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();
    } catch (e) {
      console.warn('RoomEnvironment fallback:', e);
    }

    // Setup Controls (for orbit mode)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.01;
    controls.minDistance = 0.5;
    controls.maxDistance = 120;
    controls.target.set(0.86, 2.0, 30.0);
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      targetCamPosRef.current = null;
      targetLookAtRef.current = null;
      if (onClearCameraPreset) onClearCameraPreset();
    });

    // Balanced High-FPS Lighting Rig (8 total shader lights, down from 13):
    // 1 Hemisphere + 2 Directional (1 shadow caster) + 2 Ceiling Spots + 1 Flashlight + 2 Room PointLights
    const hemiLight = new THREE.HemisphereLight(0xdff0ff, 0x0b101b, 0.84);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const dirKeyLight = new THREE.DirectionalLight(0xffffff, 1.95);
    dirKeyLight.position.set(24, 34, 28);
    dirKeyLight.target.position.set(12, 0, 4);
    dirKeyLight.castShadow = true;
    const mainShadowRes = isSoftwareGl ? 512 : mobileControlsEnabledRef.current ? 768 : 1024;
    dirKeyLight.shadow.mapSize.set(mainShadowRes, mainShadowRes);
    dirKeyLight.shadow.camera.near = 4;
    dirKeyLight.shadow.camera.far = 92;
    dirKeyLight.shadow.camera.left = -26;
    dirKeyLight.shadow.camera.right = 42;
    dirKeyLight.shadow.camera.top = 38;
    dirKeyLight.shadow.camera.bottom = -22;
    dirKeyLight.shadow.bias = -0.0005;
    dirKeyLight.shadow.normalBias = 0.035;
    scene.add(dirKeyLight);
    scene.add(dirKeyLight.target);
    dirLightRef.current = dirKeyLight;

    const fillLight = new THREE.DirectionalLight(0x06b6d4, 0.58);
    fillLight.position.set(-18, 12, -18);
    scene.add(fillLight);

    // 2 Wide-Coverage Ceiling SpotLights (non-shadow, halves spot-light fragment shader cost)
    const createInteriorSpot = (
      pos: [number, number, number],
      targetPos: [number, number, number],
      color: number,
      intensity: number,
      distance: number
    ) => {
      const spot = new THREE.SpotLight(color, intensity, distance, Math.PI / 2.15, 0.6, 1.25);
      spot.position.set(pos[0], pos[1], pos[2]);
      spot.target.position.set(targetPos[0], targetPos[1], targetPos[2]);
      spot.castShadow = false;
      scene.add(spot);
      scene.add(spot.target);
      return spot;
    };

    overheadSpotsRef.current = [
      // Arrival corridor & central hall
      createInteriorSpot([5.5, 9.2, 13.5], [6.0, 0.0, 5.0], 0xdbeafe, 58, 52),
      // Diagnostics wing, desk, overhead rails & observation bay
      createInteriorSpot([23.5, 9.2, -1.5], [21.0, 0.5, -2.5], 0xf0f9ff, 62, 48),
    ];

    // 2 permanent scene-level testing-room PointLights (always visible=true, intensity=0 when idle)
    // so switching rooms NEVER alters NUM_POINT_LIGHTS or triggers WebGL shader recompilations
    const roomPrimaryLight = new THREE.PointLight(0xe0f2fe, 0, 64, 1.25);
    roomPrimaryLight.position.set(10.0, 8.6, -31.5);
    scene.add(roomPrimaryLight);
    roomPrimaryLightRef.current = roomPrimaryLight;

    const roomSecondaryLight = new THREE.PointLight(0x86efac, 0, 76, 1.1);
    roomSecondaryLight.position.set(10.0, 8.6, -42.0);
    scene.add(roomSecondaryLight);
    roomSecondaryLightRef.current = roomSecondaryLight;

    // Player headlamp / flashlight (non-shadow)
    const flashlight = new THREE.SpotLight(0xffffff, 3.0, 36, Math.PI / 4.8, 0.45, 1.25);
    flashlight.castShadow = false;
    scene.add(flashlight);
    scene.add(flashlight.target);
    playerFlashlightRef.current = flashlight;

    // Ground Grid (positioned far below the lowest elevation of the RaceCourse track at Y=-17.1m)
    const groundGeo = new THREE.PlaneGeometry(200, 200);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x05070a,
      roughness: 0.9,
      metalness: 0.1,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -38.0;
    ground.receiveShadow = false;
    scene.add(ground);

    const grid = new THREE.GridHelper(100, 100, 0x0e7490, 0x1e293b);
    grid.position.y = -37.95;
    scene.add(grid);

    // 100% GPU-Animated Lab Bio-Dust Particles (zero CPU loops & zero per-frame buffer uploads)
    const particleCount = 160;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(particleCount * 3);
    const pPhase = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 40 + 10;
      pPos[i * 3 + 1] = Math.random() * 8 + 0.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 62 + 2;
      pPhase[i] = i * 0.73 + Math.random() * Math.PI * 2;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
    const pMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: particleTimeUniformRef.current,
        uColor: { value: new THREE.Color(0x38bdf8) },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        void main() {
          vec3 pos = position;
          pos.y += sin(uTime * 0.8 + aPhase) * 0.16;
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(24.0 / max(1.0, -mvPosition.z), 1.5, 4.5);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = dot(c, c);
          if (d > 0.25) discard;
          float alpha = smoothstep(0.25, 0.04, d) * 0.42;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(pGeo, pMat);
    particles.frustumCulled = false;
    scene.add(particles);
    particlesRef.current = particles;

    // Raycaster for click interaction
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let lastPointerLockExitTime = 0;
    let wasPointerLocked = false;

    const safeRequestPointerLock = () => {
      if (!renderer.domElement || document.pointerLockElement === renderer.domElement) return;
      // Chromium enforces a ~1.25s cooldown after exiting pointer lock before re-acquiring it
      if (performance.now() - lastPointerLockExitTime < 1300) return;
      try {
        const result = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            lastPointerLockExitTime = performance.now();
          });
        }
      } catch {
        lastPointerLockExitTime = performance.now();
      }
    };

    // Touch-drag camera look + tap-to-interact state (isolated from desktop mouse/pointerlock)
    let touchLookPointerId: number | null = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchLastX = 0;
    let touchLastY = 0;
    let touchStartTime = 0;
    let touchMovedDist = 0;

    const runWorldTapRaycast = (clientX: number, clientY: number) => {
      if (!renderer.domElement || loadingRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);

      if (controlModeRef.current === 'bot') {
        const unitKind = roomUnitKindRef.current;
        if (unitKind === 'minotaur' && trainingRoomCtrlRef.current) {
          const redoMeshes = trainingRoomCtrlRef.current.getRedoButtonMeshes();
          if (redoMeshes.length > 0) {
            const redoHits = raycaster.intersectObjects(redoMeshes, false);
            if (redoHits.length > 0 && redoHits[0].distance <= 16.0) {
              triggerRedoEnemyButton();
              return;
            }
          }
          const fixMeshes = trainingRoomCtrlRef.current.getBrickFixMeshes();
          if (fixMeshes.length > 0) {
            const fixHits = raycaster.intersectObjects(fixMeshes, false);
            if (fixHits.length > 0 && fixHits[0].distance <= 15.0) {
              triggerBrickFixButton();
              return;
            }
          }
        } else if (unitKind === 'trash-man' && trashCollectionCtrlRef.current) {
          const chuteMeshes = trashCollectionCtrlRef.current.getTrashChuteMeshes();
          if (chuteMeshes.length > 0) {
            const chuteHits = raycaster.intersectObjects(chuteMeshes, true);
            if (chuteHits.length > 0 && chuteHits[0].distance <= 45.0) {
              dispenseTrashChute();
              return;
            }
          }
        }
        return;
      }

      if (loadedModelGroupRef.current) {
        const rawIntersects = raycaster.intersectObjects(loadedModelGroupRef.current.children, true);
        const intersects = rawIntersects.filter(
          (hit) =>
            isObjectEffectivelyVisible(hit.object) &&
            !hit.object.userData?.ignoreRaycast &&
            !hit.object.userData?.isHighlightHelper
        );
        if (intersects.length > 0) {
          const hitObj = intersects[0].object;
          const hitName = hitObj.name || hitObj.parent?.name || 'Modular Lab Component';
          const lowerHit = hitName.toLowerCase();

          const isPedestal =
            Boolean(hitObj.userData?.isControlPedestal) ||
            lowerHit.includes('control pedestal') ||
            lowerHit.includes('control_pedestal') ||
            lowerHit.includes('control-pedestal');
          if (isPedestal) {
            enterBotControlMode();
            return;
          }
          if (
            Boolean(hitObj.userData?.isBrickFixButton) ||
            (lowerHit.startsWith('brick') && lowerHit.includes('fix'))
          ) {
            triggerBrickFixButton();
            return;
          }
          if (
            Boolean(hitObj.userData?.isTrashChute) ||
            lowerHit.includes('trash chute') ||
            lowerHit.includes('trash_chute')
          ) {
            dispenseTrashChute();
            return;
          }
          let cur: THREE.Object3D | null = hitObj;
          let isSelectButton = false;
          let isLeftButton = false;
          let isRightButton = false;
          while (cur && cur !== loadedModelGroupRef.current) {
            const n = (cur.name || '').toLowerCase();
            if (cur.userData?.isLeftButton || n.includes('left-button') || n.includes('left_button')) {
              isLeftButton = true;
              break;
            }
            if (cur.userData?.isRightButton || n.includes('right-button') || n.includes('right_button')) {
              isRightButton = true;
              break;
            }
            if (cur.userData?.isSelectButton || n.includes('select-button') || n.includes('select_button')) {
              isSelectButton = true;
              break;
            }
            cur = cur.parent;
          }

          if (isLeftButton) {
            triggerStep('left');
            return;
          }
          if (isRightButton) {
            triggerStep('right');
            return;
          }
          if (isSelectButton) {
            triggerDockCalibrateSelect();
            return;
          }
          const railCarrier = detectRailCarrierHit(hitObj);
          if (railCarrier) {
            focusRailCarrierRef.current(railCarrier);
            return;
          }
          if (
            hitObj.userData?.isDoorTouchScreen ||
            (lowerHit.includes('door') && !lowerHit.includes('frame') && !lowerHit.includes('wall'))
          ) {
            const nextDoor = !doorOpenRef.current;
            doorOpenRef.current = nextDoor;
            sound.playDoorServo(nextDoor);
            onSetDoorOpenRef.current?.(nextDoor);
            cautionScreenRef.current?.updateDoorState(nextDoor);
          }
        }
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (!renderer.domElement || loadingRef.current) return;

      // Touch input: use drag for smooth camera look and short tap for world interactions (never lock pointer or misfire attacks)
      if (event.pointerType === 'touch') {
        if (controlModeRef.current === 'bot' || viewModeRef.current === 'walk') {
          if (touchLookPointerId === null) {
            touchLookPointerId = event.pointerId;
            touchStartX = event.clientX;
            touchStartY = event.clientY;
            touchLastX = event.clientX;
            touchLastY = event.clientY;
            touchStartTime = performance.now();
            touchMovedDist = 0;
          }
        }
        return;
      }

      // In pilot mode: dispatch unit-specific primary/secondary actions
      if (controlModeRef.current === 'bot') {
        safeRequestPointerLock();
        const unitKind = roomUnitKindRef.current;
        if (unitKind === 'minotaur') {
          if (event.button === 0 && trainingRoomCtrlRef.current) {
            // Allow clicking directly on the "brick fix" button while piloting Minotaur
            if (document.pointerLockElement === renderer.domElement) {
              mouse.set(0, 0);
            } else {
              const rect = renderer.domElement.getBoundingClientRect();
              mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
              mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            }
            raycaster.setFromCamera(mouse, camera);
            const redoMeshes = trainingRoomCtrlRef.current.getRedoButtonMeshes();
            if (redoMeshes.length > 0) {
              const redoHits = raycaster.intersectObjects(redoMeshes, false);
              if (redoHits.length > 0 && redoHits[0].distance <= 16.0) {
                triggerRedoEnemyButton();
                return;
              }
            }
            const fixMeshes = trainingRoomCtrlRef.current.getBrickFixMeshes();
            if (fixMeshes.length > 0) {
              const fixHits = raycaster.intersectObjects(fixMeshes, false);
              if (fixHits.length > 0 && fixHits[0].distance <= 15.0) {
                triggerBrickFixButton();
                return;
              }
            }
          }
          if (event.button === 2) {
            triggerMinotaurAction(true);
          } else if (event.button === 0) {
            triggerMinotaurAction(botAttackModeRef.current === 'balloon');
          }
          return;
        }
        if (unitKind === 'trash-man') {
          if (event.button === 0 && trashCollectionCtrlRef.current) {
            // Direct click on "trash chute" dispenses a trash cube (up to 5 total)
            if (document.pointerLockElement === renderer.domElement) {
              mouse.set(0, 0);
            } else {
              const rect = renderer.domElement.getBoundingClientRect();
              mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
              mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            }
            raycaster.setFromCamera(mouse, camera);
            const chuteMeshes = trashCollectionCtrlRef.current.getTrashChuteMeshes();
            if (chuteMeshes.length > 0) {
              const chuteHits = raycaster.intersectObjects(chuteMeshes, true);
              if (chuteHits.length > 0 && chuteHits[0].distance <= 45.0) {
                dispenseTrashChute();
                return;
              }
            }
          }
          if (event.button === 2) {
            triggerTrashManAction(true);
          } else if (event.button === 0) {
            triggerTrashManAction(botAttackModeRef.current === 'balloon');
          }
          return;
        }
        if (unitKind === 'ball-bot') {
          if (event.button === 2) {
            // Right click does nothing on its own; only teleports to RaceCourse (race spawn) when Ball Bot is on top of the teleporter
            const ctrl = racingRoomCtrlRef.current;
            if (ctrl && !ctrl.isOnTrack() && ctrl.isOnTeleporter(roomBotPosRef.current)) {
              const yaw = ctrl.teleportToTrack(roomBotPosRef.current, ballRoomVelRef.current);
              roomBotYawRef.current = yaw;
              roomBotPitchRef.current = -0.08;
              ballSpinPivotRef.current?.quaternion.identity();
              ballIsGroundedRef.current = true;
              if (ballSpinPivotRef.current) ballSpinPivotRef.current.visible = true;
              if (ballQuadrupedRigRef.current) ballQuadrupedRigRef.current.root.visible = false;
              lastRaceHudRef.current.onTrack = true;
              lastRaceHudRef.current.onTeleporter = false;
              setRaceOnTrackUi(true);
              setBallOnTeleporterUi(false);
              syncRoomAndDroneVisibility();
              sound.playEnergySurge();
              notifyPilotState();
              onObjectSelectedRef.current?.(
                'Teleporter Activado: Racecourse (race spawn)',
                '¡Ball Bot cambió a forma esférica en el Racecourse! Usa WASD para rodar, Shift/Clic Izq. para Turbo, Space para saltar y [T] para volver a la bahía.'
              );
            }
          } else if (event.button === 0) {
            ballBoostDashQueuedRef.current = true;
            sound.playEnergySurge();
          }
          return;
        }
        if (event.button === 2) {
          launchWaterBalloon();
          return;
        }
        if (event.button === 0) {
          if (botAttackModeRef.current === 'hose') {
            waterSprayActiveRef.current = true;
            sound.playEnergySurge();
            notifyPilotState();
          } else {
            launchWaterBalloon();
          }
        }
        return;
      }

      // In walk mode, click on canvas can request pointer lock safely
      if (viewModeRef.current === 'walk') {
        safeRequestPointerLock();
      }

      if (event.button !== 0) return;
      if (document.pointerLockElement === renderer.domElement) {
        mouse.set(0, 0);
      } else {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      }

      raycaster.setFromCamera(mouse, camera);
      if (loadedModelGroupRef.current) {
        const rawIntersects = raycaster.intersectObjects(loadedModelGroupRef.current.children, true);
        const intersects = rawIntersects.filter(
          (hit) =>
            isObjectEffectivelyVisible(hit.object) &&
            !hit.object.userData?.ignoreRaycast &&
            !hit.object.userData?.isHighlightHelper
        );
        if (intersects.length > 0) {
          const hitObj = intersects[0].object;
          const hitName = hitObj.name || hitObj.parent?.name || 'Modular Lab Component';
          const lowerHit = hitName.toLowerCase();

          // 0. Control Pedestal: enter pilot control of the generated model in the testing room
          const isPedestal =
            Boolean(hitObj.userData?.isControlPedestal) ||
            lowerHit.includes('control pedestal') ||
            lowerHit.includes('control_pedestal') ||
            lowerHit.includes('control-pedestal');
          if (isPedestal) {
            enterBotControlMode();
            return;
          }

          // 0b. Interactive "brick fix" button inside Training Room
          if (
            Boolean(hitObj.userData?.isBrickFixButton) ||
            (lowerHit.startsWith('brick') && lowerHit.includes('fix'))
          ) {
            triggerBrickFixButton();
            return;
          }

          // 0c. Interactive "trash chute" inside Trash Collection room
          if (
            Boolean(hitObj.userData?.isTrashChute) ||
            lowerHit.includes('trash chute') ||
            lowerHit.includes('trash_chute')
          ) {
            dispenseTrashChute();
            return;
          }

          // 1. Diagnostics Control Panel Buttons: Left / Right / Select Target
          const isSelectButton =
            Boolean(hitObj.userData?.isSelectButton) ||
            lowerHit.includes('select-button') ||
            lowerHit.includes('select_button');
          const isLeftButton =
            Boolean(hitObj.userData?.isLeftButton) ||
            lowerHit.includes('left-button') ||
            lowerHit.includes('left_button') ||
            hitObj.name.toLowerCase().includes('left-button');
          const isRightButton =
            Boolean(hitObj.userData?.isRightButton) ||
            lowerHit.includes('right-button') ||
            lowerHit.includes('right_button') ||
            hitObj.name.toLowerCase().includes('right-button');

          if (isSelectButton) {
            startCalibrationHoldRef.current('pointer');
            return;
          }

          if (isLeftButton) {
            startHold('left');
            if (onObjectSelected) {
              onObjectSelected(
                'Panel de Control: Botón Izquierda',
                'Avanza 1 modelo hacia la izquierda y lo centra frente a la mesa. Mantén pulsado para recorrer el riel.'
              );
            }
            return;
          }

          if (isRightButton) {
            startHold('right');
            if (onObjectSelected) {
              onObjectSelected(
                'Panel de Control: Botón Derecha',
                'Avanza 1 modelo hacia la derecha y lo centra frente a la mesa. Mantén pulsado para recorrer el riel.'
              );
            }
            return;
          }

          // Clicking any model or carrier on the rail glides it front-and-center (or selects it if already centered)
          const railCarrier = detectRailCarrierHit(hitObj);
          if (railCarrier) {
            focusRailCarrierRef.current(railCarrier);
            return;
          }

          if (hitObj.userData?.isCautionScreen) {
            return;
          }

          // If clicking target dummies, trigger hit wobble
          if (lowerHit.includes('target') || lowerHit.includes('dummy')) {
            sound.playEnergySurge();
            const st = dummyStatesRef.current.get(hitObj);
            if (st) st.wobble = 1.0;
          } else {
            sound.playScanTone();
          }

          // Clicking the airlock door or its touch screen toggles open/close
          if (
            hitObj.userData?.isDoorTouchScreen ||
            (lowerHit.includes('door') && !lowerHit.includes('frame') && !lowerHit.includes('wall'))
          ) {
            const nextDoor = !doorOpenRef.current;
            doorOpenRef.current = nextDoor;
            sound.playDoorServo(nextDoor);
            onSetDoorOpenRef.current?.(nextDoor);
            cautionScreenRef.current?.updateDoorState(nextDoor);
          }

          if (onObjectSelected) {
            if (hitObj.userData?.isWhiteBoard || lowerHit.includes('white board')) {
              onObjectSelected(
                'Luis A. O’Neill Echevarría — Artista y Diseñador 3D',
                "Soy Luis O'Neill, Resuelvo el colapso de rendimiento en los motores gráficos a través de los pilares Spark y System, en un laboratorio de experimentación interactivo donde el usuario es el sujeto de pruebas que valida el rendimiento absoluto de assets 3D, a través de juegos accesibles a través de cualquier móvil o navegador. Con dominio técnico en Maya, Blender, Unreal Engine y con espacio para aprender más, desarrollo desde unidades robóticas y maquinaria hasta criaturas y armas modulares."
              );
            } else {
              onObjectSelected(
                hitName,
                `Component [${hitName}] at position (${hitObj.position.x.toFixed(2)}, ${hitObj.position.y.toFixed(2)}, ${hitObj.position.z.toFixed(2)}).`
              );
            }
          }
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleContextMenu = (e: MouseEvent) => {
      if (controlModeRef.current === 'bot') {
        e.preventDefault();
      }
    };
    renderer.domElement.addEventListener('contextmenu', handleContextMenu);

    const handleWindowPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || touchLookPointerId !== event.pointerId) return;
      const dx = event.clientX - touchLastX;
      const dy = event.clientY - touchLastY;
      touchLastX = event.clientX;
      touchLastY = event.clientY;
      touchMovedDist += Math.hypot(dx, dy);
      applyMobileLook(dx, dy);
    };
    window.addEventListener('pointermove', handleWindowPointerMove);

    const handleWindowPointerUp = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        if (touchLookPointerId === event.pointerId) {
          const wasShortTap =
            touchMovedDist < 14 && performance.now() - touchStartTime < 300;
          const tapX = touchStartX;
          const tapY = touchStartY;
          touchLookPointerId = null;
          if (wasShortTap) {
            runWorldTapRaycast(tapX, tapY);
          }
        }
        return;
      }
      if (waterSprayActiveRef.current) {
        waterSprayActiveRef.current = false;
        notifyPilotState();
      }
      stopHold();
      stopCalibrationHoldRef.current();
    };
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);

    // Pointer Lock Handlers for First-Person Look
    const handlePointerLockChange = () => {
      const locked = document.pointerLockElement === renderer.domElement;
      if (wasPointerLocked && !locked) {
        lastPointerLockExitTime = performance.now();
      }
      wasPointerLocked = locked;
      setIsPointerLocked(locked);
    };
    const handlePointerLockError = () => {
      lastPointerLockExitTime = performance.now();
      wasPointerLocked = false;
      setIsPointerLocked(false);
    };
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('pointerlockerror', handlePointerLockError);

    let isMouseDown = false;
    let prevMouseX = 0;
    let prevMouseY = 0;

    const handleCanvasMouseDown = (e: MouseEvent) => {
      isMouseDown = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };

    const handleCanvasMouseUp = () => {
      isMouseDown = false;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (controlModeRef.current === 'bot') {
        if (document.pointerLockElement === renderer.domElement) {
          const sens = 0.0024;
          roomBotYawRef.current -= e.movementX * sens;
          roomBotPitchRef.current = Math.max(
            -Math.PI / 3.2,
            Math.min(Math.PI / 3.2, roomBotPitchRef.current - e.movementY * sens)
          );
          if (Math.abs(e.movementX) > 1 || Math.abs(e.movementY) > 1) {
            lastManualBotLookMsRef.current = performance.now();
          }
        } else if (isMouseDown) {
          const dx = e.clientX - prevMouseX;
          const dy = e.clientY - prevMouseY;
          prevMouseX = e.clientX;
          prevMouseY = e.clientY;
          const sens = 0.0038;
          roomBotYawRef.current -= dx * sens;
          roomBotPitchRef.current = Math.max(
            -Math.PI / 3.2,
            Math.min(Math.PI / 3.2, roomBotPitchRef.current - dy * sens)
          );
          if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
            lastManualBotLookMsRef.current = performance.now();
          }
        }
        return;
      }

      if (viewModeRef.current !== 'walk') return;

      if (document.pointerLockElement === renderer.domElement) {
        // Pointer Lock Active Look
        const sens = 0.0022;
        playerYawRef.current -= e.movementX * sens;
        playerPitchRef.current -= e.movementY * sens;
        playerPitchRef.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, playerPitchRef.current));
      } else if (isMouseDown) {
        // Drag to look when not locked
        const dx = e.clientX - prevMouseX;
        const dy = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;
        const sens = 0.0035;
        playerYawRef.current -= dx * sens;
        playerPitchRef.current -= dy * sens;
        playerPitchRef.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, playerPitchRef.current));
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    renderer.domElement.addEventListener('mousedown', handleCanvasMouseDown);
    window.addEventListener('mouseup', handleCanvasMouseUp);

    // Keyboard controls for movement, rail panel, and control pedestal pilot mode
    const handleKeyDown = (e: KeyboardEvent) => {
      if (loadingRef.current) return;
      keysDownRef.current[e.key.toLowerCase()] = true;
      keysDownRef.current[e.code.toLowerCase()] = true;

      if (controlModeRef.current === 'bot') {
        const unitKind = roomUnitKindRef.current;
        if (e.key === '1') {
          setBotAttackMode('hose');
        } else if (e.key === '2') {
          setBotAttackMode('balloon');
        } else if (e.key === 'Tab') {
          e.preventDefault();
          setBotAttackMode(botAttackModeRef.current === 'hose' ? 'balloon' : 'hose');
        } else if (e.key === 'f' || e.key === 'F') {
          if (!e.repeat) {
            if (unitKind === 'minotaur') triggerMinotaurAction(true);
            else if (unitKind === 'trash-man') triggerTrashManAction(true);
            else if (unitKind === 'ball-bot') {
              ballBoostDashQueuedRef.current = true;
              sound.playEnergySurge();
            } else launchWaterBalloon();
          }
        } else if (e.key === 'g' || e.key === 'G') {
          if (!e.repeat) {
            if (unitKind === 'minotaur') {
              triggerMinotaurAction(botAttackModeRef.current === 'balloon');
            } else if (unitKind === 'trash-man') {
              triggerTrashManAction(botAttackModeRef.current === 'balloon');
            } else if (unitKind === 'ball-bot') {
              ballBoostDashQueuedRef.current = true;
              sound.playEnergySurge();
            } else if (botAttackModeRef.current === 'hose') {
              waterSprayActiveRef.current = true;
              sound.playEnergySurge();
              notifyPilotState();
            } else {
              launchWaterBalloon();
            }
          }
        } else if (e.key === 't' || e.key === 'T') {
          if (!e.repeat && unitKind === 'ball-bot') {
            toggleBallBotTrackWarp();
          }
        } else if (e.key === ' ' || e.code === 'Space') {
          if (!e.repeat && unitKind === 'ball-bot') {
            e.preventDefault();
            ballJumpQueuedRef.current = true;
          }
        } else if (e.key === 'e' || e.key === 'E') {
          if (!e.repeat) {
            if (unitKind === 'minotaur' && trainingRoomCtrlRef.current?.isNearRedoButton(roomBotPosRef.current)) {
              triggerRedoEnemyButton();
            } else if (unitKind === 'minotaur' && trainingRoomCtrlRef.current?.isNearBrickFix(roomBotPosRef.current)) {
              triggerBrickFixButton();
            } else if (unitKind === 'trash-man') {
              dispenseTrashChute();
            } else if (unitKind === 'ball-bot') {
              toggleBallBotTrackWarp();
            }
          }
        } else if (e.key === 'r' || e.key === 'R') {
          if (!e.repeat) resetTargetDummies();
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          exitBotControlMode();
        }
        return;
      }

      // 'E' for Control Pedestal when near it, otherwise Airlock Door interaction
      if (e.key === 'e' || e.key === 'E') {
        const dx = playerPosRef.current.x - pedestalWorldPosRef.current.x;
        const dz = playerPosRef.current.z - pedestalWorldPosRef.current.z;
        const distToPedestal = Math.hypot(dx, dz);
        if (distToPedestal < 5.0) {
          enterBotControlMode();
          return;
        }
        const playerZ = playerPosRef.current.z;
        if (Math.abs(playerZ - 14.0) < 10.5) {
          const nextDoor = !doorOpenRef.current;
          doorOpenRef.current = nextDoor;
          sound.playDoorServo(nextDoor);
          onSetDoorOpenRef.current?.(nextDoor);
        }
      }

      // 'C' to focus control panel and orient perspective towards desk & rail
      if (e.key === 'c' || e.key === 'C') {
        focusControlPanel();
      }

      // 'J' or ArrowLeft for Left Button on Rail
      if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowLeft') {
        if (!e.repeat) triggerStep('left');
      }

      // 'L' or ArrowRight for Right Button on Rail
      if (e.key === 'l' || e.key === 'L' || e.key === 'ArrowRight') {
        if (!e.repeat) triggerStep('right');
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current[e.key.toLowerCase()] = false;
      keysDownRef.current[e.code.toLowerCase()] = false;
      if ((e.key === 'g' || e.key === 'G') && waterSprayActiveRef.current) {
        waterSprayActiveRef.current = false;
        notifyPilotState();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Two-stage smooth resize scheduler (zero synchronous setSize/render inside DOM events):
    // - Stage 1 (next rAF): instant aspect + adaptive FOV projection update (zero GPU reallocation)
    // - Stage 2 (pre-render): crisp backbuffer commit (120ms debounce on drag, immediate on rotation/fullscreen)
    const RESIZE_SETTLE_DEBOUNCE_MS = 120;
    const scheduleViewportResize = (immediate: boolean) => {
      if (!container || isDisposed) return;
      const w = Math.round(container.clientWidth);
      const h = Math.round(container.clientHeight);
      if (w <= 0 || h <= 0) return;
      if (w === targetCanvasWidth && h === targetCanvasHeight && !backbufferResizeDirty) {
        return;
      }

      const prevW = Math.max(1, lastCanvasWidth);
      const prevH = Math.max(1, lastCanvasHeight);
      const largeJump =
        Math.abs(w - prevW) / prevW > 0.25 ||
        Math.abs(h - prevH) / prevH > 0.25;

      targetCanvasWidth = w;
      targetCanvasHeight = h;
      cameraAspectDirty = true;
      backbufferResizeDirty = true;
      backbufferSettleAtMs =
        immediate || largeJump ? 0 : performance.now() + RESIZE_SETTLE_DEBOUNCE_MS;
    };

    const handleWindowResize = () => scheduleViewportResize(false);
    const handleImmediateSnapResize = () => scheduleViewportResize(true);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => scheduleViewportResize(false))
        : null;
    resizeObserver?.observe(container);

    window.addEventListener('resize', handleWindowResize, { passive: true });
    window.addEventListener('orientationchange', handleImmediateSnapResize, { passive: true });
    document.addEventListener('fullscreenchange', handleImmediateSnapResize);
    const visualVp = window.visualViewport;
    visualVp?.addEventListener('resize', handleWindowResize, { passive: true });

    const unsubscribeDpr = subscribeDprChange((newDpr) => {
      if (isSoftwareGl || isDisposed) return;
      const nextMax = Math.min(newDpr || 1, 1.5);
      maxDynamicDpr = nextMax;
      if (currentDynamicDpr > nextMax) {
        pendingDynamicDpr = Math.round(Math.max(minDynamicDpr, nextMax) * 100) / 100;
      } else if (nextMax > currentDynamicDpr) {
        pendingDynamicDpr = Math.round(nextMax * 100) / 100;
      }
    });

    // Software WebGL pacing helper
    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    // Floor detection, hose, & balloon raycasters + pre-allocated tick vectors (zero GC per frame)
    const floorRaycaster = new THREE.Raycaster();
    const sprayRaycaster = new THREE.Raycaster();
    const balloonRaycaster = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);
    const _worldXAxis = new THREE.Vector3(1, 0, 0);
    const _botHorizForward = new THREE.Vector3();
    const _botRight = new THREE.Vector3();
    const _botMove = new THREE.Vector3();
    const _botAimDir = new THREE.Vector3();
    const _botDesiredCamPos = new THREE.Vector3();
    const _botDesiredLookAt = new THREE.Vector3();
    const _sprayOrigin = new THREE.Vector3();
    const _sprayEnd = new THREE.Vector3();
    const _sprayAimDir = new THREE.Vector3(0, 0, -1);
    const _camCrosshairDir = new THREE.Vector3();
    const _camCrosshairTarget = new THREE.Vector3();
    const _balloonNextPos = new THREE.Vector3();
    const _balloonSegDir = new THREE.Vector3();
    const _walkForward = new THREE.Vector3();
    const _walkRight = new THREE.Vector3();
    const _walkMove = new THREE.Vector3();
    const _walkFloorOrigin = new THREE.Vector3();
    const _walkLookTarget = new THREE.Vector3();
    const _dynamicTubeObstacles: DynamicCylinderObstacle[] = [];
    const _dummyWorldPos = new THREE.Vector3();
    const _tmpDummyQuat = new THREE.Quaternion();
    const _tmpDummyVec = new THREE.Vector3();
    const _ballRollAxis = new THREE.Vector3();
    const _ballRollQuat = new THREE.Quaternion();
    const _ballHorizVel = new THREE.Vector3();
    const _frontTargetWorldPos = new THREE.Vector3();

    const dropletSys = createWaterHoseDropletSystem(180);
    scene.add(dropletSys.points);
    waterDropletSysRef.current = dropletSys;
    let hoseSprayingThisFrame = false;

    const timer = new THREE.Timer();
    timer.connect(document);
    let perfFrameCount = 0;
    let perfLastSampleMs = performance.now();
    let drsLowFpsStreak = 0;
    let drsHighFpsStreak = 0;
    let lastDrsChangeMs = 0;
    let lastShadowUpdateMs = 0;
    const _scanLookTarget = new THREE.Vector3();

    function tick() {
      if (isDisposed) return;
      timer.update();
      const delta = Math.min(timer.getDelta(), 0.1);
      hoseSprayingThisFrame = false;
      const elapsedTime = timer.getElapsed();
      const isFpsScanActive = fpsScanRef.current.active;
      const isPilotIsolated =
        controlModeRef.current === 'bot' || fpsScanPilotOverrideRef.current;

      // ===========================
      // AUTOMATIC 7-ZONE FPS SCANNER CAMERA OVERRIDE
      // ===========================
      if (isFpsScanActive) {
        controls.enabled = false;
        const scanZone = FPS_SCAN_ZONES[fpsScanRef.current.zoneIndex];
        if (scanZone) {
          camera.position.set(
            scanZone.cameraPos[0],
            scanZone.cameraPos[1],
            scanZone.cameraPos[2]
          );
          _scanLookTarget.set(scanZone.lookAt[0], scanZone.lookAt[1], scanZone.lookAt[2]);
          camera.lookAt(_scanLookTarget);
          if (playerFlashlightRef.current) {
            playerFlashlightRef.current.position.copy(camera.position);
            playerFlashlightRef.current.target.position.copy(_scanLookTarget);
          }
        }
      } else if (controlModeRef.current === 'bot' && roomBotGroupRef.current) {
        controls.enabled = false;
        const keys = keysDownRef.current;
        const unitKind = roomUnitKindRef.current ?? 'watering-bot';

        if (keys['arrowleft']) roomBotYawRef.current += delta * 2.1;
        if (keys['arrowright']) roomBotYawRef.current -= delta * 2.1;

        const yaw = roomBotYawRef.current;
        const pitch = roomBotPitchRef.current;

        _botHorizForward.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
        _botRight.set(-Math.cos(yaw), 0, Math.sin(yaw)).normalize();
        _botMove.set(0, 0, 0);

        const mIn = mobileInputRef.current;
        const kbFwd =
          (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
        const kbStrafe = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);
        const analogFwd = THREE.MathUtils.clamp(kbFwd + mIn.moveY, -1, 1);
        const analogStrafe = THREE.MathUtils.clamp(kbStrafe + mIn.moveX, -1, 1);

        if (Math.abs(analogFwd) > 0.001) _botMove.addScaledVector(_botHorizForward, analogFwd);
        if (Math.abs(analogStrafe) > 0.001) _botMove.addScaledVector(_botRight, analogStrafe);

        if (unitKind === 'watering-bot') {
          const forwardInput = analogFwd;
          const strafeInput = analogStrafe;
          const kbVertical =
            (keys[' '] || keys['space'] || keys['q'] ? 1 : 0) -
            (keys['shift'] || keys['shiftleft'] || keys['shiftright'] || keys['z'] ? 1 : 0);
          const verticalInput = THREE.MathUtils.clamp(kbVertical + mIn.vertical, -1, 1);

          let dYaw = roomBotYawRef.current - wateringBotPrevYawRef.current;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          wateringBotPrevYawRef.current = roomBotYawRef.current;

          wateringBotFlightInputRef.current.forward = forwardInput;
          wateringBotFlightInputRef.current.strafe = strafeInput;
          wateringBotFlightInputRef.current.vertical = verticalInput;
          wateringBotFlightInputRef.current.yawRate = dYaw / Math.max(delta, 0.001);

          const horizSpeed = 9.5 * delta;
          if (_botMove.lengthSq() > 0.001) {
            const moveMag = Math.min(1, _botMove.length());
            _botMove.normalize().multiplyScalar(horizSpeed * moveMag);
            roomBotPosRef.current.add(_botMove);
          }

          const vertSpeed = 6.2 * delta;
          if (Math.abs(verticalInput) > 0.001) {
            roomBotPosRef.current.y += vertSpeed * verticalInput;
          }

          // Clamp strictly within the L-shaped water-bot-range walls/floor/ceiling/window
          // Main bay: X [-1.7, 23.2], Z [-54.9, -14.6]; Left shooting gallery: X [-33.2, -1.7], Z [-49.4, -30.8]
          const inGalleryZBand =
            roomBotPosRef.current.z >= -49.4 && roomBotPosRef.current.z <= -30.8;
          if (roomBotPosRef.current.x < -1.7 && !inGalleryZBand) {
            if (roomBotPosRef.current.x < -3.2) {
              roomBotPosRef.current.z = THREE.MathUtils.clamp(roomBotPosRef.current.z, -49.4, -30.8);
            } else {
              roomBotPosRef.current.x = -1.7;
            }
          }
          roomBotPosRef.current.x = THREE.MathUtils.clamp(
            roomBotPosRef.current.x,
            inGalleryZBand || roomBotPosRef.current.x < -3.2 ? -33.2 : -1.7,
            23.2
          );
          roomBotPosRef.current.y = THREE.MathUtils.clamp(roomBotPosRef.current.y, 1.4, 7.8);
          roomBotPosRef.current.z = THREE.MathUtils.clamp(roomBotPosRef.current.z, -54.9, -14.6);
        } else if (unitKind === 'ball-bot') {
          const forwardInput = analogFwd;
          const strafeInput = analogStrafe;
          const shiftHeld = Boolean(
            keys['shift'] || keys['shiftleft'] || keys['shiftright'] || mIn.boostHeld
          );
          const boostDash = ballBoostDashQueuedRef.current || shiftHeld;
          const jumpNow = ballJumpQueuedRef.current;
          ballBoostDashQueuedRef.current = false;
          ballJumpQueuedRef.current = false;

          const raceCtrl = racingRoomCtrlRef.current;
          if (raceCtrl) {
            const stepRes = raceCtrl.stepBallPhysics(
              roomBotPosRef.current,
              ballRoomVelRef.current,
              roomBotYawRef.current,
              {
                forward: forwardInput,
                strafe: strafeInput,
                boostDash,
                jump: jumpNow,
              },
              delta,
              elapsedTime,
              {
                onTeleportToTrack: () => {
                  roomBotYawRef.current = raceCtrl.trackSpawnYaw;
                  roomBotPitchRef.current = -0.08;
                  ballSpinPivotRef.current?.quaternion.identity();
                  ballIsGroundedRef.current = true;
                  if (ballSpinPivotRef.current) ballSpinPivotRef.current.visible = true;
                  if (ballQuadrupedRigRef.current) ballQuadrupedRigRef.current.root.visible = false;
                  lastRaceHudRef.current.onTrack = true;
                  lastRaceHudRef.current.onTeleporter = false;
                  setRaceOnTrackUi(true);
                  setBallOnTeleporterUi(false);
                  syncRoomAndDroneVisibility();
                  sound.playEnergySurge();
                  notifyPilotState();
                  onObjectSelectedRef.current?.(
                    'Teleporter Activado: Circuito de Carreras',
                    '¡Ball Bot cambió a forma esférica en el circuito! Cruza Boost Pads, esquiva Bumpers y completa vueltas. Pulsa [T] para volver a la bahía.'
                  );
                },
                onBoostPad: () => {
                  targetsHitRef.current += 1;
                  sound.playEnergySurge();
                  notifyPilotState();
                },
                onBumperHit: () => {
                  sound.playDummyKnockdown();
                },
                onLapComplete: (completedLap, lapTimeSec, isBest) => {
                  sound.playEnergySurge();
                  notifyPilotState();
                  const mins = Math.floor(lapTimeSec / 60);
                  const secs = (lapTimeSec - mins * 60).toFixed(2).padStart(5, '0');
                  onObjectSelectedRef.current?.(
                    `¡Vuelta ${completedLap} Completada!`,
                    `Tiempo: ${mins}:${secs}${isBest ? ' · ¡NUEVO RÉCORD!' : ''}. Sigue rodando o pulsa [T] para ver el marcador en la bahía.`
                  );
                },
                onRespawnOnTrack: () => {
                  sound.playDoorServo(false);
                },
              }
            );

            ballIsGroundedRef.current = stepRes.isGrounded;

            // Physical quaternion rolling & automatic road-following camera while on the Racecourse
            if (stepRes.onTrack) {
              _ballHorizVel.set(ballRoomVelRef.current.x, 0, ballRoomVelRef.current.z);
              const speed = _ballHorizVel.length();
              if (ballSpinPivotRef.current && speed > 0.05) {
                _ballRollAxis.crossVectors(stepRes.surfaceNormal, _ballHorizVel);
                if (_ballRollAxis.lengthSq() > 0.0001) {
                  _ballRollAxis.normalize();
                  const rollAngle = (speed * delta) / Math.max(0.5, raceCtrl.ballRadius);
                  _ballRollQuat.setFromAxisAngle(_ballRollAxis, rollAngle);
                  ballSpinPivotRef.current.quaternion.premultiply(_ballRollQuat);
                }
              }

              // Smoothly align yaw & pitch to follow the race track curves and slopes (unless manually orbiting)
              const manualLookIdle = performance.now() - lastManualBotLookMsRef.current > 450;
              if (manualLookIdle && !keys['arrowleft'] && !keys['arrowright']) {
                const curYaw = roomBotYawRef.current;
                const curFwdX = Math.sin(curYaw);
                const curFwdZ = Math.cos(curYaw);
                let targetYaw: number | null = stepRes.roadYaw;

                if (speed > 2.2) {
                  const velDot = (_ballHorizVel.x * curFwdX + _ballHorizVel.z * curFwdZ) / speed;
                  if (velDot > 0.35) {
                    const velYaw = Math.atan2(_ballHorizVel.x, _ballHorizVel.z);
                    if (targetYaw === null) {
                      targetYaw = velYaw;
                    } else {
                      // Blend 75% road guardrail tangent + 25% forward travel direction for silky cornering
                      const diffVel = Math.atan2(
                        Math.sin(velYaw - targetYaw),
                        Math.cos(velYaw - targetYaw)
                      );
                      targetYaw += diffVel * 0.25;
                    }
                  }
                }

                if (targetYaw !== null) {
                  const dYaw = Math.atan2(
                    Math.sin(targetYaw - curYaw),
                    Math.cos(targetYaw - curYaw)
                  );
                  const followRate =
                    speed > 1.2 || Math.abs(forwardInput) > 0.05
                      ? 3.4 + Math.min(5.2, speed * 0.16)
                      : 1.8;
                  roomBotYawRef.current += dYaw * (1 - Math.exp(-followRate * delta));
                }

                // Tilt camera gently with hills & rollercoaster drops
                const nextFwdX = Math.sin(roomBotYawRef.current);
                const nextFwdZ = Math.cos(roomBotYawRef.current);
                const roadSlope =
                  -(stepRes.surfaceNormal.x * nextFwdX + stepRes.surfaceNormal.z * nextFwdZ) /
                  Math.max(0.45, stepRes.surfaceNormal.y);
                const targetPitch = THREE.MathUtils.clamp(-0.10 + roadSlope * 0.42, -0.34, 0.26);
                roomBotPitchRef.current = THREE.MathUtils.damp(
                  roomBotPitchRef.current,
                  targetPitch,
                  4.5,
                  delta
                );
              }
            }

            ballHudSyncTimerRef.current += delta;
            if (ballHudSyncTimerRef.current >= 0.16) {
              ballHudSyncTimerRef.current = 0;
              const roundedSpeed = Math.round(stepRes.speedKmh);
              const prev = lastRaceHudRef.current;
              if (prev.speed !== roundedSpeed) {
                prev.speed = roundedSpeed;
                setRaceSpeedUi(roundedSpeed);
              }
              if (prev.lap !== stepRes.lap) {
                prev.lap = stepRes.lap;
                setRaceLapUi(stepRes.lap);
              }
              if (prev.onTrack !== stepRes.onTrack) {
                prev.onTrack = stepRes.onTrack;
                setRaceOnTrackUi(stepRes.onTrack);
              }
              if (prev.onTeleporter !== stepRes.onTeleporter) {
                prev.onTeleporter = stepRes.onTeleporter;
                setBallOnTeleporterUi(stepRes.onTeleporter);
              }
              if (prev.boosts !== stepRes.boostsHit) {
                prev.boosts = stepRes.boostsHit;
                setRaceBoostsUi(stepRes.boostsHit);
              }
            }
          }
        } else {
          // Strictly grounded heavy locomotion for Minotaur (training room) & Trash-Man (trash collection) — never floats
          const prevBotX = roomBotPosRef.current.x;
          const prevBotZ = roomBotPosRef.current.z;
          const isSprint = Boolean(
            keys['shift'] || keys['shiftleft'] || keys['shiftright'] || mIn.sprint
          );
          const baseSpeed = unitKind === 'minotaur' ? (isSprint ? 15.0 : 10.0) : (isSprint ? 12.5 : 8.8);
          const isWalking = _botMove.lengthSq() > 0.001;
          if (isWalking) {
            const moveMag = Math.min(1, _botMove.length());
            _botMove.normalize().multiplyScalar(baseSpeed * moveMag * delta);
            roomBotPosRef.current.add(_botMove);
          }

          let minotaurChargingThisFrame = false;
          if (unitKind === 'minotaur') {
            minotaurIsMovingRef.current = isWalking;
            minotaurIsSprintingRef.current = isWalking && isSprint;
            if (isWalking) {
              const fwdDot = _botMove.x * _botHorizForward.x + _botMove.z * _botHorizForward.z;
              const dirSign = fwdDot < -0.0001 ? -1 : 1;
              minotaurWalkCycleRef.current += delta * (isSprint ? 10.8 : 7.4) * dirSign;
            }

            // Smooth grounded momentum surge (for both punch step impulse & bull-rush charge)
            if (minotaurSurgeTimerRef.current > 0) {
              minotaurChargingThisFrame = minotaurSurgeIsDashRef.current;
              if (minotaurSurgeIsDashRef.current) {
                minotaurWalkCycleRef.current += delta * 15.2;
              }
              const duration = Math.max(0.01, minotaurSurgeDurationRef.current);
              const remainingNorm = THREE.MathUtils.clamp(minotaurSurgeTimerRef.current / duration, 0, 1);
              if (minotaurSurgeIsDashRef.current) {
                minotaurSurgeDirRef.current.lerp(_botHorizForward, Math.min(1, delta * 3.5)).normalize();
              }
              const surgeStep = minotaurSurgeSpeedRef.current * Math.pow(remainingNorm, 0.72) * delta;
              roomBotPosRef.current.addScaledVector(minotaurSurgeDirRef.current, surgeStep);
              minotaurSurgeTimerRef.current = Math.max(0, minotaurSurgeTimerRef.current - delta);

              if (minotaurSurgeIsDashRef.current && trainingRoomCtrlRef.current) {
                minotaurSurgeHitCooldownRef.current -= delta;
                if (minotaurSurgeHitCooldownRef.current <= 0) {
                  minotaurSurgeHitCooldownRef.current = 0.08;
                  const sweptRes = trainingRoomCtrlRef.current.applyStrike(
                    roomBotPosRef.current,
                    minotaurSurgeDirRef.current,
                    5.2,
                    100,
                    true
                  );
                  handleMinotaurStrikeResult(sweptRes, true);
                }
              }
            }
          } else if (unitKind === 'trash-man') {
            trashIsMovingRef.current = isWalking;
            trashIsSprintingRef.current = isWalking && isSprint;
            if (isWalking) {
              const fwdDot = _botMove.x * _botHorizForward.x + _botMove.z * _botHorizForward.z;
              const dirSign = fwdDot < -0.0001 ? -1 : 1;
              trashWalkCycleRef.current += delta * (isSprint ? 10.2 : 7.0) * dirSign;
            }
          }

          const floorY =
            unitKind === 'minotaur'
              ? (trainingRoomCtrlRef.current?.floorY ?? 0.301)
              : (trashCollectionCtrlRef.current?.floorY ?? 0.134);
          const bounds =
            unitKind === 'minotaur'
              ? (trainingRoomCtrlRef.current?.bounds ?? { minX: -4.4, maxX: 24.4, minZ: -50.8, maxZ: -14.6 })
              : (trashCollectionCtrlRef.current?.bounds ?? { minX: -0.4, maxX: 20.4, minZ: -50.2, maxZ: -14.6 });

          roomUnitVelYRef.current = 0;
          roomBotPosRef.current.y = floorY;
          if (unitKind === 'minotaur' && trainingRoomCtrlRef.current) {
            trainingRoomCtrlRef.current.clampPosition(roomBotPosRef.current);
          } else {
            roomBotPosRef.current.x = THREE.MathUtils.clamp(roomBotPosRef.current.x, bounds.minX, bounds.maxX);
            roomBotPosRef.current.z = THREE.MathUtils.clamp(roomBotPosRef.current.z, bounds.minZ, bounds.maxZ);
          }

          // Real-time collision checks for Minotaur: shatter brick walls on impact, push punching bag, kick rubble, & collide with Guardian Spire
          if (unitKind === 'minotaur' && trainingRoomCtrlRef.current) {
            const dispX = roomBotPosRef.current.x - prevBotX;
            const dispZ = roomBotPosRef.current.z - prevBotZ;
            const dispLen = Math.hypot(dispX, dispZ);
            const moveSpeed = delta > 0.0001 ? dispLen / delta : 0;
            if (dispLen > 0.0005) {
              _tmpDummyVec.set(dispX / dispLen, 0, dispZ / dispLen);
            } else {
              _tmpDummyVec.copy(_botHorizForward);
            }

            const collRes = trainingRoomCtrlRef.current.checkMinotaurCollisions(
              roomBotPosRef.current,
              _tmpDummyVec,
              moveSpeed,
              minotaurChargingThisFrame
            );
            trainingRoomCtrlRef.current.clampPosition(roomBotPosRef.current);
            if (collRes.shatteredBrickName) {
              targetsHitRef.current += 1;
              sound.playDummyKnockdown();
              notifyPilotState();
              onObjectSelectedRef.current?.(
                `Muro Destruido: ${collRes.shatteredBrickName}`,
                `Minotaur atravesó ${collRes.shatteredBrickName} y lo rompió en pedazos individuales (${collRes.brokenCount}/${collRes.totalBricks}). Presiona "brick fix" para reparar.`
              );
            } else if (collRes.hitBag) {
              sound.playDummyKnockdown();
            }
          }
        }

        // 3rd-person chase camera: elevated over-the-right-shoulder framing for hulking Minotaur & Trash-Man, dynamic chase for Ball Bot
        const camYaw = roomBotYawRef.current;
        const camPitch = roomBotPitchRef.current;
        _botHorizForward.set(Math.sin(camYaw), 0, Math.cos(camYaw)).normalize();
        _botRight.set(-Math.cos(camYaw), 0, Math.sin(camYaw)).normalize();
        _botAimDir.set(
          Math.sin(camYaw) * Math.cos(camPitch),
          Math.sin(camPitch),
          Math.cos(camYaw) * Math.cos(camPitch)
        ).normalize();

        const ballOnTrack = unitKind === 'ball-bot' && Boolean(racingRoomCtrlRef.current?.isOnTrack());
        const camBackDist =
          unitKind === 'minotaur'
            ? 8.4
            : unitKind === 'trash-man'
              ? 7.6
              : unitKind === 'ball-bot'
                ? ballOnTrack
                  ? 7.6
                  : 6.4
                : 4.75;
        const camHeightOffset =
          unitKind === 'minotaur'
            ? 7.4
            : unitKind === 'trash-man'
              ? 6.0
              : unitKind === 'ball-bot'
                ? ballOnTrack
                  ? 3.4
                  : 2.95
                : 1.48;
        const camShoulderOffset =
          unitKind === 'minotaur' ? 2.85 : unitKind === 'trash-man' ? 1.35 : 0;

        _botDesiredCamPos
          .copy(roomBotPosRef.current)
          .addScaledVector(_botHorizForward, -camBackDist)
          .addScaledVector(_botRight, camShoulderOffset);
        _botDesiredCamPos.y += camHeightOffset - Math.sin(camPitch) * 1.4;

        if (unitKind === 'minotaur') {
          const b = trainingRoomCtrlRef.current?.cameraBounds ?? { minX: -58.5, maxX: 25.0, minZ: -59.8, maxZ: -13.2 };
          _botDesiredCamPos.x = THREE.MathUtils.clamp(_botDesiredCamPos.x, b.minX - 0.8, b.maxX + 0.8);
          _botDesiredCamPos.y = THREE.MathUtils.clamp(_botDesiredCamPos.y, 2.4, 8.75);
          _botDesiredCamPos.z = THREE.MathUtils.clamp(_botDesiredCamPos.z, b.minZ - 0.8, -13.2);
        } else if (unitKind === 'trash-man') {
          const b = trashCollectionCtrlRef.current?.bounds ?? { minX: -0.4, maxX: 20.4, minZ: -50.2, maxZ: -14.6 };
          _botDesiredCamPos.x = THREE.MathUtils.clamp(_botDesiredCamPos.x, b.minX - 0.8, b.maxX + 0.8);
          _botDesiredCamPos.y = THREE.MathUtils.clamp(_botDesiredCamPos.y, 2.0, 8.55);
          _botDesiredCamPos.z = THREE.MathUtils.clamp(_botDesiredCamPos.z, b.minZ - 0.8, -13.2);
        } else if (unitKind === 'ball-bot') {
          if (ballOnTrack) {
            // Free rollercoaster track chase camera — never clamp to staging bay walls
            _botDesiredCamPos.y = Math.max(_botDesiredCamPos.y, roomBotPosRef.current.y + 1.2);
          } else {
            _botDesiredCamPos.x = THREE.MathUtils.clamp(_botDesiredCamPos.x, -1.8, 23.6);
            _botDesiredCamPos.y = THREE.MathUtils.clamp(_botDesiredCamPos.y, 1.4, 9.0);
            _botDesiredCamPos.z = THREE.MathUtils.clamp(_botDesiredCamPos.z, -30.3, -13.3);
          }
        } else {
          const camInGallery =
            _botDesiredCamPos.x < -2.4 ||
            (_botDesiredCamPos.z >= -50.2 && _botDesiredCamPos.z <= -30.0);
          _botDesiredCamPos.x = THREE.MathUtils.clamp(
            _botDesiredCamPos.x,
            camInGallery ? -34.2 : -2.4,
            23.8
          );
          _botDesiredCamPos.y = THREE.MathUtils.clamp(_botDesiredCamPos.y, 1.4, 8.6);
          _botDesiredCamPos.z = THREE.MathUtils.clamp(
            _botDesiredCamPos.z,
            _botDesiredCamPos.x < -3.0 ? -50.2 : -55.6,
            _botDesiredCamPos.x < -3.0 ? -30.0 : -13.1
          );
        }

        const lookAheadDist =
          unitKind === 'minotaur'
            ? 15.0
            : unitKind === 'trash-man'
              ? 13.0
              : unitKind === 'ball-bot'
                ? ballOnTrack
                  ? 9.5
                  : 12.0
                : 12.5;
        const lookShoulderOffset = unitKind === 'minotaur' ? 1.55 : unitKind === 'trash-man' ? 0.65 : 0;
        _botDesiredLookAt
          .copy(roomBotPosRef.current)
          .addScaledVector(_botAimDir, lookAheadDist)
          .addScaledVector(_botRight, lookShoulderOffset);
        _botDesiredLookAt.y +=
          unitKind === 'minotaur'
            ? 3.2
            : unitKind === 'trash-man'
              ? 2.8
              : unitKind === 'ball-bot'
                ? 0.65
                : 0.15;

        const camPosDamp = ballOnTrack ? 16.5 : 8.5;
        const camLookDamp = ballOnTrack ? 18.5 : 9.5;

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _botDesiredCamPos.x, camPosDamp, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _botDesiredCamPos.y, camPosDamp, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _botDesiredCamPos.z, camPosDamp, delta);

        botCamLookAtRef.current.x = THREE.MathUtils.damp(botCamLookAtRef.current.x, _botDesiredLookAt.x, camLookDamp, delta);
        botCamLookAtRef.current.y = THREE.MathUtils.damp(botCamLookAtRef.current.y, _botDesiredLookAt.y, camLookDamp, delta);
        botCamLookAtRef.current.z = THREE.MathUtils.damp(botCamLookAtRef.current.z, _botDesiredLookAt.z, camLookDamp, delta);
        camera.lookAt(botCamLookAtRef.current);

        if (playerFlashlightRef.current) {
          playerFlashlightRef.current.position.copy(camera.position);
          playerFlashlightRef.current.target.position.copy(botCamLookAtRef.current);
        }

        // Cooldowns & Watering Bot Hose Raycasting
        if (sprayHitCooldownRef.current > 0) {
          sprayHitCooldownRef.current = Math.max(0, sprayHitCooldownRef.current - delta);
        }
        if (balloonCooldownRef.current > 0) {
          balloonCooldownRef.current = Math.max(0, balloonCooldownRef.current - delta);
        }
        const jetRig = roomBotWaterJetRef.current;
        if (jetRig && unitKind === 'watering-bot') {
          const isSpraying = waterSprayActiveRef.current && botAttackModeRef.current === 'hose';
          jetRig.group.visible = isSpraying;
          if (isSpraying) {
            // Sync bot transform for this frame so nozzle world position matches the rendered spout exactly
            if (roomBotGroupRef.current) {
              roomBotGroupRef.current.position.set(
                roomBotPosRef.current.x,
                roomBotPosRef.current.y + Math.sin(elapsedTime * 2.0) * 0.055,
                roomBotPosRef.current.z
              );
              roomBotGroupRef.current.rotation.set(
                -roomBotPitchRef.current,
                roomBotYawRef.current,
                0
              );
              roomBotGroupRef.current.updateMatrixWorld(true);
              const nozzleMarker = roomBotGroupRef.current.userData?.nozzleMarker as THREE.Object3D | undefined;
              if (nozzleMarker) {
                nozzleMarker.getWorldPosition(_sprayOrigin);
              } else {
                _sprayOrigin.copy(roomBotPosRef.current).addScaledVector(_botAimDir, 1.15);
                _sprayOrigin.y -= 0.42;
              }
            } else {
              _sprayOrigin.copy(roomBotPosRef.current).addScaledVector(_botAimDir, 1.15);
              _sprayOrigin.y -= 0.42;
            }

            const visibleDummies = dummyHitMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));
            const roomWalls = roomColliderMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));

            // 1. Find exact world target point under the camera crosshair
            camera.getWorldDirection(_camCrosshairDir);
            sprayRaycaster.set(camera.position, _camCrosshairDir);
            sprayRaycaster.near = 1.5;
            sprayRaycaster.far = 65;
            const camDummyHit = visibleDummies.length > 0 ? sprayRaycaster.intersectObjects(visibleDummies, false)[0] : undefined;
            const camWallHit = roomWalls.length > 0 ? sprayRaycaster.intersectObjects(roomWalls, false)[0] : undefined;
            let crosshairDist = 38;
            if (camDummyHit && (!camWallHit || camDummyHit.distance <= camWallHit.distance)) {
              crosshairDist = Math.max(3.0, camDummyHit.distance);
            } else if (camWallHit) {
              crosshairDist = Math.max(3.0, camWallHit.distance);
            }
            _camCrosshairTarget.copy(camera.position).addScaledVector(_camCrosshairDir, crosshairDist);

            // 2. Aim water jet straight from the spout nozzle tip to the crosshair target
            _sprayAimDir.copy(_camCrosshairTarget).sub(_sprayOrigin);
            if (_sprayAimDir.lengthSq() > 0.001) {
              _sprayAimDir.normalize();
              if (_sprayAimDir.dot(_botAimDir) < 0.15) {
                _sprayAimDir.copy(_botAimDir);
              }
            } else {
              _sprayAimDir.copy(_botAimDir);
            }

            sprayRaycaster.set(_sprayOrigin, _sprayAimDir);
            sprayRaycaster.near = 0.05;
            sprayRaycaster.far = 60;

            let beamWorldDist = 36;
            let hitDummyRoot: THREE.Object3D | null = null;
            const dummyHits = visibleDummies.length > 0 ? sprayRaycaster.intersectObjects(visibleDummies, false) : [];
            const wallHits = roomWalls.length > 0 ? sprayRaycaster.intersectObjects(roomWalls, false) : [];

            const closestDummyHit = dummyHits[0];
            const closestWallHit = wallHits[0];
            if (closestDummyHit && (!closestWallHit || closestDummyHit.distance <= closestWallHit.distance)) {
              beamWorldDist = Math.max(0.8, closestDummyHit.distance);
              let curr: THREE.Object3D | null = closestDummyHit.object;
              while (curr && !dummyStatesRef.current.has(curr)) {
                curr = curr.parent;
              }
              hitDummyRoot = curr ?? closestDummyHit.object;
            } else if (closestWallHit) {
              beamWorldDist = Math.max(0.8, closestWallHit.distance);
            }

            _sprayEnd.copy(_sprayOrigin).addScaledVector(_sprayAimDir, beamWorldDist);
            jetRig.group.position.copy(_sprayOrigin);
            jetRig.group.lookAt(_sprayEnd);

            const localLen = Math.max(1.8, beamWorldDist / 0.26);
            const repeatAlongLen = Math.max(1.5, beamWorldDist * 0.35);
            jetRig.coreTex.repeat.set(2, repeatAlongLen);
            jetRig.outerTex.repeat.set(3, repeatAlongLen * 1.15);
            jetRig.mistTex.repeat.set(3, repeatAlongLen);
            jetRig.coreTex.offset.y -= delta * 9.5;
            jetRig.outerTex.offset.y -= delta * 7.0;
            jetRig.outerTex.offset.x += delta * 1.1;
            jetRig.mistTex.offset.y -= delta * 5.0;
            jetRig.mistTex.offset.x -= delta * 0.7;

            const pulseCore = 1 + Math.sin(elapsedTime * 38) * 0.07;
            const pulseOuter = 1.06 + Math.sin(elapsedTime * 28) * 0.12;
            const pulseMist = 1.12 + Math.cos(elapsedTime * 22) * 0.16;
            jetRig.coreBeam.scale.set(pulseCore, pulseCore, localLen);
            jetRig.outerSpray.scale.set(pulseOuter, pulseOuter, localLen);
            jetRig.mistSpray.scale.set(pulseMist, pulseMist, localLen);
            jetRig.outerSpray.rotation.z += delta * 5.5;
            jetRig.mistSpray.rotation.z -= delta * 3.8;
            const flarePulse = 1 + Math.sin(elapsedTime * 34) * 0.16;
            jetRig.nozzleFlare.scale.set(flarePulse, flarePulse, flarePulse * 1.2);
            jetRig.splashRing.position.set(0, 0, localLen);
            jetRig.splashRing.rotation.z += delta * 8.5;
            jetRig.splashSphere.position.set(0, 0, localLen);
            const splashScale = hitDummyRoot
              ? 1.35 + Math.sin(elapsedTime * 28) * 0.28
              : 0.95 + Math.sin(elapsedTime * 22) * 0.2;
            jetRig.splashRing.scale.set(splashScale, splashScale, splashScale);
            jetRig.splashSphere.scale.set(splashScale * 0.85, splashScale * 0.85, splashScale * 0.85);
            jetRig.coreMat.opacity = 0.88 + Math.sin(elapsedTime * 32) * 0.08;
            jetRig.outerMat.opacity = 0.7 + Math.sin(elapsedTime * 26) * 0.12;
            jetRig.mistMat.opacity = 0.44 + Math.cos(elapsedTime * 22) * 0.1;

            hoseSprayingThisFrame = true;

            if (hitDummyRoot) {
              applyDamageToDummy(hitDummyRoot, 55 * delta);
              if (sprayHitCooldownRef.current <= 0) {
                sprayHitCooldownRef.current = 0.45;
                targetsHitRef.current += 1;
                sound.playEnergySurge();
                notifyPilotState();
              }
            }
          }
        }

        setActiveZoneName(
          unitKind === 'minotaur'
            ? 'Control Pedestal: Piloting Minotaur (training room)'
            : unitKind === 'trash-man'
              ? 'Control Pedestal: Piloting Trash-Man (trash collection)'
              : unitKind === 'ball-bot'
                ? racingRoomCtrlRef.current?.isOnTrack()
                  ? 'Control Pedestal: Ball Bot (Circuito Racing Room)'
                  : 'Control Pedestal: Ball Bot (Bahía Racing Room)'
                : 'Control Pedestal: Piloting Watering Bot (water-bot-range)'
        );
      } else if (viewModeRef.current === 'walk') {
        // ===========================
        // WALK MODE: First Person Movement
        // ===========================
        controls.enabled = false;

        const keys = keysDownRef.current;
        const mIn = mobileInputRef.current;
        const isSprint = Boolean(
          keys['shift'] || keys['shiftleft'] || keys['shiftright'] || mIn.sprint
        );
        const moveSpeed = (isSprint ? 16.0 : 9.5) * delta;

        _walkForward
          .set(-Math.sin(playerYawRef.current), 0, -Math.cos(playerYawRef.current))
          .normalize();
        _walkRight
          .set(Math.cos(playerYawRef.current), 0, -Math.sin(playerYawRef.current))
          .normalize();

        _walkMove.set(0, 0, 0);
        const kbFwd =
          (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
        const kbRight =
          (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
        const analogFwd = THREE.MathUtils.clamp(kbFwd + mIn.moveY, -1, 1);
        const analogRight = THREE.MathUtils.clamp(kbRight + mIn.moveX, -1, 1);
        if (Math.abs(analogFwd) > 0.001) _walkMove.addScaledVector(_walkForward, analogFwd);
        if (Math.abs(analogRight) > 0.001) _walkMove.addScaledVector(_walkRight, analogRight);

        let desiredMoveX = 0;
        let desiredMoveZ = 0;
        if (_walkMove.lengthSq() > 0.001) {
          const mag = Math.min(1, _walkMove.length());
          _walkMove.normalize().multiplyScalar(moveSpeed * mag);
          desiredMoveX = _walkMove.x;
          desiredMoveZ = _walkMove.z;
        }

        // Apply sub-stepped level collisions (walls, glass window, closed blast door, interior props, tubes, & floor perimeter)
        if (levelCollisionRef.current) {
          _dynamicTubeObstacles.length = 0;
          const railItems = railObjectsRef.current;
          for (let ri = 0; ri < railItems.length; ri++) {
            const item = railItems[ri];
            if (/lab[-_]?tube/i.test(item.name) && item.mesh.visible) {
              _dynamicTubeObstacles.push({
                x: item.mesh.position.x,
                z: item.mesh.position.z,
                radius: 1.8,
                minY: 0,
                maxY: 8.2,
              });
            }
          }

          movePlayerWithCollisions(
            playerPosRef.current,
            desiredMoveX,
            desiredMoveZ,
            levelCollisionRef.current,
            {
              radius: 0.38,
              playerHeight: PLAYER_EYE_HEIGHT + 0.25,
              isDoorPassable: doorAnimStateRef.current >= 0.52,
              dynamicCylinders: _dynamicTubeObstacles,
            }
          );
        } else if (desiredMoveX !== 0 || desiredMoveZ !== 0) {
          playerPosRef.current.x += desiredMoveX;
          playerPosRef.current.z += desiredMoveZ;
        }

        // Jump / Gravity
        if ((keys[' '] || keys['space']) && isGroundedRef.current) {
          playerVelocityRef.current.y = 5.5;
          isGroundedRef.current = false;
          sound.playClick(800);
        }

        playerVelocityRef.current.y -= 14.0 * delta; // Gravity
        playerPosRef.current.y += playerVelocityRef.current.y * delta;

        // Downward raycast for floor height detection
        _walkFloorOrigin.set(
          playerPosRef.current.x,
          playerPosRef.current.y + 2.0,
          playerPosRef.current.z
        );
        floorRaycaster.set(_walkFloorOrigin, downDir);
        floorRaycaster.far = 10;

        let targetGroundY = lastGroundYRef.current;
        const visibleFloors = floorMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));
        if (visibleFloors.length > 0) {
          const hits = floorRaycaster.intersectObjects(visibleFloors, false);
          const validHit = hits.find((h) => h.point.y <= playerPosRef.current.y + 1.5);
          if (validHit) {
            targetGroundY = validHit.point.y;
            lastGroundYRef.current = targetGroundY;
          }
        }

        if (playerPosRef.current.y <= targetGroundY) {
          playerPosRef.current.y = targetGroundY;
          playerVelocityRef.current.y = 0;
          isGroundedRef.current = true;
        }

        // Ceiling height guard so jumping never clips through the lab roof
        const maxWalkY = Math.max(
          targetGroundY + 0.5,
          (levelCollisionRef.current?.ceilingY ?? 8.9) - PLAYER_EYE_HEIGHT - 0.35
        );
        if (playerPosRef.current.y > maxWalkY) {
          playerPosRef.current.y = maxWalkY;
          if (playerVelocityRef.current.y > 0) playerVelocityRef.current.y = 0;
        }

        // Camera positioning at player head (elevated eye level)
        camera.position.set(
          playerPosRef.current.x,
          playerPosRef.current.y + PLAYER_EYE_HEIGHT,
          playerPosRef.current.z
        );

        // Compute forward look direction with pitch and yaw
        _walkLookTarget.set(
          camera.position.x - Math.sin(playerYawRef.current) * Math.cos(playerPitchRef.current),
          camera.position.y + Math.sin(playerPitchRef.current),
          camera.position.z - Math.cos(playerYawRef.current) * Math.cos(playerPitchRef.current)
        );
        camera.lookAt(_walkLookTarget);

        // Flashlight follows player view
        if (playerFlashlightRef.current) {
          playerFlashlightRef.current.position.copy(camera.position);
          playerFlashlightRef.current.target.position.copy(_walkLookTarget);
        }

        // Proximity detection: open door when player enters trigger_box or doorway corridor, close when exiting
        const playerPos = playerPosRef.current;
        const isNearDoorX = Math.abs(playerPos.x - 1.17) < 3.2;

        let isTouchingTrigger = false;
        if (triggerBoxRef.current) {
          const tb = triggerBoxRef.current;
          isTouchingTrigger =
            playerPos.x >= tb.min.x - 1.8 &&
            playerPos.x <= tb.max.x + 1.8 &&
            playerPos.z >= tb.min.z - 0.8 &&
            playerPos.z <= tb.max.z + 1.4;
        } else {
          isTouchingTrigger = isNearDoorX && Math.abs(playerPos.z - 15.73) < 2.2;
        }

        // Symmetrical doorway sensor spanning trigger_box side (z~17.8) through airlock threshold (z~14) to inner lab side (z~10.6)
        const inDoorwayCorridor = isNearDoorX && playerPos.z >= 10.6 && playerPos.z <= 17.8;
        const inDoorSensorZone = isTouchingTrigger || inDoorwayCorridor;

        // Edge-triggered transitions so proximity auto-opens/auto-closes without fighting manual [E]/[O]/click toggles
        if (inDoorSensorZone !== autoDoorStateRef.current) {
          autoDoorStateRef.current = inDoorSensorZone;
          if (inDoorSensorZone && !doorOpenRef.current) {
            doorOpenRef.current = true;
            sound.playDoorServo(true);
            onSetDoorOpenRef.current?.(true);
          } else if (!inDoorSensorZone && doorOpenRef.current) {
            doorOpenRef.current = false;
            sound.playDoorServo(false);
            onSetDoorOpenRef.current?.(false);
          }
        }

        // Active zone naming based on player coordinates and trigger status
        const pz = playerPosRef.current.z;
        let zone = 'Corridor Alpha';
        if (isTouchingTrigger || inDoorwayCorridor) zone = 'Doorway Sensor [trigger_box Active]';
        else if (pz > 28) zone = 'Arrival Corridor (player-spawn)';
        else if (pz > 15) zone = 'Decontamination Gate Area';
        else if (pz > 8) zone = 'Class-A Airlock Bulkhead';
        else if (pz > -15) zone = 'Central Diagnostics Lab & Cryo Bay';
        else if (pz > -35) zone = 'Containment Vault & Reactor Sector';
        else zone = 'Ballistics Testing Range & Target Bay';
        setActiveZoneName(zone);

      } else {
        // ===========================
        // ORBIT / INSPECTION MODE
        // ===========================
        controls.enabled = true;

        if (targetCamPosRef.current && targetLookAtRef.current) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPosRef.current.x, 4.5, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPosRef.current.y, 4.5, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPosRef.current.z, 4.5, delta);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookAtRef.current.x, 4.5, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookAtRef.current.y, 4.5, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookAtRef.current.z, 4.5, delta);

          if (camera.position.distanceTo(targetCamPosRef.current) < 0.05) {
            targetCamPosRef.current = null;
            targetLookAtRef.current = null;
          }
        }
        controls.update();
      }

      // 100% GPU Bio-Dust drift (paused automatically when piloting inside isolated rooms)
      if (!isPilotIsolated) {
        particleTimeUniformRef.current.value = elapsedTime;
      }

      // Smooth Airlock Door Panel Sliding & Live Display State Sync
      const targetDoorState = doorOpenRef.current ? 1 : 0;
      const isDoorActivelyMoving = Math.abs(doorAnimStateRef.current - targetDoorState) > 0.004;
      doorTouchScreenControllerRef.current?.updateDoorState(doorOpenRef.current);
      cautionScreenRef.current?.updateDoorState(doorOpenRef.current);
      doorAnimStateRef.current = THREE.MathUtils.damp(doorAnimStateRef.current, targetDoorState, 4.0, delta);
      const doorT = doorAnimStateRef.current;
      const currentAnimStyle = doorAnimationStyleRef.current;

      doorPanelsRef.current.forEach(({ mesh, closedPos, openOffset }) => {
        let offsetX = openOffset.x;
        let offsetY = openOffset.y;
        let offsetZ = openOffset.z;

        if (currentAnimStyle === 'iris') {
          const lower = mesh.name.toLowerCase();
          if (lower.includes('top-door')) {
            offsetX = 0; offsetY = 3.6; offsetZ = 0;
          } else if (lower.includes('top-l') || lower.includes('top_l')) {
            offsetX = -2.8; offsetY = 2.8; offsetZ = 0;
          } else if (lower.includes('top-r') || lower.includes('top_r')) {
            offsetX = 2.8; offsetY = 2.8; offsetZ = 0;
          } else if (lower.includes('bottom-l') || lower.includes('bottom_l')) {
            offsetX = -2.8; offsetY = -3.8; offsetZ = 0;
          } else if (lower.includes('bottom-r') || lower.includes('bottom_r')) {
            offsetX = 2.8; offsetY = -3.8; offsetZ = 0;
          }
        }

        mesh.position.set(
          closedPos.x + offsetX * doorT,
          closedPos.y + offsetY * doorT,
          closedPos.z + offsetZ * doorT
        );
      });

      // =====================================================================
      // RAIL CAROUSEL & OBJECT PROGRESSION (start chain -> end chain)
      // =====================================================================
      // If a button is held down continuously:
      const railStepDelta = getRailStepDelta();
      if (holdingButtonRef.current) {
        holdDurationRef.current += delta;
        const dirSign = holdingButtonRef.current === 'right' ? 1 : -1;
        railTargetProgressRef.current += dirSign * (railStepDelta / RAIL_STEP_DURATION) * delta;

        const completedClicks = Math.floor(holdDurationRef.current / RAIL_STEP_DURATION);
        if (completedClicks > lastCompletedHoldClicksRef.current) {
          const deltaClicks = completedClicks - lastCompletedHoldClicksRef.current;
          totalClicksRef.current += deltaClicks;
          lastCompletedHoldClicksRef.current = completedClicks;
          sound.playClick(900);
          sound.playRailHum(holdingButtonRef.current);
          notifyRailState();
        }
      }

      // Smooth progression of current progress towards target progress
      const progressDiff = railTargetProgressRef.current - railCurrentProgressRef.current;
      const isRailMoving = Math.abs(progressDiff) > 0.0001;

      if (isRailMoving) {
        // Slightly faster glide when jumping across 2 stations via direct click
        const speedScale = Math.abs(progressDiff) > railStepDelta * 1.15 ? 1.45 : 1.0;
        const maxStepDelta = (railStepDelta / RAIL_STEP_DURATION) * speedScale * delta;
        if (Math.abs(progressDiff) <= maxStepDelta) {
          railCurrentProgressRef.current = railTargetProgressRef.current;
        } else {
          railCurrentProgressRef.current += Math.sign(progressDiff) * maxStepDelta;
        }

        // Periodic gliding servo sound
        railHumCooldownRef.current -= delta;
        if (railHumCooldownRef.current <= 0) {
          railHumCooldownRef.current = 0.38;
          sound.playRailHum(progressDiff > 0 ? 'right' : 'left');
        }
      }

      // Position the 5 objects along the rail curve with wrap-around
      // Only reposition objects once the rail has actually been actuated so initial GLB positions stay intact
      const railOffset = railCurrentProgressRef.current;
      if (Math.abs(railOffset) > 0.0001 || Math.abs(railTargetProgressRef.current) > 0.0001) {
        const curve = railCurveRef.current;

        railObjectsRef.current.forEach((item) => {
          const rawU = item.initialU + railOffset;
          // Positive modulo [0, 1) - wraps cleanly from end chain back to start chain!
          const u = ((rawU % 1.0) + 1.0) % 1.0;

          const pt = curve.getPointAt(u);

          // ONLY update position (X and Z along curve, maintaining original Y elevation)
          // Pulleys and tubes do not rotate per user instruction ("ellos no deberian rotar solo mover de posicion")
          item.mesh.position.set(pt.x, item.baseElevation, pt.z);
        });

        const frontNow = getModelInFrontOfDesk();
        if (frontNow.id !== lastFrontModelIdRef.current) {
          notifyDeskSelectionState();
        }
      }

      // Reactive portal ripples on the two rail wall holes (Plane = start chain, Plane.001 = end chain)
      const portalPulses = railPortalPulsesRef.current;
      if (!isPilotIsolated && (portalPulses.entry || portalPulses.exit) && railObjectsRef.current.length > 0) {
        let entryProx = 0;
        let exitProx = 0;
        for (let i = 0; i < railObjectsRef.current.length; i++) {
          const rawU = railObjectsRef.current[i].initialU + railOffset;
          const u = ((rawU % 1.0) + 1.0) % 1.0;
          // Near u = 0 -> passing through Plane (entry hole)
          const dEntry = Math.min(u, 1.0 - u);
          if (u < 0.16) {
            entryProx = Math.max(entryProx, Math.max(0, 1 - u / 0.16));
          } else if (dEntry < 0.05) {
            entryProx = Math.max(entryProx, 1 - dEntry / 0.05);
          }
          // Near u = 1 -> passing through Plane.001 (exit hole)
          if (u > 0.84) {
            exitProx = Math.max(exitProx, Math.max(0, 1 - (1 - u) / 0.16));
          } else if (dEntry < 0.05) {
            exitProx = Math.max(exitProx, 1 - dEntry / 0.05);
          }
        }
        const motionBoost = isRailMoving ? 1.0 : 0.35;
        if (portalPulses.entry) {
          portalPulses.entry.value = THREE.MathUtils.damp(
            portalPulses.entry.value,
            entryProx * motionBoost,
            6,
            delta
          );
        }
        if (portalPulses.exit) {
          portalPulses.exit.value = THREE.MathUtils.damp(
            portalPulses.exit.value,
            exitProx * motionBoost,
            6,
            delta
          );
        }
      }

      // Update Watering Bot: either follows ONLY the single target pulli (fixed rotation facing -X toward the table) or hovers/returns at drone-spawn
      if (wateringBotGroupRef.current) {
        const DESK_FACING_YAW = -Math.PI / 2; // Model front (+Z) rotated -90° around Y -> points -X toward the desk/table
        if (wateringBotActiveRef.current) {
          const targetPulli = findSingleTargetPulli(wateringBotTargetPulliRef.current);
          if (targetPulli) {
            const botTargetPos = botTargetPosTempRef.current
              .copy(targetPulli.mesh.position)
              .add(wateringBotHookOffsetRef.current);

            if (!wateringBotDockedRef.current) {
              wateringBotApproachRef.current = Math.min(1, wateringBotApproachRef.current + delta * 1.15);
              const s = wateringBotApproachRef.current;
              const eased = s * s * (3 - 2 * s);
              wateringBotGroupRef.current.position.lerpVectors(
                wateringBotStartPosRef.current,
                botTargetPos,
                eased
              );
              wateringBotGroupRef.current.rotation.y = THREE.MathUtils.damp(
                wateringBotGroupRef.current.rotation.y,
                DESK_FACING_YAW,
                7,
                delta
              );
              if (s >= 1) {
                wateringBotDockedRef.current = true;
                wateringBotGroupRef.current.rotation.y = DESK_FACING_YAW;
                sound.playClick(1300);
                notifyWateringBotState();
              }
            } else {
              // Strictly lock position & table-facing orientation onto the pulli (no rotation along rail; wraps start <-> end)
              wateringBotGroupRef.current.position.copy(botTargetPos);
              wateringBotGroupRef.current.rotation.y = DESK_FACING_YAW;
            }
          }
        } else if (wateringBotReturningHomeRef.current) {
          wateringBotApproachRef.current = Math.min(1, wateringBotApproachRef.current + delta * 1.15);
          const s = wateringBotApproachRef.current;
          const eased = s * s * (3 - 2 * s);
          wateringBotGroupRef.current.position.lerpVectors(
            wateringBotStartPosRef.current,
            wateringBotHomePosRef.current,
            eased
          );
          wateringBotGroupRef.current.rotation.y = THREE.MathUtils.damp(
            wateringBotGroupRef.current.rotation.y,
            0,
            6,
            delta
          );
          if (s >= 1) {
            wateringBotReturningHomeRef.current = false;
            wateringBotGroupRef.current.rotation.y = 0;
            syncRoomAndDroneVisibility();
          }
        } else {
          // Gently hover idle at drone-spawn inside water-bot-range facing the lab window (+Z)
          wateringBotGroupRef.current.position.set(
            wateringBotHomePosRef.current.x,
            wateringBotHomePosRef.current.y + Math.sin(elapsedTime * 1.8) * 0.12,
            wateringBotHomePosRef.current.z
          );
          wateringBotGroupRef.current.rotation.y = 0;
          syncRoomAndDroneVisibility();
        }

        if (dockedWateringBotRotorRigRef.current && wateringBotGroupRef.current.visible) {
          const isInTransit =
            (wateringBotActiveRef.current && !wateringBotDockedRef.current) ||
            wateringBotReturningHomeRef.current;
          updateWateringBotRotors(
            dockedWateringBotRotorRigRef.current,
            {
              forward: isInTransit ? 0.45 : 0,
              strafe: 0,
              vertical: 0,
              yawRate: 0,
              isDockedIdle: !isInTransit,
            },
            delta
          );
        }
      }

      // Update Ball Bot: smoothly docks onto pulli-2 and rides the rail without rotating
      if (ballBotGroupRef.current && ballBotActiveRef.current) {
        const DESK_FACING_YAW = -Math.PI / 2;
        const pulli2 = findSingleTargetPulli('pulli-2');
        if (pulli2) {
          const targetPos = ballBotTargetPosTempRef.current
            .copy(pulli2.mesh.position)
            .add(ballBotHookOffsetRef.current);

          if (!ballBotDockedRef.current) {
            ballBotApproachRef.current = Math.min(1, ballBotApproachRef.current + delta * 1.2);
            const s = ballBotApproachRef.current;
            const eased = s * s * (3 - 2 * s);
            ballBotGroupRef.current.position.lerpVectors(
              ballBotStartPosRef.current,
              targetPos,
              eased
            );
            ballBotGroupRef.current.rotation.y = THREE.MathUtils.damp(
              ballBotGroupRef.current.rotation.y,
              DESK_FACING_YAW,
              7,
              delta
            );
            if (s >= 1) {
              ballBotDockedRef.current = true;
              ballBotGroupRef.current.position.copy(targetPos);
              ballBotGroupRef.current.rotation.y = DESK_FACING_YAW;
              sound.playClick(1300);
              notifyBallBotState();
            }
          } else {
            ballBotGroupRef.current.position.copy(targetPos);
            ballBotGroupRef.current.rotation.y = DESK_FACING_YAW;
          }
        }
      }

      // Update Minotaur: smoothly docks inside lab-tube.3 and rides the rail without rotating
      if (minotaurGroupRef.current && minotaurActiveRef.current) {
        const DESK_FACING_YAW = -Math.PI / 2;
        const tube3 = findTargetTube3();
        if (tube3) {
          const targetPos = minotaurTargetPosTempRef.current
            .copy(tube3.mesh.position)
            .add(minotaurTubeOffsetRef.current);

          if (!minotaurDockedRef.current) {
            minotaurApproachRef.current = Math.min(1, minotaurApproachRef.current + delta * 1.2);
            const s = minotaurApproachRef.current;
            const eased = s * s * (3 - 2 * s);
            minotaurGroupRef.current.position.lerpVectors(
              minotaurStartPosRef.current,
              targetPos,
              eased
            );
            minotaurGroupRef.current.rotation.y = THREE.MathUtils.damp(
              minotaurGroupRef.current.rotation.y,
              DESK_FACING_YAW,
              7,
              delta
            );
            if (s >= 1) {
              minotaurDockedRef.current = true;
              minotaurGroupRef.current.position.copy(targetPos);
              minotaurGroupRef.current.rotation.y = DESK_FACING_YAW;
              sound.playClick(1300);
              notifyMinotaurState();
            }
          } else {
            minotaurGroupRef.current.position.copy(targetPos);
            minotaurGroupRef.current.rotation.y = DESK_FACING_YAW;
          }
        }
      }

      // Update Guardian Spire: smoothly docks inside lab-tube.4 and rides the rail without rotating
      if (guardianSpireGroupRef.current && guardianSpireActiveRef.current) {
        const DESK_FACING_YAW = -Math.PI / 2;
        const tube4 = findTargetTube4();
        if (tube4) {
          const targetPos = guardianSpireTargetPosTempRef.current
            .copy(tube4.mesh.position)
            .add(guardianSpireTubeOffsetRef.current);

          if (!guardianSpireDockedRef.current) {
            guardianSpireApproachRef.current = Math.min(1, guardianSpireApproachRef.current + delta * 1.2);
            const s = guardianSpireApproachRef.current;
            const eased = s * s * (3 - 2 * s);
            guardianSpireGroupRef.current.position.lerpVectors(
              guardianSpireStartPosRef.current,
              targetPos,
              eased
            );
            guardianSpireGroupRef.current.rotation.y = THREE.MathUtils.damp(
              guardianSpireGroupRef.current.rotation.y,
              DESK_FACING_YAW,
              7,
              delta
            );
            if (s >= 1) {
              guardianSpireDockedRef.current = true;
              guardianSpireGroupRef.current.position.copy(targetPos);
              guardianSpireGroupRef.current.rotation.y = DESK_FACING_YAW;
              sound.playClick(1300);
              notifyGuardianSpireState();
            }
          } else {
            guardianSpireGroupRef.current.position.copy(targetPos);
            guardianSpireGroupRef.current.rotation.y = DESK_FACING_YAW;
          }
        }
      }

      // Update Trash-Man: smoothly docks onto pulli-3 and rides the rail without rotating
      if (trashManGroupRef.current && trashManActiveRef.current) {
        const DESK_FACING_YAW = -Math.PI / 2;
        const pulli3 = findSingleTargetPulli('pulli-3');
        if (pulli3) {
          const targetPos = trashManTargetPosTempRef.current
            .copy(pulli3.mesh.position)
            .add(trashManHookOffsetRef.current);

          if (!trashManDockedRef.current) {
            trashManApproachRef.current = Math.min(1, trashManApproachRef.current + delta * 1.2);
            const s = trashManApproachRef.current;
            const eased = s * s * (3 - 2 * s);
            trashManGroupRef.current.position.lerpVectors(
              trashManStartPosRef.current,
              targetPos,
              eased
            );
            trashManGroupRef.current.rotation.y = THREE.MathUtils.damp(
              trashManGroupRef.current.rotation.y,
              DESK_FACING_YAW,
              7,
              delta
            );
            if (s >= 1) {
              trashManDockedRef.current = true;
              trashManGroupRef.current.position.copy(targetPos);
              trashManGroupRef.current.rotation.y = DESK_FACING_YAW;
              sound.playClick(1300);
              notifyTrashManState();
            }
          } else {
            trashManGroupRef.current.position.copy(targetPos);
            trashManGroupRef.current.rotation.y = DESK_FACING_YAW;
          }
        }
      }

      // Animate physical 3D button depression on the diagnostics desk
      if (leftButtonRef.current) {
        const isDown = holdingButtonRef.current === 'left';
        const targetY = isDown ? leftButtonRef.current.restingPos.y - 0.045 : leftButtonRef.current.restingPos.y;
        leftButtonRef.current.mesh.position.y = THREE.MathUtils.damp(
          leftButtonRef.current.mesh.position.y,
          targetY,
          22,
          delta
        );
        if (leftButtonRef.current.mat) {
          leftButtonRef.current.mat.emissiveIntensity = isDown ? 2.2 : 0.95;
        }
      }

      if (rightButtonRef.current) {
        const isDown = holdingButtonRef.current === 'right';
        const targetY = isDown ? rightButtonRef.current.restingPos.y - 0.045 : rightButtonRef.current.restingPos.y;
        rightButtonRef.current.mesh.position.y = THREE.MathUtils.damp(
          rightButtonRef.current.mesh.position.y,
          targetY,
          22,
          delta
        );
        if (rightButtonRef.current.mat) {
          rightButtonRef.current.mat.emissiveIntensity = isDown ? 2.2 : 0.95;
        }
      }

      if (selectButtonRigRef.current) {
        const rig = selectButtonRigRef.current;
        if (rig.pressTimer > 0) {
          rig.pressTimer = Math.max(0, rig.pressTimer - delta);
        }
        const isChargingNow = calibrationHoldActiveRef.current || calibrationAutoChargeRef.current;
        const isDown = rig.pressTimer > 0 || isChargingNow;
        const targetY = isDown ? rig.restingPlungerY - 0.045 : rig.restingPlungerY;
        rig.plungerGroup.position.y = THREE.MathUtils.damp(
          rig.plungerGroup.position.y,
          targetY,
          22,
          delta
        );
        const chargeBoost = calibrationProgressRef.current * 1.4;
        rig.plungerMat.emissiveIntensity = (isDown ? 1.5 : 0.6) + chargeBoost;
        rig.haloMat.emissiveIntensity = (isDown ? 1.8 : 0.95) + chargeBoost;
      }

      // Diegetic 3D Desk Calibration Scanner, Floor Conduit, Trophy Rack & Rail Certified Halos
      {
        const isCharging = calibrationHoldActiveRef.current || calibrationAutoChargeRef.current;
        const chargeDuration = 0.28;
        if (isCharging) {
          const nextCharge = Math.min(1, calibrationProgressRef.current + delta / chargeDuration);
          calibrationProgressRef.current = nextCharge;
          const tickBucket = Math.floor(nextCharge * 6);
          if (tickBucket > calibrationLastTickBucketRef.current && nextCharge < 0.99) {
            calibrationLastTickBucketRef.current = tickBucket;
            sound.playCalibrationChargeTick(nextCharge);
          }
          if (nextCharge >= 1) {
            calibrationHoldActiveRef.current = false;
            calibrationAutoChargeRef.current = false;
            calibrationProgressRef.current = 0;
            calibrationLastTickBucketRef.current = -1;
            selectFrontModelRef.current();
          }
        } else if (calibrationProgressRef.current > 0) {
          calibrationProgressRef.current = Math.max(0, calibrationProgressRef.current - delta * 2.4);
        }

        // Compute alignment score & front specimen world position without allocations
        let alignmentScore = 0;
        let hasTargetPos = false;
        let alignedUnitId: string | null = null;
        const railItems = railObjectsRef.current;
        if (railItems.length > 0) {
          const focusPt = deskFocusPointRef.current;
          let closest: RailItem | null = null;
          let bestDist = Infinity;
          for (let i = 0; i < railItems.length; i++) {
            const dx = railItems[i].mesh.position.x - focusPt.x;
            const dz = railItems[i].mesh.position.z - focusPt.z;
            const d = Math.hypot(dx, dz);
            if (d < bestDist) {
              bestDist = d;
              closest = railItems[i];
            }
          }
          if (closest && bestDist <= 4.2) {
            alignmentScore = Math.max(0, Math.min(1, 1 - bestDist / 3.8));
            closest.mesh.getWorldPosition(_frontTargetWorldPos);
            // Aim scan ring at the suspended robot height for pulleys, or tube mid-height
            if (/pulli/i.test(closest.name)) {
              _frontTargetWorldPos.y -= 2.2;
            }
            hasTargetPos = true;
            const lowerClosest = closest.name.toLowerCase();
            if (/pulli[-_.]?1/.test(lowerClosest)) alignedUnitId = 'watering-bot';
            else if (/pulli[-_.]?2/.test(lowerClosest)) alignedUnitId = 'ball-bot';
            else if (/pulli[-_.]?3/.test(lowerClosest)) alignedUnitId = 'trash-man';
            else if (/lab[-_]?tube[._]?0*3/.test(lowerClosest)) alignedUnitId = 'minotaur';
            else alignedUnitId = lowerClosest;

            if (bestDist < 1.35 && alignedUnitId !== lastAlignedUnitIdRef.current) {
              if (lastAlignedUnitIdRef.current !== null && controlModeRef.current === 'lab') {
                sound.playAlignmentLock();
              }
              lastAlignedUnitIdRef.current = alignedUnitId;
            }
          }
        }

        const activeUnitKey = isCertifiableUnitId(selectedTargetIdRef.current)
          ? selectedTargetIdRef.current
          : isCertifiableUnitId(alignedUnitId)
            ? alignedUnitId
            : null;
        const activeAccentHex = activeUnitKey ? CERTIFIABLE_UNIT_MAP[activeUnitKey].accentHex : 0x06b6d4;
        const certState = certificationStateRef.current;
        const rankInfo = getLabRankInfo(certState);

        if (deskCalibrationRigRef.current) {
          deskCalibrationRigRef.current.update({
            alignmentScore,
            chargeProgress: calibrationProgressRef.current,
            isCalibrating: isCharging,
            isSelectedActive: Boolean(selectedTargetIdRef.current && selectedTargetIdRef.current === alignedUnitId),
            accentHex: activeAccentHex,
            targetWorldPos: hasTargetPos ? _frontTargetWorldPos : null,
            elapsedTime,
            delta,
          });
        }

        if (floorConduitRigRef.current && !isPilotIsolated) {
          const routedId = selectedTargetIdRef.current;
          const mappedRoom = routedId ? MODEL_TO_ROOM_MAP[routedId] : undefined;
          const isRoutedReady = Boolean(
            mappedRoom &&
              activeRoomIdRef.current === mappedRoom.roomId &&
              roomBotSpawnedRef.current &&
              controlModeRef.current === 'lab'
          );
          const routedAccentHex = isCertifiableUnitId(routedId)
            ? CERTIFIABLE_UNIT_MAP[routedId].accentHex
            : 0x06b6d4;
          floorConduitRigRef.current.update({
            active: isRoutedReady,
            accentHex: routedAccentHex,
            isMaster: rankInfo.isMaster,
            elapsedTime,
            delta,
          });
        }

        if (deskGuideArrowsRigRef.current && !isPilotIsolated) {
          deskGuideArrowsRigRef.current.update({
            highlight: !selectedTargetIdRef.current && controlModeRef.current === 'lab',
            elapsedTime,
            delta,
          });
        }

        if (trophyRackRigRef.current) {
          trophyRackRigRef.current.update(certState, elapsedTime, delta);
        }

        if (railCertifiedHalosRef.current) {
          railCertifiedHalosRef.current.update(certState, elapsedTime, delta);
        }
      }

      // Animate generated Room Unit (Watering Bot / Minotaur / Trash-Man) at its active/parked pose
      if (roomUnitActionCooldownRef.current > 0) {
        roomUnitActionCooldownRef.current = Math.max(0, roomUnitActionCooldownRef.current - delta);
      }
      if (roomUnitActionTimerRef.current > 0) {
        roomUnitActionTimerRef.current = Math.max(0, roomUnitActionTimerRef.current - delta);
      }

      if (roomBotGroupRef.current && roomBotSpawnedRef.current) {
        const unitKind = roomUnitKindRef.current ?? 'watering-bot';
        if (unitKind === 'watering-bot') {
          const isPilotingWateringBot = controlModeRef.current === 'bot';
          let hullPitchTilt = 0;
          let hullRollTilt = 0;

          if (roomBotRotorRigRef.current) {
            const flightInput = isPilotingWateringBot
              ? wateringBotFlightInputRef.current
              : { forward: 0, strafe: 0, vertical: 0, yawRate: 0 };
            const banking = updateWateringBotRotors(
              roomBotRotorRigRef.current,
              {
                forward: flightInput.forward,
                strafe: flightInput.strafe,
                vertical: flightInput.vertical,
                yawRate: flightInput.yawRate,
                isSpraying: isPilotingWateringBot && hoseSprayingThisFrame,
                isDockedIdle: false,
              },
              delta
            );
            hullPitchTilt = banking.hullPitchTilt;
            hullRollTilt = banking.hullRollTilt;
          }

          roomBotGroupRef.current.position.set(
            roomBotPosRef.current.x,
            roomBotPosRef.current.y + Math.sin(elapsedTime * 2.0) * 0.055,
            roomBotPosRef.current.z
          );
          roomBotGroupRef.current.rotation.set(
            -roomBotPitchRef.current + hullPitchTilt,
            roomBotYawRef.current,
            hullRollTilt
          );
          if (hoseSprayingThisFrame && roomBotWaterJetRef.current) {
            roomBotGroupRef.current.updateMatrixWorld(true);
            const nozzleMarker = roomBotGroupRef.current.userData?.nozzleMarker as THREE.Object3D | undefined;
            if (nozzleMarker) {
              nozzleMarker.getWorldPosition(_sprayOrigin);
              const jetRig = roomBotWaterJetRef.current;
              jetRig.group.position.copy(_sprayOrigin);
              jetRig.group.lookAt(_sprayEnd);
              const exactDist = Math.max(0.8, _sprayOrigin.distanceTo(_sprayEnd));
              const localLen = Math.max(1.8, exactDist / 0.26);
              jetRig.coreBeam.scale.z = localLen;
              jetRig.outerSpray.scale.z = localLen;
              jetRig.mistSpray.scale.z = localLen;
              jetRig.splashRing.position.z = localLen;
              jetRig.splashSphere.position.z = localLen;
            }
          }
        } else if (unitKind === 'ball-bot') {
          // Ball Bot uses quadruped walk rig in the Racing Room bay and round rolling sphere on the Racecourse
          const isOnTrack = Boolean(racingRoomCtrlRef.current?.isOnTrack());
          const quadRig = ballQuadrupedRigRef.current;
          if (ballSpinPivotRef.current) {
            ballSpinPivotRef.current.visible = isOnTrack || !quadRig;
          }
          if (quadRig) {
            quadRig.root.visible = !isOnTrack;
            if (!isOnTrack) {
              const pilotingBall = controlModeRef.current === 'bot';
              quadRig.update(
                delta,
                elapsedTime,
                pilotingBall ? ballRoomVelRef.current.x : 0,
                pilotingBall ? ballRoomVelRef.current.z : 0,
                roomBotYawRef.current,
                pilotingBall ? ballIsGroundedRef.current : true
              );
            }
          }
          roomBotGroupRef.current.position.copy(roomBotPosRef.current);
          roomBotGroupRef.current.rotation.set(0, 0, 0);
        } else {
          // Keep Minotaur and Trash-Man strictly planted on floorY at all times (zero hover/bob/roll)
          const floorY =
            unitKind === 'minotaur'
              ? (trainingRoomCtrlRef.current?.floorY ?? 0.301)
              : (trashCollectionCtrlRef.current?.floorY ?? 0.134);
          roomBotPosRef.current.y = floorY;

          const actionDuration =
            unitKind === 'minotaur'
              ? Math.max(0.01, minotaurActionDurationRef.current)
              : unitKind === 'trash-man'
                ? Math.max(0.01, trashActionDurationRef.current)
                : 0.35;
          const actionProgress =
            roomUnitActionTimerRef.current > 0
              ? THREE.MathUtils.clamp(1 - roomUnitActionTimerRef.current / actionDuration, 0, 1)
              : 0;
          const actionAlpha = roomUnitActionTimerRef.current > 0 ? Math.sin(actionProgress * Math.PI) : 0;

          let lungeLean =
            unitKind === 'minotaur'
              ? actionAlpha * (roomUnitActionKindRef.current === 'secondary' ? 0.22 : 0.10)
              : unitKind === 'trash-man'
                ? roomUnitActionTimerRef.current > 0
                  ? roomUnitActionKindRef.current === 'secondary'
                    ? -actionAlpha * 0.11 // Spit cannon recoil lean back
                    : actionProgress < 0.45
                      ? Math.sin((actionProgress / 0.45) * Math.PI) * 0.11 // Eat forward inhale lunge
                      : -Math.sin(((actionProgress - 0.45) / 0.55) * Math.PI) * 0.04 // Chew settle
                  : 0
                : actionAlpha * 0.06;
          let torsoTwistY = 0;

          if (unitKind === 'minotaur') {
            const rightPivot = minotaurRightArmPivotRef.current;
            const leftPivot = minotaurLeftArmPivotRef.current;

            // Default fighting guard / walking arm swing
            const idleBreath = Math.sin(elapsedTime * 2.2) * 0.05;
            const walkSwing = minotaurIsMovingRef.current ? Math.sin(minotaurWalkCycleRef.current) * 0.42 : 0;
            let targetRightRotX = -0.22 + idleBreath + walkSwing;
            let targetLeftRotX = -0.22 + idleBreath - walkSwing;
            let targetRightRotY = 0.08;
            let targetLeftRotY = -0.08;
            let targetRightRotZ = -0.05;
            let targetLeftRotZ = 0.05;
            let targetRightThrustZ = 0;
            let targetLeftThrustZ = 0;

            if (roomUnitActionTimerRef.current > 0) {
              if (roomUnitActionKindRef.current === 'primary') {
                // 3-phase punch animation: wind-up -> explosive snap thrust -> recovery
                const isRightPunch = minotaurPunchHandRef.current === 'right';
                const handSign = isRightPunch ? 1 : -1;
                let activeRotX = -0.22;
                let activeRotY = handSign * 0.08;
                let activeRotZ = -handSign * 0.05;
                let activeThrustZ = 0;
                let offRotX = -0.28;

                if (actionProgress < 0.22) {
                  const u = Math.sin((actionProgress / 0.22) * (Math.PI * 0.5));
                  activeRotX = THREE.MathUtils.lerp(-0.22, 0.56, u);
                  activeRotY = -handSign * 0.14 * u;
                  activeThrustZ = -0.18 * u;
                  offRotX = THREE.MathUtils.lerp(-0.22, -0.45, u);
                  torsoTwistY = -handSign * 0.22 * u;
                  lungeLean = -0.04 * u;
                } else if (actionProgress < 0.58) {
                  const raw = (actionProgress - 0.22) / 0.36;
                  const snap = Math.sin(Math.min(1, raw * 1.45) * (Math.PI * 0.5));
                  activeRotX = THREE.MathUtils.lerp(0.56, -1.62, snap);
                  activeRotY = handSign * 0.28 * snap;
                  activeRotZ = -handSign * 0.16 * snap;
                  activeThrustZ = THREE.MathUtils.lerp(-0.18, 0.44, snap);
                  offRotX = THREE.MathUtils.lerp(-0.45, 0.35, snap);
                  torsoTwistY = THREE.MathUtils.lerp(-handSign * 0.22, handSign * 0.32, snap);
                  lungeLean = 0.12 * snap;
                } else {
                  const u = (actionProgress - 0.58) / 0.42;
                  const ease = u * u * (3 - 2 * u);
                  activeRotX = THREE.MathUtils.lerp(-1.62, -0.22, ease);
                  activeRotY = THREE.MathUtils.lerp(handSign * 0.28, handSign * 0.08, ease);
                  activeRotZ = THREE.MathUtils.lerp(-handSign * 0.16, -handSign * 0.05, ease);
                  activeThrustZ = THREE.MathUtils.lerp(0.44, 0, ease);
                  offRotX = THREE.MathUtils.lerp(0.35, -0.22, ease);
                  torsoTwistY = THREE.MathUtils.lerp(handSign * 0.32, 0, ease);
                  lungeLean = THREE.MathUtils.lerp(0.12, 0, ease);
                }

                if (isRightPunch) {
                  targetRightRotX = activeRotX;
                  targetRightRotY = activeRotY;
                  targetRightRotZ = activeRotZ;
                  targetRightThrustZ = activeThrustZ;
                  targetLeftRotX = offRotX;
                  targetLeftRotY = -0.14;
                } else {
                  targetLeftRotX = activeRotX;
                  targetLeftRotY = activeRotY;
                  targetLeftRotZ = activeRotZ;
                  targetLeftThrustZ = activeThrustZ;
                  targetRightRotX = offRotX;
                  targetRightRotY = 0.14;
                }
              } else {
                // High-momentum bull rush (avanzar con ímpetu): both arms drive forward & brace hard
                const surgeCurve = Math.sin(actionProgress * Math.PI);
                const pump = Math.sin(actionProgress * Math.PI * 3.0) * 0.22;
                targetRightRotX = -1.24 * surgeCurve - 0.22 * (1 - surgeCurve) + pump;
                targetLeftRotX = -1.24 * surgeCurve - 0.22 * (1 - surgeCurve) - pump;
                targetRightRotY = 0.22 * surgeCurve;
                targetLeftRotY = -0.22 * surgeCurve;
                targetRightRotZ = -0.24 * surgeCurve;
                targetLeftRotZ = 0.24 * surgeCurve;
                targetRightThrustZ = 0.34 * surgeCurve;
                targetLeftThrustZ = 0.34 * surgeCurve;
                lungeLean = 0.22 * surgeCurve;
              }
            }

            const armDamp = roomUnitActionTimerRef.current > 0 ? 28 : 12;
            if (rightPivot) {
              rightPivot.rotation.x = THREE.MathUtils.damp(rightPivot.rotation.x, targetRightRotX, armDamp, delta);
              rightPivot.rotation.y = THREE.MathUtils.damp(rightPivot.rotation.y, targetRightRotY, armDamp, delta);
              rightPivot.rotation.z = THREE.MathUtils.damp(rightPivot.rotation.z, targetRightRotZ, armDamp, delta);
              rightPivot.position.z = THREE.MathUtils.damp(
                rightPivot.position.z,
                minotaurRightArmRestPosRef.current.z + targetRightThrustZ,
                armDamp,
                delta
              );
            }
            if (leftPivot) {
              leftPivot.rotation.x = THREE.MathUtils.damp(leftPivot.rotation.x, targetLeftRotX, armDamp, delta);
              leftPivot.rotation.y = THREE.MathUtils.damp(leftPivot.rotation.y, targetLeftRotY, armDamp, delta);
              leftPivot.rotation.z = THREE.MathUtils.damp(leftPivot.rotation.z, targetLeftRotZ, armDamp, delta);
              leftPivot.position.z = THREE.MathUtils.damp(
                leftPivot.position.z,
                minotaurLeftArmRestPosRef.current.z + targetLeftThrustZ,
                armDamp,
                delta
              );
            }

            // Grounded heavy-biped walk / sprint / bull-rush / punch-stance footwork
            const isChargingRush =
              minotaurSurgeTimerRef.current > 0 && minotaurSurgeIsDashRef.current;
            const activeLegWalk =
              controlModeRef.current === 'bot' && (minotaurIsMovingRef.current || isChargingRush);
            const targetWalkBlend = isChargingRush
              ? 1.35
              : activeLegWalk
                ? minotaurIsSprintingRef.current
                  ? 1.22
                  : 1.0
                : 0;
            minotaurWalkBlendRef.current = THREE.MathUtils.damp(
              minotaurWalkBlendRef.current,
              targetWalkBlend,
              activeLegWalk ? 12.0 : 9.0,
              delta
            );

            const walkBlend = minotaurWalkBlendRef.current;
            const cycle = minotaurWalkCycleRef.current;
            // Contralateral gait: Right Leg swings forward (-rotX) when Left Arm swings forward (sin(cycle) > 0)
            const rPhase = cycle;
            const lPhase = cycle + Math.PI;
            const rSwing = Math.sin(rPhase);
            const lSwing = Math.sin(lPhase);
            const rLift = Math.max(0, Math.cos(rPhase));
            const lLift = Math.max(0, Math.cos(lPhase));
            const legSpan = minotaurLegSpanLocalRef.current;

            let targetRightLegRotX = -rSwing * 0.48 * walkBlend;
            let targetLeftLegRotX = -lSwing * 0.48 * walkBlend;
            let targetRightLegRotZ = -rLift * 0.065 * walkBlend;
            let targetLeftLegRotZ = lLift * 0.065 * walkBlend;
            let targetRightLegLiftY = rLift * legSpan * 0.095 * walkBlend;
            let targetLeftLegLiftY = lLift * legSpan * 0.095 * walkBlend;

            // Boxer's planted lunge footwork during stationary punches
            if (roomUnitActionTimerRef.current > 0 && roomUnitActionKindRef.current === 'primary') {
              const punchWeight = Math.sin(actionProgress * Math.PI) * (1 - Math.min(1, walkBlend * 0.65));
              const isRightPunch = minotaurPunchHandRef.current === 'right';
              // Lead leg steps forward (-rotX), rear leg braces back (+rotX)
              targetRightLegRotX += (isRightPunch ? 0.24 : -0.22) * punchWeight;
              targetLeftLegRotX += (isRightPunch ? -0.22 : 0.24) * punchWeight;
            }

            const legDamp = isChargingRush ? 26 : 18;
            const rightLegPivot = minotaurRightLegPivotRef.current;
            const leftLegPivot = minotaurLeftLegPivotRef.current;
            if (rightLegPivot) {
              rightLegPivot.rotation.x = THREE.MathUtils.damp(
                rightLegPivot.rotation.x,
                targetRightLegRotX,
                legDamp,
                delta
              );
              rightLegPivot.rotation.z = THREE.MathUtils.damp(
                rightLegPivot.rotation.z,
                targetRightLegRotZ,
                legDamp,
                delta
              );
              rightLegPivot.position.y = THREE.MathUtils.damp(
                rightLegPivot.position.y,
                minotaurRightLegRestPosRef.current.y + targetRightLegLiftY,
                legDamp,
                delta
              );
            }
            if (leftLegPivot) {
              leftLegPivot.rotation.x = THREE.MathUtils.damp(
                leftLegPivot.rotation.x,
                targetLeftLegRotX,
                legDamp,
                delta
              );
              leftLegPivot.rotation.z = THREE.MathUtils.damp(
                leftLegPivot.rotation.z,
                targetLeftLegRotZ,
                legDamp,
                delta
              );
              leftLegPivot.position.y = THREE.MathUtils.damp(
                leftLegPivot.position.y,
                minotaurLeftLegRestPosRef.current.y + targetLeftLegLiftY,
                legDamp,
                delta
              );
            }

            if (minotaurInnerRef.current) {
              const strideTwist = Math.sin(cycle) * 0.08 * walkBlend;
              const strideRoll = Math.sin(cycle) * 0.042 * walkBlend;
              const strideBobY = Math.abs(Math.sin(cycle)) * 0.11 * walkBlend;
              minotaurInnerRef.current.rotation.y = THREE.MathUtils.damp(
                minotaurInnerRef.current.rotation.y,
                torsoTwistY + strideTwist,
                20,
                delta
              );
              minotaurInnerRef.current.rotation.z = THREE.MathUtils.damp(
                minotaurInnerRef.current.rotation.z,
                strideRoll,
                14,
                delta
              );
              minotaurInnerRef.current.position.y = THREE.MathUtils.damp(
                minotaurInnerRef.current.position.y,
                minotaurInnerRestYRef.current + strideBobY,
                16,
                delta
              );
            }
          }

          roomBotGroupRef.current.position.set(
            roomBotPosRef.current.x,
            floorY,
            roomBotPosRef.current.z
          );
          roomBotGroupRef.current.rotation.set(
            lungeLean,
            roomBotYawRef.current,
            0
          );

          if (unitKind === 'trash-man') {
            const isSpitting = roomUnitActionTimerRef.current > 0 && roomUnitActionKindRef.current === 'secondary';
            const isEating = roomUnitActionTimerRef.current > 0 && roomUnitActionKindRef.current === 'primary';
            const hasCharges = (trashCollectionCtrlRef.current?.getScrapCharges() ?? 0) > 0;
            const sawSpinSpeed = isEating ? 28.0 : isSpitting ? 18.0 : hasCharges ? 8.5 : 5.5;
            for (const saw of roomUnitSawNodesRef.current) {
              saw.rotation.y += delta * sawSpinSpeed;
            }

            // Coordinated upper-lid ("face") + lower-jaw ("lower_mouth") hinge kinematics:
            // - "face" (rest ~ -23.9°): NEGATIVE delta swings UP (open wide), POSITIVE delta snaps DOWN (shut toward 0°).
            // - "lower_mouth" (rest ~ +35.7°): POSITIVE delta swings DOWN (open wide), NEGATIVE delta snaps UP (shut toward 0°).
            const idleWave = Math.sin(elapsedTime * (hasCharges ? 3.8 : 2.3)) * 0.5 + 0.5;
            let faceDelta = -idleWave * (hasCharges ? 0.09 : 0.045);
            let mouthDelta = idleWave * (hasCharges ? 0.11 : 0.055);
            let jawDamp = 14;

            if (isEating) {
              const p = actionProgress;
              jawDamp = 32;
              if (p < 0.30) {
                // Phase 1: Wide inhale gape as trash cube is sucked into mouth
                const k = Math.sin((p / 0.30) * (Math.PI * 0.5));
                faceDelta = -0.68 * k;
                mouthDelta = 0.68 * k;
              } else if (p < 0.54) {
                // Phase 2: Hard CHOMP snap shut (face down + lower_mouth up)
                const k = THREE.MathUtils.smoothstep((p - 0.30) / 0.24, 0, 1);
                faceDelta = THREE.MathUtils.lerp(-0.68, 0.38, k);
                mouthDelta = THREE.MathUtils.lerp(0.68, -0.56, k);
              } else if (p < 0.70) {
                // Phase 3a: Secondary chew open
                const k = Math.sin(((p - 0.54) / 0.16) * Math.PI);
                faceDelta = THREE.MathUtils.lerp(0.32, -0.26, k);
                mouthDelta = THREE.MathUtils.lerp(-0.46, 0.28, k);
              } else if (p < 0.86) {
                // Phase 3b: Final crunch shut
                const k = Math.sin(((p - 0.70) / 0.16) * Math.PI);
                faceDelta = 0.34 * k;
                mouthDelta = -0.50 * k;
              } else {
                // Phase 4: Ease back to rest pose
                const k = (p - 0.86) / 0.14;
                faceDelta = THREE.MathUtils.lerp(0.12, 0, k);
                mouthDelta = THREE.MathUtils.lerp(-0.16, 0, k);
              }
            } else if (isSpitting) {
              const p = actionProgress;
              jawDamp = 36;
              if (p < 0.14) {
                // Phase 1: Instant explosive gape as scrap cube blasts out
                const k = Math.sin((p / 0.14) * (Math.PI * 0.5));
                faceDelta = -0.82 * k;
                mouthDelta = 0.78 * k;
              } else if (p < 0.48) {
                // Phase 2: Wide follow-through hold with slight easing
                const k = (p - 0.14) / 0.34;
                faceDelta = THREE.MathUtils.lerp(-0.82, -0.52, k);
                mouthDelta = THREE.MathUtils.lerp(0.78, 0.48, k);
              } else if (p < 0.76) {
                // Phase 3: Crisp recoil snap shut after firing
                const k = THREE.MathUtils.smoothstep((p - 0.48) / 0.28, 0, 1);
                faceDelta = THREE.MathUtils.lerp(-0.52, 0.28, k);
                mouthDelta = THREE.MathUtils.lerp(0.48, -0.40, k);
              } else {
                // Phase 4: Smooth settle back to rest pose
                const k = (p - 0.76) / 0.24;
                faceDelta = THREE.MathUtils.lerp(0.28, 0, k);
                mouthDelta = THREE.MathUtils.lerp(-0.40, 0, k);
              }
            }

            if (roomUnitFaceNodeRef.current) {
              roomUnitFaceNodeRef.current.rotation.x = THREE.MathUtils.damp(
                roomUnitFaceNodeRef.current.rotation.x,
                roomUnitFaceRestRotXRef.current + faceDelta,
                jawDamp,
                delta
              );
            }
            if (roomUnitMouthNodeRef.current) {
              roomUnitMouthNodeRef.current.rotation.x = THREE.MathUtils.damp(
                roomUnitMouthNodeRef.current.rotation.x,
                roomUnitMouthRestRotXRef.current + mouthDelta,
                jawDamp,
                delta
              );
            }

            // Articulated bipedal walk cycle using L_joint / R_joint (hips), L_leg_joint / R_leg_joint (knees), and L_feet / R_feet
            const activeWalk = controlModeRef.current === 'bot' && trashIsMovingRef.current;
            const targetBlend = activeWalk ? (trashIsSprintingRef.current ? 1.24 : 1.0) : 0;
            trashWalkBlendRef.current = THREE.MathUtils.damp(
              trashWalkBlendRef.current,
              targetBlend,
              activeWalk ? 11.0 : 9.0,
              delta
            );

            const walkBlend = trashWalkBlendRef.current;
            const cycle = trashWalkCycleRef.current;
            const lPhase = cycle;
            const rPhase = cycle + Math.PI;

            // In main_body (+90° X), negative rotation.x swings a downward leg FORWARD (+Y in main_body = +Z rig forward)
            const lSwing = Math.sin(lPhase);
            const rSwing = Math.sin(rPhase);
            const lLift = Math.max(0, Math.cos(lPhase));
            const rLift = Math.max(0, Math.cos(rPhase));

            const lHipDelta = -lSwing * 0.44 * walkBlend;
            const rHipDelta = -rSwing * 0.44 * walkBlend;
            const lKneeDelta = lLift * 0.46 * walkBlend;
            const rKneeDelta = rLift * 0.46 * walkBlend;
            const lFootDelta = (-lHipDelta * 0.72 - lKneeDelta * 0.45);
            const rFootDelta = (-rHipDelta * 0.72 - rKneeDelta * 0.45);

            const restLegs = trashLegRestRotXRef.current;
            const legDamp = 22;

            if (trashLeftHipRef.current) {
              trashLeftHipRef.current.rotation.x = THREE.MathUtils.damp(
                trashLeftHipRef.current.rotation.x,
                restLegs.lHip + lHipDelta,
                legDamp,
                delta
              );
            }
            if (trashRightHipRef.current) {
              trashRightHipRef.current.rotation.x = THREE.MathUtils.damp(
                trashRightHipRef.current.rotation.x,
                restLegs.rHip + rHipDelta,
                legDamp,
                delta
              );
            }
            if (trashLeftKneeRef.current) {
              trashLeftKneeRef.current.rotation.x = THREE.MathUtils.damp(
                trashLeftKneeRef.current.rotation.x,
                restLegs.lKnee + lKneeDelta,
                legDamp,
                delta
              );
            }
            if (trashRightKneeRef.current) {
              trashRightKneeRef.current.rotation.x = THREE.MathUtils.damp(
                trashRightKneeRef.current.rotation.x,
                restLegs.rKnee + rKneeDelta,
                legDamp,
                delta
              );
            }
            if (trashLeftFootRef.current) {
              trashLeftFootRef.current.rotation.x = THREE.MathUtils.damp(
                trashLeftFootRef.current.rotation.x,
                restLegs.lFoot + lFootDelta,
                legDamp,
                delta
              );
            }
            if (trashRightFootRef.current) {
              trashRightFootRef.current.rotation.x = THREE.MathUtils.damp(
                trashRightFootRef.current.rotation.x,
                restLegs.rFoot + rFootDelta,
                legDamp,
                delta
              );
            }

            // Heavy mechanical stride weight transfer (strictly downward dip so Trash-Man never floats above floorY)
            if (trashInnerRef.current) {
              const clampedBlend = Math.min(1.15, walkBlend);
              const strideDip = Math.abs(Math.sin(cycle)) * 0.14 * clampedBlend;
              const bodySwayZ = Math.sin(cycle) * 0.048 * clampedBlend;
              const bodyTwistY = Math.sin(cycle) * 0.055 * clampedBlend;
              trashInnerRef.current.position.y = THREE.MathUtils.damp(
                trashInnerRef.current.position.y,
                trashInnerRestYRef.current - strideDip,
                18,
                delta
              );
              trashInnerRef.current.rotation.z = THREE.MathUtils.damp(
                trashInnerRef.current.rotation.z,
                bodySwayZ,
                14,
                delta
              );
              trashInnerRef.current.rotation.y = THREE.MathUtils.damp(
                trashInnerRef.current.rotation.y,
                bodyTwistY,
                14,
                delta
              );
            }
          }
        }
      }

      // Update Training Room 2 (punching bag, bricks, Guardian Spire boss AI, projectiles, crumble rubble & arena leash)
      if (activeRoomIdRef.current === 'training-room' && trainingRoomCtrlRef.current) {
        const tCtrl = trainingRoomCtrlRef.current;
        const pilotingMinotaur =
          controlModeRef.current === 'bot' && roomUnitKindRef.current === 'minotaur' && Boolean(roomBotGroupRef.current);
        tCtrl.update(delta, elapsedTime, {
          minotaurPos: pilotingMinotaur ? roomBotPosRef.current : undefined,
          isMinotaurActive: pilotingMinotaur,
          onEnemyAttack: (kind) => {
            if (kind === 'shockwave') sound.playEnergySurge();
            else sound.playBalloonThrow();
          },
          onMinotaurDamaged: (_dmg, newHp, maxHp, knockbackDir) => {
            sound.playDummyKnockdown();
            if (pilotingMinotaur) {
              roomBotPosRef.current.x += knockbackDir.x * 2.2;
              roomBotPosRef.current.z += knockbackDir.z * 2.2;
              tCtrl.clampPosition(roomBotPosRef.current);
            }
            onObjectSelectedRef.current?.(
              '¡Guardian Spire Contraataca!',
              `Minotaur recibió daño (${Math.round(newHp)}/${maxHp} HP). Sal de la arena para recuperar toda tu vida.`
            );
          },
          onMinotaurDefeated: () => {
            sound.playDoorServo(false);
            if (pilotingMinotaur) {
              roomBotPosRef.current.copy(tCtrl.spawnPos);
              roomBotYawRef.current = Math.PI;
              minotaurSurgeTimerRef.current = 0;
              minotaurSurgeIsDashRef.current = false;
            }
            onObjectSelectedRef.current?.(
              'Minotaur Derrotado',
              'Has regresado a la zona segura con vida completa y el Guardian Spire se reinició en la arena.'
            );
          },
          onArenaExitReset: (healedPlayer, healedEnemy) => {
            sound.playClick(980);
            if (healedPlayer && healedEnemy) {
              onObjectSelectedRef.current?.(
                'Saliste de la Arena',
                'Minotaur y Guardian Spire recuperaron su vida completa.'
              );
            } else if (healedPlayer) {
              onObjectSelectedRef.current?.(
                'Saliste de la Arena',
                'Minotaur recuperó su vida completa (100/100 HP).'
              );
            } else if (healedEnemy) {
              onObjectSelectedRef.current?.(
                'Saliste de la Arena',
                'El Guardian Spire regresó a su zona y recuperó su vida completa.'
              );
            }
          },
        });

        trainingHudSyncTimerRef.current += delta;
        if (pilotingMinotaur && trainingHudSyncTimerRef.current >= 0.16) {
          trainingHudSyncTimerRef.current = 0;
          const cState = tCtrl.getCombatState();
          const hudKey = `${Math.round(cState.minotaurHp)}|${Math.round(cState.enemyHp)}|${cState.enemyAlive ? 1 : 0}|${cState.enemyCrumbled ? 1 : 0}|${cState.playerInArena ? 1 : 0}|${cState.nearRedoButton ? 1 : 0}|${cState.nearBrickFix ? 1 : 0}|${Math.round(cState.minotaurHitFlash * 10)}|${Math.floor(cState.fightElapsedSeconds * 5)}|${cState.fightAttempts}|${cState.victoryRecorded ? 1 : 0}`;
          if (hudKey !== lastTrainingHudKeyRef.current) {
            lastTrainingHudKeyRef.current = hudKey;
            setMinotaurCombatUi({
              minotaurHp: cState.minotaurHp,
              minotaurMaxHp: cState.minotaurMaxHp,
              enemyHp: cState.enemyHp,
              enemyMaxHp: cState.enemyMaxHp,
              enemyAlive: cState.enemyAlive,
              enemyCrumbled: cState.enemyCrumbled,
              playerInArena: cState.playerInArena,
              nearRedoButton: cState.nearRedoButton,
              nearBrickFix: cState.nearBrickFix,
              minotaurHitFlash: cState.minotaurHitFlash,
              fightElapsedSeconds: cState.fightElapsedSeconds,
              fightAttempts: cState.fightAttempts,
              victoryRecorded: cState.victoryRecorded,
              victoryHpRemaining: cState.victoryHpRemaining,
              victoryTimeSeconds: cState.victoryTimeSeconds,
              victoryAttempts: cState.victoryAttempts,
            });
            if (cState.enemyCrumbled || cState.victoryRecorded) {
              notifyPilotState();
            }
          }
        }
      }

      // Update Trash Collection (pooled scrap models, suction, nearest-edible ring & scrap hole)
      if (activeRoomIdRef.current === 'trash-collection' && trashCollectionCtrlRef.current) {
        const isPilotingTrashMan =
          controlModeRef.current === 'bot' && roomUnitKindRef.current === 'trash-man';
        const sinYaw = Math.sin(roomBotYawRef.current);
        const cosYaw = Math.cos(roomBotYawRef.current);
        _tmpDummyVec.set(
          roomBotPosRef.current.x + sinYaw * 1.9,
          roomBotPosRef.current.y + 2.85,
          roomBotPosRef.current.z + cosYaw * 1.9
        );
        trashForwardTmpRef.current.set(sinYaw, 0, cosYaw);
        trashCollectionCtrlRef.current.update(delta, elapsedTime, {
          trashManMouthWorldPos: _tmpDummyVec,
          trashManWorldPos: roomBotPosRef.current,
          trashManForwardDir: trashForwardTmpRef.current,
          isPilotingTrashMan,
          onScrapHoleDelete: () => {
            sound.playEnergySurge();
            notifyPilotState();
            const ctrl = trashCollectionCtrlRef.current;
            const count = ctrl?.getRecycledCount() ?? 1;
            const total = ctrl?.getTotalTrashCount() ?? 0;
            const max = ctrl?.getMaxTrashCount() ?? 5;
            onObjectSelectedRef.current?.(
              'Chatarra Eliminada en Scrap Hole',
              `¡Cubo destruido al tocar el muro del scrap hole! Eliminados: ${count} · En sala: ${total}/${max}. Pulsa [E] o clic en trash chute para sacar más.`
            );
          },
          onWallBounce: () => {
            sound.playDummyKnockdown();
          },
          onChuteAutoSpawn: () => {
            sound.playDoorServo(true);
            notifyPilotState();
          },
        });
        if (roomSecondaryLightRef.current) {
          roomSecondaryLightRef.current.intensity = trashCollectionCtrlRef.current.getHoleLightIntensity();
        }
      }

      // Update Racing Room (Ball Bot teleporter glow, track culling, bumper & boost pulses)
      if (activeRoomIdRef.current === 'racing-room' && racingRoomCtrlRef.current) {
        racingRoomCtrlRef.current.updateVisuals(delta, elapsedTime, true);
        if (roomPrimaryLightRef.current) {
          roomPrimaryLightRef.current.intensity = racingRoomCtrlRef.current.isOnTrack() ? 0 : 2.6;
        }
      }

      // Animate rotating amber beacons on [BAJO CONSTRUCCION] billboard when visible
      if (underConstructionSignRef.current && underConstructionSignRef.current.group.visible) {
        underConstructionSignRef.current.update(delta, elapsedTime);
      }

      // Animate panoramic observation window loading screen when no room is selected / room is loading
      if (windowLoadingScreenRef.current && windowLoadingScreenRef.current.mesh.visible) {
        windowLoadingScreenRef.current.update(delta, elapsedTime);
      }

      // Update Active Water Balloons (ballistic arc + swept collision + splash burst)
      if (activeBalloonsRef.current.length > 0) {
        const visibleDummies = dummyHitMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));
        const visibleWalls = roomColliderMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));

        for (let i = activeBalloonsRef.current.length - 1; i >= 0; i--) {
          const b = activeBalloonsRef.current[i];
          b.age += delta;
          b.velocity.y -= 13.5 * delta;
          _balloonNextPos.copy(b.position).addScaledVector(b.velocity, delta);
          _balloonSegDir.copy(_balloonNextPos).sub(b.position);
          const segLen = _balloonSegDir.length();

          let burstPos: THREE.Vector3 | null = null;
          let directDummyRoot: THREE.Object3D | null = null;

          if (segLen > 0.0001) {
            _balloonSegDir.divideScalar(segLen);
            balloonRaycaster.near = 0;
            balloonRaycaster.set(b.position, _balloonSegDir);
            balloonRaycaster.far = segLen + 0.35;

            const dHits = visibleDummies.length > 0 ? balloonRaycaster.intersectObjects(visibleDummies, false) : [];
            const wHits = visibleWalls.length > 0 ? balloonRaycaster.intersectObjects(visibleWalls, false) : [];

            const dHit = dHits[0];
            const wHit = wHits[0];
            if (dHit && (!wHit || dHit.distance <= wHit.distance)) {
              burstPos = dHit.point.clone();
              let curr: THREE.Object3D | null = dHit.object;
              while (curr && !dummyStatesRef.current.has(curr)) {
                curr = curr.parent;
              }
              directDummyRoot = curr ?? dHit.object;
            } else if (wHit) {
              burstPos = wHit.point.clone();
            }
          }

          if (
            !burstPos &&
            (_balloonNextPos.y <= 0.1 ||
              _balloonNextPos.x < -35.2 ||
              _balloonNextPos.x > 25.0 ||
              _balloonNextPos.y > 9.45 ||
              _balloonNextPos.z < -56.8 ||
              _balloonNextPos.z > -12.4 ||
              b.age >= b.maxAge)
          ) {
            burstPos = _balloonNextPos.clone();
          }

          if (burstPos) {
            const splash = createWaterSplashBurst(burstPos);
            scene.add(splash.group);
            activeSplashesRef.current.push(splash);
            if (waterDropletSysRef.current) {
              spawnWaterBalloonBurstDroplets(waterDropletSysRef.current, burstPos, 46);
            }
            sound.playWaterSplash();

            if (directDummyRoot) {
              targetsHitRef.current += 1;
              applyDamageToDummy(directDummyRoot, 100);
              notifyPilotState();
            }

            // Splash damage radius (hits nearby dummies within 4.4m)
            dummyStatesRef.current.forEach((st, rootKey) => {
              if (rootKey === directDummyRoot) return;
              st.root.getWorldPosition(_dummyWorldPos);
              if (_dummyWorldPos.distanceTo(burstPos!) <= 4.4) {
                targetsHitRef.current += 1;
                applyDamageToDummy(rootKey, 55);
                notifyPilotState();
              }
            });

            disposeBalloonGroup(b);
            activeBalloonsRef.current.splice(i, 1);
          } else {
            b.position.copy(_balloonNextPos);
            b.group.position.copy(b.position);
            b.group.rotation.x += delta * 6.5;
            b.group.rotation.z += delta * 4.0;
            const squash = 1 + Math.sin(b.age * 24) * 0.08;
            b.group.scale.set(squash, 1 / squash, squash);
            if (waterDropletSysRef.current && Math.random() < delta * 26) {
              spawnWaterBalloonTrailDroplet(waterDropletSysRef.current, b.position, b.velocity);
            }
          }
        }
      }

      // Update Water Splash Bursts
      for (let i = activeSplashesRef.current.length - 1; i >= 0; i--) {
        const s = activeSplashesRef.current[i];
        s.age += delta;
        const p = Math.min(1, s.age / s.duration);
        const expand = 0.65 + p * 3.8;
        s.sphereMesh.scale.setScalar(expand * 0.65);
        s.ringMesh.scale.set(expand, expand, expand);
        s.crownMesh.scale.set(expand * 0.85, expand * (0.75 + p * 0.35), expand * 0.85);
        s.sphereMat.opacity = 0.82 * (1 - p);
        s.ringMat.opacity = 0.92 * (1 - p);
        s.crownMat.opacity = 0.86 * (1 - p);
        if (p >= 1) {
          disposeSplashBurst(s);
          activeSplashesRef.current.splice(i, 1);
        }
      }

      if (waterDropletSysRef.current) {
        updateWaterHoseDroplets(
          waterDropletSysRef.current,
          delta,
          hoseSprayingThisFrame,
          _sprayOrigin,
          _sprayEnd,
          _sprayAimDir
        );
      }

      // Animate Target Dummies: wobble on hit, fold DOWN (left/right) or UP (middle), and recover after 5 seconds
      let anyDummyAutoRecovered = false;
      dummyStatesRef.current.forEach((st) => {
        if (st.knocked) {
          if (st.foldProgress < 1) {
            st.foldProgress = Math.min(1, st.foldProgress + delta * 2.6);
          } else {
            st.downTimer += delta;
            if (st.downTimer >= 5.0) {
              st.knocked = false;
              st.downTimer = 0;
              st.hp = st.maxHp;
              anyDummyAutoRecovered = true;
            }
          }
        } else if (st.foldProgress > 0) {
          st.foldProgress = Math.max(0, st.foldProgress - delta * 2.4);
          if (st.foldProgress === 0) {
            st.wobble = 0.45;
          }
        }
        if (st.wobble > 0) {
          st.wobble = Math.max(0, st.wobble - delta * 2.8);
        }
        updateTargetDummyTransform(st, elapsedTime, _tmpDummyQuat, _tmpDummyVec, _worldXAxis);
      });
      if (anyDummyAutoRecovered) {
        sound.playClick(980);
      }

      // Control Pedestal 3D controller symbol & proximity indicator (paused while isolated in rooms)
      if (!isPilotIsolated) {
        if (pedestalBeaconRigRef.current) {
          const beacon = pedestalBeaconRigRef.current;
          const selectedId = selectedTargetIdRef.current;
          const mappedRoom = selectedId ? MODEL_TO_ROOM_MAP[selectedId] : undefined;
          const canPilot = Boolean(
            mappedRoom &&
            activeRoomIdRef.current === mappedRoom.roomId &&
            roomBotSpawnedRef.current
          );
          const unitAccent = isCertifiableUnitId(selectedId)
            ? CERTIFIABLE_UNIT_MAP[selectedId].accentHex
            : 0x34d399;
          const isMasterRank = getLabRankInfo(certificationStateRef.current).isMaster;
          beacon.group.position.y = pedestalWorldPosRef.current.y + 1.85 + Math.sin(elapsedTime * 2.4) * 0.07;
          beacon.updateState(canPilot, elapsedTime, delta, unitAccent, isMasterRank);
        }

        if (dataSlateBeaconRef.current) {
          const slateBeacon = dataSlateBeaconRef.current;
          const baseY = typeof slateBeacon.userData.baseY === 'number' ? slateBeacon.userData.baseY : slateBeacon.position.y;
          slateBeacon.position.y = baseY + Math.sin(elapsedTime * 2.8) * 0.16;
          slateBeacon.rotation.y += delta * 1.45;
        }
      }

      const pdx = playerPosRef.current.x - pedestalWorldPosRef.current.x;
      const pdz = playerPosRef.current.z - pedestalWorldPosRef.current.z;
      const isNearPedestalNow = controlModeRef.current === 'lab' && Math.hypot(pdx, pdz) < 5.0;
      if (isNearPedestalNow !== nearPedestalRef.current) {
        nearPedestalRef.current = isNearPedestalNow;
        notifyPilotState();
      }

      // Animated lab prop shaders & fan blades (paused when piloting inside isolated rooms)
      if (!isPilotIsolated) {
        const propFx = animatedPropEffectsRef.current;
        for (let i = 0; i < propFx.timeUniforms.length; i++) {
          propFx.timeUniforms[i].value = elapsedTime;
        }
        for (let i = 0; i < propFx.fanBlades.length; i++) {
          const fb = propFx.fanBlades[i];
          const rpmFactor = fb.sputter
            ? 0.72 + 0.28 * Math.sin(elapsedTime * 1.15 + fb.phase) + 0.12 * Math.sin(elapsedTime * 4.7)
            : 1.0;
          fb.obj.rotation.z += fb.speed * rpmFactor * delta;
        }
      }

      // Stage 1: Instant projection & adaptive FOV update on the next frame (zero VRAM reallocation during drag)
      if (cameraAspectDirty && targetCanvasWidth > 0 && targetCanvasHeight > 0) {
        cameraAspectDirty = false;
        const nextAspect = targetCanvasWidth / targetCanvasHeight;
        const nextFov = computeAdaptiveFov(nextAspect);
        if (
          Math.abs(camera.aspect - nextAspect) > 1e-4 ||
          Math.abs(camera.fov - nextFov) > 1e-3
        ) {
          camera.aspect = nextAspect;
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }
      }

      // Stage 2: Commit crisp WebGL backbuffer resize & DPR strictly BEFORE rendering (zero 1-frame black flashes)
      if (backbufferResizeDirty && performance.now() >= backbufferSettleAtMs) {
        backbufferResizeDirty = false;
        if (
          targetCanvasWidth > 0 &&
          targetCanvasHeight > 0 &&
          (targetCanvasWidth !== lastCanvasWidth || targetCanvasHeight !== lastCanvasHeight)
        ) {
          lastCanvasWidth = targetCanvasWidth;
          lastCanvasHeight = targetCanvasHeight;
          renderer.setSize(lastCanvasWidth, lastCanvasHeight, false);
        }
      }

      if (pendingDynamicDpr !== null && pendingDynamicDpr !== currentDynamicDpr) {
        currentDynamicDpr = pendingDynamicDpr;
        pendingDynamicDpr = null;
        renderer.setPixelRatio(currentDynamicDpr);
        renderer.setSize(lastCanvasWidth, lastCanvasHeight, false);
      }

      // Smart Shadow Budget: fit frustum tightly to active zone & update on-demand
      const desiredShadowMode: 'lab' | 'room' = isPilotIsolated ? 'room' : 'lab';
      if (shadowTargetModeRef.current !== desiredShadowMode && dirLightRef.current) {
        shadowTargetModeRef.current = desiredShadowMode;
        const dl = dirLightRef.current;
        if (desiredShadowMode === 'room') {
          dl.target.position.set(10, 0, -34);
          dl.position.set(22, 30, -14);
          dl.shadow.camera.left = -26;
          dl.shadow.camera.right = 26;
          dl.shadow.camera.top = 26;
          dl.shadow.camera.bottom = -32;
          dl.shadow.camera.far = 82;
        } else {
          dl.target.position.set(12, 0, 4);
          dl.position.set(24, 34, 28);
          dl.shadow.camera.left = -26;
          dl.shadow.camera.right = 42;
          dl.shadow.camera.top = 38;
          dl.shadow.camera.bottom = -22;
          dl.shadow.camera.far = 92;
        }
        dl.shadow.camera.updateProjectionMatrix();
        shadowDirtyRef.current = true;
      }

      const preRenderNow = performance.now();
      const hasDynamicShadowMotion =
        isPilotIsolated ||
        isDoorActivelyMoving ||
        Math.abs(railTargetProgressRef.current - railCurrentProgressRef.current) > 0.002 ||
        wateringBotActiveRef.current ||
        wateringBotReturningHomeRef.current;
      if (
        shadowDirtyRef.current ||
        hasDynamicShadowMotion ||
        preRenderNow - lastShadowUpdateMs >= 80
      ) {
        renderer.shadowMap.needsUpdate = true;
        shadowDirtyRef.current = false;
        lastShadowUpdateMs = preRenderNow;
      }

      renderer.render(scene, camera);

      const perfNow = performance.now();

      // Advance Automatic 7-Zone FPS Scanner sampling state machine
      if (fpsScanRef.current.active) {
        const scan = fpsScanRef.current;
        const zone = FPS_SCAN_ZONES[scan.zoneIndex];
        if (zone) {
          if (scan.phase === 'loading') {
            // Timeout guard (6s) in case an optional room cannot load
            if (perfNow - scan.phaseStartMs >= 6000) {
              scan.phase = 'warmup';
              scan.phaseStartMs = perfNow;
              scan.lastFrameMs = 0;
            }
          } else if (scan.phase === 'warmup') {
            if (perfNow - scan.phaseStartMs >= FPS_SCAN_WARMUP_MS) {
              scan.phase = 'sampling';
              scan.phaseStartMs = perfNow;
              scan.lastFrameMs = perfNow;
            }
          } else if (scan.phase === 'sampling') {
            if (scan.lastFrameMs > 0) {
              const dtMs = perfNow - scan.lastFrameMs;
              if (dtMs > 0 && dtMs < 1000) {
                scan.frameDeltasMs.push(dtMs);
                scan.trianglesSum += renderer.info.render.triangles;
                scan.drawCallsSum += renderer.info.render.calls;
              }
            }
            scan.lastFrameMs = perfNow;

            if (
              perfNow - scan.phaseStartMs >= FPS_SCAN_SAMPLE_MS &&
              scan.frameDeltasMs.length >= 6
            ) {
              const summary = summarizeFpsSamples(
                zone,
                scan.frameDeltasMs,
                scan.trianglesSum,
                scan.drawCallsSum
              );
              scan.results.push(summary);
              const nextIdx = scan.zoneIndex + 1;
              if (nextIdx < FPS_SCAN_ZONES.length) {
                enterFpsScanZoneRef.current(nextIdx);
              } else {
                const finalResults = [...scan.results];
                restoreAfterFpsScanRef.current();
                onFpsScanProgressRef.current?.({
                  active: false,
                  currentIndex: FPS_SCAN_ZONES.length,
                  totalZones: FPS_SCAN_ZONES.length,
                  currentZoneLabel: '',
                  loadingRoom: false,
                });
                onFpsScanCompleteRef.current?.(finalResults);
              }
            }
          }
        }
      }

      // Zero-re-render live FPS (~4 Hz) & cached total visible scene polygon count
      // (recomputed ONLY when scene visibility or loaded models change, never on camera rotation)
      perfFrameCount += 1;
      const perfElapsedMs = perfNow - perfLastSampleMs;
      if (perfElapsedMs >= 250) {
        const fps = Math.round((perfFrameCount * 1000) / perfElapsedMs);
        if (fpsValueRef.current) {
          fpsValueRef.current.textContent = `${fps}`;
          fpsValueRef.current.className =
            fps >= 50
              ? 'font-bold tabular-nums text-emerald-400'
              : fps >= 30
                ? 'font-bold tabular-nums text-amber-400'
                : 'font-bold tabular-nums text-red-400';
        }
        const rootChildCount = loadedModelGroupRef.current?.children.length ?? 0;
        if (rootChildCount !== lastPolyRootChildCountRef.current) {
          lastPolyRootChildCountRef.current = rootChildCount;
          polyCountDirtyRef.current = true;
        }
        if (polyValueRef.current && polyCountDirtyRef.current) {
          cachedTotalPolysRef.current = countTotalVisiblePolys(scene);
          polyCountDirtyRef.current = false;
          polyValueRef.current.textContent = cachedTotalPolysRef.current.toLocaleString('en-US');
        }

        // Smooth automatic Dynamic Resolution Scaling (DRS) targeting 60 FPS with hysteresis & cooldown
        // Queues DPR updates for the next frame before render() to avoid clearing the active drawing buffer
        if (!isSoftwareGl && maxDynamicDpr > minDynamicDpr && perfNow - lastDrsChangeMs >= 5000) {
          if (fps < 48) {
            drsLowFpsStreak += 1;
            drsHighFpsStreak = 0;
            if (drsLowFpsStreak >= 8 && currentDynamicDpr > minDynamicDpr) {
              pendingDynamicDpr = Math.max(
                minDynamicDpr,
                Math.round((currentDynamicDpr - 0.12) * 100) / 100
              );
              lastDrsChangeMs = perfNow;
              drsLowFpsStreak = 0;
            }
          } else if (fps >= 58) {
            drsHighFpsStreak += 1;
            drsLowFpsStreak = 0;
            if (drsHighFpsStreak >= 20 && currentDynamicDpr < maxDynamicDpr) {
              pendingDynamicDpr = Math.min(
                maxDynamicDpr,
                Math.round((currentDynamicDpr + 0.1) * 100) / 100
              );
              lastDrsChangeMs = perfNow;
              drsHighFpsStreak = 0;
            }
          } else {
            drsLowFpsStreak = 0;
            drsHighFpsStreak = 0;
          }
        }

        perfFrameCount = 0;
        perfLastSampleMs = perfNow;
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      activeBalloonsRef.current.forEach(disposeBalloonGroup);
      activeBalloonsRef.current = [];
      activeSplashesRef.current.forEach(disposeSplashBurst);
      activeSplashesRef.current = [];
      if (waterDropletSysRef.current) {
        disposeWaterHoseDroplets(waterDropletSysRef.current);
        waterDropletSysRef.current = null;
      }
      cautionScreenRef.current?.dispose();
      cautionScreenRef.current = null;
      underConstructionSignRef.current?.dispose();
      underConstructionSignRef.current = null;
      windowLoadingScreenRef.current?.dispose();
      windowLoadingScreenRef.current = null;
      doorTouchScreenControllerRef.current?.dispose();
      doorTouchScreenControllerRef.current = null;
      trainingRoomCtrlRef.current?.dispose();
      trainingRoomCtrlRef.current = null;
      trashCollectionCtrlRef.current?.dispose();
      trashCollectionCtrlRef.current = null;
      trashRoomLoadingRef.current = false;
      trashRoomReadyCallbacksRef.current.length = 0;
      racingRoomCtrlRef.current?.dispose();
      racingRoomCtrlRef.current = null;
      racingRoomLoadingRef.current = false;
      disposeAllCachedRoomBots();
      deskCalibrationRigRef.current?.dispose();
      deskCalibrationRigRef.current = null;
      floorConduitRigRef.current?.dispose();
      floorConduitRigRef.current = null;
      deskGuideArrowsRigRef.current?.dispose();
      deskGuideArrowsRigRef.current = null;
      trophyRackRigRef.current?.dispose();
      trophyRackRigRef.current = null;
      railCertifiedHalosRef.current?.dispose();
      railCertifiedHalosRef.current = null;
      pedestalBeaconRigRef.current?.dispose();
      pedestalBeaconRigRef.current = null;
      animatedPropEffectsRef.current.disposables.forEach((d) => d.dispose());
      animatedPropEffectsRef.current = {
        timeUniforms: [],
        fanBlades: [],
        disposables: [],
      };
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('orientationchange', handleImmediateSnapResize);
      document.removeEventListener('fullscreenchange', handleImmediateSnapResize);
      visualVp?.removeEventListener('resize', handleWindowResize);
      unsubscribeDpr();
      window.removeEventListener('mousemove', handleMouseMove);
      renderer.domElement.removeEventListener('mousedown', handleCanvasMouseDown);
      window.removeEventListener('mouseup', handleCanvasMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('pointerlockerror', handlePointerLockError);
      timer.dispose();
      renderer.dispose();
      scene.clear();
    };
  }, []);

  // Handle Model Loading when currentModel changes
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!scene || !camera || !controls) return;

    let isCancelled = false;
    let readyFinalized = false;
    let safetyTimer: number | null = null;
    let settleRafId: number | null = null;
    let lastReportedProgress = 0;

    const emitStartupState = (next: StartupLoadState) => {
      if (isCancelled) return;
      const clamped = Math.max(lastReportedProgress, Math.min(100, Math.round(next.progress)));
      lastReportedProgress = clamped;
      onStartupLoadStateChangeRef.current?.({
        ...next,
        progress: clamped,
      });
    };

    const finalizeWalkReady = () => {
      if (isCancelled || readyFinalized) return;
      readyFinalized = true;
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
        safetyTimer = null;
      }

      emitStartupState({
        ready: false,
        progress: 96,
        stage: 'Compilando gráficos',
        detail: 'Optimizando shaders para caminar sin cortes...',
      });

      // Compile shaders and settle 2 rendered frames before unlocking walking controls
      settleRafId = requestAnimationFrame(() => {
        if (isCancelled) return;
        try {
          if (rendererRef.current) {
            rendererRef.current.compile(scene, camera);
          }
        } catch {
          // Ignore compile edge cases on restricted WebGL drivers
        }
        settleRafId = requestAnimationFrame(() => {
          if (isCancelled) return;
          keysDownRef.current = {};
          loadingRef.current = false;
          setLoading(false);
          emitStartupState({
            ready: true,
            progress: 100,
            stage: 'Listo para caminar',
            detail: 'Laboratorio calibrado y listo para explorar',
          });
        });
      });
    };

    loadingRef.current = true;
    setLoading(true);
    setLoadError(null);
    setFallbackNotice(null);
    setSpawnerEntries([]);
    emitStartupState({
      ready: false,
      progress: 6,
      stage: 'Descargando laboratorio 3D',
      detail: 'Cargando escenario principal y materiales...',
    });

    // Clean previous model
    if (loadedModelGroupRef.current) {
      scene.remove(loadedModelGroupRef.current);
      loadedModelGroupRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material?.dispose();
          }
        }
      });
      loadedModelGroupRef.current = null;
    }
    raceTrackCulledLabChildrenRef.current.clear();
    animatedPropEffectsRef.current.disposables.forEach((d) => d.dispose());
    animatedPropEffectsRef.current = {
      timeUniforms: [],
      fanBlades: [],
      disposables: [],
    };
    railPortalPulsesRef.current = { entry: null, exit: null };
    originalMeshTransformsRef.current.clear();
    doorPanelsRef.current.clear();
    triggerBoxRef.current = null;
    triggerMeshRef.current = null;
    autoDoorStateRef.current = false;
    doorAnimStateRef.current = doorOpenRef.current ? 1 : 0;
    floorMeshesRef.current = [];
    levelCollisionRef.current = null;
    targetDummiesRef.current = [];
    playerModelNodesRef.current = [];
    spawnerEntriesRef.current = [];
    railObjectsRef.current = [];
    leftButtonRef.current = null;
    rightButtonRef.current = null;
    railTargetProgressRef.current = 0;
    railCurrentProgressRef.current = 0;
    holdingButtonRef.current = null;
    totalClicksRef.current = 0;
    wateringBotGroupRef.current = null;
    dockedWateringBotRotorRigRef.current = null;
    wateringBotActiveRef.current = false;
    wateringBotLoadingRef.current = false;
    wateringBotDockedRef.current = false;
    wateringBotReturningHomeRef.current = false;
    wateringBotApproachRef.current = 0;
    ballBotGroupRef.current = null;
    ballBotActiveRef.current = false;
    ballBotLoadingRef.current = false;
    ballBotDockedRef.current = false;
    ballBotApproachRef.current = 0;
    minotaurGroupRef.current = null;
    minotaurActiveRef.current = false;
    minotaurLoadingRef.current = false;
    minotaurDockedRef.current = false;
    minotaurApproachRef.current = 0;
    guardianSpireGroupRef.current = null;
    guardianSpireActiveRef.current = false;
    guardianSpireLoadingRef.current = false;
    guardianSpireDockedRef.current = false;
    guardianSpireApproachRef.current = 0;
    trashManGroupRef.current = null;
    trashManActiveRef.current = false;
    trashManLoadingRef.current = false;
    trashManDockedRef.current = false;
    trashManApproachRef.current = 0;
    whiteBoardGroupRef.current = null;
    whiteBoardActiveRef.current = false;
    whiteBoardLoadingRef.current = false;
    whiteBoardDockedRef.current = false;
    selectButtonRigRef.current = null;
    deskCalibrationRigRef.current?.dispose();
    deskCalibrationRigRef.current = null;
    floorConduitRigRef.current?.dispose();
    floorConduitRigRef.current = null;
    deskGuideArrowsRigRef.current?.dispose();
    deskGuideArrowsRigRef.current = null;
    trophyRackRigRef.current?.dispose();
    trophyRackRigRef.current = null;
    railCertifiedHalosRef.current?.dispose();
    railCertifiedHalosRef.current = null;
    pedestalBeaconRigRef.current?.dispose();
    pedestalBeaconRigRef.current = null;
    calibrationHoldActiveRef.current = false;
    calibrationAutoChargeRef.current = false;
    calibrationProgressRef.current = 0;
    lastAlignedUnitIdRef.current = null;
    dataSlateBeaconRef.current = null;
    dataSlateControllerRef.current?.dispose();
    dataSlateControllerRef.current = null;
    doorTouchScreenControllerRef.current?.dispose();
    doorTouchScreenControllerRef.current = null;
    cautionScreenRef.current?.dispose();
    cautionScreenRef.current = null;
    underConstructionSignRef.current?.dispose();
    underConstructionSignRef.current = null;
    windowLoadingScreenRef.current?.dispose();
    windowLoadingScreenRef.current = null;
    controlPedestalObjRef.current = null;
    controlModeRef.current = 'lab';
    nearPedestalRef.current = false;
    waterSprayActiveRef.current = false;
    activeBalloonsRef.current.forEach(disposeBalloonGroup);
    activeBalloonsRef.current = [];
    activeSplashesRef.current.forEach(disposeSplashBurst);
    activeSplashesRef.current = [];
    targetsHitRef.current = 0;
    dummyHitMeshesRef.current = [];
    roomColliderMeshesRef.current = [];
    dummyStatesRef.current.clear();
    disposeAllCachedRoomBots();
    roomBotGroupRef.current = null;
    roomBotWaterJetRef.current = null;
    roomBotRotorRigRef.current = null;
    roomBotSpawnedRef.current = false;
    roomUnitKindRef.current = null;
    roomUnitSawNodesRef.current = [];
    roomUnitFaceNodeRef.current = null;
    roomUnitMouthNodeRef.current = null;
    trashInnerRef.current = null;
    trashLeftHipRef.current = null;
    trashRightHipRef.current = null;
    trashLeftKneeRef.current = null;
    trashRightKneeRef.current = null;
    trashLeftFootRef.current = null;
    trashRightFootRef.current = null;
    trashWalkBlendRef.current = 0;
    trashIsMovingRef.current = false;
    trashIsSprintingRef.current = false;
    trainingRoomCtrlRef.current?.dispose();
    trainingRoomCtrlRef.current = null;
    trashCollectionCtrlRef.current?.dispose();
    trashCollectionCtrlRef.current = null;
    trashRoomLoadingRef.current = false;
    trashRoomReadyCallbacksRef.current.length = 0;
    waterRangeScoreboardCtrlRef.current?.dispose();
    waterRangeScoreboardCtrlRef.current = null;
    waterRangeKnockdownsRef.current = 0;
    racingRoomCtrlRef.current?.dispose();
    racingRoomCtrlRef.current = null;
    racingRoomLoadingRef.current = false;
    setRacingRoomLoadingUi(false);
    ballSpinPivotRef.current = null;
    ballQuadrupedRigRef.current?.dispose();
    ballQuadrupedRigRef.current = null;
    ballIsGroundedRef.current = true;
    ballRoomVelRef.current.set(0, 0, 0);
    roomRegistryRef.current.clear();
    selectedTargetIdRef.current = null;
    selectedTargetLabelRef.current = null;
    activeRoomIdRef.current = null;
    lastFrontModelIdRef.current = null;
    notifyWateringBotState();
    notifyBallBotState();
    notifyMinotaurState();
    notifyGuardianSpireState();
    notifyTrashManState();
    notifyWhiteBoardState();
    notifyDeskSelectionState();
    notifyPilotState();

    const loader = getSharedGltfLoader();
    const bgTimers: number[] = [];

    const onLoadSuccess = async (gltf: { scene: THREE.Group }, loadedUrl: string) => {
      if (isCancelled) return;
      const root = gltf.scene;
      loadedModelGroupRef.current = root;

      if (
        currentModel.fileName.includes('laboratoy3') &&
        !loadedUrl.includes('laboratoy3') &&
        !loadedUrl.includes('laboratory3')
      ) {
        setFallbackNotice(
          `No se encontró "${currentModel.fileName}" en /public/models/ ni en /public/. Cargando respaldo temporal.`
        );
      } else {
        setFallbackNotice(null);
      }

      let totalPolys = 0;
      let totalVertices = 0;
      let totalMeshes = 0;
      let foundPlayerSpawn: THREE.Object3D | null = null;
      let foundStartChain: THREE.Object3D | null = null;
      let foundEndChain: THREE.Object3D | null = null;
      const isMainLevel = currentModel.fileName.includes('lab') || currentModel.id === 'lab-main';
      if (isMainLevel) {
        // Remove the broken lava lamp, its detached base, and its connected cables
        // before traversing or building collisions (preserves the intact "lava lamp").
        const nodesToRemove: THREE.Object3D[] = [];
        root.traverse((obj: THREE.Object3D) => {
          const n = obj.name.trim().toLowerCase();
          const isBrokenLamp =
            n.includes('broken lava lamp') ||
            n.includes('broken_lava_lamp') ||
            n.includes('broken-lava-lamp');
          const isBrokenLampBase =
            n.includes('lava lamp base') ||
            n.includes('lava_lamp_base') ||
            n.includes('lava-lamp-base');
          const isBrokenLampCable =
            n === 'cable' ||
            n.startsWith('cable.') ||
            n.startsWith('cable_') ||
            n.startsWith('cable-');
          if (isBrokenLamp || isBrokenLampBase || isBrokenLampCable) {
            nodesToRemove.push(obj);
          }
        });
        nodesToRemove.forEach((node) => {
          node.parent?.remove(node);
          node.traverse((sub: THREE.Object3D) => {
            if (sub instanceof THREE.Mesh) {
              sub.geometry?.dispose();
              if (Array.isArray(sub.material)) {
                sub.material.forEach((m) => m.dispose());
              } else {
                sub.material?.dispose();
              }
            }
          });
        });
      }

      const grimeMatCache = new Map<string, THREE.Material>();
      const cableMat = createCyberpunkCableMaterial();
      const intactLavaLamp = createIntactLavaLampMaterial();
      const leftDeskButtonProp = createDeskDirectionButtonMaterial('left');
      const rightDeskButtonProp = createDeskDirectionButtonMaterial('right');
      const fanProps = createFanPropMaterials();
      const entryRailPortal = createRailPortalMaterial({ variant: 'entry', aspect: 1.6 });
      const exitRailPortal = createRailPortalMaterial({ variant: 'exit', aspect: 1.84 });
      railPortalPulsesRef.current = {
        entry: entryRailPortal.pulseUniform,
        exit: exitRailPortal.pulseUniform,
      };
      const cableTimeUniform = cableMat.userData.timeUniform as { value: number } | undefined;
      animatedPropEffectsRef.current = {
        timeUniforms: [
          ...(cableTimeUniform ? [cableTimeUniform] : []),
          intactLavaLamp.timeUniform,
          entryRailPortal.timeUniform,
          exitRailPortal.timeUniform,
        ],
        fanBlades: [],
        disposables: [
          cableMat,
          intactLavaLamp.material,
          leftDeskButtonProp.material,
          rightDeskButtonProp.material,
          fanProps.housingMat,
          fanProps.ductBackMat,
          fanProps.bladeMat,
          entryRailPortal.material,
          exitRailPortal.material,
          ...intactLavaLamp.textures,
          ...leftDeskButtonProp.textures,
          ...rightDeskButtonProp.textures,
          ...fanProps.textures,
        ],
      };
      const modNodes: {
        wall?: THREE.Object3D;
        desk?: THREE.Object3D;
        rails?: THREE.Object3D;
        doorFrame?: THREE.Object3D;
      } = {};

      root.traverse((child: THREE.Object3D) => {
        if (child.userData?.isInvisibleHitbox) return;
        const lowerName = child.name.toLowerCase();

        // Identify key nodes for modifiers
        if (lowerName === 'wall') modNodes.wall = child;
        if (lowerName === 'desk') modNodes.desk = child;
        if (lowerName === 'rails') modNodes.rails = child;
        if (lowerName === 'door-frame' || lowerName === 'door_frame') modNodes.doorFrame = child;

        // Register rail objects: lab-tube (1, 3 y 4) and pulli (1, 2 y 3)
        const isTube1 = /lab[-_]?tube[._]?1/i.test(child.name) || /lab[-_]?tube[._]?001/i.test(child.name);
        const isTube3 = /lab[-_]?tube[._]?3/i.test(child.name) || /lab[-_]?tube[._]?003/i.test(child.name);
        const isTube4 = /lab[-_]?tube[._]?4/i.test(child.name) || /lab[-_]?tube[._]?004/i.test(child.name);
        const isPulli1 = /pulli[-_.]?1/i.test(child.name);
        const isPulli2 = /pulli[-_.]?2/i.test(child.name);
        const isPulli3 = /pulli[-_.]?3/i.test(child.name);

        if (isPulli3) {
          railObjectsRef.current.push({
            name: child.name,
            mesh: child,
            initialU: 0.045,
            baseElevation: child.position.y || 7.697,
            baseRotY: child.rotation.y,
          });
        } else if (isTube1) {
          railObjectsRef.current.push({
            name: child.name,
            mesh: child,
            initialU: 0.081,
            baseElevation: child.position.y || 3.886,
            baseRotY: child.rotation.y,
          });
        } else if (isPulli2) {
          railObjectsRef.current.push({
            name: child.name,
            mesh: child,
            initialU: 0.235,
            baseElevation: child.position.y || 7.697,
            baseRotY: child.rotation.y,
          });
        } else if (isPulli1) {
          railObjectsRef.current.push({
            name: child.name,
            mesh: child,
            initialU: 0.503,
            baseElevation: child.position.y || 7.697,
            baseRotY: child.rotation.y,
          });
        } else if (isTube3) {
          railObjectsRef.current.push({
            name: child.name,
            mesh: child,
            initialU: 0.722,
            baseElevation: child.position.y || 3.886,
            baseRotY: child.rotation.y,
          });
        } else if (isTube4) {
          // Remove lab-tube.4 from the laboratory rail (guardian_spire now deploys to training room2 at enemy spawn)
          child.visible = false;
          child.traverse((o) => {
            o.visible = false;
          });
        } else if (lowerName === 'left-button' || lowerName === 'left_button') {
          let btnMat: THREE.MeshStandardMaterial | undefined;
          if (child instanceof THREE.Mesh) {
            btnMat = leftDeskButtonProp.material;
            child.material = btnMat;
            child.userData.preservePropMaterial = true;
          }
          child.scale.set(child.scale.x * 1.45, child.scale.y * 1.65, child.scale.z * 1.45);
          const leftHitbox = new THREE.Mesh(
            new THREE.BoxGeometry(1.55, 2.8, 1.55),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          leftHitbox.position.set(0, 0.8, 0);
          leftHitbox.name = 'left-button-hitbox';
          leftHitbox.userData.isLeftButton = true;
          leftHitbox.userData.isInvisibleHitbox = true;
          child.add(leftHitbox);

          leftButtonRef.current = {
            mesh: child,
            restingPos: child.position.clone(),
            mat: btnMat,
          };
        } else if (lowerName === 'right-button' || lowerName === 'right_button') {
          let btnMat: THREE.MeshStandardMaterial | undefined;
          if (child instanceof THREE.Mesh) {
            btnMat = rightDeskButtonProp.material;
            child.material = btnMat;
            child.userData.preservePropMaterial = true;
          }
          child.scale.set(child.scale.x * 1.45, child.scale.y * 1.65, child.scale.z * 1.45);
          const rightHitbox = new THREE.Mesh(
            new THREE.BoxGeometry(1.55, 2.8, 1.55),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          rightHitbox.position.set(0, 0.8, 0);
          rightHitbox.name = 'right-button-hitbox';
          rightHitbox.userData.isRightButton = true;
          rightHitbox.userData.isInvisibleHitbox = true;
          child.add(rightHitbox);

          rightButtonRef.current = {
            mesh: child,
            restingPos: child.position.clone(),
            mat: btnMat,
          };
        } else if (lowerName === 'start chain' || lowerName === 'start_chain') {
          foundStartChain = child;
          if (child instanceof THREE.Mesh && child.material) {
            const m = Array.isArray(child.material) ? child.material[0] : child.material;
            if (m && 'emissive' in m) {
              m.emissive = new THREE.Color(0x06b6d4);
              m.emissiveIntensity = 0.6;
            }
          }
        } else if (lowerName === 'end chain' || lowerName === 'end_chain') {
          foundEndChain = child;
          if (child instanceof THREE.Mesh && child.material) {
            const m = Array.isArray(child.material) ? child.material[0] : child.material;
            if (m && 'emissive' in m) {
              m.emissive = new THREE.Color(0x38bdf8);
              m.emissiveIntensity = 0.6;
            }
          }
        }

        // Identify trigger_box volume for automatic door opening (keep hitbox invisible)
        if (lowerName === 'trigger_box' || lowerName === 'trigger-box' || lowerName.includes('trigger')) {
          triggerMeshRef.current = child;
          child.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(child);
          triggerBoxRef.current = box;

          child.visible = false;
          child.castShadow = false;
          child.receiveShadow = false;
        }

        // Hide legacy entry-spawn / entry-spawner markers and spawner placeholder cubes
        if (
          lowerName === 'entry-spawn' ||
          lowerName === 'entry-spawner' ||
          lowerName === 'entry_spawn' ||
          lowerName === 'entry_spawner' ||
          lowerName === 'slate spawner' ||
          lowerName === 'slate-spawner' ||
          lowerName === 'slate_spawner' ||
          lowerName === 'white board spawner' ||
          lowerName === 'white-board-spawner' ||
          lowerName === 'white_board_spawner' ||
          lowerName === 'white board spawn' ||
          lowerName === 'white-board-spawn' ||
          lowerName === 'white_board_spawn' ||
          lowerName === 'room spawner' ||
          lowerName === 'room-spawner' ||
          lowerName === 'room_spawner' ||
          lowerName === 'room spawn' ||
          lowerName === 'room-spawn' ||
          lowerName === 'room_spawn' ||
          /^room[\s_-]*spawn(?:[._-]?\d+)?$/i.test(lowerName) ||
          lowerName === 'pulli-spawner' ||
          lowerName === 'pulli_spawner' ||
          lowerName === 'tube-spawner' ||
          lowerName === 'tube_spawner'
        ) {
          child.visible = false;
          child.castShadow = false;
          child.receiveShadow = false;
        }

        // Detect White Board embedded directly in laboratoy3.glb so we texture it once and never spawn a duplicate
        if (
          lowerName === 'white board' ||
          lowerName === 'white_board' ||
          lowerName === 'white-board'
        ) {
          applyWhiteBoardTexturesAndUVs(child);
          whiteBoardGroupRef.current = child;
          whiteBoardActiveRef.current = true;
          whiteBoardLoadingRef.current = false;
          whiteBoardDockedRef.current = true;
          notifyWhiteBoardState();
        }

        // Identify player-spawn / player spawner node!
        if (
          lowerName === 'player-spawn' ||
          lowerName === 'player_spawn' ||
          lowerName === 'player_spawner' ||
          lowerName === 'player-spawner' ||
          lowerName.includes('player-spawn') ||
          lowerName.includes('player_spawn') ||
          lowerName.includes('player_spawner')
        ) {
          foundPlayerSpawn = child;
        }

        // Identify player model - hide in first-person walk mode so camera isn't obstructed, show in orbit mode
        if (lowerName.includes('player model') || lowerName.includes('player_model') || lowerName.includes('player-model')) {
          playerModelNodesRef.current.push(child);
          child.visible = viewModeRef.current === 'orbit';
        }

        // Collect target dummies & store hinged knockdown state
        if (lowerName.includes('target') || lowerName.includes('dummy')) {
          targetDummiesRef.current.push(child);
          dummyStatesRef.current.set(child, buildTargetDummyState(child));
          child.traverse((dObj) => {
            if (dObj instanceof THREE.Mesh) {
              dummyHitMeshesRef.current.push(dObj);
            }
          });
        }

        // Identify control pedestal node
        if (
          lowerName === 'control pedestal' ||
          lowerName === 'control_pedestal' ||
          lowerName === 'control-pedestal'
        ) {
          controlPedestalObjRef.current = child;
          child.traverse((pObj) => {
            pObj.userData.isControlPedestal = true;
          });
        }

        // Register wall exhaust fan blades so they spin smoothly inside their housings
        if (
          lowerName.includes('fan blade') ||
          lowerName.includes('fan_blade') ||
          lowerName.includes('fan-blade')
        ) {
          // Slightly trim blade radius so spinning tips clear the inner circular shroud wall (r = 0.893m)
          if (!child.userData.bladeClearanceApplied) {
            child.scale.x *= 0.9;
            child.scale.y *= 0.9;
            child.userData.bladeClearanceApplied = true;
          }
          const isSecondaryFan = lowerName.includes('001') || lowerName.includes('2');
          animatedPropEffectsRef.current.fanBlades.push({
            obj: child,
            speed: isSecondaryFan ? -4.2 : -5.6,
            phase: isSecondaryFan ? 1.9 : 0.0,
            sputter: isSecondaryFan,
          });
        }

        if (child instanceof THREE.Mesh) {
          totalMeshes++;
          const geom = child.geometry;
          if (geom) {
            if (geom.index) {
              totalPolys += geom.index.count / 3;
            } else if (geom.attributes.position) {
              totalPolys += geom.attributes.position.count / 3;
            }
            if (geom.attributes.position) {
              totalVertices += geom.attributes.position.count;
            }
          }
          const walkableFloor = isWalkableFloorMesh(child);
          // Collect walkable floor meshes (including Cube.002 right-wing floor; exclude ceilings & elevated planes)
          if (walkableFloor) {
            floorMeshesRef.current.push(child);
          }

          // Material improvements (allow crystal-clear visibility through tube glass & green cryo-fluid)
          const parentLower = (child.parent?.name || '').toLowerCase();
          const isInsideLabTube = /lab[-_]?tube/.test(parentLower);
          const isTransparentGlassMesh =
            lowerName.includes('tube') ||
            lowerName.includes('window') ||
            lowerName.includes('glass');

          // Selective shadow casting: flat floors, ceilings, enclosing outer shells, cables, fans &
          // small decals skip shadow rasterization (cutting >75% of shadow tris) while hero structures still cast shadows
          const compactShadowName = lowerName.replace(/[.\s_-]+/g, '');
          const skipShadowCast =
            walkableFloor ||
            isInsideLabTube ||
            isTransparentGlassMesh ||
            compactShadowName.includes('floor') ||
            compactShadowName.includes('roof') ||
            compactShadowName.includes('ceiling') ||
            compactShadowName.startsWith('wall') ||
            compactShadowName.startsWith('plane') ||
            compactShadowName === 'cube002' ||
            compactShadowName === 'cube003' ||
            compactShadowName === 'cube008' ||
            compactShadowName === 'cube009' ||
            compactShadowName === 'cube011' ||
            lowerName.includes('cable') ||
            lowerName.includes('wire') ||
            lowerName.includes('fan') ||
            lowerName.includes('light') ||
            lowerName.includes('neon') ||
            lowerName.includes('button') ||
            lowerName.includes('slate') ||
            lowerName.includes('lava');

          child.castShadow = !skipShadowCast;
          child.receiveShadow = !isTransparentGlassMesh;
          if (child.material) {
            const isIntactLavaLampNode =
              lowerName.includes('lava lamp') ||
              lowerName.includes('lava_lamp') ||
              lowerName.includes('lava-lamp') ||
              parentLower.includes('lava lamp') ||
              parentLower.includes('lava_lamp') ||
              parentLower.includes('lava-lamp');
            const isFanBladeNode =
              lowerName.includes('fan blade') ||
              lowerName.includes('fan_blade') ||
              lowerName.includes('fan-blade') ||
              parentLower.includes('fan blade') ||
              parentLower.includes('fan_blade') ||
              parentLower.includes('fan-blade');
            const isFanHousingNode =
              !isFanBladeNode &&
              (lowerName === 'fan' ||
                lowerName.startsWith('fan.') ||
                lowerName.startsWith('fan_') ||
                lowerName.startsWith('fan-') ||
                parentLower === 'fan' ||
                parentLower.startsWith('fan.') ||
                parentLower.startsWith('fan_') ||
                parentLower.startsWith('fan-'));
            const isDeskButtonNode =
              lowerName === 'left-button' ||
              lowerName === 'left_button' ||
              lowerName === 'right-button' ||
              lowerName === 'right_button' ||
              Boolean(child.userData.preservePropMaterial);

            const isEntryRailPortalNode = isMainLevel && compactShadowName === 'plane';
            const isExitRailPortalNode = isMainLevel && compactShadowName === 'plane001';

            if (isEntryRailPortalNode || isExitRailPortalNode) {
              child.castShadow = false;
              child.receiveShadow = false;
              child.userData.preservePropMaterial = true;
            }

            if (
              isIntactLavaLampNode ||
              isFanBladeNode ||
              isFanHousingNode ||
              isDeskButtonNode
            ) {
              child.userData.preservePropMaterial = true;
            }

            // Lava lamp relies on its own animated emissive shader (saves a full scene-wide PointLight)

            const tuneLabGlassOrMaterial = (mat: THREE.Material): THREE.Material => {
              const mName = (mat.name || '').toLowerCase();
              if (isEntryRailPortalNode) {
                return entryRailPortal.material;
              }
              if (isExitRailPortalNode) {
                return exitRailPortal.material;
              }
              if (isDeskButtonNode) {
                return mat;
              }
              if (isIntactLavaLampNode) {
                return intactLavaLamp.material;
              }
              if (isFanBladeNode) {
                return fanProps.bladeMat;
              }
              if (isFanHousingNode) {
                const isDarkDuctBackplate =
                  mName === 'base.002' ||
                  mName === 'base.006' ||
                  (mat instanceof THREE.MeshStandardMaterial &&
                    mat.color.r < 0.005 &&
                    mat.color.g < 0.005 &&
                    mat.color.b < 0.005);
                if (isDarkDuctBackplate && !Array.isArray(child.material) && !child.userData.ductBackplateOffsetApplied) {
                  // Offset coplanar recessed duct plate slightly forward (+6mm in world Z) to prevent Z-fighting
                  child.position.y += 0.05;
                  child.userData.ductBackplateOffsetApplied = true;
                }
                return isDarkDuctBackplate ? fanProps.ductBackMat : fanProps.housingMat;
              }
              if (mName.includes('cybertech') && !('map' in mat && mat.map)) {
                return cableMat;
              }
              if ('envMapIntensity' in mat) {
                mat.envMapIntensity = 1.3;
              }

              const hasTransmission =
                'transmission' in mat && ((mat as THREE.MeshPhysicalMaterial).transmission || 0) > 0;
              if (isInsideLabTube && hasTransmission) {
                const phys = mat as THREE.MeshPhysicalMaterial;
                phys.transmission = 0;
                phys.transparent = true;
                phys.depthWrite = false;
                const isCryoGreenFluid =
                  phys.color && phys.color.g > phys.color.r * 1.35 && phys.color.g > phys.color.b * 1.5;
                if (isCryoGreenFluid) {
                  phys.opacity = 0.14;
                  phys.roughness = 0.18;
                  phys.emissive = new THREE.Color(0x4ade80);
                  phys.emissiveIntensity = 0.25;
                  child.renderOrder = 2;
                } else {
                  phys.opacity = 0.24;
                  phys.roughness = 0.08;
                  phys.metalness = 0.1;
                  phys.envMapIntensity = 1.8;
                  child.renderOrder = 3;
                }
              } else if (isTransparentGlassMesh) {
                if ('transmission' in mat && ((mat as THREE.MeshPhysicalMaterial).transmission || 0) > 0) {
                  (mat as THREE.MeshPhysicalMaterial).transmission = 0;
                }
                mat.transparent = true;
                mat.depthWrite = false;
                if ('opacity' in mat && mat.opacity >= 0.99) {
                  mat.opacity = 0.28;
                }
                if ('roughness' in mat) mat.roughness = 0.08;
              }

              // Apply world-space triplanar cyberpunk grime & wear to main laboratory surfaces
              if (isMainLevel && mat instanceof THREE.MeshStandardMaterial) {
                const compactNode = lowerName.replace(/[.\s_-]+/g, '');
                const compactParent = parentLower.replace(/[.\s_-]+/g, '');
                const isNeonOrAccent =
                  mName.includes('neon') ||
                  mName === 'white' ||
                  mName === 'material.013' ||
                  mName === 'material.016' ||
                  mName === 'material.017' ||
                  mName === 'material.020' ||
                  mName === 'material.005' ||
                  mName === 'material.018' ||
                  mName === 'material.019' ||
                  lowerName.includes('button') ||
                  lowerName.includes('fan') ||
                  parentLower.includes('fan') ||
                  lowerName.includes('lava') ||
                  parentLower.includes('lava') ||
                  lowerName.includes('slate') ||
                  lowerName.includes('white board') ||
                  parentLower.includes('white board') ||
                  lowerName.includes('light');

                if (!isNeonOrAccent && !isInsideLabTube) {
                  let grimeRole: GrimeSurfaceRole | null = null;
                  if (
                    isWalkableFloorMesh(child) ||
                    compactNode === 'floor' ||
                    compactNode === 'floor001' ||
                    compactNode === 'cube002'
                  ) {
                    grimeRole = 'floor';
                  } else if (
                    (lowerName.includes('window') || parentLower.includes('window')) &&
                    mName.includes('glass')
                  ) {
                    grimeRole = 'glass';
                  } else if (
                    compactNode.startsWith('wall') ||
                    compactParent.startsWith('wall') ||
                    compactNode === 'cube003' ||
                    compactNode === 'cube008' ||
                    compactNode === 'cube009' ||
                    compactNode === 'cube011' ||
                    compactNode.includes('doorframe') ||
                    compactParent.includes('doorframe') ||
                    ((lowerName.includes('window') || parentLower.includes('window')) && !mName.includes('glass'))
                  ) {
                    grimeRole = 'wall';
                  } else if (
                    !mName.includes('glass') &&
                    (compactNode.includes('desk') ||
                      compactParent.includes('desk') ||
                      compactNode.includes('pedestal') ||
                      compactParent.includes('pedestal') ||
                      compactNode.includes('door') ||
                      compactParent.includes('door') ||
                      compactNode.includes('rail') ||
                      compactNode.includes('pulli') ||
                      compactNode === 'cube004' ||
                      compactNode === 'cube012' ||
                      compactParent === 'cube004' ||
                      compactParent === 'cube012')
                  ) {
                    grimeRole = 'machinery';
                  }

                  if (grimeRole) {
                    const cacheKey = `${mat.uuid}:${grimeRole}`;
                    let grimyMat = grimeMatCache.get(cacheKey);
                    if (!grimyMat) {
                      grimyMat = applyCyberpunkGrimeToMaterial(mat, grimeRole);
                      grimeMatCache.set(cacheKey, grimyMat);
                      animatedPropEffectsRef.current.disposables.push(grimyMat);
                    }
                    return grimyMat;
                  }
                }
              }

              return mat;
            };

            if (Array.isArray(child.material)) {
              child.material = child.material.map(tuneLabGlassOrMaterial);
            } else {
              child.material = tuneLabGlassOrMaterial(child.material);
            }
          }

          originalMeshTransformsRef.current.set(child, {
            pos: child.position.clone(),
            origMat: child.material,
          });
        }

        // Detect airlock sliding blast door panels (all slide downwards or open in 5-panel iris mode)
        if (lowerName.includes('door') && !lowerName.includes('frame') && !lowerName.includes('wall')) {
          doorPanelsRef.current.set(child.name, {
            mesh: child,
            closedPos: child.position.clone(),
            // Lower downwards beneath the floor level when opened
            openOffset: new THREE.Vector3(0, -9.0, 0),
          });
        }
      });

      // Keep level coordinates 1:1 for the main lab level and mount cyberpunk grime decals/motes
      let mainLabGrimeDecorGroup: THREE.Group | null = null;
      if (isMainLevel) {
        const grimeDecor = createMainLabGrimeDecor();
        root.add(grimeDecor.group);
        mainLabGrimeDecorGroup = grimeDecor.group;
        animatedPropEffectsRef.current.timeUniforms.push(grimeDecor.timeUniform);
        animatedPropEffectsRef.current.disposables.push(...grimeDecor.disposables);
      }

      // ========================================================
      // Reconstitute Blender Modifiers that were omitted on export:
      // 1. Mirror Modifier for the right door wall
      // 2. Mirror Modifier for the other half of the desk
      // 3. Array & Curve Modifier for the ceiling rails track
      // ========================================================
      if (isMainLevel) {
        const wallNode = modNodes.wall;
        const deskNode = modNodes.desk;
        const railsNode = modNodes.rails;
        const doorFrameNode = modNodes.doorFrame;

        // 1. Right door wall (only generate if wall.001 / wall001 was not already modeled in Blender)
        const hasExportedWall001 =
          !!root.getObjectByName('wall.001') ||
          !!root.getObjectByName('wall_001') ||
          !!root.getObjectByName('wall001');
        if (!hasExportedWall001 && wallNode && doorFrameNode && wallNode.parent) {
          const existingRightWall = wallNode.parent.getObjectByName('wall-right-door');
          if (!existingRightWall) {
            const rightWall = wallNode.clone(true);
            rightWall.name = 'wall-right-door';
            const doorCenterX = doorFrameNode.position.x;
            const offsetFromDoor = doorCenterX - wallNode.position.x;
            rightWall.position.set(
              doorCenterX + offsetFromDoor,
              wallNode.position.y,
              wallNode.position.z
            );
            rightWall.scale.set(-wallNode.scale.x, wallNode.scale.y, wallNode.scale.z);
            rightWall.traverse((obj: THREE.Object3D) => {
              if (obj instanceof THREE.Mesh && obj.material) {
                if (Array.isArray(obj.material)) {
                  obj.material = obj.material.map((m: THREE.Material) => {
                    const cm = m.clone();
                    cm.side = THREE.DoubleSide;
                    return cm;
                  });
                } else {
                  const cm = obj.material.clone();
                  cm.side = THREE.DoubleSide;
                  obj.material = cm;
                }
                obj.castShadow = true;
                obj.receiveShadow = true;
              }
            });
            wallNode.traverse((obj: THREE.Object3D) => {
              if (obj instanceof THREE.Mesh && obj.material) {
                if (Array.isArray(obj.material)) {
                  obj.material.forEach((m: THREE.Material) => { m.side = THREE.DoubleSide; });
                } else {
                  obj.material.side = THREE.DoubleSide;
                }
              }
            });
            wallNode.parent.add(rightWall);
          }
        }

        // 2. Other half of the desk (only mirror if desk is asymmetric on local X)
        if (deskNode) {
          const existingHalf = deskNode.getObjectByName('desk-mirrored-half');
          const deskBox = new THREE.Box3().setFromObject(deskNode);
          const deskWorldPos = new THREE.Vector3();
          deskNode.getWorldPosition(deskWorldPos);
          const alreadySymmetric =
            deskBox.min.x < deskWorldPos.x - 0.5 && deskBox.max.x > deskWorldPos.x + 0.5;
          if (!existingHalf && !alreadySymmetric) {
            const deskHalf = deskNode.clone(true);
            deskHalf.name = 'desk-mirrored-half';
            deskHalf.position.set(0, 0, 0);
            deskHalf.rotation.set(0, 0, 0);
            deskHalf.scale.set(-1, 1, 1);
            deskHalf.traverse((obj: THREE.Object3D) => {
              if (obj instanceof THREE.Mesh && obj.material) {
                if (Array.isArray(obj.material)) {
                  obj.material = obj.material.map((m: THREE.Material) => {
                    const cm = m.clone();
                    cm.side = THREE.DoubleSide;
                    return cm;
                  });
                } else {
                  const cm = obj.material.clone();
                  cm.side = THREE.DoubleSide;
                  obj.material = cm;
                }
                obj.castShadow = true;
                obj.receiveShadow = true;
              }
            });
            deskNode.traverse((obj: THREE.Object3D) => {
              if (obj instanceof THREE.Mesh && obj.material) {
                if (Array.isArray(obj.material)) {
                  obj.material.forEach((m: THREE.Material) => { m.side = THREE.DoubleSide; });
                } else {
                  obj.material.side = THREE.DoubleSide;
                }
              }
            });
            deskNode.add(deskHalf);
          }
        }

        // Restore missing Touch Screen texture + planar UVs on the airlock door frame
        if (doorFrameNode) {
          doorTouchScreenControllerRef.current = applyDoorTouchScreenTexture(doorFrameNode);
          doorTouchScreenControllerRef.current?.updateDoorState(doorOpenRef.current);
          doorFrameNode.traverse((dfObj) => {
            if (dfObj instanceof THREE.Mesh && dfObj.userData?.isDoorTouchScreen) {
              originalMeshTransformsRef.current.set(dfObj, {
                pos: dfObj.position.clone(),
                origMat: dfObj.material,
              });
            }
          });
        }

        // Mount Caution Protocol Screen kiosk on the left side of the entry corridor, clear of the door & touch-screen button
        if (!root.getObjectByName('airlock-caution-screen')) {
          const cautionScreen = createCautionScreenAssembly();
          const kioskX = -6.85;
          const kioskZ = 18.2;
          let kioskGroundY = 0.0073;
          root.updateMatrixWorld(true);
          const kioskFloorRay = new THREE.Raycaster(
            new THREE.Vector3(kioskX, 5.0, kioskZ),
            new THREE.Vector3(0, -1, 0),
            0,
            12
          );
          const floorHits = kioskFloorRay.intersectObjects(floorMeshesRef.current, false);
          if (floorHits.length > 0) {
            kioskGroundY = floorHits[0].point.y;
          }
          cautionScreen.group.position.set(kioskX, kioskGroundY, kioskZ);
          cautionScreen.group.rotation.y = 0.28;
          root.add(cautionScreen.group);
          cautionScreen.updateDoorState(doorOpenRef.current);
          cautionScreenRef.current = cautionScreen;
          cautionScreen.group.traverse((csObj) => {
            if (csObj instanceof THREE.Mesh) {
              originalMeshTransformsRef.current.set(csObj, {
                pos: csObj.position.clone(),
                origMat: csObj.material,
              });
            }
          });
        }

        // 3. Rails will be built cleanly as a continuous swept monorail after dynamic curve alignment
      }

      if (isMainLevel) {
        root.position.set(0, 0, 0);
        root.scale.set(1, 1, 1);
      } else if (currentModel.isEnvironment) {
        root.position.set(0, 0, 0);
      } else {
        const bbox = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        bbox.getCenter(center);
        root.position.x = -center.x;
        root.position.z = -center.z;
        root.position.y = -bbox.min.y;
        if (currentModel.scaleModifier && currentModel.scaleModifier !== 1.0) {
          root.scale.setScalar(currentModel.scaleModifier);
        }
      }

      // ========================================================
      // Dynamic Rail Curve Alignment (start chain -> rail items -> end chain)
      // ========================================================
      if (foundStartChain && foundEndChain && railObjectsRef.current.length > 0) {
        root.updateMatrixWorld(true);
        const startChainPos = new THREE.Vector3();
        const endChainPos = new THREE.Vector3();
        (foundStartChain as THREE.Object3D).getWorldPosition(startChainPos);
        (foundEndChain as THREE.Object3D).getWorldPosition(endChainPos);
        const sortedItems = [...railObjectsRef.current].sort((a, b) => a.initialU - b.initialU);
        const dynamicPts = [
          new THREE.Vector3(startChainPos.x, 0, startChainPos.z),
          ...sortedItems.map((it) => {
            const p = new THREE.Vector3();
            it.mesh.getWorldPosition(p);
            return new THREE.Vector3(p.x, 0, p.z);
          }),
          new THREE.Vector3(endChainPos.x, 0, endChainPos.z),
        ];
        if (dynamicPts.length >= 3) {
          railCurveRef.current = new THREE.CatmullRomCurve3(dynamicPts, false, 'catmullrom', 0.5);
        }

        // Compute the exact rail arc-length parameter directly in front of the desk selection console
        let targetDeskZ = deskCenterZRef.current;
        if (leftButtonRef.current && rightButtonRef.current) {
          targetDeskZ = (leftButtonRef.current.restingPos.z + rightButtonRef.current.restingPos.z) * 0.5;
        } else if (modNodes.desk) {
          const dw = new THREE.Vector3();
          modNodes.desk.getWorldPosition(dw);
          targetDeskZ = dw.z;
        }
        deskCenterZRef.current = targetDeskZ;

        let bestFocusU = 0.5;
        let bestFocusScore = Infinity;
        for (let u = 0; u <= 1.0; u += 0.002) {
          const pt = railCurveRef.current.getPointAt(u);
          // Match desk Z along the front (lower-X) arc facing the desk
          const score = Math.abs(pt.z - targetDeskZ) + pt.x * 0.015;
          if (score < bestFocusScore) {
            bestFocusScore = score;
            bestFocusU = u;
          }
        }
        deskFocusURef.current = bestFocusU;
        deskFocusPointRef.current.copy(railCurveRef.current.getPointAt(bestFocusU));

        // Evenly space all rail carriers along the curve centered on the desk so:
        // - Watering Bot (pulli-1) starts dead-center in front of the desk
        // - Ball Bot (pulli-2), Minotaur (lab-tube.3), and Trash-Man (pulli-3) sit cleanly
        //   adjacent in the main visible arc with ~5m breathing room and zero overlap
        // - Empty lab-tube.1 parks cleanly on the far wing
        // - Every Left/Right click advances exactly 1 station dead-center in front of the desk
        const totalStations = railObjectsRef.current.length;
        const stationStep = 1 / Math.max(1, totalStations);
        const preferredSlotOffset = (itemName: string): number | null => {
          const ln = itemName.toLowerCase();
          if (/pulli[-_.]?1/.test(ln)) return 0; // Center (Watering Bot)
          if (/lab[-_]?tube[._]?0*3/.test(ln)) return 1; // Right of center (Minotaur)
          if (/pulli[-_.]?2/.test(ln)) return -1; // Left of center (Ball Bot)
          if (/pulli[-_.]?3/.test(ln)) return -2; // Left wing (Trash-Man)
          if (/lab[-_]?tube[._]?0*1/.test(ln)) return 2; // Far right wing (Empty tube)
          return null;
        };
        const usedOffsets = new Set<number>();
        const unassigned: RailItem[] = [];
        const wrap01 = (v: number) => ((v % 1.0) + 1.0) % 1.0;

        railObjectsRef.current.forEach((it) => {
          const slot = preferredSlotOffset(it.name);
          if (slot !== null && !usedOffsets.has(slot)) {
            usedOffsets.add(slot);
            it.initialU = wrap01(bestFocusU + slot * stationStep);
          } else {
            unassigned.push(it);
          }
        });
        let fallbackSlot = 0;
        unassigned.forEach((it) => {
          while (usedOffsets.has(fallbackSlot)) fallbackSlot += 1;
          usedOffsets.add(fallbackSlot);
          it.initialU = wrap01(bestFocusU + fallbackSlot * stationStep);
        });

        // Immediately place every carrier at its neatly spaced slot on the curve
        railObjectsRef.current.forEach((it) => {
          const pt = railCurveRef.current.getPointAt(it.initialU);
          it.mesh.position.set(pt.x, it.baseElevation, pt.z);
          it.mesh.updateMatrixWorld(true);
          const origEntry = originalMeshTransformsRef.current.get(it.mesh as THREE.Mesh);
          if (origEntry) {
            origEntry.pos.copy(it.mesh.position);
          }
        });
      }

      // Build continuous twist-free overhead monorail directly aligned to railCurveRef.current
      if (isMainLevel && modNodes.rails && modNodes.rails.parent) {
        const railsNode = modNodes.rails;
        const railsParent = modNodes.rails.parent;
        const railsBox = new THREE.Box3().setFromObject(railsNode);
        const railsSize = new THREE.Vector3();
        railsBox.getSize(railsSize);
        const alreadyBaked = railsSize.z > 6.0;
        const existingRailGroup = railsParent.getObjectByName('rails-array-group');
        if (!existingRailGroup && !alreadyBaked) {
          const railsY = railsNode.position.y || 9.279;
          // Hide raw unbaked single segment so it does not protrude sideways against the swept monorail
          railsNode.visible = false;

          const { group: railGroup, meshes: railMeshes } = buildOverheadRailAssembly(
            railCurveRef.current,
            railsY,
            128
          );
          railMeshes.forEach(({ mesh, material }) => {
            originalMeshTransformsRef.current.set(mesh, {
              pos: mesh.position.clone(),
              origMat: material,
            });
          });
          railsParent.add(railGroup);
        }
      }

      // Register rooms per model ("cada uno tiene un cuarto correspondiente; cuando no hay modelos seleccionados, la sala está vacía")
      roomRegistryRef.current.clear();
      const roomSpawnerWorldPos = new THREE.Vector3(10.11, 0.26, -13.73);
      const roomSpawnerNode =
        root.getObjectByName('room spawner') ||
        root.getObjectByName('room_spawner') ||
        root.getObjectByName('room-spawner');
      if (roomSpawnerNode) {
        roomSpawnerNode.getWorldPosition(roomSpawnerWorldPos);
      }
      roomSpawnerWorldPosRef.current.copy(roomSpawnerWorldPos);

      const registerWaterBotRangeRoom = (waterRangeObj: THREE.Object3D) => {
        if (roomRegistryRef.current.has('water-bot-range')) return;
        roomRegistryRef.current.set('water-bot-range', waterRangeObj);
        waterRangeObj.updateMatrixWorld(true);
        waterRangeObj.traverse((rObj) => {
          const rLower = rObj.name.toLowerCase();
          if (/^room[\s_-]*spawn(?:[._-]?\d+)?$/i.test(rLower)) {
            rObj.visible = false;
            return;
          }
          if (/^drone[\s_-]*spawn(?:[._-]?\d+)?$/i.test(rLower)) {
            const dsPos = new THREE.Vector3();
            rObj.getWorldPosition(dsPos);
            wateringBotHomePosRef.current.copy(dsPos);
            rObj.visible = false;
            return;
          }
          if (/plant[\s_-]*bed/i.test(rLower)) {
            rObj.visible = false;
            rObj.castShadow = false;
            rObj.receiveShadow = false;
            return;
          }
          if (rObj instanceof THREE.Mesh && rObj.visible && !rObj.userData?.isHighlightHelper) {
            rObj.castShadow = false;
            rObj.receiveShadow = true;
            const mats = rObj.material
              ? Array.isArray(rObj.material)
                ? rObj.material
                : [rObj.material]
              : [];
            mats.forEach((m) => {
              if ('envMapIntensity' in m) {
                (m as THREE.MeshStandardMaterial).envMapIntensity = 1.3;
              }
            });
            if (isWalkableFloorMesh(rObj) && !floorMeshesRef.current.includes(rObj)) {
              floorMeshesRef.current.push(rObj);
            }
            if (!originalMeshTransformsRef.current.has(rObj)) {
              originalMeshTransformsRef.current.set(rObj, {
                pos: rObj.position.clone(),
                origMat: rObj.material,
              });
            }
          }
          if (rLower.includes('target') || rLower.includes('dummy')) {
            if (!targetDummiesRef.current.includes(rObj)) {
              targetDummiesRef.current.push(rObj);
            }
            if (!dummyStatesRef.current.has(rObj)) {
              dummyStatesRef.current.set(rObj, buildTargetDummyState(rObj));
            }
            if (rObj instanceof THREE.Mesh && !dummyHitMeshesRef.current.includes(rObj)) {
              dummyHitMeshesRef.current.push(rObj);
            }
          } else if (rObj instanceof THREE.Mesh && !roomColliderMeshesRef.current.includes(rObj)) {
            roomColliderMeshesRef.current.push(rObj);
            rObj.matrixAutoUpdate = false;
            rObj.updateMatrix();
          }
        });
        waterRangeScoreboardCtrlRef.current?.dispose();
        waterRangeScoreboardCtrlRef.current = createWaterBotScoreboardController(waterRangeObj);
        waterRangeObj.visible = activeRoomIdRef.current === 'water-bot-range';
      };

      // ========================================================
      // Spawner & Counterpart Pairing ("something spawner" + spawn/model)
      // Heavy decorative props (shard-storage2.glb) and hidden testing rooms stream in
      // asynchronously in the background so walking unlocks immediately.
      // ========================================================
      const pairedSpawners = await resolveAndPairSpawners(root, loader, {
        isCancelled: () => isCancelled,
        deferExternalBases: isMainLevel
          ? ['shardbox', 'shard', 'shardstorage', 'shardstorage2', 'room', 'waterbotrange', 'range', 'shootingrange']
          : undefined,
        onDeferredSpawnerResolved: (entry) => {
          if (isCancelled || !entry.counterpartObject) return;
          spawnerEntriesRef.current = [...spawnerEntriesRef.current, entry];
          setSpawnerEntries(spawnerEntriesRef.current);
          const lowerLabel = entry.counterpartName.toLowerCase();
          if (entry.source === 'external-glb' && lowerLabel.includes('water-bot-range')) {
            roomSpawnerWorldPos.set(...entry.worldPosition);
            roomSpawnerWorldPosRef.current.copy(roomSpawnerWorldPos);
            registerWaterBotRangeRoom(entry.counterpartObject);
            if (
              roomUnitKindRef.current === 'watering-bot' &&
              roomBotGroupRef.current &&
              controlModeRef.current !== 'bot'
            ) {
              roomBotPosRef.current.copy(wateringBotHomePosRef.current);
              roomBotGroupRef.current.position.copy(wateringBotHomePosRef.current);
            }
            syncRoomAndDroneVisibility();
            notifyPilotState();
          }
        },
        onExternalMeshCreated: (mesh) => {
          totalMeshes++;
          if (mesh.geometry) {
            if (mesh.geometry.index) totalPolys += mesh.geometry.index.count / 3;
            else if (mesh.geometry.attributes.position) totalPolys += mesh.geometry.attributes.position.count / 3;
            if (mesh.geometry.attributes.position) totalVertices += mesh.geometry.attributes.position.count;
          }
          const lowerMeshName = mesh.name.toLowerCase();
          if (/plant[\s_-]*bed/i.test(lowerMeshName)) {
            mesh.visible = false;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            return;
          }
          if (isWalkableFloorMesh(mesh)) {
            floorMeshesRef.current.push(mesh);
          }
          if (lowerMeshName.includes('target') || lowerMeshName.includes('dummy')) {
            targetDummiesRef.current.push(mesh);
            dummyHitMeshesRef.current.push(mesh);
          } else {
            roomColliderMeshesRef.current.push(mesh);
          }
          originalMeshTransformsRef.current.set(mesh, {
            pos: mesh.position.clone(),
            origMat: mesh.material,
          });
        },
      });
      if (isCancelled) return;
      spawnerEntriesRef.current = pairedSpawners;
      setSpawnerEntries(pairedSpawners);

      for (const entry of pairedSpawners) {
        if (!entry.counterpartObject) continue;
        const lowerLabel = entry.counterpartName.toLowerCase();
        const lowerBase = entry.baseName.toLowerCase();

        if (entry.source === 'external-glb' && lowerLabel.includes('water-bot-range')) {
          roomSpawnerWorldPos.set(...entry.worldPosition);
          roomSpawnerWorldPosRef.current.copy(roomSpawnerWorldPos);
          registerWaterBotRangeRoom(entry.counterpartObject);
        } else if (lowerLabel.includes('data slate') || lowerBase.includes('slate')) {
          const beacon = entry.counterpartObject.getObjectByName('data-slate-highlight-beacon');
          if (beacon) {
            dataSlateBeaconRef.current = beacon;
          }
          const slateCtrl = entry.counterpartObject.userData?.dataSlateScreenController as
            | DataSlateScreenController
            | undefined;
          if (slateCtrl) {
            dataSlateControllerRef.current = slateCtrl;
          }
          entry.counterpartObject.traverse((sObj) => {
            if (sObj instanceof THREE.Mesh && !sObj.userData?.isHighlightHelper) {
              originalMeshTransformsRef.current.set(sObj, {
                pos: sObj.position.clone(),
                origMat: sObj.material,
              });
            }
          });
        } else if (
          lowerLabel.includes('white board') ||
          lowerBase.includes('white_board') ||
          lowerBase.includes('whiteboard')
        ) {
          if (whiteBoardGroupRef.current && whiteBoardGroupRef.current !== entry.counterpartObject) {
            whiteBoardGroupRef.current.parent?.remove(whiteBoardGroupRef.current);
          }
          whiteBoardGroupRef.current = entry.counterpartObject;
          whiteBoardSpawnerPosRef.current.set(...entry.worldPosition);
          whiteBoardActiveRef.current = true;
          whiteBoardLoadingRef.current = false;
          whiteBoardDockedRef.current = true;
          notifyWhiteBoardState();
        }
      }

      // Schedule hidden testing rooms (water-bot-range.glb, training room2.glb) in the background
      // after the main lab unlocks so they never stall startup or initial walking frames.
      if (isMainLevel) {
        const loadModularRoom = (
          urls: string[],
          onLoaded: (roomScene: THREE.Group) => void
        ) => {
          loadGlbCached(urls)
            .then(({ gltf }) => {
              if (isCancelled) return;
              onLoaded(gltf.scene);
            })
            .catch(() => {});
        };

        bgTimers.push(
          window.setTimeout(() => {
            if (isCancelled) return;
            // Fallback in case laboratoy3.glb has no "room spawner" node
            if (!roomRegistryRef.current.has('water-bot-range')) {
              loadModularRoom(
                [`/models/water-bot-range.glb`, `/water-bot-range.glb`],
                (waterRangeScene) => {
                  if (roomRegistryRef.current.has('water-bot-range')) return;
                  waterRangeScene.name = 'water_bot_range_room';
                  waterRangeScene.position.set(0, 0, 0);
                  waterRangeScene.quaternion.identity();
                  root.add(waterRangeScene);
                  registerWaterBotRangeRoom(waterRangeScene);
                  if (
                    roomUnitKindRef.current === 'watering-bot' &&
                    roomBotGroupRef.current &&
                    controlModeRef.current !== 'bot'
                  ) {
                    roomBotPosRef.current.copy(wateringBotHomePosRef.current);
                    roomBotGroupRef.current.position.copy(wateringBotHomePosRef.current);
                  }
                  syncRoomAndDroneVisibility();
                  notifyPilotState();
                }
              );
            }

            loadModularRoom(
              [
                `/models/training%20room2.glb`,
                `/training%20room2.glb`,
                `/models/training%20room.glb`,
                `/training%20room.glb`,
              ],
              (trainingScene) => {
                const mountTraining = async () => {
                  const ctrl = prepareTrainingRoom(trainingScene, roomSpawnerWorldPos, root);
                  trainingScene.updateMatrixWorld(true);
                  if (activeRoomIdRef.current !== 'training-room') {
                    await warmDetachedObjectShaders(trainingScene);
                    if (isCancelled || loadedModelGroupRef.current !== root) {
                      ctrl.dispose();
                      return;
                    }
                  }
                  trainingRoomCtrlRef.current = ctrl;
                  root.add(trainingScene);
                  trainingScene.updateMatrixWorld(true);
                  // Mount Guardian Spire AFTER attaching to root & finishing shader pre-warm so
                  // async load completion during warmDetachedObjectShaders can never be missed.
                  if (guardianSpireCacheRef.current) {
                    ctrl.mountGuardianSpireEnemy(guardianSpireCacheRef.current);
                  } else {
                    loadGlbCached([`/models/guardian_spire.glb`, `/guardian_spire.glb`])
                      .then(({ gltf }) => {
                        if (isCancelled || loadedModelGroupRef.current !== root) return;
                        guardianSpireCacheRef.current = gltf.scene;
                        if (trainingRoomCtrlRef.current === ctrl && !ctrl.hasGuardianSpireEnemy()) {
                          ctrl.mountGuardianSpireEnemy(gltf.scene);
                        }
                      })
                      .catch(() => {});
                  }
                  roomRegistryRef.current.set('training-room', trainingScene);
                  trainingScene.visible = activeRoomIdRef.current === 'training-room';
                  if (roomUnitKindRef.current === 'minotaur' && roomBotGroupRef.current) {
                    roomBotPosRef.current.y = ctrl.floorY;
                    roomBotGroupRef.current.position.y = ctrl.floorY;
                  }
                  trainingScene.traverse((rObj) => {
                    if (rObj instanceof THREE.Mesh && rObj.visible && !rObj.userData?.isHighlightHelper) {
                      originalMeshTransformsRef.current.set(rObj, {
                        pos: rObj.position.clone(),
                        origMat: rObj.material,
                      });
                    }
                  });
                  syncRoomAndDroneVisibility();
                  notifyPilotState();
                };
                void mountTraining();
              }
            );
          }, 450)
        );

        // Note: trash collection.glb is loaded strictly on demand via ensureTrashCollectionRoomLoaded()
        // when Trash-Man is selected, avoiding startup GLB fetch, procedural texture builds, and shader prep.

        // Mount "[BAJO CONSTRUCCION]" industrial 3D billboard in the testing bay for models without a room yet
        underConstructionSignRef.current?.dispose();
        const constructionSign = createUnderConstructionSign();
        constructionSign.group.position.set(
          roomSpawnerWorldPos.x,
          Math.max(0.05, roomSpawnerWorldPos.y - 0.16),
          roomSpawnerWorldPos.z - 10.5
        );
        constructionSign.group.rotation.y = 0;
        constructionSign.group.visible = Boolean(selectedTargetIdRef.current && !activeRoomIdRef.current);
        root.add(constructionSign.group);
        underConstructionSignRef.current = constructionSign;

        // Mount panoramic loading screen onto observation "window" whenever no room is selected or while a room loads
        windowLoadingScreenRef.current?.dispose();
        windowLoadingScreenRef.current = createWindowLoadingScreenController(root);
        syncRoomAndDroneVisibility();
      }

      if (isMainLevel && !whiteBoardGroupRef.current) {
        callWhiteBoard();
      }

      // Mount glowing status beacon on control pedestal
      if (isMainLevel && controlPedestalObjRef.current) {
        root.updateMatrixWorld(true);
        const pedBox = new THREE.Box3().setFromObject(controlPedestalObjRef.current);
        if (!pedBox.isEmpty()) {
          pedBox.getCenter(pedestalWorldPosRef.current);
          pedestalWorldPosRef.current.y = pedBox.min.y;
        } else {
          controlPedestalObjRef.current.getWorldPosition(pedestalWorldPosRef.current);
        }
        const beacon = createPedestalBeacon();
        beacon.group.position.set(
          pedestalWorldPosRef.current.x,
          pedestalWorldPosRef.current.y + 1.85,
          pedestalWorldPosRef.current.z
        );
        root.add(beacon.group);
        pedestalBeaconRigRef.current = beacon;
      }

      // Mount tactile 3D Selection Button on the desk right between left-button and right-button
      if (isMainLevel && modNodes.desk) {
        const deskWorld = new THREE.Vector3();
        modNodes.desk.getWorldPosition(deskWorld);
        deskCenterZRef.current = deskWorld.z;

        const btnParent = modNodes.desk.parent || root;
        const selectRig = createDeskSelectButton();
        const btnX = leftButtonRef.current?.restingPos.x ?? 23.316;
        const btnZ =
          leftButtonRef.current && rightButtonRef.current
            ? (leftButtonRef.current.restingPos.z + rightButtonRef.current.restingPos.z) * 0.5
            : -0.656;
        const btnY = (leftButtonRef.current?.restingPos.y ?? 2.938) - 0.138;
        selectRig.group.position.set(btnX, btnY, btnZ);
        btnParent.add(selectRig.group);
        selectButtonRigRef.current = selectRig;

        // Mount Diegetic 3D Calibration Scanner Ring & Specimen Laser Beam at desk select-button
        const btnWorldPos = new THREE.Vector3(btnX, btnY, btnZ);
        const calibRig = createDeskCalibrationRig(btnWorldPos);
        root.add(calibRig.group);
        deskCalibrationRigRef.current = calibRig;

        // Mount 4-Emblem Sculpted Certification Trophy Rack along rear rim of desk facing the player
        const rackPos = new THREE.Vector3(btnX + 1.48, btnY + 0.24, btnZ);
        const trophyRack = createCertificationTrophyRack(rackPos);
        root.add(trophyRack.group);
        trophyRackRigRef.current = trophyRack;

        // Mount Animated Floor Energy Conduit linking desk front -> Control Pedestal front, flush on the floor
        const deskBox = new THREE.Box3().setFromObject(modNodes.desk);
        const deskFrontX = !deskBox.isEmpty() ? deskBox.min.x - 0.95 : btnX - 3.15;
        const floorY =
          pedestalWorldPosRef.current.y > -0.05 && pedestalWorldPosRef.current.y < 0.25
            ? Math.max(0.015, pedestalWorldPosRef.current.y)
            : 0.015;
        const deskFloorAnchor = new THREE.Vector3(deskFrontX, floorY, btnZ);
        const pedestalFloorAnchor = new THREE.Vector3(
          pedestalWorldPosRef.current.x + 0.95,
          floorY,
          pedestalWorldPosRef.current.z + 1.85
        );
        const conduitRig = createFloorEnergyConduit(deskFloorAnchor, pedestalFloorAnchor, floorY);
        root.add(conduitRig.group);
        floorConduitRigRef.current = conduitRig;

        // Mount Animated Floor & Hovering Arrows guiding from lab entrance straight to the experiment desk
        const entryGuideAnchor = new THREE.Vector3(1.17, floorY, 10.35);
        const deskFrontGuideAnchor = new THREE.Vector3(deskFrontX, floorY, btnZ);
        const deskGuideRig = createDeskGuideArrows(
          entryGuideAnchor,
          deskFrontGuideAnchor,
          btnWorldPos,
          floorY
        );
        root.add(deskGuideRig.group);
        deskGuideArrowsRigRef.current = deskGuideRig;

        // Attach floating golden certification halos to the 4 testable rail carriers
        const railHalos = createRailCertifiedHalos();
        railObjectsRef.current.forEach((item) => {
          const ln = item.name.toLowerCase();
          if (/pulli[-_.]?1/.test(ln)) {
            railHalos.attachToCarrier('watering-bot', item.mesh, 2.35, -1.65);
          } else if (/pulli[-_.]?2/.test(ln)) {
            railHalos.attachToCarrier('ball-bot', item.mesh, 2.35, -1.65);
          } else if (/pulli[-_.]?3/.test(ln)) {
            railHalos.attachToCarrier('trash-man', item.mesh, 2.35, -1.65);
          } else if (/lab[-_]?tube[._]?0*3/.test(ln)) {
            railHalos.attachToCarrier('minotaur', item.mesh, 1.12, 0.94);
          }
        });
        railCertifiedHalosRef.current = railHalos;
      }

      syncRoomAndDroneVisibility();
      notifyDeskSelectionState();

      // Ensure player-spawn and player model are placed together even if not named "*spawner*"
      if (foundPlayerSpawn && playerModelNodesRef.current.length > 0) {
        const psWorld = new THREE.Vector3();
        (foundPlayerSpawn as THREE.Object3D).getWorldPosition(psWorld);
        playerModelNodesRef.current.forEach((pm) => {
          alignObjectToWorldPosition(pm, psWorld);
        });
      }

      scene.add(root);

      // Build main-level solid collision world (walls, glass window, closed airlock doors, props & walkable perimeter)
      if (isMainLevel) {
        const excludedCollisionRoots = new Set<THREE.Object3D>();
        roomRegistryRef.current.forEach((roomObj) => excludedCollisionRoots.add(roomObj));
        if (underConstructionSignRef.current) {
          excludedCollisionRoots.add(underConstructionSignRef.current.group);
        }
        if (windowLoadingScreenRef.current) {
          excludedCollisionRoots.add(windowLoadingScreenRef.current.mesh);
        }
        if (mainLabGrimeDecorGroup) {
          excludedCollisionRoots.add(mainLabGrimeDecorGroup);
        }
        if (cautionScreenRef.current) {
          excludedCollisionRoots.add(cautionScreenRef.current.group);
        }
        if (deskCalibrationRigRef.current) {
          excludedCollisionRoots.add(deskCalibrationRigRef.current.group);
        }
        if (floorConduitRigRef.current) {
          excludedCollisionRoots.add(floorConduitRigRef.current.group);
        }
        if (deskGuideArrowsRigRef.current) {
          excludedCollisionRoots.add(deskGuideArrowsRigRef.current.group);
        }
        if (trophyRackRigRef.current) {
          excludedCollisionRoots.add(trophyRackRigRef.current.group);
        }
        if (roomBotGroupRef.current) {
          excludedCollisionRoots.add(roomBotGroupRef.current);
        }
        levelCollisionRef.current = buildLevelCollisionWorld(
          root,
          floorMeshesRef.current,
          doorPanelsRef.current,
          excludedCollisionRoots
        );
      }

      // Place Watering Bot directly docked onto pulli-1 on startup (saving drone-spawn as home position)
      const droneSpawnNode =
        root.getObjectByName('drone-spawn') ||
        root.getObjectByName('drone_spawn') ||
        root.getObjectByName('drone-spawn.001') ||
        root.getObjectByName('drone_spawn.001');
      if (droneSpawnNode) {
        const dsPos = new THREE.Vector3();
        droneSpawnNode.getWorldPosition(dsPos);
        wateringBotHomePosRef.current.copy(dsPos);
      }

      // Stream docked laboratory robots & background rooms in parallel AFTER walking unlocks,
      // while the player spawns in the Arrival Corridor behind the closed airlock door.
      if (isMainLevel) {
        bgTimers.push(
          window.setTimeout(() => {
            if (isCancelled) return;

            // Dock Watering Bot onto pulli-1
            if (wateringBotCacheRef.current) {
              spawnOrMoveWateringBot(wateringBotCacheRef.current, 'pulli-1', true, true);
            } else {
              loadGlbCached([`/models/watering%20bot.glb`, `/watering%20bot.glb`])
                .then(({ gltf }) => {
                  if (isCancelled) return;
                  wateringBotCacheRef.current = gltf.scene;
                  if (!wateringBotGroupRef.current) {
                    spawnOrMoveWateringBot(gltf.scene, 'pulli-1', true, true);
                  }
                  if (selectedTargetIdRef.current === 'watering-bot' && !roomBotSpawnedRef.current) {
                    generateRoomBotAtSpawn(gltf.scene);
                  }
                })
                .catch(() => {});
            }

            // Dock Ball Bot onto pulli-2
            if (ballBotCacheRef.current) {
              spawnOrMoveBallBot(ballBotCacheRef.current, true);
            } else {
              loadGlbCached([`/models/ball%20bot.glb`, `/ball%20bot.glb`])
                .then(({ gltf }) => {
                  if (isCancelled) return;
                  ballBotCacheRef.current = gltf.scene;
                  if (!ballBotGroupRef.current) {
                    spawnOrMoveBallBot(gltf.scene, true);
                  }
                })
                .catch(() => {});
            }

            // Dock Minotaur inside lab-tube.3
            if (minotaurCacheRef.current) {
              spawnOrMoveMinotaur(minotaurCacheRef.current, true);
            } else {
              loadGlbCached([`/models/minotaur.glb`, `/minotaur.glb`])
                .then(({ gltf }) => {
                  if (isCancelled) return;
                  minotaurCacheRef.current = gltf.scene;
                  if (!minotaurGroupRef.current) {
                    spawnOrMoveMinotaur(gltf.scene, true);
                  }
                  if (selectedTargetIdRef.current === 'minotaur' && !roomBotSpawnedRef.current) {
                    generateRoomMinotaurAtSpawn(gltf.scene);
                  }
                })
                .catch(() => {});
            }

            // Dock Trash-Man onto pulli-3
            if (trashManCacheRef.current) {
              spawnOrMoveTrashMan(trashManCacheRef.current, true);
            } else {
              loadGlbCached([`/models/trash%20man.glb`, `/trash%20man.glb`])
                .then(({ gltf }) => {
                  if (isCancelled) return;
                  trashManCacheRef.current = gltf.scene;
                  if (!trashManGroupRef.current) {
                    spawnOrMoveTrashMan(gltf.scene, true);
                  }
                  if (selectedTargetIdRef.current === 'trash-man' && !roomBotSpawnedRef.current) {
                    generateRoomTrashManAtSpawn(gltf.scene);
                  }
                })
                .catch(() => {});
            }
          }, 120)
        );

        // Warm-load Guardian Spire (for training room2) and racing room2.glb lazily after docked robots
        bgTimers.push(
          window.setTimeout(() => {
            if (isCancelled) return;
            if (guardianSpireCacheRef.current) {
              if (trainingRoomCtrlRef.current && !trainingRoomCtrlRef.current.hasGuardianSpireEnemy()) {
                trainingRoomCtrlRef.current.mountGuardianSpireEnemy(guardianSpireCacheRef.current);
              }
            } else {
              loadGlbCached([`/models/guardian_spire.glb`, `/guardian_spire.glb`])
                .then(({ gltf }) => {
                  if (isCancelled) return;
                  guardianSpireCacheRef.current = gltf.scene;
                  if (trainingRoomCtrlRef.current && !trainingRoomCtrlRef.current.hasGuardianSpireEnemy()) {
                    trainingRoomCtrlRef.current.mountGuardianSpireEnemy(gltf.scene);
                  }
                })
                .catch(() => {});
            }
          }, 700)
        );

        bgTimers.push(
          window.setTimeout(() => {
            if (!isCancelled) {
              ensureTrashCollectionRoomLoaded(undefined, true);
            }
          }, 1000)
        );

        bgTimers.push(
          window.setTimeout(() => {
            if (!isCancelled) {
              ensureRacingRoomLoaded(undefined, true);
            }
          }, 1500)
        );
      }

      // Calculate and set grounded spawning position
      if (foundPlayerSpawn) {
        const spawnWorldPos = new THREE.Vector3();
        (foundPlayerSpawn as THREE.Object3D).getWorldPosition(spawnWorldPos);
        let spawnGroundY = 0.0073;
        const spawnRay = new THREE.Raycaster(
          new THREE.Vector3(spawnWorldPos.x, spawnWorldPos.y + 2.0, spawnWorldPos.z),
          new THREE.Vector3(0, -1, 0),
          0,
          15
        );
        const visibleFloors = floorMeshesRef.current.filter((m) => isObjectEffectivelyVisible(m));
        const floorHits = spawnRay.intersectObjects(visibleFloors, false);
        if (floorHits.length > 0) {
          spawnGroundY = floorHits[0].point.y;
        }
        playerSpawnPosRef.current.set(spawnWorldPos.x, spawnGroundY, spawnWorldPos.z);
      } else if (isMainLevel) {
        playerSpawnPosRef.current.set(0.86027, 0.0073, 39.47035);
      } else {
        playerSpawnPosRef.current.set(0, 0, 0);
      }

      // Initialize player position grounded at player-spawn
      playerPosRef.current.copy(playerSpawnPosRef.current);
      lastGroundYRef.current = playerSpawnPosRef.current.y;
      playerVelocityRef.current.set(0, 0, 0);
      isGroundedRef.current = true;
      playerYawRef.current = 0; // Yaw 0 looks along -Z down corridor toward the airlock door
      playerPitchRef.current = 0;

      // Position camera based on mode with consistent elevated camera height
      const spawn = playerSpawnPosRef.current;
      if (viewModeRef.current === 'walk') {
        camera.position.set(spawn.x, spawn.y + PLAYER_EYE_HEIGHT, spawn.z);
        camera.lookAt(spawn.x, spawn.y + PLAYER_EYE_HEIGHT, spawn.z - 10);
      } else {
        camera.position.set(spawn.x + 4.5, spawn.y + PLAYER_EYE_HEIGHT + 1.5, spawn.z + 6.0);
        controls.target.set(spawn.x, spawn.y + 2.5, spawn.z);
        controls.update();
      }

      // Send stats to parent
      const bbox = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      bbox.getSize(size);

      if (onModelLoaded) {
        onModelLoaded({
          polyCount: Math.round(totalPolys),
          vertexCount: totalVertices,
          meshCount: totalMeshes,
          dimensions: `${size.x.toFixed(1)}m × ${size.y.toFixed(1)}m × ${size.z.toFixed(1)}m`,
        });
      }

      // Main lab geometry, collisions, and spawn are ready — unlock walking immediately
      polyCountDirtyRef.current = true;
      finalizeWalkReady();
    };

    // Load with clean cacheable URLs matching <link rel="preload" href="./models/laboratoy3.glb">
    const tryUrls = [
      currentModel.path,
      `/laboratoy3.glb`,
      `/models/laboratory3.glb`,
      `/laboratory3.glb`,
      `/models/lab-compressed.glb`,
      `/lab-compressed.glb`,
    ];

    loadGlbCached(tryUrls, {
      bypassMemoryCache: true,
      onProgress: (loaded, total) => {
        if (isCancelled || total <= 0) return;
        const ratio = Math.max(0, Math.min(1, loaded / total));
        const pct = 8 + Math.round(ratio * 68);
        if (pct > lastReportedProgress) {
          emitStartupState({
            ready: false,
            progress: pct,
            stage: 'Descargando laboratorio 3D',
            detail: `Cargando escenario principal (${Math.round(ratio * 100)}%)...`,
          });
        }
      },
    })
      .then(({ gltf, url }) => {
        if (isCancelled) return;
        emitStartupState({
          ready: false,
          progress: 82,
          stage: 'Construyendo colisiones',
          detail: 'Calibrando piso, muros y punto de inicio...',
        });
        onLoadSuccess(gltf, url);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.error(`All model fallback paths failed:`, err);
        const errMsg = `No se pudo cargar ${currentModel.fileName}.`;
        setLoadError(errMsg);
        loadingRef.current = false;
        setLoading(false);
        emitStartupState({
          ready: false,
          progress: 100,
          stage: 'Error al cargar el laboratorio',
          detail: errMsg,
          error: errMsg,
        });
      });

    return () => {
      isCancelled = true;
      bgTimers.forEach((id) => window.clearTimeout(id));
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer);
      }
      if (settleRafId !== null) {
        cancelAnimationFrame(settleRafId);
      }
    };
  }, [currentModel]);

  // Toggle player model visibility when switching between Walk and Orbit modes
  useEffect(() => {
    playerModelNodesRef.current.forEach((node) => {
      node.visible = viewMode === 'orbit';
    });
  }, [viewMode]);

  // Update controls auto-rotate
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate && viewMode === 'orbit';
      controlsRef.current.autoRotateSpeed = rotateSpeed;
    }
  }, [autoRotate, rotateSpeed, viewMode]);

  // Exploded view
  useEffect(() => {
    if (!loadedModelGroupRef.current) return;
    const progress = explodedProgress;

    originalMeshTransformsRef.current.forEach(({ pos }, mesh) => {
      if (progress <= 0.001) {
        mesh.position.copy(pos);
      } else {
        const outward = pos.clone().normalize();
        if (outward.lengthSq() < 0.01) outward.set(0, 1, 0);
        mesh.position.set(
          pos.x + outward.x * progress * 2.5,
          pos.y + outward.y * progress * 2.5,
          pos.z + outward.z * progress * 2.5
        );
      }
    });
  }, [explodedProgress]);

  // Material finish and wireframe
  useEffect(() => {
    if (!loadedModelGroupRef.current) return;

    originalMeshTransformsRef.current.forEach(({ origMat }, mesh) => {
      if (materialFinish === 'default' || (mesh.userData?.preservePropMaterial && materialFinish !== 'wireframe')) {
        mesh.material = origMat;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            if ('wireframe' in m) m.wireframe = wireframe;
          });
        } else if ('wireframe' in mesh.material) {
          mesh.material.wireframe = wireframe;
        }
      } else if (materialFinish === 'titanium') {
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: 0x8ea2be,
          metalness: 0.95,
          roughness: 0.18,
          clearcoat: 0.5,
          wireframe,
        });
      } else if (materialFinish === 'gold') {
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: 0xd4af37,
          metalness: 0.9,
          roughness: 0.15,
          clearcoat: 0.7,
          wireframe,
        });
      } else if (materialFinish === 'stealth') {
        mesh.material = new THREE.MeshStandardMaterial({
          color: 0x181a20,
          metalness: 0.3,
          roughness: 0.7,
          wireframe,
        });
      } else if (materialFinish === 'wireframe') {
        mesh.material = new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          wireframe: true,
        });
      }
    });
  }, [materialFinish, wireframe]);

  // Lighting preset
  useEffect(() => {
    const scene = sceneRef.current;
    const dir = dirLightRef.current;
    const hemi = hemiLightRef.current;
    if (!scene || !dir || !hemi) return;

    const spots = overheadSpotsRef.current;

    if (lightingPreset === 'standard') {
      scene.background = new THREE.Color(0x07090e);
      scene.fog = new THREE.FogExp2(0x07090e, 0.011);
      dir.color.setHex(0xffffff);
      dir.intensity = 1.95;
      hemi.color.setHex(0xdff0ff);
      hemi.groundColor.setHex(0x07090e);
      hemi.intensity = 0.84;
      spots.forEach((s, idx) => {
        s.color.setHex(idx === 0 ? 0xdbeafe : 0xf0f9ff);
        s.intensity = idx === 0 ? 58 : 62;
      });
    } else if (lightingPreset === 'alert') {
      scene.background = new THREE.Color(0x180508);
      scene.fog = new THREE.FogExp2(0x180508, 0.02);
      dir.color.setHex(0xff3344);
      dir.intensity = 1.25;
      hemi.color.setHex(0xff3344);
      hemi.groundColor.setHex(0x100003);
      hemi.intensity = 0.56;
      spots.forEach((s) => {
        s.color.setHex(0xff4455);
        s.intensity = 46;
      });
    } else if (lightingPreset === 'sterile') {
      scene.background = new THREE.Color(0x05131a);
      scene.fog = new THREE.FogExp2(0x05131a, 0.014);
      dir.color.setHex(0x67e8f9);
      dir.intensity = 2.05;
      hemi.color.setHex(0xa5f3fc);
      hemi.groundColor.setHex(0x021d28);
      hemi.intensity = 0.88;
      spots.forEach((s) => {
        s.color.setHex(0xa5f3fc);
        s.intensity = 64;
      });
    } else if (lightingPreset === 'amber') {
      scene.background = new THREE.Color(0x130b05);
      scene.fog = new THREE.FogExp2(0x130b05, 0.016);
      dir.color.setHex(0xfbbf24);
      dir.intensity = 1.75;
      hemi.color.setHex(0xfde68a);
      hemi.groundColor.setHex(0x1c1004);
      hemi.intensity = 0.72;
      spots.forEach((s) => {
        s.color.setHex(0xfde68a);
        s.intensity = 54;
      });
    }
    shadowDirtyRef.current = true;
  }, [lightingPreset]);

  // Camera presets
  useEffect(() => {
    if (cameraPresetTarget) {
      targetCamPosRef.current = new THREE.Vector3(...cameraPresetTarget.position);
      targetLookAtRef.current = new THREE.Vector3(...cameraPresetTarget.target);
    }
  }, [cameraPresetTarget]);

  return (
    <div
      data-sgx-omni-canvas="v2026.5"
      className="relative w-full h-full select-none overflow-hidden bg-[#07090e]"
    >
      {/* SGX Layer 0: Atmospheric Stage Backdrop */}
      <div
        data-sgx-layer="0-backdrop"
        className="absolute inset-0 z-0 pointer-events-none bg-[radial-gradient(circle_at_50%_35%,rgba(14,165,233,0.08),rgba(7,9,14,1)_72%)]"
      />

      {/* SGX Layer 1: Isolated WebGL Render Surface */}
      <div
        data-sgx-layer="1-webgl"
        ref={mountRef}
        className="absolute inset-0 z-10 w-full h-full cursor-crosshair touch-none"
      />

      {/* SGX Layer 2: Non-Interactive Spatial FX & Diegetic Telemetry */}
      <div data-sgx-layer="2-spatial-fx" className="absolute inset-0 z-20 pointer-events-none">
        {/* Reticle / Crosshair in First Person Walk Mode or Bot Control Mode */}
        {(viewMode === 'walk' || isBotControlMode) && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="relative flex items-center justify-center">
              <div className={`w-1.5 h-1.5 rounded-full ${isBotControlMode ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'}`} />
              <div className={`absolute w-6 h-6 rounded-full border ${isBotControlMode ? 'border-emerald-400/40' : 'border-cyan-400/30'}`} />
              <div className="absolute w-8 h-[1px] bg-cyan-400/20" />
              <div className="absolute h-8 w-[1px] bg-cyan-400/20" />
            </div>
          </div>
        )}

        {/* Minotaur Damage Red Flash Vignette */}
        {isBotControlMode && pilotUnitUi === 'minotaur' && minotaurCombatUi.minotaurHitFlash > 0.05 && (
          <div
            className="absolute inset-0 transition-opacity duration-75"
            style={{
              opacity: Math.min(0.55, minotaurCombatUi.minotaurHitFlash * 0.55),
              boxShadow: 'inset 0 0 110px 32px rgba(239, 68, 68, 0.85)',
            }}
          />
        )}

        {/* Live Frame Rate & Rendered Polygons HUD (Top-Right, direct DOM updates, zero React re-renders) */}
        <div className="absolute top-14 right-3.5 px-2.5 py-1.5 rounded-xl bg-neutral-950/85 border border-white/10 shadow-lg flex items-center gap-2.5 text-[11px] font-mono-code">
          <div className="flex items-center gap-1">
            <span className="text-neutral-400 uppercase tracking-wider text-[10px]">FPS</span>
            <span ref={fpsValueRef} className="font-bold tabular-nums text-emerald-400">
              --
            </span>
          </div>
          <span className="w-px h-3 bg-white/10" />
          <div className="flex items-center gap-1">
            <span className="text-neutral-400 uppercase tracking-wider text-[10px]">Polys</span>
            <span ref={polyValueRef} className="font-bold tabular-nums text-cyan-300">
              --
            </span>
          </div>
        </div>

        {/* Essential Top-Center Gameplay HUD (solid/alpha surfaces, zero backdrop-blur WebGL stalls) */}
        <div className="absolute top-14 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
          {isBotControlMode && pilotUnitUi === 'ball-bot' && (
            <div className="px-3.5 py-1 rounded-xl bg-neutral-950/90 border border-white/10 shadow-lg flex items-center gap-3 text-[11px] font-mono-code">
              <span className="text-[#38BDF8] font-bold">{raceSpeedUi} KM/H</span>
              <span className="w-px h-3 bg-white/10" />
              <span className="text-emerald-300 font-semibold">Vuelta {raceLapUi}</span>
              <span className="w-px h-3 bg-white/10" />
              <span className="text-amber-300 font-semibold">
                {raceOnTrackUi ? 'Esfera · Circuito' : 'Cuadrúpedo · Bahía'} · Boosts {raceBoostsUi}
              </span>
            </div>
          )}

          {isBotControlMode && pilotUnitUi === 'trash-man' && (
            <div className="px-3.5 py-1 rounded-xl bg-neutral-950/90 border border-white/10 shadow-lg flex items-center gap-3 text-[11px] font-mono-code">
              <span className="text-amber-300 font-semibold">Chatarra: {trashScrapChargesUi}</span>
              <span className="w-px h-3 bg-white/10" />
              <span className="text-[#38BDF8] font-semibold">Sala: {trashTotalCountUi}/5</span>
            </div>
          )}

          {/* Compact Single-Row Minotaur & Guardian Spire Combat HUD (minimal screen footprint) */}
          {isBotControlMode && pilotUnitUi === 'minotaur' && (() => {
            const showEnemyHud =
              minotaurCombatUi.playerInArena ||
              minotaurCombatUi.enemyCrumbled ||
              minotaurCombatUi.enemyHp < minotaurCombatUi.enemyMaxHp;
            const minoPct = Math.max(
              0,
              Math.min(100, (minotaurCombatUi.minotaurHp / Math.max(1, minotaurCombatUi.minotaurMaxHp)) * 100)
            );
            const enemyPct = Math.max(
              0,
              Math.min(100, (minotaurCombatUi.enemyHp / Math.max(1, minotaurCombatUi.enemyMaxHp)) * 100)
            );
            const sec = Math.max(
              0,
              minotaurCombatUi.victoryRecorded && minotaurCombatUi.victoryTimeSeconds !== null
                ? minotaurCombatUi.victoryTimeSeconds
                : minotaurCombatUi.fightElapsedSeconds
            );
            const m = Math.floor(sec / 60);
            const s = Math.floor(sec % 60);
            const d = Math.floor((sec * 10) % 10);
            const timeLabel = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
            const attemptsLabel =
              minotaurCombatUi.victoryRecorded && minotaurCombatUi.victoryAttempts !== null
                ? minotaurCombatUi.victoryAttempts
                : minotaurCombatUi.fightAttempts;

            return (
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`px-2.5 py-1 rounded-xl bg-neutral-950/88 border border-white/15 shadow-lg flex items-center gap-2.5 ${
                    showEnemyHud
                      ? 'w-[min(390px,calc(100vw-11rem))]'
                      : 'w-[min(190px,calc(100vw-11rem))]'
                  }`}
                >
                  {/* Minotaur Compact HP */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-[9px] font-mono-code font-bold leading-none mb-1">
                      <span className="text-sky-300 tracking-wider uppercase truncate">MINOTAUR</span>
                      <span
                        className={`tabular-nums shrink-0 ml-1 ${
                          minotaurCombatUi.minotaurHp <= 35 ? 'text-red-400' : 'text-sky-200'
                        }`}
                      >
                        {Math.round(minotaurCombatUi.minotaurHp)}/{minotaurCombatUi.minotaurMaxHp}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-150 ${
                          minotaurCombatUi.minotaurHp <= 35 ? 'bg-red-500' : 'bg-sky-400'
                        }`}
                        style={{ width: `${minoPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Guardian Spire Compact HP (Side-by-side) */}
                  {showEnemyHud && (
                    <>
                      <span className="w-px h-5 bg-white/15 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-[9px] font-mono-code font-bold leading-none mb-1">
                          <span
                            className={`uppercase truncate ${
                              minotaurCombatUi.enemyCrumbled ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            {minotaurCombatUi.enemyCrumbled ? 'DERRUMBADO' : 'SPIRE'}
                          </span>
                          <span
                            className={`tabular-nums shrink-0 ml-1 ${
                              minotaurCombatUi.enemyCrumbled ? 'text-amber-200' : 'text-emerald-200'
                            }`}
                          >
                            {minotaurCombatUi.enemyCrumbled
                              ? 'REDO'
                              : `${Math.round(minotaurCombatUi.enemyHp)}/${minotaurCombatUi.enemyMaxHp}`}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-neutral-800 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-150 ${
                              enemyPct <= 35 ? 'bg-orange-500' : 'bg-emerald-400'
                            }`}
                            style={{ width: `${enemyPct}%` }}
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Ultra-thin inline timer/attempts line when fighting */}
                {showEnemyHud && (
                  <div className="px-2 py-0.5 rounded-lg bg-neutral-950/75 border border-white/10 text-[9px] font-mono-code text-neutral-300 flex items-center gap-2 leading-none">
                    <span>
                      <strong className={minotaurCombatUi.victoryRecorded ? 'text-emerald-300' : 'text-amber-300'}>
                        {timeLabel}
                      </strong>
                    </span>
                    <span className="text-neutral-600">·</span>
                    <span>
                      Int. <strong className="text-amber-300">{attemptsLabel}</strong>
                    </span>
                  </div>
                )}

                {minotaurCombatUi.nearRedoButton && (
                  <div className="px-2.5 py-0.5 rounded-lg bg-emerald-950/90 border border-emerald-400/60 text-emerald-200 text-[10px] font-mono-code font-semibold shadow-lg">
                    REDO · Reaparecer Spire
                  </div>
                )}

                {!minotaurCombatUi.nearRedoButton && minotaurCombatUi.nearBrickFix && (
                  <div className="px-2.5 py-0.5 rounded-lg bg-sky-950/90 border border-sky-400/60 text-sky-200 text-[10px] font-mono-code font-semibold shadow-lg">
                    BRICK FIX · Reparar muros
                  </div>
                )}
              </div>
            );
          })()}

        {isBotControlMode && pilotUnitUi === 'ball-bot' && ballOnTeleporterUi && !raceOnTrackUi && (
          <div className="px-3.5 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/60 text-amber-200 text-[11px] font-mono-code font-semibold shadow-xl">
            Teleporter · Haz CLIC DERECHO para ir al Racecourse
          </div>
        )}

        {racingRoomLoadingUi && (
          <div className="px-3.5 py-1 rounded-xl bg-sky-950/90 border border-[#38BDF8]/50 text-[#38BDF8] text-[11px] font-mono-code shadow-lg">
            Cargando Racing Room...
          </div>
        )}

        {fallbackNotice && (
          <div className="px-3.5 py-1 rounded-xl bg-amber-950/90 border border-amber-500/50 text-amber-200 text-[11px] font-mono-code shadow-lg">
            {fallbackNotice}
          </div>
        )}
        </div>
      </div>

      {/* SGX Layer 3: System Alerts */}
      <div data-sgx-layer="3-hud-controls" className="absolute inset-0 z-30 pointer-events-none">
        {/* Load error message if any */}
        {loadError && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 pointer-events-auto bg-red-950/90 border border-red-500/40 text-red-200 px-4 py-2 rounded text-xs font-mono-code">
            {loadError}
          </div>
        )}
      </div>
    </div>
  );
};
