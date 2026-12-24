import type { ReactNode } from 'react';
import { DockSettleScope } from '@/components/layout/DockSettleScope';

export interface FullscreenStageProps {
  /** The stage content, centered in the space above the dock. */
  readonly children: ReactNode;
  /** The pinned call-to-action stack under the content; absent while playing. */
  readonly dock?: ReactNode;
}

/** The widest a stage column gets: a phone-sized column, centered, on tablets and desktops. */
const COLUMN = 'mx-auto w-full max-w-md';

/**
 * FullscreenStage — the body of a chromeless screen (`Screen chrome="none"`): a column capped at
 * a phone width, centered across the viewport, with the content centered in the height left above
 * an optional dock. A content block taller than the viewport scrolls from its top edge rather
 * than being cut off. The safe-area insets use `env()` directly: the `--sat`/`--sab` tokens fall
 * back to a notch's height on browsers that have none. Rapid taps are the input of every game, so
 * the stage turns off text selection, the iOS touch callout, the tap highlight and double-tap
 * zoom: a fast tap sequence must never become a selection or a zoom.
 */
export function FullscreenStage({ children, dock }: FullscreenStageProps) {
  return (
    <div
      data-testid="fullscreen-stage"
      className="flex min-h-full w-full touch-manipulation flex-col pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
    >
      <div
        data-testid="fullscreen-stage-content"
        className={`${COLUMN} my-auto flex flex-col justify-center`}
      >
        {children}
      </div>
      {dock ? (
        <div data-testid="fullscreen-stage-dock" className={`${COLUMN} shrink-0 px-3 pt-2`}>
          <DockSettleScope>{dock}</DockSettleScope>
        </div>
      ) : null}
    </div>
  );
}
