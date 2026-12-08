import React, { useState, useEffect } from 'react';
import { ModelItem } from '../data/models';
import { LightingPreset, MaterialFinish, CameraPreset, DoorAnimationStyle, RailState, WateringBotState, DockedUnitState, DeskSelectionState, PilotState, BotAttackMode } from './LabCanvas';
import { sound } from '../utils/audio';
import {
  Layers,
  Sun,
  Wrench,
  Camera,
  ChevronDown,
  ChevronUp,
  RotateCw,
  RotateCcw,
  DoorOpen,
  DoorClosed,
  Sliders,
  Navigation,
  ArrowLeft,
  ArrowRight,
  Focus,
  SlidersHorizontal,
  Bot,
  Crosshair,
  Gamepad2,
  LogOut,
  Droplets,
  CircleDot,
  Presentation,
} from 'lucide-react';

interface BottomDockProps {
  currentModel: ModelItem;
  lightingPreset: LightingPreset;
  onSelectLightingPreset: (preset: LightingPreset) => void;
  materialFinish: MaterialFinish;
  onSelectMaterialFinish: (finish: MaterialFinish) => void;
  wireframe: boolean;
  onToggleWireframe: () => void;
  explodedProgress: number;
  onChangeExplodedProgress: (val: number) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  rotateSpeed: number;
  onChangeRotateSpeed: (val: number) => void;
  doorOpen: boolean;
  onToggleDoor: () => void;
  doorAnimationStyle?: DoorAnimationStyle;
  onToggleDoorAnimationStyle?: () => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onRespawnAtSpawn?: () => void;
  railState?: RailState;
  onTriggerRailStep?: (dir: 'left' | 'right') => void;
  onStartHoldRail?: (dir: 'left' | 'right') => void;
  onStopHoldRail?: () => void;
  onFocusControlPanel?: () => void;
  wateringBotState?: WateringBotState;
  onCallWateringBot?: (pulliTarget?: 'pulli-1' | 'pulli-2') => void;
  onDismissWateringBot?: () => void;
  ballBotState?: DockedUnitState;
  onCallBallBot?: () => void;
  onDismissBallBot?: () => void;
  minotaurState?: DockedUnitState;
  onCallMinotaur?: () => void;
  onDismissMinotaur?: () => void;
  guardianSpireState?: DockedUnitState;
  onCallGuardianSpire?: () => void;
  onDismissGuardianSpire?: () => void;
  trashManState?: DockedUnitState;
  onCallTrashMan?: () => void;
  onDismissTrashMan?: () => void;
  whiteBoardState?: DockedUnitState;
  onCallWhiteBoard?: () => void;
  onDismissWhiteBoard?: () => void;
  onFocusWhiteBoard?: () => void;
  deskSelectionState?: DeskSelectionState;
  onSelectFrontModel?: () => void;
  onClearTargetSelection?: () => void;
  pilotState?: PilotState;
  onEnterBotControl?: () => void;
  onExitBotControl?: () => void;
  onSetBotAttackMode?: (mode: BotAttackMode) => void;
  onResetDummies?: () => void;
  onDispenseTrashChute?: () => void;
  onTeleportBallBot?: () => void;
}

type TabType = 'rail' | 'lighting' | 'tools' | 'camera';

