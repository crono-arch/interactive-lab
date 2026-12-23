import React from 'react';
import { ModelItem } from '../data/models';
import { Volume2, VolumeX, Maximize2, Cpu, Footprints, Eye, Navigation, Gamepad2, LogOut, RotateCcw, Smartphone, HelpCircle } from 'lucide-react';
import { sound } from '../utils/audio';
import { ViewMode, PilotState } from './LabCanvas';

interface HeaderBarProps {
  currentModel: ModelItem;
  stats: { polyCount: number; meshCount: number; vertexCount: number; dimensions: string };
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onResetView: () => void;
  onOpenSpecsModal: () => void;
  viewMode: ViewMode;
  onToggleViewMode: () => void;
  onRespawnAtSpawn: () => void;
  pilotState?: PilotState;
  onEnterBotControl?: () => void;
  onExitBotControl?: () => void;
  onResetDummies?: () => void;
  mobileControlsEnabled?: boolean;
  onToggleMobileControls?: () => void;
  onOpenHelpGuide?: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  audioEnabled,
  onToggleAudio,
  onOpenSpecsModal,
  viewMode,
  onToggleViewMode,
  onRespawnAtSpawn,
  pilotState,
  onEnterBotControl,
  onExitBotControl,
  onResetDummies,
  mobileControlsEnabled = false,
  onToggleMobileControls,
  onOpenHelpGuide,
}) => {
  const toggleFullscreen = () => {
    sound.playClick(1000);
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <header className="absolute top-0 left-0 right-0 z-30 pointer-events-none px-3.5 py-2.5 flex items-center justify-between gap-2">
      {/* Compact Brand Pill */}
      <div className="flex items-center gap-2 pointer-events-auto bg-neutral-950/85 border border-white/10 rounded-xl px-2.5 py-1.5 shadow-lg">
        <div className="h-6 w-6 rounded-md bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-400">
          <Cpu className="w-3.5 h-3.5" />
        </div>
        <span className="font-orbitron font-bold text-[11px] tracking-wider text-neutral-100 uppercase">
          Interactive Lab
        </span>
        <span className="w-px h-3.5 bg-white/10" />
        <button
          onClick={onOpenSpecsModal}
          className="text-[11px] font-mono-code text-neutral-400 hover:text-cyan-300 transition-colors cursor-pointer"
        >
          Specs
        </button>
      </div>

      {/* Right Action Cluster */}
      <div className="flex items-center gap-1.5 pointer-events-auto">
        {pilotState?.controlMode === 'bot' ? (
          <>
            {pilotState.activeUnitId !== 'minotaur' && (
              <div className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-neutral-950/85 border border-white/10 text-[11px] font-mono-code text-cyan-300">
                <span>
                  {pilotState.primaryCounterLabel ?? 'Abatidos'}:{' '}
                  {pilotState.activeUnitId === 'trash-man' || pilotState.activeUnitId === 'ball-bot'
                    ? pilotState.primaryCounterValue ?? 0
                    : `${pilotState.primaryCounterValue ?? pilotState.dummiesDown}/${pilotState.primaryCounterTotal ?? (pilotState.totalDummies || 3)}`}
                </span>
              </div>
            )}
            {onResetDummies && (
              <button
                onClick={onResetDummies}
                title="Reiniciar sala [R]"
                className="p-2 rounded-xl bg-neutral-950/85 hover:bg-neutral-900 border border-white/10 text-neutral-200 hover:text-cyan-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            {!mobileControlsEnabled && (
              <button
                onClick={onExitBotControl}
                title="Volver al laboratorio [Backspace]"
                className="px-2.5 py-1.5 rounded-xl bg-amber-600/90 hover:bg-amber-500 border border-amber-400/50 text-white transition-colors cursor-pointer flex items-center gap-1.5 text-[11px] font-mono-code font-semibold shadow-lg whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Volver al Lab
                  <span className="hidden sm:inline"> [Backspace]</span>
                </span>
              </button>
            )}
          </>
        ) : (
          <>
            {!mobileControlsEnabled && pilotState?.canUsePedestal && onEnterBotControl && (
              <button
                onClick={onEnterBotControl}
                title="Pilotar modelo desde el Control Pedestal [E]"
                className="px-2.5 py-1.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-400/50 text-white transition-colors cursor-pointer flex items-center gap-1.5 text-[11px] font-mono-code font-semibold shadow-md whitespace-nowrap"
              >
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Pedestal [E]</span>
              </button>
            )}
            {!mobileControlsEnabled && (
              <button
                onClick={onRespawnAtSpawn}
                title="Volver al laboratorio [P]"
                className="px-2.5 py-1.5 rounded-xl bg-neutral-950/85 hover:bg-neutral-900 border border-cyan-400/35 text-cyan-200 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 text-[11px] font-mono-code font-semibold shadow-lg whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>
                  Volver al Lab
                  <span className="hidden sm:inline"> [P]</span>
                </span>
              </button>
            )}
          </>
        )}

        {/* Compact Utility Cluster */}
        <div className="flex items-center gap-1 bg-neutral-950/85 border border-white/10 rounded-xl p-1 shadow-lg">
          {pilotState?.controlMode !== 'bot' && (
            <button
              onClick={onToggleViewMode}
              title={viewMode === 'walk' ? 'Cambiar a cámara libre [V]' : 'Cambiar a primera persona [V]'}
              className="px-2 py-1 rounded-lg hover:bg-white/10 text-neutral-200 hover:text-cyan-300 transition-colors cursor-pointer flex items-center gap-1.5 text-[11px] font-mono-code"
            >
              {viewMode === 'walk' ? (
                <>
                  <Footprints className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Walk</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Orbit</span>
                </>
              )}
            </button>
          )}
          {onToggleMobileControls && (
            <button
              onClick={onToggleMobileControls}
              title={mobileControlsEnabled ? 'Desactivar controles móviles' : 'Activar controles móviles'}
              className={`px-2 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 text-[11px] font-mono-code ${
                mobileControlsEnabled
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                  : 'hover:bg-white/10 text-neutral-300 hover:text-cyan-300'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Móvil</span>
            </button>
          )}
          {onOpenHelpGuide && (
            <button
              onClick={() => {
                sound.playClick(980);
                onOpenHelpGuide();
              }}
              title="Guía de controles [?]"
              aria-label="Abrir guía de controles"
              className="px-2 py-1 rounded-lg hover:bg-white/10 text-neutral-200 hover:text-cyan-300 transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-mono-code whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="hidden sm:inline">Ayuda</span>
            </button>
          )}
          <button
            onClick={onToggleAudio}
            title={audioEnabled ? 'Silenciar audio [M]' : 'Activar audio [M]'}
            className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-neutral-500" />}
          </button>
          <button
            onClick={toggleFullscreen}
            title="Pantalla completa"
            className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-300 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
