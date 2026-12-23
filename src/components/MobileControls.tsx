import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CircleDot,
  Droplets,
  Flame,
  Focus,
  Gamepad2,
  Hand,
  LogOut,
  Navigation,
  RefreshCw,
  RotateCw,
  Smartphone,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { PilotState, ViewMode } from './LabCanvas';
import { sound } from '../utils/audio';
import {
  isPortraitPhoneViewport,
  subscribeCoalescedViewport,
} from '../utils/viewport';

interface MobileControlsProps {
  enabled: boolean;
  viewMode: ViewMode;
  pilotState: PilotState;
  onMove: (x: number, y: number, sprint?: boolean) => void;
  onVertical: (v: number) => void;
  onJump: () => void;
  onPrimaryDown: () => void;
  onPrimaryUp: () => void;
  onSecondary: () => void;
  onContextAction: () => void;
  onEnterBotControl: () => void;
  onExitBotControl: () => void;
  onReturnToLab: () => void;
}

const STICK_MAX_RADIUS = 38;
const STICK_DEADZONE = 0.12;
const SPRINT_THRESHOLD = 0.84;

export const MobileControls: React.FC<MobileControlsProps> = ({
  enabled,
  viewMode,
  pilotState,
  onMove,
  onVertical,
  onJump,
  onPrimaryDown,
  onPrimaryUp,
  onSecondary,
  onContextAction,
  onEnterBotControl,
  onExitBotControl,
  onReturnToLab,
}) => {
  const [isPortrait, setIsPortrait] = useState<boolean>(false);
  const [portraitDismissed, setPortraitDismissed] = useState<boolean>(false);
  const [primaryPressed, setPrimaryPressed] = useState<boolean>(false);
  const [verticalDir, setVerticalDir] = useState<number>(0);

  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickKnobRef = useRef<HTMLDivElement | null>(null);
  const stickRingRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const primaryPointerIdRef = useRef<number | null>(null);

  const isBot = pilotState.controlMode === 'bot';
  const unitId = pilotState.activeUnitId ?? 'watering-bot';
  const showGamepad = enabled && (isBot || viewMode === 'walk');

  // Track viewport orientation for landscape ("doblado") mode guidance (coalesced per rAF)
  useEffect(() => {
    const checkOrientation = () => {
      const portrait = isPortraitPhoneViewport();
      setIsPortrait((prev) => (prev === portrait ? prev : portrait));
      if (!portrait) {
        setPortraitDismissed((prev) => (prev ? false : prev));
      }
    };
    checkOrientation();
    return subscribeCoalescedViewport(checkOrientation);
  }, []);

  const callbacksRef = useRef({
    onMove,
    onVertical,
    onPrimaryUp,
  });
  callbacksRef.current = {
    onMove,
    onVertical,
    onPrimaryUp,
  };

  // Reset all continuous touch inputs & active pointer locks whenever visibility, mode, or unit changes
  useEffect(() => {
    primaryPointerIdRef.current = null;
    stickPointerIdRef.current = null;
    setPrimaryPressed(false);
    setVerticalDir(0);
    if (!showGamepad) {
      callbacksRef.current.onMove(0, 0, false);
      callbacksRef.current.onVertical(0);
      callbacksRef.current.onPrimaryUp();
    }
    return () => {
      primaryPointerIdRef.current = null;
      stickPointerIdRef.current = null;
      callbacksRef.current.onMove(0, 0, false);
      callbacksRef.current.onVertical(0);
      callbacksRef.current.onPrimaryUp();
    };
  }, [showGamepad, isBot, unitId]);

  // Safety net: clear stuck primary/stick pointer locks if pointerup/cancel fires on window
  useEffect(() => {
    const handleGlobalPointerEnd = (e: PointerEvent) => {
      if (primaryPointerIdRef.current === e.pointerId) {
        primaryPointerIdRef.current = null;
        setPrimaryPressed(false);
        callbacksRef.current.onPrimaryUp();
      }
      if (stickPointerIdRef.current === e.pointerId) {
        stickPointerIdRef.current = null;
        if (stickKnobRef.current) {
          stickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
        }
        if (stickRingRef.current) {
          stickRingRef.current.style.borderColor = 'rgba(255, 255, 255, 0.16)';
        }
        callbacksRef.current.onMove(0, 0, false);
      }
    };
    window.addEventListener('pointerup', handleGlobalPointerEnd);
    window.addEventListener('pointercancel', handleGlobalPointerEnd);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerEnd);
      window.removeEventListener('pointercancel', handleGlobalPointerEnd);
    };
  }, []);

  if (!enabled) return null;

  const handleRequestLandscape = async () => {
    sound.playClick(1050);
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen may be restricted in some embedded/iOS contexts
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // iOS Safari requires manual physical device rotation
    }
  };

  // Analog Left Thumbstick (zero React re-renders during drag)
  const updateStickFromClient = (clientX: number, clientY: number) => {
    const dx = clientX - stickCenterRef.current.x;
    const dy = clientY - stickCenterRef.current.y;
    const rawDist = Math.hypot(dx, dy);
    const clampedDist = Math.min(STICK_MAX_RADIUS, rawDist);
    const angle = Math.atan2(dy, dx);
    const clampedX = Math.cos(angle) * clampedDist;
    const clampedY = Math.sin(angle) * clampedDist;

    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
    }

    const normMag = clampedDist / STICK_MAX_RADIUS;
    const isSprint = normMag >= SPRINT_THRESHOLD;
    if (stickRingRef.current) {
      stickRingRef.current.style.borderColor = isSprint
        ? 'rgba(56, 189, 248, 0.85)'
        : 'rgba(255, 255, 255, 0.22)';
    }

    if (normMag < STICK_DEADZONE) {
      onMove(0, 0, false);
      return;
    }

    const scaled = (normMag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
    const nx = (clampedX / Math.max(1, clampedDist)) * scaled;
    const ny = -(clampedY / Math.max(1, clampedDist)) * scaled; // Up on stick = +forward
    onMove(nx, ny, isSprint);
  };

  const resetStick = () => {
    stickPointerIdRef.current = null;
    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (stickRingRef.current) {
      stickRingRef.current.style.borderColor = 'rgba(255, 255, 255, 0.16)';
    }
    onMove(0, 0, false);
  };

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickPointerIdRef.current !== null && stickPointerIdRef.current !== e.pointerId) return;
    const rect = stickBaseRef.current?.getBoundingClientRect();
    if (!rect) return;
    stickPointerIdRef.current = e.pointerId;
    stickCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture edge cases
    }
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    resetStick();
  };

  // Holdable Primary Action Button
  const handlePrimaryPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!isBot && pilotState.canUsePedestal && pilotState.nearPedestal) {
      primaryPointerIdRef.current = null;
      setPrimaryPressed(false);
      onEnterBotControl();
      return;
    }
    // Always accept a fresh press cleanly (never lock out if a previous pointer was lost)
    primaryPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture edge cases
    }
    setPrimaryPressed(true);
    onPrimaryDown();
  };

  const handlePrimaryPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (primaryPointerIdRef.current !== null && primaryPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    primaryPointerIdRef.current = null;
    setPrimaryPressed(false);
    onPrimaryUp();
  };

  // Holdable Altitude Buttons (Watering Bot)
  const startVertical = (dir: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/unsupported pointer capture edge cases
    }
    setVerticalDir(dir);
    onVertical(dir);
  };
  const stopVertical = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setVerticalDir(0);
    onVertical(0);
  };

  // Resolve primary/secondary/context labels & icons per mode
  const primarySpec = (() => {
    if (!isBot) {
      if (pilotState.canUsePedestal && pilotState.nearPedestal) {
        return {
          label: 'Pilotar',
          accent: 'bg-emerald-500/85 border-emerald-300 text-white shadow-emerald-500/30',
          icon: <Gamepad2 className="w-6 h-6" />,
        };
      }
      return {
        label: 'Usar',
        accent: 'bg-cyan-500/75 border-cyan-300/80 text-white shadow-cyan-500/25',
        icon: <Hand className="w-6 h-6" />,
      };
    }
    if (unitId === 'minotaur') {
      return {
        label: 'Puño',
        accent: 'bg-amber-500/80 border-amber-300/85 text-white shadow-amber-500/30',
        icon: <Flame className="w-6 h-6" />,
      };
    }
    if (unitId === 'trash-man') {
      return {
        label: 'Comer',
        accent: 'bg-emerald-500/80 border-emerald-300/85 text-white shadow-emerald-500/30',
        icon: <Trash2 className="w-6 h-6" />,
      };
    }
    if (unitId === 'ball-bot') {
      return {
        label: 'Turbo',
        accent: 'bg-sky-500/80 border-sky-300/85 text-white shadow-sky-500/30',
        icon: <Zap className="w-6 h-6" />,
      };
    }
    if (pilotState.attackMode === 'balloon') {
      return {
        label: 'Globo',
        accent: 'bg-sky-500/80 border-sky-300/85 text-white shadow-sky-500/30',
        icon: <CircleDot className="w-6 h-6" />,
      };
    }
    return {
      label: 'Chorro',
      accent: 'bg-cyan-500/80 border-cyan-300/85 text-white shadow-cyan-500/30',
      icon: <Droplets className="w-6 h-6" />,
    };
  })();

  const secondarySpec = (() => {
    if (!isBot) {
      return {
        label: 'Saltar',
        onTrigger: onJump,
        accent: 'bg-neutral-900/80 border-white/25 text-neutral-100',
        icon: <ArrowUp className="w-5 h-5" />,
      };
    }
    if (unitId === 'minotaur') {
      return {
        label: 'Ímpetu',
        onTrigger: onSecondary,
        accent: 'bg-orange-500/70 border-orange-300/75 text-white',
        icon: <Zap className="w-5 h-5" />,
      };
    }
    if (unitId === 'trash-man') {
      return {
        label: `Escupir${pilotState.scrapCharges ? ` (${pilotState.scrapCharges})` : ''}`,
        onTrigger: onSecondary,
        accent:
          (pilotState.scrapCharges ?? 0) > 0
            ? 'bg-amber-500/80 border-amber-300/85 text-white'
            : 'bg-neutral-900/75 border-white/20 text-neutral-300',
        icon: <Sparkles className="w-5 h-5" />,
      };
    }
    if (unitId === 'ball-bot') {
      return {
        label: 'Saltar',
        onTrigger: onJump,
        accent: 'bg-neutral-900/80 border-sky-300/50 text-sky-200',
        icon: <ArrowUp className="w-5 h-5" />,
      };
    }
    return null;
  })();

  const contextSpec = (() => {
    if (!isBot) {
      return null;
    }
    if (unitId === 'minotaur') {
      if (pilotState.nearRedoButton) {
        return {
          label: 'Redo',
          onTrigger: onContextAction,
          accent: 'bg-emerald-600/85 border-emerald-300 text-white',
          icon: <RefreshCw className="w-4 h-4" />,
        };
      }
      if (pilotState.nearBrickFix) {
        return {
          label: 'Reparar',
          onTrigger: onContextAction,
          accent: 'bg-sky-600/85 border-sky-300 text-white',
          icon: <RefreshCw className="w-4 h-4" />,
        };
      }
      return {
        label: 'Reset',
        onTrigger: onContextAction,
        accent: 'bg-neutral-900/75 border-white/20 text-neutral-200',
        icon: <RefreshCw className="w-4 h-4" />,
      };
    }
    if (unitId === 'trash-man') {
      return null;
    }
    if (unitId === 'ball-bot') {
      return {
        label: pilotState.raceOnTrack ? 'Bahía' : 'Circuito',
        onTrigger: onContextAction,
        accent: pilotState.ballOnTeleporter
          ? 'bg-amber-500/90 border-amber-300 text-white shadow-lg shadow-amber-500/30'
          : 'bg-sky-600/75 border-sky-300/70 text-white',
        icon: <CircleDot className="w-4 h-4" />,
      };
    }
    return {
      label: pilotState.attackMode === 'hose' ? 'Modo: Chorro' : 'Modo: Globo',
      onTrigger: onContextAction,
      accent: 'bg-neutral-900/80 border-cyan-400/40 text-cyan-200',
      icon: <RefreshCw className="w-4 h-4" />,
    };
  })();

  return (
    <>
      {/* Portrait Orientation Prompt — Mobile Controls are crafted for Landscape ("Forma Doblado") */}
      {isPortrait && !portraitDismissed && (
        <div className="fixed inset-0 z-50 bg-neutral-950/95 flex items-center justify-center p-6 pointer-events-auto">
          <div className="w-full max-w-xs bg-neutral-900/95 border border-white/15 rounded-2xl p-5 text-center shadow-2xl">
            <div className="mx-auto mb-3.5 w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
              <div className="relative flex items-center justify-center">
                <Smartphone className="w-7 h-7 -rotate-90 transition-transform" />
                <RotateCw className="w-3.5 h-3.5 absolute -top-1.5 -right-2 text-amber-300" />
              </div>
            </div>
            <h2 className="font-orbitron font-bold text-sm tracking-wide text-neutral-100">
              Modo Horizontal
            </h2>
            <p className="mt-1.5 text-xs text-neutral-300 leading-relaxed">
              Gira tu teléfono de lado (doblado) para usar los controles táctiles cómodamente con ambos pulgares.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                onClick={handleRequestLandscape}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-mono-code font-bold text-xs transition-colors cursor-pointer"
              >
                Activar Horizontal
              </button>
              <button
                onClick={() => {
                  sound.playClick(900);
                  setPortraitDismissed(true);
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 font-mono-code text-xs transition-colors cursor-pointer"
              >
                Continuar así
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Landscape Dual-Thumb Gamepad Overlay (Zero Center Occlusion) */}
      {showGamepad && (
        <div
          className="fixed inset-0 z-[25] pointer-events-none select-none touch-none"
          style={{
            paddingLeft: 'max(14px, env(safe-area-inset-left))',
            paddingRight: 'max(14px, env(safe-area-inset-right))',
            paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
          }}
        >
          {/* LEFT THUMB ZONE: Analog Movement Joystick */}
          <div className="absolute bottom-3.5 left-4 flex flex-col items-start gap-2 pointer-events-auto">
            {isBot ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sound.playClick(950);
                  onExitBotControl();
                }}
                className="min-h-[38px] px-3 rounded-xl bg-amber-600/90 active:scale-95 border border-amber-300/70 text-white font-mono-code text-[11px] font-bold flex items-center gap-1.5 shadow-lg touch-none transition-transform whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Volver al Lab</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    sound.playClick(950);
                    onSecondary();
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl bg-neutral-950/80 active:scale-95 border border-white/15 text-neutral-200 font-mono-code text-[11px] font-semibold flex items-center gap-1.5 shadow-lg touch-none transition-transform whitespace-nowrap"
                >
                  <Focus className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Mesa</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    sound.playClick(950);
                    onReturnToLab();
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl bg-neutral-950/80 active:scale-95 border border-cyan-400/35 text-cyan-200 font-mono-code text-[11px] font-semibold flex items-center gap-1.5 shadow-lg touch-none transition-transform whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Volver al Lab</span>
                </button>
              </div>
            )}

            <div
              ref={stickBaseRef}
              onPointerDown={handleStickPointerDown}
              onPointerMove={handleStickPointerMove}
              onPointerUp={handleStickPointerUp}
              onPointerCancel={handleStickPointerUp}
              onLostPointerCapture={handleStickPointerUp}
              aria-label="Joystick de movimiento"
              className="relative w-[116px] h-[116px] rounded-full bg-neutral-950/70 flex items-center justify-center touch-none shadow-2xl"
            >
              <div
                ref={stickRingRef}
                className="absolute inset-0 rounded-full border-2 transition-colors"
                style={{ borderColor: 'rgba(255, 255, 255, 0.16)' }}
              />
              {/* Subtle directional ticks */}
              <span className="absolute top-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white/25" />
              <span className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white/25" />
              <span className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/25" />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/25" />

              {/* Analog Thumb Nub */}
              <div
                ref={stickKnobRef}
                className="w-12 h-12 rounded-full bg-gradient-to-b from-neutral-700/90 to-neutral-900/95 border border-cyan-300/55 shadow-lg flex items-center justify-center will-change-transform"
              >
                <div className="w-4 h-4 rounded-full bg-cyan-400/35 border border-cyan-300/60" />
              </div>
            </div>
          </div>

          {/* RIGHT THUMB ZONE: Ergonomic Action Arc (Swipe open screen to look/aim) */}
          <div className="absolute bottom-3.5 right-4 flex items-end gap-2.5 pointer-events-auto">
            {/* Secondary + Context Column */}
            <div className="flex flex-col items-end gap-2 mb-1">
              {isBot && contextSpec && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    sound.playClick(1000);
                    contextSpec.onTrigger();
                  }}
                  className={`min-h-[42px] px-3 rounded-xl border font-mono-code text-[10px] font-bold flex items-center gap-1.5 whitespace-nowrap touch-none active:scale-95 transition-transform shadow-lg ${contextSpec.accent}`}
                >
                  {contextSpec.icon}
                  <span>{contextSpec.label}</span>
                </button>
              )}

              {secondarySpec && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    sound.playClick(1020);
                    secondarySpec.onTrigger();
                  }}
                  className={`w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 font-mono-code text-[9px] font-bold leading-none touch-none active:scale-95 transition-transform shadow-xl ${secondarySpec.accent}`}
                >
                  {secondarySpec.icon}
                  <span className="max-w-[50px] truncate">{secondarySpec.label}</span>
                </button>
              )}
            </div>

            {/* Primary Action Thumb Button (Holdable for Hose / Boost / Calibrate) */}
            <button
              type="button"
              onPointerDown={handlePrimaryPointerDown}
              onPointerUp={handlePrimaryPointerUp}
              onPointerCancel={handlePrimaryPointerUp}
              onLostPointerCapture={handlePrimaryPointerUp}
              className={`w-[72px] h-[72px] rounded-full border-2 flex flex-col items-center justify-center gap-1 font-mono-code text-[10px] font-bold uppercase tracking-wide touch-none transition-transform shadow-2xl ${
                primarySpec.accent
              } ${primaryPressed ? 'scale-[0.92] brightness-110' : 'scale-100'}`}
            >
              {primarySpec.icon}
              <span>{primarySpec.label}</span>
            </button>

            {/* Watering Bot Flight Altitude Controls (Holdable Up / Down on the far right) */}
            {isBot && unitId === 'watering-bot' && (
              <div className="flex flex-col gap-2 mb-1">
                <button
                  type="button"
                  onPointerDown={startVertical(1)}
                  onPointerUp={stopVertical}
                  onPointerCancel={stopVertical}
                  onLostPointerCapture={stopVertical}
                  aria-label="Subir"
                  className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center font-mono-code text-[9px] font-bold touch-none transition-transform active:scale-95 shadow-lg ${
                    verticalDir > 0
                      ? 'bg-cyan-500/85 border-cyan-200 text-white'
                      : 'bg-neutral-950/75 border-white/20 text-cyan-200'
                  }`}
                >
                  <ArrowUp className="w-4 h-4" />
                  <span>Subir</span>
                </button>
                <button
                  type="button"
                  onPointerDown={startVertical(-1)}
                  onPointerUp={stopVertical}
                  onPointerCancel={stopVertical}
                  onLostPointerCapture={stopVertical}
                  aria-label="Bajar"
                  className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center font-mono-code text-[9px] font-bold touch-none transition-transform active:scale-95 shadow-lg ${
                    verticalDir < 0
                      ? 'bg-cyan-500/85 border-cyan-200 text-white'
                      : 'bg-neutral-950/75 border-white/20 text-cyan-200'
                  }`}
                >
                  <ArrowDown className="w-4 h-4" />
                  <span>Bajar</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
