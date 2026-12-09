import type { DeviceInfo } from './minigameLogExport';

/** What a bug report needs to know about the screen and browser the game ran on. */
export function readDeviceInfo(): DeviceInfo {
  const matches = (query: string): boolean => window.matchMedia(query).matches;
  return {
    userAgent: navigator.userAgent,
    viewport: [window.innerWidth, window.innerHeight],
    dpr: window.devicePixelRatio,
    standalone: matches('(display-mode: standalone)'),
    reducedMotion: matches('(prefers-reduced-motion: reduce)'),
  };
}
