import { ActionButton } from '@/components/elements/ActionButton';
import { AssistDock } from './AssistDock';
import type { MinigameDockProps, MinigameDockText } from './hostTypes';

const FAULT_DOCK_TEXT: MinigameDockText = { roll: () => 'Take the d100 assist' };

/** What the shell shows in place of a game whose screen failed or could not load. */
export function GameFault({ onRetry }: { readonly onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 p-4">
      <p className="text-label text-muted-foreground">
        This game stopped working. Retry loading it, or take the d100 assist below to carry on.
      </p>
      {onRetry ? (
        <ActionButton variant="outline" size="sm" onClick={onRetry}>
          Retry loading the game
        </ActionButton>
      ) : null}
    </div>
  );
}

/** The dock when a game's own dock failed: the assist alone, so the player is never stuck. */
export function FaultDock(props: MinigameDockProps) {
  return <AssistDock text={FAULT_DOCK_TEXT} {...props} />;
}
