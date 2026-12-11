/** Live viewport measurements the app-shell sizing reads (plain values work in tests). */
export interface VisualViewportSize {
  innerHeight: number;
  visualHeight: number | null;
  /** Pan of the visual viewport within the layout viewport (`visualViewport.offsetTop`). */
  visualOffsetTop?: number;
  visualScale: number;
}

/** The slice of the layout page currently displayed, in CSS pixels. */
export interface VisualViewportRect {
  heightPx: number;
  offsetTopPx: number;
}

/**
 * Shrink (px) of the visual viewport below the keyboard-closed baseline that counts as the
 * soft keyboard rather than browser chrome. A phone keyboard covers ~300px; Safari's URL
 * bar only ~50–90px.
 */
export const KEYBOARD_GAP_PX = 120;

/**
 * The rect the displayed slice occupies: the visual viewport itself. While pinch-zoomed the
 * visual measurements are in zoomed coordinates, so the layout height at the origin is the
 * truthful one. Without a visual viewport (older browsers, tests) it is the layout height.
 *
 * Sizing the shell from this rect — height plus pan offset — covers exactly what is on
 * screen whatever iOS does with the pan, including leaving it displaced after the keyboard
 * closes. Deriving a height from remembered maxima instead can exceed the real viewport
 * and leaves blank below the shell whenever the visual viewport stays panned.
 */
export function resolveVisualViewportRect({
  innerHeight,
  visualHeight,
  visualOffsetTop = 0,
  visualScale,
}: VisualViewportSize): VisualViewportRect {
  if (visualScale > 1 || visualHeight === null || visualHeight <= 0) {
    return { heightPx: innerHeight, offsetTopPx: 0 };
  }
  return {
    heightPx: Math.round(visualHeight),
    offsetTopPx: Math.round(Math.max(0, visualOffsetTop)),
  };
}

/**
 * The keyboard-closed baseline height keyboard detection compares against. It is learned
 * only while no text field is focused: while a field is focused the visual viewport may be
 * shrunk by the keyboard (or the layout height may be stuck short), and learning from
 * either would corrupt the reference. Callers reset it on orientation changes and real
 * window resizes so it is re-learned for the new size.
 */
export function nextBaselineHeight({
  innerHeight,
  visualHeight,
  currentBaselineHeight = 0,
  editableFocused = false,
}: {
  innerHeight: number;
  visualHeight: number | null;
  currentBaselineHeight?: number;
  editableFocused?: boolean;
}): number {
  // A focused first measurement (autofocus mount) still learns: with no baseline
  // at all, detection could never switch on.
  if (editableFocused && currentBaselineHeight > 0) return currentBaselineHeight;
  return Math.max(currentBaselineHeight, innerHeight, visualHeight ?? 0);
}

/**
 * Whether the soft keyboard is (visually) up: the visual viewport shrank well below the
 * baseline while a text field is focused. The focus requirement separates "keyboard up"
 * from browser chrome and from heights iOS leaves stuck after dismissal.
 */
export function resolveKeyboardOpen({
  visualHeight,
  baselineHeight = 0,
  editableFocused = false,
}: {
  visualHeight: number | null;
  baselineHeight?: number;
  editableFocused?: boolean;
}): boolean {
  if (!editableFocused || visualHeight === null || visualHeight <= 0) return false;
  return baselineHeight - visualHeight > KEYBOARD_GAP_PX;
}
