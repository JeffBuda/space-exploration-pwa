/**
 * Whether iOS left a dead band below the shell after the soft keyboard closed.
 *
 * Device traces (docs/ios-keyboard-bottom-gap-synopsis.md §9) show the visual
 * viewport stuck short of its pre-keyboard height — `100dvh`/`innerHeight`
 * read 793 while the screen is 852 — until a finger pan refreshes it. The
 * baseline is the tallest height seen while no field was focused
 * (`keyboardDetection.nextBaselineHeight`), so browser chrome that legitimately
 * shortens the viewport (Safari toolbars) never counts as a gap: the height
 * after dismissal simply returns to that baseline.
 */
export const BOTTOM_GAP_TOLERANCE_PX = 1;

/** How long after the keyboard closes to wait for iOS's resize animation to settle. */
export const GAP_RECOVERY_SETTLE_MS = 600;

export interface BottomGapRecoveryInput {
  /** The soft keyboard was up at some point since the last check. */
  readonly keyboardWasOpen: boolean;
  /** The soft keyboard is up now. */
  readonly keyboardOpen: boolean;
  /** Current visual viewport height, or `null` where there is none. */
  readonly visualHeight: number | null;
  /** Tallest height seen while no field was focused (pre-keyboard height). */
  readonly baselineHeight: number;
}

/** True when the keyboard has closed but the viewport is still short of its baseline. */
export function shouldRecoverBottomGap({
  keyboardWasOpen,
  keyboardOpen,
  visualHeight,
  baselineHeight,
}: BottomGapRecoveryInput): boolean {
  if (!keyboardWasOpen || keyboardOpen) return false;
  if (visualHeight === null || visualHeight <= 0 || baselineHeight <= 0) return false;
  return baselineHeight - visualHeight > BOTTOM_GAP_TOLERANCE_PX;
}
