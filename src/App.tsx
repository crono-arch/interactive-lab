import React, { useState, useEffect, useCallback, useRef } from 'react';
import { LAB_MODELS, ModelItem } from './data/models';
import { LabCanvas, LightingPreset, MaterialFinish, CameraPreset, ViewMode, DoorAnimationStyle, RailState, RailController, WateringBotState, DockedUnitState, DeskSelectionState, PilotState, ControlMode, BotAttackMode } from './components/LabCanvas';
import { HeaderBar } from './components/HeaderBar';
import { BottomDock } from './components/BottomDock';
import { SpecsModal } from './components/SpecsModal';
import { ObjectivesPanel, ExperimentProgress } from './components/ObjectivesPanel';
import { StartupLoadingScreen, StartupLoadState } from './components/StartupLoadingScreen';
import { MobileControls } from './components/MobileControls';
import {
  CERTIFIABLE_UNIT_MAP,
  CertifiableUnitId,
  LabCertificationState,
  clearCertificationStorage,
  getCertifiedCount,
  isCertifiableUnitId,
  loadCertificationState,
  saveCertificationState,
} from './utils/certificationProgress';
import { sound } from './utils/audio';

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData?.mobile === true) return true;
  const ua = navigator.userAgent || '';
  const isMobileUa =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isMobileUa) return true;
  if (Boolean(window.matchMedia?.('(pointer: coarse)').matches)) return true;
  return navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) <= 900;
}

