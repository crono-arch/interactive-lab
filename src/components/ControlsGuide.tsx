import React, { useEffect, useState } from 'react';
import {
  Gamepad2,
  HelpCircle,
  Monitor,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';
import {
  CONTROLS_CATALOG,
  CONTROLS_CONTEXT_ORDER,
  ControlsContextId,
  ControlsInputMode,
  LAB_QUICK_STEPS,
} from '../data/controlsGuide';
import { CertifiableUnitId } from '../utils/certificationProgress';
import { sound } from '../utils/audio';

/* ============================================================================
 * 1. First-Time Brief Lab Onboarding Card (shown automatically once)
 * ============================================================================ */
interface LabIntroCardProps {
  visible: boolean;
  isMobile: boolean;
  onDismiss: () => void;
  onOpenFullGuide: () => void;
}

export const LabIntroCard: React.FC<LabIntroCardProps> = ({
  visible,
  isMobile,
  onDismiss,
  onOpenFullGuide,
}) => {
  const [inputMode, setInputMode] = useState<ControlsInputMode>(
    isMobile ? 'mobile' : 'desktop'
  );

  useEffect(() => {
    setInputMode(isMobile ? 'mobile' : 'desktop');
  }, [isMobile]);

  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sound.playClick(860);
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onDismiss]);

  if (!visible) return null;

  const labSpec = CONTROLS_CATALOG.lab;
  const essentialControls = (
    inputMode === 'mobile' ? labSpec.mobile : labSpec.desktop
  ).slice(0, 4);

  return (
    <div
      role="dialog"
      aria-label="Controles iniciales del laboratorio"
      className={`fixed inset-x-0 z-40 pointer-events-none flex justify-center px-3 ${
        isMobile ? 'bottom-3' : 'bottom-16'
      }`}
    >
      <div className="pointer-events-auto w-full max-w-[540px] bg-neutral-950/95 border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header Row */}
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
              <Gamepad2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-orbitron font-bold text-xs sm:text-sm text-neutral-100 truncate">
                Cómo explorar el laboratorio
              </h2>
              <p className="text-[11px] text-neutral-400 truncate">
                {inputMode === 'mobile'
                  ? 'Controles táctiles · Cada bot mostrará su ayuda al pilotarlo'
                  : 'Teclado y mouse · Cada bot mostrará su ayuda al pilotarlo'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center p-0.5 rounded-lg bg-neutral-900 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  sound.playClick(950);
                  setInputMode('desktop');
                }}
                aria-label="Ver controles de escritorio"
                className={`px-2 py-1 rounded-md text-[10px] font-mono-code font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'desktop'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span className="hidden sm:inline">PC</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick(950);
                  setInputMode('mobile');
                }}
                aria-label="Ver controles móviles"
                className={`px-2 py-1 rounded-md text-[10px] font-mono-code font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'mobile'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span className="hidden sm:inline">Móvil</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                sound.playClick(860);
                onDismiss();
              }}
              aria-label="Cerrar guía inicial"
              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Essential Controls Grid (4 key actions, clean hairline layout) */}
        <div className="px-4 py-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
          {essentialControls.map((item) => (
            <div key={item.input} className="flex items-start gap-2 min-w-0">
              <kbd className="px-2 py-1 rounded-md bg-neutral-900 border border-cyan-400/35 text-cyan-300 font-mono-code text-[10px] font-bold whitespace-nowrap shrink-0 leading-none">
                {item.input}
              </kbd>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-neutral-100 leading-tight">
                  {item.action}
                </div>
                {item.note && (
                  <div className="text-[10.5px] text-neutral-400 leading-snug mt-0.5">
                    {item.note}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* 3-Step Quick Lab Flow */}
        <div className="mx-4 py-2.5 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-300">
          {LAB_QUICK_STEPS.map((step, idx) => (
            <React.Fragment key={step.num}>
              <span className="inline-flex items-center gap-1.5">
                <span className="font-mono-code text-cyan-300 font-bold">
                  {step.num}.
                </span>
                <span>{step.label}</span>
              </span>
              {idx < LAB_QUICK_STEPS.length - 1 && (
                <span aria-hidden="true" className="text-neutral-600 hidden sm:inline">
                  ·
                </span>
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-2.5 bg-neutral-900/75 border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              sound.playClick(950);
              onDismiss();
              onOpenFullGuide();
            }}
            className="text-xs font-mono-code text-neutral-400 hover:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Ver guía completa (?)
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick(1040);
              onDismiss();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-mono-code text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            ¡Empezar!
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. Live Contextual Bot Hint Banner (non-blocking, auto-dismisses after 8s)
 * ============================================================================ */
interface BotContextualHintProps {
  unitId: CertifiableUnitId | null;
  isMobile: boolean;
  onDismiss: () => void;
}

export const BotContextualHint: React.FC<BotContextualHintProps> = ({
  unitId,
  isMobile,
  onDismiss,
}) => {
  if (!unitId) return null;

  const spec = CONTROLS_CATALOG[unitId];
  const bindings = (isMobile ? spec.mobile : spec.desktop).slice(0, 4);

  // Position cleanly away from ObjectivesPanel (top-left), thumbsticks (bottom corners),
  // and Minotaur's thin top-center split health bar.
  const positionClass = isMobile
    ? unitId === 'minotaur'
      ? 'top-[5.5rem]'
      : 'top-14'
    : 'bottom-16';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed left-1/2 -translate-x-1/2 z-[35] pointer-events-none px-3 w-full max-w-[560px] ${positionClass}`}
    >
      <div className="bg-neutral-950/92 border border-white/15 rounded-xl shadow-2xl px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`font-orbitron font-bold text-[11px] truncate ${spec.accentText}`}>
              {spec.title}
            </span>
            <span aria-hidden="true" className="text-neutral-600 text-[10px]">
              ·
            </span>
            <span className="text-[10px] font-mono-code text-neutral-400 whitespace-nowrap shrink-0">
              {isMobile ? 'Táctil' : 'Teclado y mouse'}
            </span>
          </div>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              sound.playClick(880);
              onDismiss();
            }}
            aria-label="Ocultar ayuda del bot"
            className="pointer-events-auto p-1 rounded-md text-neutral-400 hover:text-neutral-100 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {bindings.map((item) => (
            <div key={item.input} className="inline-flex items-center gap-1.5 text-[11px]">
              <kbd className="px-1.5 py-0.5 rounded bg-neutral-900 border border-white/15 font-mono-code text-[10px] font-bold text-neutral-100 whitespace-nowrap">
                {item.input}
              </kbd>
              <span className="text-neutral-300 font-medium whitespace-nowrap">
                {item.action}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. Full Controls Guide Modal (opened from top-bar Help button or '?' key)
 * ============================================================================ */
interface ControlsHelpModalProps {
  isOpen: boolean;
  initialContext: ControlsContextId;
  isMobile: boolean;
  onClose: () => void;
  onResetOnboarding: () => void;
}

export const ControlsHelpModal: React.FC<ControlsHelpModalProps> = ({
  isOpen,
  initialContext,
  isMobile,
  onClose,
  onResetOnboarding,
}) => {
  const [selectedContext, setSelectedContext] =
    useState<ControlsContextId>(initialContext);
  const [inputMode, setInputMode] = useState<ControlsInputMode>(
    isMobile ? 'mobile' : 'desktop'
  );
  const [resetConfirmed, setResetConfirmed] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedContext(initialContext);
      setInputMode(isMobile ? 'mobile' : 'desktop');
      setResetConfirmed(false);
    }
  }, [isOpen, initialContext, isMobile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sound.playClick(820);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeSpec = CONTROLS_CATALOG[selectedContext];
  const bindings = inputMode === 'mobile' ? activeSpec.mobile : activeSpec.desktop;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guía de controles"
      onClick={() => {
        sound.playClick(820);
        onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-neutral-950/85"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-neutral-950 border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 bg-neutral-900/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-orbitron font-bold text-sm sm:text-base text-neutral-100 truncate">
                Guía de Controles
              </h2>
              <p className="text-[11px] text-neutral-400 truncate">
                Laboratorio y unidades experimentales
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Desktop / Mobile Scheme Switcher */}
            <div className="flex items-center p-0.5 rounded-lg bg-neutral-900 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  sound.playClick(960);
                  setInputMode('desktop');
                }}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-mono-code font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'desktop'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Escritorio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick(960);
                  setInputMode('mobile');
                }}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-mono-code font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'mobile'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Móvil</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                sound.playClick(820);
                onClose();
              }}
              aria-label="Cerrar guía de controles"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-100 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Context Tabs (Lab + 4 Bots) */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-white/10 bg-neutral-900/35 flex items-center gap-1.5 overflow-x-auto">
          {CONTROLS_CONTEXT_ORDER.map((ctxId) => {
            const tab = CONTROLS_CATALOG[ctxId];
            const active = selectedContext === ctxId;
            return (
              <button
                key={ctxId}
                type="button"
                onClick={() => {
                  sound.playClick(980);
                  setSelectedContext(ctxId);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-mono-code font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? `${tab.accentBg} ${tab.accentText} border ${tab.accentBorder}`
                    : 'text-neutral-400 hover:text-neutral-100 hover:bg-white/5 border border-transparent'
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Selected Context Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          <div>
            <h3 className={`font-orbitron font-bold text-sm ${activeSpec.accentText}`}>
              {activeSpec.title}
            </h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              {activeSpec.subtitle}
            </p>
          </div>

          <div className="divide-y divide-white/10 border-t border-b border-white/10">
            {bindings.map((item) => (
              <div
                key={item.input}
                className="py-2.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-neutral-100">
                    {item.action}
                  </div>
                  {item.note && (
                    <div className="text-[11px] text-neutral-400 mt-0.5">
                      {item.note}
                    </div>
                  )}
                </div>
                <kbd className="px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-white/15 font-mono-code text-[11px] font-bold text-cyan-200 whitespace-nowrap shrink-0">
                  {item.input}
                </kbd>
              </div>
            ))}
          </div>

          {selectedContext === 'lab' && (
            <div className="pt-1">
              <div className="text-xs font-semibold text-neutral-200 mb-2">
                Cómo empezar una prueba
              </div>
              <div className="space-y-1.5">
                {LAB_QUICK_STEPS.map((step) => (
                  <div
                    key={step.num}
                    className="flex items-baseline gap-2 text-xs text-neutral-300"
                  >
                    <span className="font-mono-code text-cyan-300 font-bold">
                      {step.num}.
                    </span>
                    <span>{step.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-neutral-900/60 border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              sound.playClick(920);
              onResetOnboarding();
              setResetConfirmed(true);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-mono-code text-neutral-300 hover:text-cyan-300 hover:bg-white/5 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {resetConfirmed
                ? 'Ayudas reactivadas'
                : 'Volver a mostrar ayudas'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick(820);
              onClose();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-mono-code text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
