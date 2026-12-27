import { cn } from '@/lib/utils';
import type { Fact } from './FactList';
import { FACT_TONE_CLASSES } from './factTone';

export interface StatTilesProps {
  readonly facts: readonly Fact[];
  readonly ariaLabel?: string;
  readonly className?: string;
}

/** One column up to three facts; four or more wrap two to a row so a tile never gets too narrow. */
function columnsClass(count: number): string {
  if (count <= 1) return 'grid-cols-1';
  if (count === 2) return 'grid-cols-2';
  if (count === 3) return 'grid-cols-3';
  return 'grid-cols-2';
}

/**
 * StatTiles — FactList's side-by-side sibling: the same facts, laid out as small tiles so two or
 * three numbers can be compared in one row instead of one row each. Use it where the comparison
 * is the point (now vs next); keep FactList for a statement the player reads down.
 */
export function StatTiles({ facts, ariaLabel, className }: StatTilesProps) {
  return (
    <dl aria-label={ariaLabel} className={cn('grid gap-2', columnsClass(facts.length), className)}>
      {facts.map((fact) => (
        <div
          key={fact.label}
          className={cn(
            'min-w-0 rounded-md border border-border/60 bg-background/30 px-2.5 py-1',
            fact.emphasis && 'border-primary/50 bg-primary/10'
          )}
        >
          <dt className="truncate text-label text-muted-foreground">{fact.label}</dt>
          <dd
            className={cn(
              'font-mono text-body tabular-nums',
              fact.emphasis ? 'font-bold' : 'font-medium',
              FACT_TONE_CLASSES[fact.tone ?? 'default']
            )}
          >
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
