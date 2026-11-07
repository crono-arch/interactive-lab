import React, { useState, useEffect, useCallback } from 'react';
import { LAB_MODELS, ModelItem } from './data/models';
import { LabCanvas, LightingPreset, MaterialFinish, CameraPreset, ViewMode } from './components/LabCanvas';
import { HeaderBar } from './components/HeaderBar';
import { BottomDock } from './components/BottomDock';
import { SpecsModal } from './components/SpecsModal';
import { sound } from './utils/audio';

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
  const [cameraPresetTarget, setCameraPresetTarget] = useState<CameraPreset | null>(null);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [specsModalOpen, setSpecsModalOpen] = useState<boolean>(false);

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
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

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
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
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
          cameraPresetTarget={cameraPresetTarget}
          onModelLoaded={setStats}
          onObjectSelected={handleObjectSelected}
          onClearCameraPreset={() => setCameraPresetTarget(null)}
          respawnTrigger={respawnTrigger}
        />
      </div>

      {/* Floating Raycast Selection Badge (Discreet Top-Right Alert) */}
      {selectedObjectName && (
        <div className="absolute top-16 right-4 z-20 pointer-events-auto max-w-xs p-3 rounded-xl bg-neutral-950/80 border border-cyan-500/40 shadow-xl backdrop-blur-md transition-all">
          <div className="flex items-center justify-between text-[10px] font-mono-code uppercase text-cyan-400 font-semibold mb-1">
            <span>Raycast Target Detected</span>
            <button
              onClick={() => setSelectedObjectName(null)}
              className="text-neutral-400 hover:text-white cursor-pointer"
            >
              ×
            </button>
          </div>
          <div className="text-xs font-semibold text-neutral-100">{selectedObjectName}</div>
          <p className="text-[11px] text-neutral-400 font-mono-code mt-1 line-clamp-2">
            {selectedObjectInfo}
          </p>
        </div>
      )}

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
        onSelectCameraPreset={setCameraPresetTarget}
        onRespawnAtSpawn={handleRespawnAtSpawn}
      />

      {/* Technical Specifications Modal */}
      <SpecsModal
        model={currentModel}
        isOpen={specsModalOpen}
        onClose={() => setSpecsModalOpen(false)}
        selectedObjectName={selectedObjectName}
        selectedObjectInfo={selectedObjectInfo}
      />
    </div>
  );
};
