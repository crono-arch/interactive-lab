/**
 * Shared viewport, adaptive FOV, coalesced resize, and DPR-tracking helpers.
 * Keeps React HUD state free of resize thrashing and avoids synchronous GPU stalls.
 */

export const BASE_VERTICAL_FOV = 50;
export const REF_LANDSCAPE_ASPECT = 1.35;
export const MAX_ADAPTIVE_VERTICAL_FOV = 68;

/**
 * Computes a comfortable vertical FOV for the current aspect ratio.
 * - On standard/wide screens (aspect >= 1.35): preserves exact BASE_VERTICAL_FOV (50°).
 * - On narrow/portrait viewports (aspect < 1.35): smoothly widens vertical FOV
 *   (clamped at MAX_ADAPTIVE_VERTICAL_FOV = 68°) so horizontal vision is not severely cropped.
 */
export function computeAdaptiveFov(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0) return BASE_VERTICAL_FOV;
  if (aspect >= REF_LANDSCAPE_ASPECT) return BASE_VERTICAL_FOV;

  const baseHalfRad = ((BASE_VERTICAL_FOV * 0.5) * Math.PI) / 180;
  const targetHorizTan = Math.tan(baseHalfRad) * REF_LANDSCAPE_ASPECT;
  const adaptedVertDeg = (2 * Math.atan(targetHorizTan / Math.max(0.45, aspect)) * 180) / Math.PI;
  return Math.max(BASE_VERTICAL_FOV, Math.min(MAX_ADAPTIVE_VERTICAL_FOV, adaptedVertDeg));
}

/**
 * Reads live visual viewport dimensions (respecting mobile dynamic browser chrome),
 * falling back to window.innerWidth / window.innerHeight.
 */
export function getViewportDimensions(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720 };
  }
  const vv = window.visualViewport;
  const width = Math.round(vv?.width || window.innerWidth || 0);
  const height = Math.round(vv?.height || window.innerHeight || 0);
  return { width, height };
}

/**
 * True when the viewport is a narrow portrait phone screen (height > width and width < 820px).
 */
export function isPortraitPhoneViewport(): boolean {
  const { width, height } = getViewportDimensions();
  return height > width && width < 820;
}

/**
 * Subscribes to window resize, orientationchange, visualViewport resize, and fullscreenchange,
 * coalescing rapid bursts to at most 1 callback per animation frame.
 */
export function subscribeCoalescedViewport(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let rafId: number | null = null;
  const schedule = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      listener();
    });
  };

  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('orientationchange', schedule, { passive: true });
  document.addEventListener('fullscreenchange', schedule);
  const vv = window.visualViewport;
  vv?.addEventListener('resize', schedule, { passive: true });

  return () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('resize', schedule);
    window.removeEventListener('orientationchange', schedule);
    document.removeEventListener('fullscreenchange', schedule);
    vv?.removeEventListener('resize', schedule);
  };
}

/**
 * Monitors window.devicePixelRatio changes (e.g., moving a browser window between Retina and 1080p monitors
 * or changing browser zoom) using matchMedia resolution queries, re-binding automatically after each change.
 */
export function subscribeDprChange(listener: (dpr: number) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  let disposed = false;
  let currentMq: MediaQueryList | null = null;

  const handleChange = () => {
    if (disposed) return;
    listener(window.devicePixelRatio || 1);
    bindCurrentDpr();
  };

  const bindCurrentDpr = () => {
    if (currentMq) {
      currentMq.removeEventListener?.('change', handleChange);
      currentMq = null;
    }
    if (disposed) return;
    const dpr = window.devicePixelRatio || 1;
    const mq = window.matchMedia(`(resolution: ${dpr}dppx)`);
    currentMq = mq;
    mq.addEventListener?.('change', handleChange);
  };

  bindCurrentDpr();

  return () => {
    disposed = true;
    if (currentMq) {
      currentMq.removeEventListener?.('change', handleChange);
      currentMq = null;
    }
  };
}
