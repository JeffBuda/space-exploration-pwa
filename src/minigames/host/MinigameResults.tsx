import { MINIGAME } from '@/engine/constants';
import type { AssistRoll, MinigameResult } from '@/engine/minigames/minigame.types';

export interface MinigameResultsProps {
  readonly result: MinigameResult;
  readonly lastAssist: AssistRoll | null;
  /** The game's own summary lines (at most three). */
  readonly lines: readonly string[];
  /** Steps the played run took, when the held final state carries them. */
  readonly steps?: number;
}

/** A sim mode token as a plain sentence fragment: `CRASHED_IMPACT_DRIFT` → `Crashed impact drift`. */
function humanizeMode(mode: string): string {
  const words = mode.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The shared Results middle section: the held engine verdict, generic lines, then the game's. */
export function MinigameResults({ result, lastAssist, lines, steps }: MinigameResultsProps) {
  const flipped =
    lastAssist !== null && (result.finalMode === 'ASSIST' || result.finalMode === 'FAULT');
  return (
    <section
      aria-label="Run result"
      data-testid="minigame-results"
      className="flex flex-col gap-3 p-4"
    >
      <h2 role="status" className="text-title font-bold text-foreground">
        {result.won ? 'You won' : 'You lost'}
      </h2>
      <p className="text-sm text-foreground">Outcome: {humanizeMode(result.finalMode)}</p>
      {steps !== undefined ? (
        <p className="text-sm text-foreground">
          Finished in {(steps / MINIGAME.STEPS_PER_SECOND).toFixed(1)} seconds ({steps} steps).
        </p>
      ) : null}
      {flipped ? (
        <p className="text-sm text-foreground">
          Quark flip: rolled {lastAssist.roll}, needed {lastAssist.threshold}+.
        </p>
      ) : null}
      {lines.map((line) => (
        <p key={line} className="text-sm text-muted-foreground">
          {line}
        </p>
      ))}
    </section>
  );
}
