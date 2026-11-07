import React from 'react';
import { ModelItem } from '../data/models';
import { X, Cpu, ShieldCheck, Terminal, Compass } from 'lucide-react';
import { sound } from '../utils/audio';

interface SpecsModalProps {
  model: ModelItem;
  isOpen: boolean;
  onClose: () => void;
  selectedObjectName: string | null;
  selectedObjectInfo: string | null;
}

export const SpecsModal: React.FC<SpecsModalProps> = ({
  model,
  isOpen,
  onClose,
  selectedObjectName,
  selectedObjectInfo,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-md select-text">
      <div className="relative w-full max-w-2xl bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-950 text-cyan-400 border border-cyan-800/60">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-mono-code uppercase tracking-wider text-cyan-400 font-semibold">
                DIAGNOSTICS & TELEMETRY MANIFEST
              </div>
              <h2 className="text-base font-orbitron font-bold text-neutral-100">
                {model.name}
              </h2>
            </div>
          </div>
          <button
            onClick={() => {
              sound.playClick(800);
              onClose();
            }}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Tagline & Overview */}
          <div>
            <div className="text-xs font-mono-code text-cyan-400 uppercase tracking-wide mb-1">
              Mission Profile & Overview
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed">
              {model.description}
            </p>
          </div>

          {/* Interactive Raycast Pick Info if clicked recently */}
          {selectedObjectName && (
            <div className="p-3.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30">
              <div className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5 mb-1 font-mono-code">
                <Compass className="w-3.5 h-3.5 text-cyan-400" />
                Active Raycast Focus: {selectedObjectName}
              </div>
              <p className="text-xs text-neutral-300 font-mono-code">
                {selectedObjectInfo}
              </p>
            </div>
          )}

          {/* Technical Specifications Grid */}
          <div>
            <div className="text-xs font-mono-code text-neutral-400 uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              Hardware Specifications
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {model.specs.map((spec, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl bg-neutral-950/60 border border-neutral-800/80 flex flex-col justify-between"
                >
                  <span className="text-[10px] font-mono-code uppercase text-neutral-500 font-medium">
                    {spec.label}
                  </span>
                  <span className="text-xs font-semibold text-neutral-200 mt-1">
                    {spec.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* System Integrity & File Info */}
          <div className="p-4 rounded-xl bg-neutral-950/40 border border-neutral-800/60 flex items-center justify-between text-xs font-mono-code text-neutral-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>GLTF 2.0 Binary Container</span>
            </div>
            <span className="text-neutral-500">File: {model.fileName}</span>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-neutral-950/70 border-t border-neutral-800 flex items-center justify-end">
          <button
            onClick={() => {
              sound.playClick(800);
              onClose();
            }}
            className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Acknowledge & Close
          </button>
        </div>
      </div>
    </div>
  );
};
