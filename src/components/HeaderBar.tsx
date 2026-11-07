import React from 'react';
import { ModelItem } from '../data/models';
import { Volume2, VolumeX, RotateCcw, Maximize2, ShieldAlert, Cpu, Footprints, Eye, Navigation } from 'lucide-react';
import { sound } from '../utils/audio';
import { ViewMode } from './LabCanvas';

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
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  currentModel,
  stats,
  audioEnabled,
  onToggleAudio,
  onResetView,
  onOpenSpecsModal,
  viewMode,
  onToggleViewMode,
  onRespawnAtSpawn,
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
    <header className="absolute top-0 left-0 right-0 z-30 pointer-events-none px-4 py-3 flex items-center justify-between">
      {/* Brand & Active Model Info */}
      <div className="flex items-center gap-3 pointer-events-auto">
        <div className="h-9 w-9 rounded-lg bg-neutral-900/90 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-lg shadow-cyan-950/40">
          <Cpu className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-orbitron font-extrabold text-xs tracking-widest text-neutral-200 uppercase">
              INTERACTIVE LAB
            </span>
            <span className="px-1.5 py-0.5 text-[9px] font-mono-code rounded uppercase tracking-wider font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-700/40">
              {currentModel.fileName.includes('lab') ? 'MAIN LEVEL (COMPRESSED)' : currentModel.category}
            </span>
          </div>
          <div className="text-sm font-semibold text-neutral-100 flex items-center gap-2">
            {currentModel.name}
            <button
              onClick={onOpenSpecsModal}
              className="text-[10px] text-cyan-400 hover:text-cyan-300 underline underline-offset-2 ml-1 cursor-pointer"
            >
              Specs
            </button>
          </div>
        </div>
      </div>

      {/* Model Geometry Stats (Top Center / Desktop) */}
      <div className="hidden lg:flex items-center gap-4 bg-neutral-900/80 border border-neutral-800/80 px-4 py-1.5 rounded-full pointer-events-auto shadow-md">
        <div className="flex items-center gap-1.5 text-xs font-mono-code text-neutral-300">
          <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Polygons:</span>
          <span className="text-cyan-400 font-semibold">{stats.polyCount.toLocaleString()}</span>
        </div>
        <div className="w-px h-3 bg-neutral-800" />
        <div className="flex items-center gap-1.5 text-xs font-mono-code text-neutral-300">
          <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Meshes:</span>
          <span className="text-cyan-400 font-semibold">{stats.meshCount}</span>
        </div>
        <div className="w-px h-3 bg-neutral-800" />
        <div className="flex items-center gap-1.5 text-xs font-mono-code text-neutral-300">
          <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Spawn:</span>
          <span className="text-cyan-400 font-semibold">player-spawn</span>
        </div>
      </div>

      {/* Top Right Quick Action Buttons */}
      <div className="flex items-center gap-2 pointer-events-auto">
        {/* Respawn Button */}
        <button
          onClick={onRespawnAtSpawn}
          title="Teleport to player-spawn [P]"
          className="px-2.5 py-1.5 rounded-lg bg-cyan-950/80 hover:bg-cyan-900/90 border border-cyan-500/50 text-cyan-300 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 text-xs font-mono-code font-semibold shadow-md"
        >
          <Navigation className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">player-spawn [P]</span>
        </button>

        {/* View Mode Switcher */}
        <button
          onClick={onToggleViewMode}
          title={viewMode === 'walk' ? 'Switch to Orbit / Free Camera [V]' : 'Switch to Player Walk Mode [V]'}
          className="px-2.5 py-1.5 rounded-lg bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-700/80 text-neutral-200 hover:text-cyan-400 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-mono-code font-medium shadow-md"
        >
          {viewMode === 'walk' ? (
            <>
              <Footprints className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">First-Person</span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Orbit View</span>
            </>
          )}
        </button>

        <button
          onClick={onResetView}
          title="Reset Camera View [R]"
          className="p-2 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-cyan-400 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          onClick={onToggleAudio}
          title={audioEnabled ? 'Mute Interface Sound [M]' : 'Unmute Interface Sound [M]'}
          className="p-2 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-cyan-400 transition-colors cursor-pointer"
        >
          {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-neutral-500" />}
        </button>
        <button
          onClick={toggleFullscreen}
          title="Toggle Fullscreen"
          className="p-2 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-cyan-400 transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
