import { MINIGAME } from '@/engine/constants';
import type { AssistRoll, MinigameResult } from '@/engine/minigames/minigame.types';

export interface MinigameResultsProps {
  readonly result: MinigameResult;
  readonly lastAssist: AssistRoll | null;
  /** The game's own summary lines (at most three); the first one is the headline. */
  readonly lines: readonly string[];
  /** Steps the played run took, when the held final state carries them. */
  readonly steps?: number;
}

/** A sim mode token as a plain sentence fragment: `CRASHED_IMPACT_DRIFT` → `Crashed impact drift`. */
function humanizeMode(mode: string): string {
  const words = mode.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The shared Results middle section: the game's own first summary line as the headline
 * (the humanized outcome when the game summarized nothing), then the held engine verdict
 * lines, then the game's remaining lines. The headline keeps win/lose styling.
 */
export function MinigameResults({ result, lastAssist, lines, steps }: MinigameResultsProps) {
  const flipped =
    lastAssist !== null && (result.finalMode === 'ASSIST' || result.finalMode === 'FAULT');
  const hasLines = lines.length > 0;
  const outcome = `Outcome: ${humanizeMode(result.finalMode)}`;
  return (
    <section
      aria-label="Run result"
      data-testid="minigame-results"
      className="flex flex-col gap-3 p-4"
    >
      <h2
        role="status"
        className={
          result.won ? 'text-title font-bold text-success' : 'text-title font-bold text-danger'
        }
      >
        {hasLines ? lines[0] : outcome}
      </h2>
      {hasLines ? <p className="text-sm text-foreground">{outcome}</p> : null}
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
      {lines.slice(1).map((line) => (
        <p key={line} className="text-sm text-muted-foreground">
          {line}
        </p>
      ))}
    </section>
  );
}
