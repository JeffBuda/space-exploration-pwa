import { ActionButton } from '@/components/elements/ActionButton';

/** Room the view keeps under its content for the dock: the button, its padding and a little air. */
export const FIRE_DOCK_RESERVE = 'pb-[4.25rem]';

interface FireDockProps {
  readonly resolving: boolean;
  readonly onFire: () => void;
}

/**
 * FIRE, pinned to the bottom of the screen above the home indicator, the only solid cyan button.
 * It is fixed to the viewport (the stage's own dock slot is not offered while playing) so the thumb
 * finds it in the same place every turn; Results keeps its button under the result, away from this edge.
 */
export function FireDock({ resolving, onFire }: FireDockProps) {
  return (
    <div
      data-testid="capital-encounter-dock"
      className="fixed inset-x-0 bottom-0 z-20 flex justify-center border-t border-border bg-background/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]"
    >
      <div className="flex w-full max-w-md justify-center">
        <ActionButton
          size="lg"
          className="h-[52px] w-full text-base font-semibold tracking-wide"
          disabled={resolving}
          onClick={onFire}
        >
          {resolving ? 'Resolving...' : 'FIRE'}
        </ActionButton>
      </div>
    </div>
  );
}
