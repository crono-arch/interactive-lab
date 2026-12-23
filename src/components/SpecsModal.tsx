import React, { useMemo } from 'react';
import { ModelItem } from '../data/models';
import { X, Cpu, ShieldCheck, Terminal, Gauge, Play, RotateCcw } from 'lucide-react';
import { sound } from '../utils/audio';
import { FpsScanZoneResult } from '../utils/fpsScanner';

interface SpecsModalProps {
  model: ModelItem;
  isOpen: boolean;
  onClose: () => void;
  selectedObjectName: string | null;
  selectedObjectInfo: string | null;
  fpsScanResults?: FpsScanZoneResult[];
  fpsScanActive?: boolean;
  onStartFpsScan?: () => void;
}

export const SpecsModal: React.FC<SpecsModalProps> = ({
  model,
  isOpen,
  onClose,
  fpsScanResults = [],
  fpsScanActive = false,
  onStartFpsScan,
}) => {
  const extremes = useMemo(() => {
    if (fpsScanResults.length === 0) return null;
    let best = fpsScanResults[0];
    let worst = fpsScanResults[0];
    for (let i = 1; i < fpsScanResults.length; i++) {
      if (fpsScanResults[i].avgFps > best.avgFps) best = fpsScanResults[i];
      if (fpsScanResults[i].avgFps < worst.avgFps) worst = fpsScanResults[i];
    }
    return { best, worst };
  }, [fpsScanResults]);

  if (!isOpen) return null;

  const formatFpsColor = (fps: number) =>
    fps >= 50 ? 'text-emerald-400' : fps >= 30 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/88 select-text">
      <div className="relative w-full max-w-2xl bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86dvh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between gap-3 bg-neutral-950/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-cyan-950 text-cyan-400 border border-cyan-800/60 shrink-0">
              <Terminal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-mono-code text-cyan-400 font-medium">
                Diagnóstico y Especificaciones
              </div>
              <h2 className="text-base font-orbitron font-bold text-neutral-100 truncate">
                {model.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick(800);
              onClose();
            }}
            aria-label="Cerrar especificaciones"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Per-Zone FPS Scanner Section */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-neutral-100 flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Escáner de FPS por Zona</span>
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Recorre automáticamente las 7 zonas del juego y mide el rendimiento real de tu GPU.
                </p>
              </div>
              {onStartFpsScan && (
                <button
                  type="button"
                  disabled={fpsScanActive}
                  onClick={() => {
                    sound.playClick(1040);
                    onStartFpsScan();
                  }}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-mono-code font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  {fpsScanResults.length > 0 ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Repetir Escáner</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Iniciar Escáner de FPS</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {fpsScanResults.length === 0 ? (
              <div className="p-4 rounded-xl bg-neutral-950/60 border border-neutral-800/80 text-xs text-neutral-400 leading-relaxed">
                Aún no se ha ejecutado una medición en este equipo. Al iniciar, la cámara visitará cada zona durante ~2 segundos (~14 s en total) y luego volverá exactamente a tu posición actual con la tabla de resultados.
              </div>
            ) : (
              <div className="space-y-3">
                {/* Best vs Most Demanding Summary */}
                {extremes && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-neutral-950/70 border border-emerald-500/30">
                      <div className="text-[11px] font-mono-code text-emerald-400 font-medium">
                        Zona más fluida (FPS más alto)
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-neutral-100 truncate">
                          {extremes.best.label}
                        </span>
                        <span className="text-base font-mono-code font-bold tabular-nums text-emerald-400 shrink-0">
                          {extremes.best.avgFps} FPS
                        </span>
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-neutral-950/70 border border-amber-500/30">
                      <div className="text-[11px] font-mono-code text-amber-400 font-medium">
                        Zona más exigente (FPS más bajo)
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-neutral-100 truncate">
                          {extremes.worst.label}
                        </span>
                        <span className={`text-base font-mono-code font-bold tabular-nums shrink-0 ${formatFpsColor(extremes.worst.avgFps)}`}>
                          {extremes.worst.avgFps} FPS
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Per-Zone Results Table */}
                <div className="rounded-xl bg-neutral-950/70 border border-neutral-800 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-neutral-800 text-[11px] font-mono-code text-neutral-400">
                        <th className="py-2.5 px-3 font-medium">Zona</th>
                        <th className="py-2.5 px-2.5 font-medium text-right">Prom.</th>
                        <th className="py-2.5 px-2.5 font-medium text-right">Mín.</th>
                        <th className="py-2.5 px-2.5 font-medium text-right">Máx.</th>
                        <th className="py-2.5 px-2.5 font-medium text-right">Triángulos</th>
                        <th className="py-2.5 px-3 font-medium text-right">Calls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/70">
                      {fpsScanResults.map((row) => {
                        const isBest = extremes?.best.id === row.id;
                        const isWorst = extremes?.worst.id === row.id && extremes?.best.id !== row.id;
                        return (
                          <tr key={row.id} className="hover:bg-white/[0.02]">
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-neutral-100 flex items-center gap-2">
                                <span>{row.label}</span>
                                {isBest && (
                                  <span className="text-[10px] font-mono-code text-emerald-400">
                                    · Más alta
                                  </span>
                                )}
                                {isWorst && (
                                  <span className="text-[10px] font-mono-code text-amber-400">
                                    · Más baja
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-neutral-500">{row.subtitle}</div>
                            </td>
                            <td className={`py-2.5 px-2.5 text-right font-mono-code font-bold tabular-nums ${formatFpsColor(row.avgFps)}`}>
                              {row.avgFps}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono-code tabular-nums text-neutral-300">
                              {row.minFps}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono-code tabular-nums text-neutral-300">
                              {row.maxFps}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono-code tabular-nums text-cyan-300">
                              {row.avgTriangles.toLocaleString('en-US')}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-code tabular-nums text-neutral-400">
                              {row.avgDrawCalls}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          <hr className="border-neutral-800" />

          {/* Tagline & Overview */}
          <div>
            <div className="text-xs font-mono-code text-cyan-400 mb-1">
              Resumen de la instalación
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed">
              {model.description}
            </p>
          </div>

          {/* Technical Specifications Grid */}
          <div>
            <div className="text-xs font-mono-code text-neutral-400 mb-2.5 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Especificaciones técnicas</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {model.specs.map((spec, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl bg-neutral-950/60 border border-neutral-800/80 flex flex-col justify-between"
                >
                  <span className="text-[11px] font-mono-code text-neutral-500 font-medium">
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
          <div className="pt-3 border-t border-neutral-800 flex items-center justify-between text-xs font-mono-code text-neutral-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
              <span>Contenedor binario GLTF 2.0</span>
            </div>
            <span className="text-neutral-500">{model.fileName}</span>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-neutral-950/70 border-t border-neutral-800 flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              sound.playClick(800);
              onClose();
            }}
            className="min-h-[38px] px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-xs font-semibold cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
