import type { DeviceInfo } from './debugShell/hostTypes';
import { isStandalone } from './viewportGapRecovery';

/** What the page cannot read from `win` alone: set by the app's own trackers. */
export interface DeviceFacts {
  readonly keyboardOpen: boolean;
  readonly storagePersisted: boolean | null;
  readonly timeZone: string;
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

/** The safe-area insets in px. A transient probe takes the `env()` values as padding, which a custom property cannot hand back as numbers. */
function measureSafeArea(doc: Document): DeviceInfo['safeArea'] {
  const probe = doc.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.padding = SIDES.map((side) => `env(safe-area-inset-${side}, 0px)`).join(' ');
  doc.body.append(probe);
  const style = doc.defaultView?.getComputedStyle(probe);
  const px = (value: string | undefined): number => Number.parseFloat(value ?? '') || 0;
  const insets = {
    top: px(style?.paddingTop),
    right: px(style?.paddingRight),
    bottom: px(style?.paddingBottom),
    left: px(style?.paddingLeft),
  };
  probe.remove();
  return insets;
}

function displayModeOf(win: Window): string {
  if (isStandalone(win)) return 'standalone (installed app)';
  const modes = ['fullscreen', 'minimal-ui'];
  const named = modes.find(
    (mode) =>
      typeof win.matchMedia === 'function' && win.matchMedia(`(display-mode: ${mode})`).matches
  );
  return named ?? 'browser tab';
}

function serviceWorkerOf(win: Window): DeviceInfo['serviceWorker'] {
  if (!('serviceWorker' in win.navigator)) return 'unsupported';
  return win.navigator.serviceWorker.controller === null ? 'not controlled' : 'controlled';
}

function visualViewportOf(win: Window): DeviceInfo['visualViewport'] {
  const { visualViewport: visual } = win;
  if (!visual) return null;
  return {
    width: visual.width,
    height: visual.height,
    offsetTop: visual.offsetTop,
    offsetLeft: visual.offsetLeft,
    scale: visual.scale,
  };
}

/** The device and page facts `debug device` and `debug report` print. */
export function readDebugDevice(win: Window, facts: DeviceFacts): DeviceInfo {
  return {
    viewport: { width: win.innerWidth, height: win.innerHeight },
    visualViewport: visualViewportOf(win),
    screen: {
      width: win.screen.width,
      height: win.screen.height,
      pixelRatio: win.devicePixelRatio,
    },
    safeArea: measureSafeArea(win.document),
    keyboardOpen: facts.keyboardOpen,
    displayMode: displayModeOf(win),
    storagePersisted: facts.storagePersisted,
    serviceWorker: serviceWorkerOf(win),
    online: win.navigator.onLine,
    language: win.navigator.language,
    timeZone: facts.timeZone,
    userAgent: win.navigator.userAgent,
  };
}
