import React, { useEffect, useState } from 'react';

export interface StartupLoadState {
  ready: boolean;
  progress: number; // 0..100
  stage: string;
  detail: string;
  error?: string | null;
}

interface StartupLoadingScreenProps {
  state: StartupLoadState;
}

export const StartupLoadingScreen: React.FC<StartupLoadingScreenProps> = ({ state }) => {
  const [fadingOut, setFadingOut] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    if (!state.ready) {
      setFadingOut(false);
      setUnmounted(false);
      return;
    }

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 60);

    const unmountTimer = window.setTimeout(() => {
      setUnmounted(true);
    }, 380);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, [state.ready]);

  if (unmounted) return null;

  const clampedProgress = Math.max(0, Math.min(100, Math.round(state.progress)));
  const hasError = Boolean(state.error);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!state.ready}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between overflow-hidden bg-[#050a14] text-slate-100 select-none transition-opacity duration-300 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 44%, rgba(14, 165, 233, 0.14) 0%, rgba(9, 18, 35, 0.72) 48%, #050a14 100%), linear-gradient(rgba(56, 189, 248, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.045) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 44px 44px, 44px 44px',
      }}
    >
      {/* Subtle architectural viewport corner brackets */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-5 sm:inset-8">
        <div className="absolute top-0 left-0 h-7 w-7 border-t-2 border-l-2 border-sky-400/70" />
        <div className="absolute top-0 right-0 h-7 w-7 border-t-2 border-r-2 border-sky-400/70" />
        <div className="absolute bottom-0 left-0 h-7 w-7 border-b-2 border-l-2 border-sky-400/70" />
        <div className="absolute bottom-0 right-0 h-7 w-7 border-b-2 border-r-2 border-sky-400/70" />
      </div>

      {/* Top quiet header line */}
      <div className="relative z-10 w-full max-w-2xl px-8 pt-10 sm:pt-12 flex items-center justify-between text-xs font-mono-code text-slate-400 tracking-wide">
        <span>Luis O&apos;Neill</span>
        <span aria-hidden="true" className="h-px flex-1 mx-5 bg-sky-400/20" />
        <span className="text-sky-300">Spark &amp; System</span>
      </div>

      {/* Central focal loading core */}
      <div className="relative z-10 flex w-full max-w-lg flex-col items-center px-8 text-center">
        {/* Dual counter-rotating orbital emblem with tabular progress readout */}
        <div className="relative mb-8 flex h-28 w-28 items-center justify-center">
          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="rgba(148, 163, 184, 0.16)"
              strokeWidth="3"
            />
            <circle
              cx="60"
              cy="60"
              r="38"
              fill="rgba(14, 165, 233, 0.08)"
              stroke="rgba(56, 189, 248, 0.18)"
              strokeWidth="1.5"
            />
          </svg>

          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 h-full w-full animate-spin motion-reduce:animate-none"
            style={{ animationDuration: '2.4s' }}
            aria-hidden="true"
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke={hasError ? '#f59e0b' : '#38bdf8'}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray="96 235"
            />
          </svg>

          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 h-full w-full animate-spin motion-reduce:animate-none"
            style={{ animationDuration: '3.6s', animationDirection: 'reverse' }}
            aria-hidden="true"
          >
            <circle
              cx="60"
              cy="60"
              r="38"
              fill="none"
              stroke={hasError ? '#fbbf24' : '#7dd3fc'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="62 180"
            />
          </svg>

          <span className="font-mono-code text-xl font-bold tabular-nums text-sky-300">
            {clampedProgress}%
          </span>
        </div>

        {/* Title & subtitle */}
        <h1 className="font-orbitron text-2xl sm:text-3xl font-bold tracking-wide text-slate-50 text-balance">
          Laboratorio Interactivo 3D
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-slate-400">
          Preparando el entorno hasta que puedas caminar con fluidez
        </p>

        {/* Smooth GPU-composited progress bar */}
        <div className="mt-8 w-full">
          <div className="mb-2.5 flex items-baseline justify-between gap-4 text-xs font-mono-code">
            <span className={hasError ? 'text-amber-300 font-semibold' : 'text-sky-300 font-semibold'}>
              {state.stage}
            </span>
            <span className="text-slate-400 tabular-nums shrink-0">
              {clampedProgress}%
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-900/95 border border-sky-400/25">
            <div
              className={`h-full w-full origin-left transition-transform duration-200 ease-out ${
                hasError
                  ? 'bg-gradient-to-r from-amber-500 to-amber-300'
                  : 'bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-200'
              }`}
              style={{ transform: `scaleX(${clampedProgress / 100})` }}
            />
          </div>

          <p className="mt-2.5 text-xs font-mono-code text-slate-400 min-h-[1rem]">
            {state.error || state.detail}
          </p>
        </div>

        {hasError && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Reintentar carga
          </button>
        )}
      </div>

      {/* Bottom single-row walking controls preview (clean unboxed metadata) */}
      <div className="relative z-10 w-full max-w-2xl px-8 pb-10 sm:pb-12 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-mono-code text-slate-400">
        <span>
          <strong className="text-sky-300 font-semibold">WASD</strong> Caminar
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>
          <strong className="text-sky-300 font-semibold">Mouse</strong> Mirar
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>
          <strong className="text-sky-300 font-semibold">Shift</strong> Correr
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>
          <strong className="text-sky-300 font-semibold">Space</strong> Saltar
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>
          <strong className="text-sky-300 font-semibold">E</strong> Interactuar
        </span>
      </div>
    </div>
  );
};
