export const KEYBOARD_GAP_PX = 120;

/**
 * The tallest height seen while no field is focused. A focused field means a shrunk viewport
 * may be the soft keyboard, so it never teaches the baseline — except the first measurement,
 * because detection cannot switch on without any baseline at all.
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
  if (editableFocused && currentBaselineHeight > 0) return currentBaselineHeight;
  return Math.max(currentBaselineHeight, innerHeight, visualHeight ?? 0);
}

/** The soft keyboard is up: a text field is focused and the visual viewport lost > the gap. */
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