export const App: React.FC = () => {
  const [currentModel, setCurrentModel] = useState<ModelItem>(LAB_MODELS[0]);
  const [viewMode, setViewMode] = useState<ViewMode>('walk');
  const [respawnTrigger, setRespawnTrigger] = useState<number>(1);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('standard');
  const [materialFinish, setMaterialFinish] = useState<MaterialFinish>('default');
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [explodedProgress, setExplodedProgress] = useState<number>(0);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [rotateSpeed, setRotateSpeed] = useState<number>(1.0);
  const [doorOpen, setDoorOpen] = useState<boolean>(false);
  const [doorAnimationStyle, setDoorAnimationStyle] = useState<DoorAnimationStyle>('iris');
  const [cameraPresetTarget, setCameraPresetTarget] = useState<CameraPreset | null>(null);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [specsModalOpen, setSpecsModalOpen] = useState<boolean>(false);
  const [startupLoadState, setStartupLoadState] = useState<StartupLoadState>({
    ready: false,
    progress: 4,
    stage: 'Iniciando laboratorio',
    detail: 'Preparando motor gráfico 3D...',
  });
  const startupReadyRef = useRef<boolean>(false);
  startupReadyRef.current = startupLoadState.ready;

  // Rail State & Controller
  const [railState, setRailState] = useState<RailState>({
    isMoving: false,
    direction: 'idle',
    totalClicks: 0,
    currentProgress: 0,
    targetProgress: 0,
    holdingDirection: null,
  });
  const [wateringBotState, setWateringBotState] = useState<WateringBotState>({
    active: false,
    loading: false,
    docked: false,
    targetPulli: 'pulli-1',
  });
  const [ballBotState, setBallBotState] = useState<DockedUnitState>({
    active: false,
    loading: false,
    docked: false,
  });
  const [minotaurState, setMinotaurState] = useState<DockedUnitState>({
    active: false,
    loading: false,
    docked: false,
  });
  const [guardianSpireState, setGuardianSpireState] = useState<DockedUnitState>({
    active: false,
    loading: false,
    docked: false,
  });
  const [trashManState, setTrashManState] = useState<DockedUnitState>({
    active: false,
    loading: false,
    docked: false,
  });
  const [whiteBoardState, setWhiteBoardState] = useState<DockedUnitState>({
    active: false,
    loading: false,
    docked: false,
  });
  const [deskSelectionState, setDeskSelectionState] = useState<DeskSelectionState>({
    frontModelId: null,
    frontModelLabel: 'pulli-1',
    selectedTargetId: null,
    selectedTargetLabel: null,
    activeRoomId: null,
    activeRoomLabel: null,
  });
  const [pilotState, setPilotState] = useState<PilotState>({
    controlMode: 'lab',
    canUsePedestal: false,
    nearPedestal: false,
    spraying: false,
    attackMode: 'hose',
    targetsHit: 0,
    dummiesDown: 0,
    totalDummies: 3,
  });
  const pilotModeRef = useRef<ControlMode>('lab');
  const prevControlModeRef = useRef<ControlMode>('lab');
  pilotModeRef.current = pilotState.controlMode;
  const railControllerRef = useRef<RailController | null>(null);

  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() => detectMobileDevice());
  const manualMobileOverrideRef = useRef<boolean | null>(null);
  const [objectivesOpen, setObjectivesOpen] = useState<boolean>(() => !detectMobileDevice());

  const handleToggleMobileControls = useCallback(() => {
    sound.playClick(1000);
    setIsMobileDevice((prev) => {
      const next = !prev;
      manualMobileOverrideRef.current = next;
      if (next) {
        setObjectivesOpen(false);
      }
      return next;
    });
  }, []);

  // Automatically adapt controls when device type or touch input changes (unless manually overridden)
  useEffect(() => {
    const syncDevice = () => {
      if (manualMobileOverrideRef.current !== null) return;
      const detected = detectMobileDevice();
      setIsMobileDevice((prev) => {
        if (prev !== detected && detected) {
          setObjectivesOpen(false);
        }
        return detected;
      });
    };

    const coarseMq = window.matchMedia?.('(pointer: coarse)');
    const handlePointerDown = (e: PointerEvent) => {
      if (manualMobileOverrideRef.current !== null) return;
      if (e.pointerType === 'touch') {
        setIsMobileDevice((prev) => {
          if (!prev) setObjectivesOpen(false);
          return true;
        });
      }
    };

    coarseMq?.addEventListener?.('change', syncDevice);
    window.addEventListener('resize', syncDevice);
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      coarseMq?.removeEventListener?.('change', syncDevice);
      window.removeEventListener('resize', syncDevice);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);
  const [certificationState, setCertificationState] = useState<LabCertificationState>(() =>
    loadCertificationState()
  );
  const [experimentProgress, setExperimentProgress] = useState<ExperimentProgress>({
    doorOpened: false,
    selectedExperiment: false,
    usedPedestal: false,
    testedHose: false,
    testedBalloon: false,
    knockedDummy: false,
    returnedToLab: false,
  });

  useEffect(() => {
    saveCertificationState(certificationState);
  }, [certificationState]);

  const handleUnitCalibrated = useCallback((unitId: CertifiableUnitId) => {
    setCertificationState((prev) => {
      const rec = prev.units[unitId];
      return {
        ...prev,
        units: {
          ...prev.units,
          [unitId]: {
            ...rec,
            calibratedCount: rec.calibratedCount + 1,
          },
        },
      };
    });
  }, []);

  const handleResetCertifications = useCallback(() => {
    const empty = clearCertificationStorage();
    setCertificationState(empty);
    setExperimentProgress({
      doorOpened: false,
      selectedExperiment: false,
      usedPedestal: false,
      testedHose: false,
      testedBalloon: false,
      knockedDummy: false,
      returnedToLab: false,
    });
    sound.playClick(760);
  }, []);

  useEffect(() => {
    const exitedBot = prevControlModeRef.current === 'bot' && pilotState.controlMode === 'lab';
    prevControlModeRef.current = pilotState.controlMode;

    setExperimentProgress((prev) => {
      const next: ExperimentProgress = {
        doorOpened: prev.doorOpened || doorOpen,
        selectedExperiment:
          prev.selectedExperiment ||
          deskSelectionState.activeRoomId === 'water-bot-range' ||
          deskSelectionState.activeRoomId === 'training-room' ||
          deskSelectionState.activeRoomId === 'trash-collection' ||
          deskSelectionState.activeRoomId === 'racing-room' ||
          Boolean(deskSelectionState.selectedTargetId),
        usedPedestal: prev.usedPedestal || pilotState.controlMode === 'bot',
        testedHose:
          prev.testedHose ||
          (pilotState.controlMode === 'bot' &&
            ((pilotState.spraying && pilotState.attackMode === 'hose') || pilotState.targetsHit > 0)),
        testedBalloon:
          prev.testedBalloon ||
          (pilotState.controlMode === 'bot' && pilotState.attackMode === 'balloon'),
        knockedDummy:
          prev.knockedDummy ||
          pilotState.dummiesDown > 0 ||
          (pilotState.primaryCounterValue ?? 0) > 0,
        returnedToLab: prev.returnedToLab || exitedBot,
      };
      if (
        next.doorOpened === prev.doorOpened &&
        next.selectedExperiment === prev.selectedExperiment &&
        next.usedPedestal === prev.usedPedestal &&
        next.testedHose === prev.testedHose &&
        next.testedBalloon === prev.testedBalloon &&
        next.knockedDummy === prev.knockedDummy &&
        next.returnedToLab === prev.returnedToLab
      ) {
        return prev;
      }
      return next;
    });

    // Evaluate live 4-model trial progress & automatic browser-saved certification
    if (pilotState.controlMode === 'bot' && isCertifiableUnitId(pilotState.activeUnitId)) {
      const unitId = pilotState.activeUnitId;
      const spec = CERTIFIABLE_UNIT_MAP[unitId];
      const liveValue =
        unitId === 'watering-bot'
          ? pilotState.dummiesDown
          : unitId === 'minotaur'
            ? pilotState.minotaurEnemyDefeated
              ? 1
              : 0
            : unitId === 'ball-bot'
              ? Math.max(0, (pilotState.raceLap ?? 1) - 1)
              : pilotState.primaryCounterValue ?? 0;

      const clampedProgress = Math.max(0, Math.min(spec.targetCount, liveValue));

      setCertificationState((prev) => {
        const cur = prev.units[unitId];
        const reachedGoal = clampedProgress >= spec.targetCount;
        const nextBest = Math.max(cur.bestProgress, clampedProgress);
        const newlyCertified = !cur.certified && reachedGoal;

        if (!newlyCertified && nextBest === cur.bestProgress) {
          return prev;
        }

        const nextState: LabCertificationState = {
          ...prev,
          units: {
            ...prev.units,
            [unitId]: {
              ...cur,
              bestProgress: nextBest,
              certified: cur.certified || reachedGoal,
              certifiedAt: newlyCertified ? Date.now() : cur.certifiedAt,
            },
          },
        };

        if (newlyCertified) {
          const totalCertified = getCertifiedCount(nextState);
          if (totalCertified >= 4) {
            sound.playMasterFanfare();
          } else {
            sound.playCertificationChime();
          }
        }

        return nextState;
      });
    }
  }, [doorOpen, deskSelectionState, pilotState]);

  // Model statistics
  const [stats, setStats] = useState({
    polyCount: 0,
    meshCount: 0,
    vertexCount: 0,
    dimensions: 'Calculating...',
  });

  // Selected object info from raycasting
  const [selectedObjectName, setSelectedObjectName] = useState<string | null>(null);
  const [selectedObjectInfo, setSelectedObjectInfo] = useState<string | null>(null);

  const handleRespawnAtSpawn = useCallback(() => {
    setRespawnTrigger((v) => v + 1);
    sound.playClick(1200);
  }, []);

  const handleToggleViewMode = useCallback(() => {
    setViewMode((prev) => {
      const next = prev === 'walk' ? 'orbit' : 'walk';
      sound.playClick(1000);
      return next;
    });
  }, []);

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!startupReadyRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (pilotModeRef.current === 'bot') {
        if (e.key === 'm' || e.key === 'M') {
          handleToggleAudio();
        }
        return;
      }

      if (e.key === 'p' || e.key === 'P') {
        handleRespawnAtSpawn();
      } else if (e.key === 'v' || e.key === 'V') {
        handleToggleViewMode();
      } else if (e.key === 'r' || e.key === 'R') {
        handleRespawnAtSpawn();
      } else if (e.key === 'o' || e.key === 'O') {
        setDoorOpen((prev) => {
          sound.playDoorServo(!prev);
          return !prev;
        });
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleAudio();
      } else if (e.key === 'c' || e.key === 'C') {
        railControllerRef.current?.focusControlPanel();
      } else if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowLeft') {
        railControllerRef.current?.triggerStep('left');
      } else if (e.key === 'l' || e.key === 'L' || e.key === 'ArrowRight') {
        railControllerRef.current?.triggerStep('right');
      } else if (e.key === 'b' || e.key === 'B') {
        railControllerRef.current?.callWateringBot();
      } else if (e.key === 'f' || e.key === 'F') {
        if (!e.repeat) {
          railControllerRef.current?.startCalibrationHold('key');
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        railControllerRef.current?.stopCalibrationHold();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleRespawnAtSpawn, handleToggleViewMode]);

  const handleToggleAudio = () => {
    sound.enabled = !audioEnabled;
    setAudioEnabled(!audioEnabled);
    if (!audioEnabled) {
      sound.playClick(1000);
    }
  };

  const handleResetView = () => {
    sound.playClick(1100);
    if (currentModel.isEnvironment) {
      setCameraPresetTarget({
        name: 'Reset',
        position: [0, 4.0, 8.5],
        target: [0, 1.5, 0],
      });
    } else {
      setCameraPresetTarget({
        name: 'Reset',
        position: [3.5, 2.5, 3.5],
        target: [0, 0.8, 0],
      });
    }
  };

  const handleObjectSelected = (name: string, info: string) => {
    setSelectedObjectName(name);
    setSelectedObjectInfo(info);
  };

  return (
    <div className="relative w-screen h-screen bg-neutral-950 overflow-hidden font-sans select-none">
      {/* Top Header Information & Actions */}
      <HeaderBar
        currentModel={currentModel}
        stats={stats}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onResetView={handleRespawnAtSpawn}
        onOpenSpecsModal={() => {
          sound.playClick(1000);
          setSpecsModalOpen(true);
        }}
        viewMode={viewMode}
        onToggleViewMode={handleToggleViewMode}
        onRespawnAtSpawn={handleRespawnAtSpawn}
        pilotState={pilotState}
        onEnterBotControl={() => railControllerRef.current?.enterBotControlMode()}
        onExitBotControl={() => railControllerRef.current?.exitBotControlMode()}
        onResetDummies={() => railControllerRef.current?.resetTargetDummies()}
        mobileControlsEnabled={isMobileDevice}
        onToggleMobileControls={handleToggleMobileControls}
      />

      {/* Main 3D WebGL Canvas */}
      <div className="absolute inset-0 z-0">
        <LabCanvas
          currentModel={currentModel}
          viewMode={viewMode}
          onToggleViewMode={handleToggleViewMode}
          lightingPreset={lightingPreset}
          materialFinish={materialFinish}
          wireframe={wireframe}
          explodedProgress={explodedProgress}
          autoRotate={autoRotate}
          rotateSpeed={rotateSpeed}
          doorOpen={doorOpen}
          onSetDoorOpen={setDoorOpen}
          doorAnimationStyle={doorAnimationStyle}
          onToggleDoorAnimationStyle={() => setDoorAnimationStyle((s) => (s === 'downward' ? 'iris' : 'downward'))}
          cameraPresetTarget={cameraPresetTarget}
          onModelLoaded={setStats}
          onObjectSelected={handleObjectSelected}
          onClearCameraPreset={() => setCameraPresetTarget(null)}
          respawnTrigger={respawnTrigger}
          railControllerRef={railControllerRef}
          onRailStateChange={setRailState}
          onWateringBotStateChange={setWateringBotState}
          onBallBotStateChange={setBallBotState}
          onMinotaurStateChange={setMinotaurState}
          onGuardianSpireStateChange={setGuardianSpireState}
          onTrashManStateChange={setTrashManState}
          onWhiteBoardStateChange={setWhiteBoardState}
          onDeskSelectionStateChange={setDeskSelectionState}
          onPilotStateChange={setPilotState}
          certificationState={certificationState}
          onUnitCalibrated={handleUnitCalibrated}
          onStartupLoadStateChange={setStartupLoadState}
          mobileControlsEnabled={isMobileDevice}
        />
      </div>

      {/* Objectives & Certification Tracker (Adaptive for Desktop & Mobile Landscape) */}
      <ObjectivesPanel
        isOpen={objectivesOpen}
        onToggleOpen={() => setObjectivesOpen((v) => !v)}
        progress={experimentProgress}
        deskSelectionState={deskSelectionState}
        pilotState={pilotState}
        certificationState={certificationState}
        onResetCertifications={handleResetCertifications}
        isMobile={isMobileDevice}
      />

      {/* Sleek Ergonomic Bottom Dock (Collapsible, Zero Viewport Occlusion) */}
      <BottomDock
        currentModel={currentModel}
        lightingPreset={lightingPreset}
        onSelectLightingPreset={setLightingPreset}
        materialFinish={materialFinish}
        onSelectMaterialFinish={setMaterialFinish}
        wireframe={wireframe}
        onToggleWireframe={() => setWireframe((v) => !v)}
        explodedProgress={explodedProgress}
        onChangeExplodedProgress={setExplodedProgress}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        rotateSpeed={rotateSpeed}
        onChangeRotateSpeed={setRotateSpeed}
        doorOpen={doorOpen}
        onToggleDoor={() => setDoorOpen((v) => !v)}
        doorAnimationStyle={doorAnimationStyle}
        onToggleDoorAnimationStyle={() => setDoorAnimationStyle((s) => (s === 'downward' ? 'iris' : 'downward'))}
        onSelectCameraPreset={setCameraPresetTarget}
        onRespawnAtSpawn={handleRespawnAtSpawn}
        railState={railState}
        onTriggerRailStep={(dir) => railControllerRef.current?.triggerStep(dir)}
        onStartHoldRail={(dir) => railControllerRef.current?.startHold(dir)}
        onStopHoldRail={() => railControllerRef.current?.stopHold()}
        onFocusControlPanel={() => railControllerRef.current?.focusControlPanel()}
        wateringBotState={wateringBotState}
        onCallWateringBot={(pulliTarget) => railControllerRef.current?.callWateringBot(pulliTarget)}
        onDismissWateringBot={() => railControllerRef.current?.dismissWateringBot()}
        ballBotState={ballBotState}
        onCallBallBot={() => railControllerRef.current?.callBallBot()}
        onDismissBallBot={() => railControllerRef.current?.dismissBallBot()}
        minotaurState={minotaurState}
        onCallMinotaur={() => railControllerRef.current?.callMinotaur()}
        onDismissMinotaur={() => railControllerRef.current?.dismissMinotaur()}
        guardianSpireState={guardianSpireState}
        onCallGuardianSpire={() => railControllerRef.current?.callGuardianSpire()}
        onDismissGuardianSpire={() => railControllerRef.current?.dismissGuardianSpire()}
        trashManState={trashManState}
        onCallTrashMan={() => railControllerRef.current?.callTrashMan()}
        onDismissTrashMan={() => railControllerRef.current?.dismissTrashMan()}
        whiteBoardState={whiteBoardState}
        onCallWhiteBoard={() => railControllerRef.current?.callWhiteBoard()}
        onDismissWhiteBoard={() => railControllerRef.current?.dismissWhiteBoard()}
        onFocusWhiteBoard={() => railControllerRef.current?.focusWhiteBoard()}
        deskSelectionState={deskSelectionState}
        onSelectFrontModel={() => railControllerRef.current?.selectFrontModel()}
        onClearTargetSelection={() => railControllerRef.current?.clearTargetSelection()}
        pilotState={pilotState}
        onEnterBotControl={() => railControllerRef.current?.enterBotControlMode()}
        onExitBotControl={() => railControllerRef.current?.exitBotControlMode()}
        onSetBotAttackMode={(mode: BotAttackMode) => railControllerRef.current?.setBotAttackMode(mode)}
        onResetDummies={() => railControllerRef.current?.resetTargetDummies()}
        onDispenseTrashChute={() => railControllerRef.current?.dispenseTrashChute()}
        onTeleportBallBot={() => railControllerRef.current?.teleportBallBot()}
      />

      {/* Mobile Landscape Dual-Thumb Touch Controls ("Forma Doblado") */}
      <MobileControls
        enabled={isMobileDevice && startupLoadState.ready}
        viewMode={viewMode}
        pilotState={pilotState}
        onMove={(x, y, sprint) => railControllerRef.current?.setMobileMove(x, y, sprint)}
        onVertical={(v) => railControllerRef.current?.setMobileVertical(v)}
        onJump={() => railControllerRef.current?.triggerMobileJump()}
        onPrimaryDown={() => railControllerRef.current?.triggerMobilePrimaryDown()}
        onPrimaryUp={() => railControllerRef.current?.triggerMobilePrimaryUp()}
        onSecondary={() => railControllerRef.current?.triggerMobileSecondary()}
        onContextAction={() => railControllerRef.current?.triggerMobileContextAction()}
        onEnterBotControl={() => railControllerRef.current?.enterBotControlMode()}
      />

      {/* Technical Specifications Modal */}
      <SpecsModal
        model={currentModel}
        isOpen={specsModalOpen}
        onClose={() => setSpecsModalOpen(false)}
        selectedObjectName={selectedObjectName}
        selectedObjectInfo={selectedObjectInfo}
      />

      {/* Full-Screen Startup Loading Screen until 3D Lab is fully ready to walk */}
      <StartupLoadingScreen state={startupLoadState} />
    </div>
  );
};
