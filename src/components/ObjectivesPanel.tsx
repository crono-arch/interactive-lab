import React from 'react';
import {
  CheckCircle2,
  Circle,
  ClipboardList,
  ChevronUp,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { DeskSelectionState, PilotState } from './LabCanvas';
import {
  CERTIFIABLE_UNITS,
  LabCertificationState,
  getLabRankInfo,
} from '../utils/certificationProgress';
import { sound } from '../utils/audio';

export interface ExperimentProgress {
  doorOpened: boolean;
  selectedExperiment: boolean;
  usedPedestal: boolean;
  testedHose: boolean;
  testedBalloon: boolean;
  knockedDummy: boolean;
  returnedToLab: boolean;
}

interface ObjectivesPanelProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  progress: ExperimentProgress;
  deskSelectionState: DeskSelectionState;
  pilotState: PilotState;
  certificationState: LabCertificationState;
  onResetCertifications: () => void;
  isMobile?: boolean;
}

export const ObjectivesPanel: React.FC<ObjectivesPanelProps> = ({
  isOpen,
  onToggleOpen,
  progress,
  deskSelectionState,
  pilotState,
  certificationState,
  onResetCertifications,
  isMobile = false,
}) => {
  const rank = getLabRankInfo(certificationState);
  const hasAnyProgress =
    rank.certifiedCount > 0 ||
    CERTIFIABLE_UNITS.some(
      (u) =>
        certificationState.units[u.id].bestProgress > 0 ||
        certificationState.units[u.id].calibratedCount > 0
    );

  const steps = [
    {
      id: 'door',
      done: progress.doorOpened,
      title: 'Entrar al Laboratorio',
      detail: isMobile
        ? 'Camina hacia la puerta para abrirla.'
        : 'Acércate a la puerta o pulsa [E].',
    },
    {
      id: 'select',
      done: progress.selectedExperiment,
      title: 'Calibrar Modelo en Mesa',
      detail: isMobile
        ? 'Usa las flechas 3D y toca el botón central.'
        : 'Alinea el riel y haz clic en el botón central o [F].',
    },
    {
      id: 'pedestal',
      done: progress.usedPedestal,
      title: 'Activar Control Pedestal',
      detail: isMobile
        ? 'Sigue la guía del suelo y pulsa Pilotar.'
        : 'Sigue la guía del suelo y pulsa [E].',
    },
    {
      id: 'certify',
      done: rank.isMaster,
      title: 'Certificar los 4 Modelos',
      detail: 'Completa la prueba de cada unidad para Rango Maestro.',
    },
  ];

  const completedSteps = steps.filter((s) => s.done).length;

  return (
    <>
      {/* Mobile tap-outside backdrop when objectives panel is expanded */}
      {isMobile && isOpen && (
        <div
          onPointerDown={() => {
            sound.playClick(880);
            onToggleOpen();
          }}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px] pointer-events-auto"
        />
      )}

      <aside
        style={
          isMobile
            ? { left: 'max(10px, env(safe-area-inset-left))' }
            : undefined
        }
        className={`fixed pointer-events-auto ${
          isMobile
            ? isOpen
              ? 'top-11 z-40'
              : 'top-11 z-20'
            : 'top-14 left-3.5 z-20'
        }`}
      >
        {!isOpen ? (
          <button
            onClick={() => {
              sound.playClick(950);
              onToggleOpen();
            }}
            className={`rounded-xl bg-neutral-950/90 hover:bg-neutral-900 border border-white/10 shadow-lg flex items-center cursor-pointer transition-colors ${
              isMobile ? 'px-2 py-1 min-h-[30px] gap-1.5' : 'px-3 py-1.5 gap-2'
            }`}
          >
            <ClipboardList className={`${isMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-cyan-400 shrink-0`} />
            <span
              className={`${
                isMobile ? 'text-[10px]' : 'text-[11px]'
              } font-mono-code font-semibold text-neutral-100 whitespace-nowrap`}
            >
              Objetivos
            </span>
            <span className="text-[10px] font-mono-code text-neutral-500" aria-hidden="true">
              ·
            </span>
            <span
              className={`text-[10px] font-mono-code font-semibold tabular-nums whitespace-nowrap ${
                rank.isMaster ? 'text-amber-300' : 'text-cyan-300'
              }`}
            >
              {isMobile
                ? `${rank.certifiedCount}/${rank.totalCount}`
                : `${rank.title} ${rank.certifiedCount}/${rank.totalCount}`}
            </span>
            <ChevronDown className="w-3 h-3 text-neutral-400 shrink-0" />
          </button>
        ) : (
          <div
            className={`bg-neutral-950/95 border border-white/15 rounded-xl shadow-2xl overflow-hidden ${
              isMobile
                ? 'w-[min(440px,calc(100vw-1.5rem))]'
                : 'w-[258px] max-w-[calc(100vw-1.75rem)]'
            }`}
          >
            <button
              onClick={() => {
                sound.playClick(950);
                onToggleOpen();
              }}
              className={`w-full flex items-center justify-between hover:bg-white/5 border-b border-white/10 cursor-pointer transition-colors ${
                isMobile ? 'px-2.5 py-1.5 min-h-[34px]' : 'px-3 py-2'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <ClipboardList className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-[10px] font-orbitron font-bold tracking-wider uppercase text-neutral-100 whitespace-nowrap">
                  Objetivos
                </span>
                {isMobile && (
                  <>
                    <span className="text-[10px] text-neutral-600" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`text-[10px] font-mono-code font-semibold truncate ${
                        rank.isMaster ? 'text-amber-300' : 'text-cyan-300'
                      }`}
                    >
                      {rank.title} ({rank.certifiedCount}/{rank.totalCount})
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-mono-code tabular-nums text-neutral-400">
                  {completedSteps}/{steps.length}
                </span>
                <ChevronUp className="w-3.5 h-3.5 text-neutral-400" />
              </div>
            </button>

            <div
              className={`overflow-y-auto ${
                isMobile
                  ? 'p-2 max-h-[calc(100dvh-5.25rem)]'
                  : 'p-2.5 space-y-2.5 max-h-[56vh]'
              }`}
            >
              <div
                className={
                  isMobile
                    ? 'grid grid-cols-1 min-[480px]:grid-cols-2 gap-2'
                    : 'space-y-2.5'
                }
              >
                {/* Rank & 4-Model Certification Summary (Clean unboxed metadata, zero pills) */}
                <div>
                  {!isMobile && (
                    <div className="flex items-baseline justify-between px-1 pb-1.5 border-b border-white/10">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono-code">
                        <span className="text-neutral-400">Rango</span>
                        <span aria-hidden="true" className="text-neutral-600">
                          ·
                        </span>
                        <span
                          className={`font-semibold ${
                            rank.isMaster ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        >
                          {rank.title}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-mono-code tabular-nums font-semibold ${
                          rank.isMaster ? 'text-amber-300' : 'text-neutral-300'
                        }`}
                      >
                        {rank.certifiedCount}/{rank.totalCount}
                      </span>
                    </div>
                  )}

                  <div className={isMobile ? 'space-y-0.5' : 'mt-1.5 space-y-1'}>
                    {CERTIFIABLE_UNITS.map((unit) => {
                      const rec = certificationState.units[unit.id];
                      const isActiveUnit =
                        deskSelectionState.selectedTargetId === unit.id ||
                        pilotState.activeUnitId === unit.id;
                      const liveCount =
                        pilotState.controlMode === 'bot' && pilotState.activeUnitId === unit.id
                          ? unit.id === 'watering-bot'
                            ? pilotState.dummiesDown
                            : unit.id === 'minotaur'
                              ? pilotState.minotaurEnemyDefeated
                                ? 1
                                : 0
                              : unit.id === 'ball-bot'
                                ? Math.max(0, (pilotState.raceLap ?? 1) - 1)
                                : pilotState.primaryCounterValue ?? 0
                          : rec.bestProgress;
                      const shownCount = rec.certified
                        ? unit.targetCount
                        : Math.min(unit.targetCount, Math.max(rec.bestProgress, liveCount));

                      return (
                        <div
                          key={unit.id}
                          className={`${
                            isMobile ? 'px-1.5 py-0.5' : 'px-2 py-1'
                          } rounded-lg flex items-center justify-between gap-1.5 transition-colors ${
                            rec.certified
                              ? 'bg-amber-500/10'
                              : isActiveUnit
                                ? 'bg-cyan-500/10'
                                : 'bg-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {rec.certified ? (
                              <CheckCircle2
                                className={`${isMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-amber-300 shrink-0`}
                              />
                            ) : (
                              <Circle
                                className={`${isMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0 ${
                                  isActiveUnit ? 'text-cyan-400' : 'text-neutral-600'
                                }`}
                              />
                            )}
                            <span
                              className={`${
                                isMobile ? 'text-[10px]' : 'text-[11px]'
                              } font-mono-code truncate ${
                                rec.certified
                                  ? 'text-amber-200 font-semibold'
                                  : isActiveUnit
                                    ? 'text-neutral-100 font-semibold'
                                    : 'text-neutral-300'
                              }`}
                            >
                              {unit.label}
                            </span>
                          </div>
                          <span
                            className={`${
                              isMobile ? 'text-[9.5px]' : 'text-[10px]'
                            } font-mono-code tabular-nums shrink-0 ${
                              rec.certified
                                ? 'text-amber-300'
                                : isActiveUnit
                                  ? 'text-cyan-300'
                                  : 'text-neutral-500'
                            }`}
                          >
                            {shownCount}/{unit.targetCount} {unit.goalLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Workflow Steps */}
                <div
                  className={
                    isMobile
                      ? 'pt-1.5 min-[480px]:pt-0 min-[480px]:pl-2 border-t min-[480px]:border-t-0 min-[480px]:border-l border-white/10 space-y-1'
                      : 'pt-2 border-t border-white/10 space-y-1'
                  }
                >
                  {steps.map((step, idx) => (
                    <div
                      key={step.id}
                      className={`${
                        isMobile ? 'px-0.5 py-0' : 'px-1 py-0.5'
                      } flex items-start gap-1.5 text-left`}
                    >
                      {step.done ? (
                        <CheckCircle2
                          className={`${isMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-emerald-400 shrink-0 mt-0.5`}
                        />
                      ) : (
                        <Circle
                          className={`${isMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-neutral-600 shrink-0 mt-0.5`}
                        />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`${
                            isMobile ? 'text-[10px]' : 'text-[11px]'
                          } font-mono-code leading-tight ${
                            step.done ? 'text-emerald-300/80 line-through' : 'text-neutral-200'
                          }`}
                        >
                          {idx + 1}. {step.title}
                        </div>
                        {(!isMobile || !step.done) && (
                          <p
                            className={`${
                              isMobile ? 'text-[9.5px] leading-tight' : 'text-[10px] leading-snug'
                            } text-neutral-400 mt-0.5`}
                          >
                            {step.detail}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer Metadata + Optional Reset */}
              <div
                className={`${
                  isMobile ? 'mt-1.5 pt-1.5' : 'mt-2 pt-2'
                } border-t border-white/10 px-1 flex items-center justify-between gap-2 text-[10px] font-mono-code text-neutral-400`}
              >
                <span className="truncate">
                  Mesa:{' '}
                  <strong className="text-cyan-300 font-semibold">
                    {deskSelectionState.frontModelLabel}
                  </strong>
                </span>
                {hasAnyProgress ? (
                  <button
                    onClick={onResetCertifications}
                    title="Reiniciar progreso de certificaciones"
                    className="inline-flex items-center gap-1 text-neutral-400 hover:text-neutral-200 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reiniciar</span>
                  </button>
                ) : (
                  <span
                    className={`whitespace-nowrap shrink-0 ${
                      pilotState.canUsePedestal
                        ? 'text-emerald-400 font-semibold'
                        : 'text-neutral-500'
                    }`}
                  >
                    {pilotState.controlMode === 'bot'
                      ? 'Pilotando'
                      : pilotState.canUsePedestal
                        ? 'Pedestal listo'
                        : 'Pedestal inactivo'}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
