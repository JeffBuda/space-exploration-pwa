/**
 * Whether iOS left the visual viewport stuck short in an installed app.
 *
 * Device traces (Appendix A of docs/implementation-punchlist.md) show it: after a keyboard cycle
 * `100dvh`, `innerHeight`, `visualViewport.height` and a fixed `bottom: 0` box all read 793 on an
 * iPhone 15 while `100lvh` and `screen.height` keep the true 852, until a finger pan refreshes
 * WebKit. `100lvh` is therefore the reference: it needs no learned baseline, so it also catches a
 * viewport that was already stuck at launch, and it is never short because of browser toolbars
 * (the check is limited to installed apps, where there are none).
 */
export const BOTTOM_GAP_TOLERANCE_PX = 1;

/** How long to wait after the last viewport event for iOS's resize animation to settle. */
export const GAP_RECOVERY_SETTLE_MS = 600;

/** Nudges per stuck episode; the count resets once the viewport is full again. */
export const MAX_RECOVERY_ATTEMPTS = 2;

/** `<html>` attribute that `index.css` reads to give the root scroll room during a nudge. */
export const VIEWPORT_NUDGE_ATTR = 'data-viewport-nudge';

/** How far the recovery nudge scrolls the page before returning it. */
export const NUDGE_SCROLL_PX = 20;

/** A pinch zoom shrinks the visual viewport legitimately; scales within this of 1 are not zoom. */
const SCALE_TOLERANCE = 0.01;

export interface BottomGapRecoveryInput {
  /** Running as an installed app, where nothing but an input view shortens the viewport. */
  readonly standalone: boolean;
  /** A keyboard or native picker is up for the focused element. */
  readonly inputFocused: boolean;
  /** The keyboard tracker's `data-keyboard-open` flag. */
  readonly keyboardOpen: boolean;
  /** The page is on screen (a hidden page measures nothing worth healing). */
  readonly visible: boolean;
  /** Current visual viewport height, or `null` where there is none. */
  readonly visualHeight: number | null;
  readonly visualScale: number;
  /** `100lvh`: the tallest viewport the app can have right now. */
  readonly largeHeight: number;
}

/** Pixels the visual viewport is short of the large viewport; 0 when full or when it cannot be judged. */
export function viewportShortfallPx({
  visualHeight,
  visualScale,
  largeHeight,
}: Pick<BottomGapRecoveryInput, 'visualHeight' | 'visualScale' | 'largeHeight'>): number {
  if (visualHeight === null || visualHeight <= 0 || largeHeight <= 0) return 0;
  if (Math.abs(visualScale - 1) > SCALE_TOLERANCE) return 0;
  return Math.max(0, largeHeight - visualHeight);
}

/** True when nothing explains a short viewport: no input view, no zoom, installed and visible. */
export function shouldRecoverBottomGap(input: BottomGapRecoveryInput): boolean {
  const { standalone, inputFocused, keyboardOpen, visible } = input;
  if (!standalone || inputFocused || keyboardOpen || !visible) return false;
  return viewportShortfallPx(input) > BOTTOM_GAP_TOLERANCE_PX;
}

/** Running as an installed app (home-screen launch), not as a browser tab. */
export function isStandalone(win: Window): boolean {
  const iosStandalone = 'standalone' in win.navigator && win.navigator.standalone === true;
  const displayModeStandalone =
    typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches;
  return iosStandalone || displayModeStandalone;
}

/**
 * `100lvh` in CSS px right now, read from a transient probe (0 where the unit is unsupported or
 * nothing is laid out). It stays right while `100dvh`, `innerHeight` and `visualViewport.height`
 * are stale after a keyboard cycle.
 */
export function measureLargeViewportHeight(doc: Document): number {
  const probe = doc.createElement('div');
  probe.setAttribute('data-viewport-probe', 'lvh');
  probe.setAttribute('aria-hidden', 'true');
  doc.body.append(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return height;
}

function afterFrames(win: Window, frames: number, then: () => void): void {
  if (frames <= 0) {
    then();
    return;
  }
  win.requestAnimationFrame(() => {
    afterFrames(win, frames - 1, then);
  });
}

/**
 * A real finger pan refreshes a stale iOS viewport; this is the scripted equivalent. The root is
 * briefly given `100lvh` min-height so there is room to scroll, scrolled by `NUDGE_SCROLL_PX`,
 * then returned two frames later.
 */
export function nudgeViewportScroll(win: Window, doc: Document): void {
  const root = doc.documentElement;
  root.setAttribute(VIEWPORT_NUDGE_ATTR, 'tall');
  win.scrollTo(0, NUDGE_SCROLL_PX);
  afterFrames(win, 2, () => {
    win.scrollTo(0, 0);
    root.removeAttribute(VIEWPORT_NUDGE_ATTR);
  });
}
