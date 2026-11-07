import React, { useState } from 'react';
import { ModelItem } from '../data/models';
import { LightingPreset, MaterialFinish, CameraPreset } from './LabCanvas';
import { sound } from '../utils/audio';
import {
  Layers,
  Sun,
  Wrench,
  Camera,
  ChevronDown,
  ChevronUp,
  RotateCw,
  DoorOpen,
  DoorClosed,
  Sliders,
  Navigation,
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
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onRespawnAtSpawn?: () => void;
}

type TabType = 'lighting' | 'tools' | 'camera';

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
  onSelectCameraPreset,
  onRespawnAtSpawn,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('lighting');

  // Camera presets for lab-compressed.glb / main level
  // Camera height raised slightly across all presets as requested
  const cameraPresets: CameraPreset[] = [
    { name: 'player-spawn (Arrival)', position: [0.86, 5.2, 43.5], target: [0.86, 4.2, 30.0] },
    { name: 'Airlock Blast Gate', position: [1.17, 4.8, 18.0], target: [1.17, 3.8, 11.0] },
    { name: 'Central Diagnostics Desk', position: [20.0, 4.2, 4.0], target: [24.37, 1.8, -0.55] },
    { name: 'Cryo Stasis Tubes', position: [30.0, 5.8, 2.0], target: [37.0, 4.4, -2.0] },
    { name: 'Target Testing Bay', position: [10.5, 6.2, -38.0], target: [10.5, 4.2, -50.7] },
    { name: 'Facility Aerial Overview', position: [15.0, 38.0, 5.0], target: [15.0, 0, -10.0] },
  ];

  const handleTabClick = (tab: TabType) => {
    sound.playClick(1100);
    if (collapsed) setCollapsed(false);
    setActiveTab(tab);
  };

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-30 transition-transform duration-300 ease-out flex flex-col items-center pointer-events-none ${
        collapsed ? 'translate-y-[calc(100%-28px)]' : 'translate-y-0'
      }`}
      style={{
        bottom: '16px',
        maxWidth: 'min(960px, 95vw)',
        width: '100%',
      }}
    >
      {/* Collapse / Expand Toggle Button pinned to top of dock */}
      <button
        onClick={() => {
          sound.playClick(800);
          setCollapsed(!collapsed);
        }}
        className="pointer-events-auto mb-1.5 px-3 py-1 rounded-full bg-neutral-900/90 hover:bg-neutral-800 text-neutral-300 hover:text-cyan-400 border border-neutral-700/60 shadow-lg text-[11px] font-mono-code font-medium flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
            <span>Show Control Dock [H]</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
            <span>Cinema Zen View [H]</span>
          </>
        )}
      </button>

      {/* Main Glassmorphic Bottom Dock Container */}
      <div className="w-full bg-neutral-950/92 border border-neutral-800/90 rounded-2xl shadow-2xl backdrop-blur-xl pointer-events-auto overflow-hidden flex flex-col">
        {/* Dock Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 px-4 py-2 bg-neutral-900/40">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handleTabClick('lighting')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'lighting'
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Atmosphere & Gates</span>
            </button>

            <button
              onClick={() => handleTabClick('tools')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'tools'
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Inspection Tools</span>
            </button>

            <button
              onClick={() => handleTabClick('camera')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'camera'
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Camera Angles</span>
            </button>
          </div>

          {/* Quick Active Model Name Tag & Respawn Button */}
          <div className="flex items-center gap-2">
            {onRespawnAtSpawn && (
              <button
                onClick={onRespawnAtSpawn}
                className="px-2.5 py-1 rounded-md bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700/50 text-[11px] font-mono-code font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                title="Teleport to player-spawn [P]"
              >
                <Navigation className="w-3 h-3 text-cyan-400" />
                <span>player-spawn [P]</span>
              </button>
            )}
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono-code text-neutral-400 bg-neutral-900/60 px-2 py-0.5 rounded border border-neutral-800">
              <span className="text-[10px] uppercase text-neutral-500">Level:</span>
              <span className="text-cyan-400 font-semibold">{currentModel.fileName}</span>
            </div>
          </div>
        </div>

        {/* Tab Panel Contents */}
        <div className="p-3.5 max-h-56 overflow-y-auto">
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
                <div className="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-neutral-100">Class-A Airlock Door Mechanism</div>
                      <div className="text-[10px] text-neutral-400">
                        Status: {doorOpen ? 'DE-PRESSURIZED (OPEN)' : 'HERMETICALLY SEALED (CLOSED)'}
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
                      <span>{doorOpen ? 'Close Door Panels [E]' : 'Open Door Panels [E]'}</span>
                    </button>
                  </div>
                  <div className="text-[10px] text-neutral-400 pt-1 border-t border-neutral-800">
                    Proximity trigger automatically activates as player walks through corridor (Z: 12-18).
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
