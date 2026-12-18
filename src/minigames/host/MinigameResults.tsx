import { CircleCheckBig, CircleX } from 'lucide-react';
import { FactList, type Fact } from '@/components/elements/FactList';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { MINIGAME } from '@/engine/constants';
import type { AssistRoll, MinigameResult } from '@/engine/minigames/minigame.types';
import { cn } from '@/lib/utils';

export interface MinigameResultsProps {
  readonly result: MinigameResult;
  readonly lastAssist: AssistRoll | null;
  /** The game's own summary lines (at most three); the first one is the narrative. */
  readonly lines: readonly string[];
  /** Steps the played run took, when the held final state carries them. */
  readonly steps?: number;
}

/** A sim mode token as a plain sentence fragment: `CRASHED_IMPACT_DRIFT` → `Crashed impact drift`. */
function humanizeMode(mode: string): string {
  const words = mode.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function ResultEmblem({ won }: { readonly won: boolean }) {
  const Icon = won ? CircleCheckBig : CircleX;
  return (
    <div
      data-testid="minigame-result-emblem"
      className={cn(
        'flex h-24 w-24 items-center justify-center rounded-full p-2',
        won ? 'bg-success-bg' : 'bg-destructive/10'
      )}
    >
      <Icon aria-hidden="true" className={cn('h-14 w-14', won ? 'text-success' : 'text-danger')} />
    </div>
  );
}

/** The run's measured facts: its time and, for a Quark flip, the d100 against its threshold. */
function runFacts(
  result: MinigameResult,
  lastAssist: AssistRoll | null,
  steps: number | undefined
): readonly Fact[] {
  const facts: Fact[] = [];
  if (steps !== undefined) {
    facts.push({
      label: 'Time',
      value: `${(steps / MINIGAME.STEPS_PER_SECOND).toFixed(1)} s (${String(steps)} steps)`,
    });
  }
  const flipped =
    lastAssist !== null && (result.finalMode === 'ASSIST' || result.finalMode === 'FAULT');
  if (flipped) {
    facts.push({
      label: 'Quark flip',
      value: `Rolled ${String(lastAssist.roll)}, needed ${String(lastAssist.threshold)}+`,
      tone: lastAssist.succeeded ? 'success' : 'danger',
    });
  }
  return facts;
}

/**
 * The shared Results middle section, laid out like the end-game card: a green check (won) or a
 * red cross (lost) emblem, a SUCCESS/FAILED headline, the humanized final mode as a badge, the
 * game's first summary line as the narrative, then a card of the run's facts and the game's
 * remaining lines.
 */
export function MinigameResults({ result, lastAssist, lines, steps }: MinigameResultsProps) {
  const won = result.won;
  const facts = runFacts(result, lastAssist, steps);
  const [narrative, ...rest] = lines;
  return (
    <section
      aria-label="Run result"
      data-testid="minigame-results"
      data-result={won ? 'won' : 'lost'}
      className="flex flex-col items-center gap-4 p-4 text-center"
    >
      <ResultEmblem won={won} />
      <div role="status">
        <h2 className={cn('text-2xl font-bold', won ? 'text-success' : 'text-danger')}>
          {won ? 'SUCCESS' : 'FAILED'}
        </h2>
      </div>
      <StatusBadge tone={won ? 'success' : 'danger'} compact>
        {humanizeMode(result.finalMode).toUpperCase()}
      </StatusBadge>
      {narrative ? <p className="max-w-sm text-sm text-muted-foreground">{narrative}</p> : null}
      {facts.length > 0 || rest.length > 0 ? (
        <div className="grid w-full max-w-md gap-2.5 rounded-lg border border-border bg-muted/30 p-4 text-left">
          <FactList facts={facts} ariaLabel="Run facts" />
          {rest.map((line) => (
            <p key={line} className="text-sm text-muted-foreground">
              {line}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
