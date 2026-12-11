/** Viewport heights the app-shell sizing reads (plain values work in tests). */
export interface ViewportHeights {
  innerHeight: number;
  visualHeight: number | null;
  visualScale: number;
  /** Tallest layout height seen since the last orientation change (0 = none yet). */
  fullHeight?: number;
  /** A text field is focused; only then can a short visual viewport mean the soft keyboard. */
  editableFocused?: boolean;
}

/**
 * Shrink (px) of the visual viewport below the full height that counts as the soft
 * keyboard rather than browser chrome. A phone keyboard covers ~300px; Safari's
 * URL bar only ~50–90px.
 */
export const KEYBOARD_GAP_PX = 120;

/**
 * The tallest height the layout viewport has reported since the tracker last
 * reset it (orientation change, or a window resize while no keyboard was up).
 * iOS can leave both `innerHeight` and the visual height stuck at the
 * keyboard-open size after the keyboard closes, so the shell remembers the full
 * height instead of trusting the stuck values. Browser chrome never extends the
 * remembered height here: this app never scrolls the page, so the chrome does
 * not collapse and re-expand under it.
 */
export function resolveFullHeight({
  innerHeight,
  visualHeight,
  visualOffsetTop = 0,
  currentFullHeight = 0,
}: {
  innerHeight: number;
  visualHeight: number | null;
  visualOffsetTop?: number;
  currentFullHeight?: number;
}): number {
  const seen = Math.max(innerHeight, (visualHeight ?? 0) + visualOffsetTop);
  return Math.max(currentFullHeight, seen);
}

/**
 * Whether the soft keyboard is (visually) up: the visual viewport shrank well
 * below the full height while a text field is focused. The focus requirement is
 * what separates "keyboard up" from the stuck-short heights iOS reports after
 * dismissal — by then the field has blurred, so the shell returns to full height.
 */
export function resolveKeyboardOpen({
  visualHeight,
  fullHeight = 0,
  editableFocused = false,
}: {
  visualHeight: number | null;
  fullHeight?: number;
  editableFocused?: boolean;
}): boolean {
  if (!editableFocused || visualHeight === null || visualHeight <= 0) return false;
  return fullHeight - visualHeight > KEYBOARD_GAP_PX;
}

/**
 * The CSS pixel height the app shell should occupy right now.
 *
 * The visual viewport height while the keyboard is up (it tracks the iOS keyboard
 * and Safari's browser chrome, like `dvh` intends to) — except while pinch-zoomed,
 * where it is scaled and the layout height is the truthful one. With `fullHeight`
 * supplied and the keyboard down, the remembered full height wins so a stuck-short
 * `innerHeight`/`visualHeight` after keyboard dismissal cannot leave a dead band
 * below the app. Falls back to `window.innerHeight` with no visual viewport.
 */
export function resolveAppHeightPx({
  innerHeight,
  visualHeight,
  visualScale,
  fullHeight,
  editableFocused,
}: ViewportHeights): number {
  if (visualScale > 1) return innerHeight;
  const full = fullHeight ?? Math.max(innerHeight, visualHeight ?? 0);
  const keyboardOpen = resolveKeyboardOpen({ visualHeight, fullHeight: full, editableFocused });
  if (keyboardOpen && visualHeight !== null) return Math.round(visualHeight);
  if (fullHeight !== undefined) return Math.max(innerHeight, full, visualHeight ?? 0);
  if (visualHeight !== null && visualHeight > 0) return Math.round(visualHeight);
  return innerHeight;
}
