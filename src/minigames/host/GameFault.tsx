import { AssistDock } from './AssistDock';
import type { MinigameDockProps, MinigameDockText } from './hostTypes';

const FAULT_DOCK_TEXT: MinigameDockText = { roll: 'Take the d100 assist' };

/** What the shell shows in place of a game whose screen failed or could not load. */
export function GameFault() {
  return (
    <p role="alert" className="p-4 text-label text-muted-foreground">
      This game stopped working. Take the d100 assist below to carry on.
    </p>
  );
}

/** The dock when a game's own dock failed: the assist alone, so the player is never stuck. */
export function FaultDock(props: MinigameDockProps) {
  return <AssistDock text={FAULT_DOCK_TEXT} {...props} />;
}