export const BottomDock: React.FC<BottomDockProps> = ({
  currentModel,
  lightingPreset,
  onSelectLightingPreset,
  materialFinish,
  onSelectMaterialFinish,
  wireframe,
  onToggleWireframe,
  explodedProgress,
  onChangeExplodedProgress,
  autoRotate,
  onToggleAutoRotate,
  rotateSpeed,
  onChangeRotateSpeed,
  doorOpen,
  onToggleDoor,
  doorAnimationStyle = 'iris',
  onToggleDoorAnimationStyle,
  onSelectCameraPreset,
  onRespawnAtSpawn,
  railState,
  onTriggerRailStep,
  onStartHoldRail,
  onStopHoldRail,
  onFocusControlPanel,
  wateringBotState,
  onCallWateringBot,
  onDismissWateringBot,
  ballBotState,
  onCallBallBot,
  onDismissBallBot,
  minotaurState,
  onCallMinotaur,
  onDismissMinotaur,
  guardianSpireState,
  onCallGuardianSpire,
  onDismissGuardianSpire,
  trashManState,
  onCallTrashMan,
  onDismissTrashMan,
  whiteBoardState,
  onCallWhiteBoard,
  onDismissWhiteBoard,
  onFocusWhiteBoard,
  deskSelectionState,
  onSelectFrontModel,
  onClearTargetSelection,
  pilotState,
  onEnterBotControl,
  onExitBotControl,
  onSetBotAttackMode,
  onResetDummies,
  onDispenseTrashChute,
  onTeleportBallBot,
}) => {
  const [collapsed, setCollapsed] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('rail');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Camera presets for lab-compressed.glb / main level
  // Elevated camera height across all presets, with control panel preset at index 0
  const cameraPresets: CameraPreset[] = [
    { name: 'Panel de Control (Riel & Botones)', position: [19.2, 5.8, -0.65], target: [26.5, 3.0, -0.65] },
    { name: 'Data Slate (Highlight)', position: [22.8, 5.8, 3.2], target: [29.4, 3.2, 8.9] },
    { name: 'White Board (Luis O’Neill)', position: [1.2, 5.8, 5.65], target: [-6.16, 4.9, 5.65] },
    { name: 'player-spawn (Arrival)', position: [0.86, 5.8, 43.5], target: [0.86, 5.2, 30.0] },
    { name: 'Airlock Blast Gate', position: [1.17, 5.8, 18.0], target: [1.17, 4.6, 11.0] },
    { name: 'Central Diagnostics Desk', position: [20.0, 5.8, 4.0], target: [24.37, 2.4, -0.55] },
    { name: 'Cryo Stasis Tubes', position: [30.0, 5.8, 2.0], target: [37.0, 4.4, -2.0] },
    { name: 'Target Testing Bay', position: [10.5, 6.2, -38.0], target: [10.5, 4.2, -50.7] },
    { name: 'Facility Aerial Overview', position: [15.0, 38.0, 5.0], target: [15.0, 0, -10.0] },
  ];

  const handleTabClick = (tab: TabType) => {
    sound.playClick(1100);
    if (collapsed) setCollapsed(false);
    setActiveTab(tab);
  };

  // Collapsed state: keep viewport completely unobstructed (slim pilot bar during bot control, or single toggle chip in lab)
  if (collapsed) {
    return (
      <div className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2 max-w-[95vw]">
        {pilotState?.controlMode === 'bot' ? (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-neutral-950/75 backdrop-blur-md border border-white/10 shadow-xl">
            {pilotState.activeUnitId === 'ball-bot' ? (
              onTeleportBallBot && (
                <button
                  onClick={onTeleportBallBot}
                  className="px-2.5 py-1 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-white text-[11px] font-mono-code font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CircleDot className="w-3.5 h-3.5" />
                  <span>{pilotState.raceOnTrack ? 'Volver a Bahía [T]' : 'Ir al Circuito [T]'}</span>
                </button>
              )
            ) : (
              <>
                <button
                  onClick={() => onSetBotAttackMode?.('hose')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-code font-semibold cursor-pointer transition-colors ${
                    pilotState.attackMode === 'hose'
                      ? 'bg-cyan-600 text-white'
                      : 'bg-white/5 hover:bg-white/10 text-neutral-300'
                  }`}
                >
                  {pilotState.activeUnitId === 'minotaur'
                    ? '[1] Puño'
                    : pilotState.activeUnitId === 'trash-man'
                      ? '[1] Comer'
                      : '[1] Manguera'}
                </button>
                <button
                  onClick={() => onSetBotAttackMode?.('balloon')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-code font-semibold cursor-pointer transition-colors ${
                    pilotState.attackMode === 'balloon'
                      ? 'bg-sky-600 text-white'
                      : 'bg-white/5 hover:bg-white/10 text-neutral-300'
                  }`}
                >
                  {pilotState.activeUnitId === 'minotaur'
                    ? '[2] Ímpetu'
                    : pilotState.activeUnitId === 'trash-man'
                      ? `[2] Escupir (${pilotState.scrapCharges ?? 0})`
                      : '[2] Globo'}
                </button>
              </>
            )}
            {pilotState.activeUnitId === 'trash-man' && onDispenseTrashChute && (
              <button
                onClick={onDispenseTrashChute}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-sky-300 text-[11px] font-mono-code font-semibold cursor-pointer transition-colors"
              >
                Chute [E] ({pilotState.totalTrashCount ?? 1}/{pilotState.maxTrashCount ?? 5})
              </button>
            )}
            <button
              onClick={() => {
                sound.playClick(800);
                setCollapsed(false);
              }}
              title="Abrir panel completo [H]"
              className="px-2 py-1 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-cyan-300 text-[11px] font-mono-code flex items-center gap-1 cursor-pointer transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Panel [H]</span>
            </button>
          </div>
        ) : (
          <button
            onClick={() => {
              sound.playClick(800);
              setCollapsed(false);
            }}
            className="pointer-events-auto px-3.5 py-1.5 rounded-xl bg-neutral-950/70 hover:bg-neutral-900/90 text-neutral-200 hover:text-cyan-300 border border-white/10 shadow-xl text-[11px] font-mono-code font-medium flex items-center gap-2 cursor-pointer backdrop-blur-md transition-colors"
          >
            <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
            <span>Panel de Control [H]</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center pointer-events-none"
      style={{
        bottom: '14px',
        maxWidth: 'min(920px, 95vw)',
        width: '100%',
      }}
    >
      {/* Collapse Toggle Button */}
      <button
        onClick={() => {
          sound.playClick(800);
          setCollapsed(true);
        }}
        className="pointer-events-auto mb-1.5 px-3 py-1 rounded-xl bg-neutral-950/80 hover:bg-neutral-900 text-neutral-300 hover:text-cyan-300 border border-white/10 shadow-lg text-[11px] font-mono-code font-medium flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
      >
        <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
        <span>Ocultar Panel [H]</span>
      </button>

      {/* Main Glassmorphic Bottom Dock Container */}
      <div className="w-full bg-neutral-950/90 border border-white/10 rounded-2xl shadow-2xl backdrop-blur-xl pointer-events-auto overflow-hidden flex flex-col">
        {/* Dock Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 bg-white/[0.02]">
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => handleTabClick('rail')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'rail'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-white/5'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Riel y Bots</span>
            </button>

            <button
              onClick={() => handleTabClick('lighting')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'lighting'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-white/5'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Atmósfera</span>
            </button>

            <button
              onClick={() => handleTabClick('tools')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'tools'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-white/5'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Herramientas</span>
            </button>

            <button
              onClick={() => handleTabClick('camera')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'camera'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-white/5'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Cámara</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {onRespawnAtSpawn && (
              <button
                onClick={onRespawnAtSpawn}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10 text-[11px] font-mono-code font-medium flex items-center gap-1 cursor-pointer transition-colors"
                title="Volver al inicio [P]"
              >
                <Navigation className="w-3 h-3 text-cyan-400" />
                <span className="hidden sm:inline">Spawn [P]</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Panel Contents */}
        <div className="p-3.5 max-h-56 overflow-y-auto">
          {/* TAB 0: RAIL CAROUSEL & CONTROL PANEL */}
          {activeTab === 'rail' && (
            <div className="flex flex-col gap-3">
              {/* Header Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                <div className="flex items-center gap-2">
                  <div className={`w-2.5 h-2.5 rounded-full ${railState?.isMoving ? 'bg-cyan-400' : 'bg-neutral-500'}`} />
                  <span className="text-xs font-mono-code font-bold text-neutral-200 uppercase">
                    Recorrido Riel: start chain [Z:-8.5] ➔ end chain [Z:+5.3]
                  </span>
                  <span className="text-[10px] font-mono-code text-cyan-400 px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-800/40">
                    Bucle continuo con wrap a start chain
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {onFocusControlPanel && (
                    <button
                      onClick={() => {
                        sound.playClick(1000);
                        onFocusControlPanel();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/50 text-[11px] font-mono-code font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                      title="Orientar la cámara al panel de control [C]"
                    >
                      <Focus className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Orientar Perspectiva al Panel [C]</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Central interactive buttons grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
                {/* Left Button */}
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onStartHoldRail?.('left');
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault();
                    onStopHoldRail?.();
                  }}
                  onPointerLeave={() => {
                    onStopHoldRail?.();
                  }}
                  className={`p-3.5 rounded-xl border flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-all select-none active:scale-95 ${
                    railState?.holdingDirection === 'left' || railState?.direction === 'left'
                      ? 'bg-cyan-950 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.4)] text-cyan-200'
                      : 'bg-neutral-900/80 hover:bg-neutral-900 border-neutral-700/80 text-neutral-200 hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm tracking-wide font-mono-code">
                    <ArrowLeft className="w-4 h-4 text-cyan-400" />
                    <span>« IZQUIERDA [J]</span>
                  </div>
                  <div className="text-[10px] text-neutral-400 font-mono-code">
                    Hacia start chain (~1.2s/paso)
                  </div>
                  <div className="text-[9px] text-cyan-400/80 font-mono-code">
                    Clic o mantener pulsado
                  </div>
                </button>

                {/* Center Live Status Monitor */}
                <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800 flex flex-col justify-center items-center text-center space-y-1">
                  <div className="text-[10px] font-mono-code uppercase text-neutral-400 font-semibold tracking-wider">
                    Estado Dinámico del Riel
                  </div>
                  <div className="text-xs font-mono-code font-bold text-neutral-100 flex items-center gap-1.5">
                    {railState?.isMoving ? (
                      <span className="text-cyan-400 flex items-center gap-1">
                        Desplazando en dirección {railState.direction === 'right' ? 'Derecha ▶' : '◀ Izquierda'}
                      </span>
                    ) : (
                      <span className="text-neutral-400">Riel en Reposo (Listo)</span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-code text-cyan-300">
                    Clics contabilizados: <span className="font-bold text-white text-xs">{railState?.totalClicks ?? 0}</span>
                    <span className="text-neutral-400 text-[10px] ml-1.5">(1.2s continuo = 1 clic)</span>
                  </div>
                  <div className="text-[10px] text-neutral-400 font-mono-code">
                    Objetos en riel: lab-tube (1, 3) y pulli (1, 2, 3)
                  </div>
                </div>

                {/* Right Button */}
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onStartHoldRail?.('right');
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault();
                    onStopHoldRail?.();
                  }}
                  onPointerLeave={() => {
                    onStopHoldRail?.();
                  }}
                  className={`p-3.5 rounded-xl border flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-all select-none active:scale-95 ${
                    railState?.holdingDirection === 'right' || railState?.direction === 'right'
                      ? 'bg-cyan-950 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.4)] text-cyan-200'
                      : 'bg-neutral-900/80 hover:bg-neutral-900 border-neutral-700/80 text-neutral-200 hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm tracking-wide font-mono-code">
                    <span>DERECHA » [L]</span>
                    <ArrowRight className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="text-[10px] text-neutral-400 font-mono-code">
                    Hacia end chain (~1.2s/paso)
                  </div>
                  <div className="text-[9px] text-cyan-400/80 font-mono-code">
                    Clic o mantener pulsado
                  </div>
                </button>
              </div>

              {/* Watering Bot -> Single Pulli Call Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900/75 border border-neutral-800">
                <div className="flex items-center gap-2">
                  <Bot className={`w-4 h-4 ${wateringBotState?.active ? 'text-[#38BDF8]' : 'text-cyan-400'}`} />
                  <div className="flex flex-col">
                    <span className="text-[11px] font-mono-code font-bold text-neutral-100">
                      Watering Bot ➔ {wateringBotState?.targetPulli ?? 'pulli-1'} (1 solo pulli)
                    </span>
                    <span className="text-[10px] font-mono-code text-neutral-400">
                      {wateringBotState?.loading
                        ? 'Cargando watering bot.glb...'
                        : wateringBotState?.active
                          ? wateringBotState.docked
                            ? `Acoplado a ${wateringBotState.targetPulli} · Sigue el riel sin rotar`
                            : `Acercándose a ${wateringBotState.targetPulli}...`
                          : 'Disponible para acoplar a un pulli del riel [B]'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {(['pulli-1', 'pulli-2'] as const).map((pulliId) => {
                    const isSelected = (wateringBotState?.targetPulli ?? 'pulli-1') === pulliId;
                    return (
                      <button
                        key={pulliId}
                        onClick={() => onCallWateringBot?.(pulliId)}
                        className={`px-2 py-1 rounded-md text-[10px] font-mono-code font-semibold border cursor-pointer transition-colors ${
                          isSelected && wateringBotState?.active
                            ? 'bg-emerald-500/20 border-emerald-400 text-[#38BDF8]'
                            : isSelected
                              ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-300'
                              : 'bg-neutral-800/80 border-neutral-700 text-neutral-300 hover:border-cyan-500/50 hover:text-cyan-300'
                        }`}
                        title={`Mover Watering Bot a ${pulliId}`}
                      >
                        {pulliId}
                      </button>
                    );
                  })}

                  <button
                    onClick={() => onCallWateringBot?.()}
                    className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-mono-code font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Llamar Watering Bot o cambiar al siguiente pulli [B]"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>
                      {wateringBotState?.active
                        ? `Siguiente (${wateringBotState.targetPulli === 'pulli-1' ? 'pulli-2' : 'pulli-1'}) [B]`
                        : 'Call Watering Bot [B]'}
                    </span>
                  </button>

                  {wateringBotState?.active && onDismissWateringBot && (
                    <button
                      onClick={onDismissWateringBot}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 text-[10px] font-mono-code cursor-pointer transition-colors"
                    >
                      Retirar
                    </button>
                  )}
                </div>
              </div>

              {/* Ball Bot -> pulli-2 & Minotaur -> lab-tube.3 Station Docking Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* Ball Bot -> pulli-2 */}
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900/75 border border-neutral-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <CircleDot className={`w-4 h-4 shrink-0 ${ballBotState?.active ? 'text-sky-400' : 'text-neutral-400'}`} />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-mono-code font-bold text-neutral-100 truncate">
                        Ball Bot ➔ pulli-2
                      </span>
                      <span className="text-[10px] font-mono-code text-neutral-400 truncate">
                        {ballBotState?.loading
                          ? 'Cargando ball bot.glb...'
                          : ballBotState?.active
                            ? ballBotState.docked
                              ? 'Acoplado a pulli-2 · Sigue el riel'
                              : 'Acercándose a pulli-2...'
                            : 'Disponible para acoplar a pulli-2'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onCallBallBot?.()}
                      className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-mono-code font-bold cursor-pointer transition-colors"
                      title="Llamar Ball Bot a pulli-2"
                    >
                      {ballBotState?.active ? 'Re-llamar' : 'Llamar a pulli-2'}
                    </button>
                    {ballBotState?.active && onDismissBallBot && (
                      <button
                        onClick={onDismissBallBot}
                        className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 text-[10px] font-mono-code cursor-pointer transition-colors"
                      >
                        Retirar
                      </button>
                    )}
                  </div>
                </div>

                {/* Minotaur -> lab-tube.3 */}
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900/75 border border-neutral-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <Layers className={`w-4 h-4 shrink-0 ${minotaurState?.active ? 'text-[#38BDF8]' : 'text-neutral-400'}`} />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-mono-code font-bold text-neutral-100 truncate">
                        Minotaur ➔ lab-tube.3
                      </span>
                      <span className="text-[10px] font-mono-code text-neutral-400 truncate">
                        {minotaurState?.loading
                          ? 'Cargando minotaur.glb...'
                          : minotaurState?.active
                            ? minotaurState.docked
                              ? 'Dentro de lab-tube.3 · Sigue el riel'
                              : 'Entrando en lab-tube.3...'
                            : 'Disponible para enviar a lab-tube.3'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onCallMinotaur?.()}
                      className="px-2.5 py-1 rounded-lg bg-lime-600 hover:bg-lime-500 text-neutral-950 text-[10px] font-mono-code font-bold cursor-pointer transition-colors"
                      title="Llamar Minotaur a lab-tube.3"
                    >
                      {minotaurState?.active ? 'Re-llamar' : 'Llamar a lab-tube.3'}
                    </button>
                    {minotaurState?.active && onDismissMinotaur && (
                      <button
                        onClick={onDismissMinotaur}
                        className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 text-[10px] font-mono-code cursor-pointer transition-colors"
                      >
                        Retirar
                      </button>
                    )}
                  </div>
                </div>

                {/* Trash-Man -> pulli-3 */}
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900/75 border border-neutral-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bot className={`w-4 h-4 shrink-0 ${trashManState?.active ? 'text-amber-400' : 'text-neutral-400'}`} />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-mono-code font-bold text-neutral-100 truncate">
                        Trash-Man ➔ pulli-3
                      </span>
                      <span className="text-[10px] font-mono-code text-neutral-400 truncate">
                        {trashManState?.loading
                          ? 'Cargando trash man.glb...'
                          : trashManState?.active
                            ? trashManState.docked
                              ? 'Acoplado a pulli-3 · Sigue el riel'
                              : 'Acercándose a pulli-3...'
                            : 'Disponible para acoplar a pulli-3'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onCallTrashMan?.()}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-[10px] font-mono-code font-bold cursor-pointer transition-colors"
                      title="Llamar Trash-Man a pulli-3"
                    >
                      {trashManState?.active ? 'Re-llamar' : 'Llamar a pulli-3'}
                    </button>
                    {trashManState?.active && onDismissTrashMan && (
                      <button
                        onClick={onDismissTrashMan}
                        className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 text-[10px] font-mono-code cursor-pointer transition-colors"
                      >
                        Retirar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* White Board -> white board spawner */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900/75 border border-neutral-800">
                <div className="flex items-center gap-2 min-w-0">
                  <Presentation className={`w-4 h-4 shrink-0 ${whiteBoardState?.active ? 'text-cyan-400' : 'text-neutral-400'}`} />
                  <div className="flex flex-col min-w-0">
                    <span className="text-[11px] font-mono-code font-bold text-neutral-100 truncate">
                      White Board ➔ white board spawner
                    </span>
                    <span className="text-[10px] font-mono-code text-neutral-400 truncate">
                      {whiteBoardState?.loading
                        ? 'Cargando white board.glb...'
                        : whiteBoardState?.active
                          ? 'Activo en el laboratorio · Perfil Luis A. O’Neill Echevarría'
                          : 'Disponible para llamar al laboratorio'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onCallWhiteBoard?.()}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-mono-code font-bold cursor-pointer transition-colors"
                    title="Llamar white board.glb a white board spawner"
                  >
                    {whiteBoardState?.active ? 'Re-llamar White Board' : 'Llamar White Board'}
                  </button>
                  {onFocusWhiteBoard && (
                    <button
                      onClick={() => onFocusWhiteBoard()}
                      className="px-2.5 py-1 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/50 text-[10px] font-mono-code font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Enfocar cámara frente al White Board"
                    >
                      <Focus className="w-3 h-3 text-cyan-400" />
                      <span>Ver Pizarra</span>
                    </button>
                  )}
                  {whiteBoardState?.active && onDismissWhiteBoard && (
                    <button
                      onClick={onDismissWhiteBoard}
                      className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 text-[10px] font-mono-code cursor-pointer transition-colors"
                    >
                      Retirar
                    </button>
                  )}
                </div>
              </div>

              {/* Desk Target Selection Bar ("botón de selección en la mesa -> cuarto correspondiente") */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-neutral-900/75 border border-neutral-800">
                <div className="flex items-center gap-2">
                  <Crosshair
                    className={`w-4 h-4 ${
                      deskSelectionState?.activeRoomId
                        ? 'text-[#38BDF8]'
                        : deskSelectionState?.selectedTargetId
                          ? 'text-amber-400'
                          : 'text-neutral-400'
                    }`}
                  />
                  <div className="flex flex-col">
                    <span className="text-[11px] font-mono-code font-bold text-neutral-100">
                      Frente a mesa: <span className="text-cyan-300">{deskSelectionState?.frontModelLabel ?? 'Ninguno'}</span>
                    </span>
                    <span className="text-[10px] font-mono-code text-neutral-400">
                      {deskSelectionState?.activeRoomLabel
                        ? `Objetivo: ${deskSelectionState.selectedTargetLabel} · Sala activa: ${deskSelectionState.activeRoomLabel}`
                        : deskSelectionState?.selectedTargetLabel
                          ? `Objetivo: ${deskSelectionState.selectedTargetLabel} · Sin cuarto asignado (Sala vacía)`
                          : 'Sin modelo seleccionado · Sala de pruebas vacía'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onSelectFrontModel?.()}
                    className={`px-3 py-1 rounded-lg text-[11px] font-mono-code font-bold flex items-center gap-1.5 cursor-pointer transition-colors border ${
                      deskSelectionState?.selectedTargetId &&
                      deskSelectionState.selectedTargetId === deskSelectionState.frontModelId
                        ? 'bg-emerald-600/25 hover:bg-emerald-600/35 border-emerald-400 text-[#38BDF8]'
                        : 'bg-cyan-600 hover:bg-cyan-500 border-cyan-400/50 text-white'
                    }`}
                    title="Usar botón de selección en la mesa para elegir el modelo frente a la mesa [F]"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>
                      {deskSelectionState?.selectedTargetId &&
                      deskSelectionState.selectedTargetId === deskSelectionState.frontModelId
                        ? 'Quitar Selección [F]'
                        : 'Botón Selección Mesa [F]'}
                    </span>
                  </button>

                  {deskSelectionState?.selectedTargetId && onClearTargetSelection && (
                    <button
                      onClick={onClearTargetSelection}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 text-[10px] font-mono-code cursor-pointer transition-colors"
                    >
                      Vaciar Sala
                    </button>
                  )}
                </div>
              </div>

              {/* Control Pedestal Bar: Take Control of Generated Model / Return to Lab leaving model behind */}
              {(pilotState?.canUsePedestal || pilotState?.controlMode === 'bot') && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border ${
                    pilotState.controlMode === 'bot'
                      ? 'bg-emerald-950/45 border-emerald-500/60'
                      : 'bg-neutral-900/85 border-emerald-700/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {pilotState.controlMode === 'bot' ? (
                      <Droplets className="w-4 h-4 text-cyan-400" />
                    ) : (
                      <Gamepad2 className="w-4 h-4 text-[#38BDF8]" />
                    )}
                    <div className="flex flex-col">
                      <span className="text-[11px] font-mono-code font-bold text-neutral-100">
                        {pilotState.controlMode === 'bot'
                          ? pilotState.activeUnitId === 'minotaur'
                            ? `Control Pedestal: Minotaur · Impactos: ${pilotState.targetsHit} · Bloques: ${pilotState.primaryCounterValue ?? 0}/${pilotState.primaryCounterTotal ?? 3}`
                            : pilotState.activeUnitId === 'trash-man'
                              ? `Control Pedestal: Trash-Man · Chatarra: ${pilotState.scrapCharges ?? 0} · En Sala: ${pilotState.totalTrashCount ?? 1}/${pilotState.maxTrashCount ?? 5} · Eliminados: ${pilotState.primaryCounterValue ?? 0}`
                              : pilotState.activeUnitId === 'ball-bot'
                                ? `Control Pedestal: Ball Bot · ${pilotState.raceOnTrack ? 'Circuito' : 'Bahía'} · Vuelta: ${pilotState.raceLap ?? 1} · Boosts: ${pilotState.raceBoosts ?? 0}`
                                : `Control Pedestal Activo · Impactos: ${pilotState.targetsHit} · Abatidos: ${pilotState.dummiesDown}/${pilotState.totalDummies || 3}`
                          : pilotState.activeUnitId === 'minotaur'
                            ? 'Control Pedestal Listo · Minotaur generado en training room2'
                            : pilotState.activeUnitId === 'trash-man'
                              ? 'Control Pedestal Listo · Trash-Man generado en trash collection'
                              : pilotState.activeUnitId === 'ball-bot'
                                ? 'Control Pedestal Listo · Ball Bot generado en racing room'
                                : 'Control Pedestal Listo · Watering Bot generado en water-bot-range'}
                      </span>
                      <span className="text-[10px] font-mono-code text-neutral-400">
                        {pilotState.controlMode === 'bot'
                          ? pilotState.activeUnitId === 'minotaur'
                            ? 'WASD Mover · Shift Correr · Clic/G Puño · Clic Der/F Ímpetu · [E] Redo/Brick Fix · [R] Reiniciar'
                            : pilotState.activeUnitId === 'trash-man'
                              ? 'WASD Mover · Mouse Apuntar · Clic/G Comer Basura (+1 Chatarra) · Clic Der/F Escupir al Scrap Hole · [E] Sacar de Trash Chute (máx. 5)'
                              : pilotState.activeUnitId === 'ball-bot'
                                ? 'WASD Rodar · Mouse Girar · Shift/Clic Turbo · Space Saltar · Sobre Teleporter + Clic Der: Racecourse · [T] Volver Bahía · [R] Reiniciar'
                                : 'WASD Volar · Mouse Apuntar · Clic/G Atacar · Clic Der/F Globo · [1]/[2]/Tab Cambiar · [R] Reiniciar · Space/Shift Altura'
                          : pilotState.nearPedestal
                            ? 'Estás frente al pedestal: presiona [E] o haz clic para pilotar el modelo'
                            : 'Haz clic en el Control Pedestal junto a la ventana o usa el botón para tomar el control'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {pilotState.controlMode === 'bot' ? (
                      <>
                        {pilotState.activeUnitId === 'ball-bot' ? (
                          onTeleportBallBot && (
                            <button
                              onClick={onTeleportBallBot}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white border border-sky-400/70 text-[11px] font-mono-code font-bold flex items-center gap-1 cursor-pointer transition-colors"
                              title="Teletransportar entre la Bahía y el Circuito de Carreras [T]"
                            >
                              <CircleDot className="w-3.5 h-3.5" />
                              <span>
                                {pilotState.raceOnTrack
                                  ? 'Volver a Bahía [T]'
                                  : 'Teleporter Pista [T]'}
                              </span>
                            </button>
                          )
                        ) : (
                          <>
                            <button
                              onClick={() => onSetBotAttackMode?.('hose')}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono-code font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                                pilotState.attackMode === 'hose'
                                  ? 'bg-cyan-600 border-cyan-400 text-white shadow-sm'
                                  : 'bg-neutral-900/80 hover:bg-neutral-800 border-neutral-700 text-neutral-300'
                              }`}
                              title="Modo primario [1]"
                            >
                              <Droplets className="w-3.5 h-3.5" />
                              <span>
                                {pilotState.activeUnitId === 'minotaur'
                                  ? '1 · Tirar Puño'
                                  : pilotState.activeUnitId === 'trash-man'
                                    ? '1 · Comer Basura'
                                    : '1 · Manguera Alta Presión'}
                              </span>
                            </button>

                            <button
                              onClick={() => onSetBotAttackMode?.('balloon')}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono-code font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                                pilotState.attackMode === 'balloon'
                                  ? 'bg-sky-600 border-sky-400 text-white shadow-sm'
                                  : 'bg-neutral-900/80 hover:bg-neutral-800 border-neutral-700 text-neutral-300'
                              }`}
                              title="Modo secundario [2]"
                            >
                              <CircleDot className="w-3.5 h-3.5" />
                              <span>
                                {pilotState.activeUnitId === 'minotaur'
                                  ? '2 · Avanzar con Ímpetu'
                                  : pilotState.activeUnitId === 'trash-man'
                                    ? `2 · Escupir Chatarra (${pilotState.scrapCharges ?? 0})`
                                    : '2 · Globo de Agua'}
                              </span>
                            </button>
                          </>
                        )}

                        {pilotState.activeUnitId === 'trash-man' && onDispenseTrashChute && (
                          <button
                            onClick={onDispenseTrashChute}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-900/80 hover:bg-sky-800 text-[#38BDF8] border border-[#38BDF8]/60 text-[11px] font-mono-code font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            title="Sacar cubo de basura del trash chute [E] (máx. 5)"
                          >
                            <span>Trash Chute [E] ({pilotState.totalTrashCount ?? 1}/{pilotState.maxTrashCount ?? 5})</span>
                          </button>
                        )}

                        {onResetDummies && (
                          <button
                            onClick={onResetDummies}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-[11px] font-mono-code font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            title="Reiniciar elementos de la sala [R]"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>
                              {pilotState.activeUnitId === 'minotaur'
                                ? 'Reiniciar Bloques [R]'
                                : pilotState.activeUnitId === 'trash-man'
                                  ? 'Reiniciar Basura [R]'
                                  : pilotState.activeUnitId === 'ball-bot'
                                    ? 'Reiniciar Carrera [R]'
                                    : 'Reiniciar Blancos [R]'}
                            </span>
                          </button>
                        )}

                        <button
                          onClick={onExitBotControl}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white border border-amber-400/60 text-[11px] font-mono-code font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Volver al Lab (Dejar Modelo)</span>
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={onEnterBotControl}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/60 text-[11px] font-mono-code font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Gamepad2 className="w-3.5 h-3.5" />
                        <span>Usar Control Pedestal [E]</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Information Footnote */}
              <div className="text-[10px] font-mono-code text-neutral-400 bg-neutral-900/50 px-3 py-1.5 rounded-lg border border-neutral-800/80 flex items-center justify-between">
                <span>
                  Panel físico en la mesa: Izquierda, Selección (centro) y Derecha. Al seleccionar el modelo frente a la mesa se abre su cuarto correspondiente.
                </span>
                <span className="text-cyan-400 font-semibold hidden sm:inline">
                  Velocidad: ~1.2 segundos / paso
                </span>
              </div>
            </div>
          )}

          {/* TAB 1: ATMOSPHERE & GATES */}
          {activeTab === 'lighting' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] font-mono-code uppercase text-neutral-400 mb-2 font-semibold">
                  Lighting Atmosphere Preset
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'standard', name: 'Daylight 5500K', desc: 'Neutral scientific spectrum', color: '#38bdf8' },
                    { id: 'alert', name: 'Quarantine Red Alert', desc: 'Emergency hazard alarm pulse', color: '#ef4444' },
                    { id: 'sterile', name: 'Sterile Bio-Cyan', desc: 'High-contrast ultraviolet cyan', color: '#06b6d4' },
                    { id: 'amber', name: 'Sub-Atomic Amber', desc: 'Resonant low-power energy glow', color: '#f59e0b' },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        sound.playClick(1000);
                        onSelectLightingPreset(preset.id as LightingPreset);
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                        lightingPreset === preset.id
                          ? 'bg-neutral-900 border-cyan-500 shadow-md ring-1 ring-cyan-500/40'
                          : 'bg-neutral-900/50 border-neutral-800 hover:bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preset.color }} />
                        <span className="text-xs font-semibold text-neutral-100">{preset.name}</span>
                      </div>
                      <div className="text-[10px] text-neutral-400 mt-1">{preset.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Airlock Gates / Interactive Elements */}
              <div>
                <div className="text-[11px] font-mono-code uppercase text-neutral-400 mb-2 font-semibold">
                  Airlock Bulkhead & Sub-Systems
                </div>
                <div className="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-neutral-100">Puerta Principal Sci-Fi (5 Paneles)</div>
                      <div className="text-[10px] text-neutral-400">
                        Estado: {doorOpen ? 'ABIERTA / DESPRESURIZADA' : 'SELLADA HERMÉTICAMENTE'}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        sound.playDoorServo(!doorOpen);
                        onToggleDoor();
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                        doorOpen
                          ? 'bg-amber-600 hover:bg-amber-500 text-white'
                          : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                      }`}
                    >
                      {doorOpen ? <DoorOpen className="w-3.5 h-3.5" /> : <DoorClosed className="w-3.5 h-3.5" />}
                      <span>{doorOpen ? 'Cerrar Compuerta [E]' : 'Abrir Compuerta [E]'}</span>
                    </button>
                  </div>

                  {onToggleDoorAnimationStyle && (
                    <div className="flex items-center justify-between pt-1 border-t border-neutral-800/80">
                      <span className="text-[10px] text-neutral-400">Modo de Animación:</span>
                      <button
                        onClick={onToggleDoorAnimationStyle}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
                      >
                        {doorAnimationStyle === 'iris' ? 'Mecánica Sci-Fi (Iris 5 Paneles)' : 'Descenso al Suelo (Bajando)'}
                      </button>
                    </div>
                  )}

                  <div className="text-[10px] text-cyan-400/80 pt-1 border-t border-neutral-800">
                    Sensor: La puerta principal se activa y abre automáticamente cuando el jugador toca el &quot;trigger_box&quot;.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INSPECTION TOOLS */}
          {activeTab === 'tools' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {/* Exploded View Slider */}
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-neutral-200 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-cyan-400" />
                    Exploded Sub-Assemblies
                  </span>
                  <span className="text-[11px] font-mono-code text-cyan-400 font-bold">
                    {Math.round(explodedProgress * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={explodedProgress}
                  onChange={(e) => onChangeExplodedProgress(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <div className="text-[10px] text-neutral-400 mt-1">
                  Separates meshes outward to expose internal geometry.
                </div>
              </div>

              {/* Turntable Auto-Rotate */}
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-neutral-200 flex items-center gap-1.5">
                    <RotateCw className="w-3.5 h-3.5 text-cyan-400" />
                    Turntable Rotation
                  </span>
                  <button
                    onClick={() => {
                      sound.playClick(950);
                      onToggleAutoRotate();
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono-code font-bold cursor-pointer uppercase ${
                      autoRotate ? 'bg-cyan-600 text-white' : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {autoRotate ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  {[0.5, 1.0, 2.0, 4.0].map((spd) => (
                    <button
                      key={spd}
                      onClick={() => {
                        sound.playClick(800);
                        onChangeRotateSpeed(spd);
                      }}
                      className={`flex-1 py-1 rounded text-[10px] font-mono-code cursor-pointer ${
                        rotateSpeed === spd ? 'bg-cyan-500/30 text-cyan-300 font-bold' : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Wireframe & Finish */}
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-neutral-200 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                    Material Finishes
                  </span>
                  <button
                    onClick={() => {
                      sound.playClick(900);
                      onToggleWireframe();
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono-code font-bold cursor-pointer uppercase ${
                      wireframe ? 'bg-cyan-600 text-white' : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {wireframe ? 'Wireframe: ON' : 'Wireframe'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'default', label: 'Factory Default' },
                    { id: 'titanium', label: 'Titanium Anodized' },
                    { id: 'gold', label: 'Brushed Gold' },
                    { id: 'stealth', label: 'Stealth Matte' },
                  ].map((fin) => (
                    <button
                      key={fin.id}
                      onClick={() => {
                        sound.playClick(1000);
                        onSelectMaterialFinish(fin.id as MaterialFinish);
                      }}
                      className={`px-2 py-1 rounded text-[10px] truncate text-left cursor-pointer transition-colors ${
                        materialFinish === fin.id
                          ? 'bg-cyan-600/30 text-cyan-300 border border-cyan-500/40 font-semibold'
                          : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                      }`}
                    >
                      {fin.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CAMERA ANGLES */}
          {activeTab === 'camera' && (
            <div className="space-y-2">
              <div className="text-[11px] font-mono-code uppercase text-neutral-400 font-semibold">
                Facility Vantage Points (Camera Altitude Elevated)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {cameraPresets.map((preset) => (
                  <button
                    key={preset.name}
                    onClick={() => {
                      sound.playClick(1200);
                      onSelectCameraPreset(preset);
                    }}
                    className="p-2.5 rounded-xl bg-neutral-900/60 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 text-left cursor-pointer transition-all group"
                  >
                    <div className="text-xs font-semibold text-neutral-100 group-hover:text-cyan-400 transition-colors line-clamp-1">
                      {preset.name}
                    </div>
                    <div className="text-[10px] font-mono-code text-neutral-500 mt-1">
                      Elevated angle
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
