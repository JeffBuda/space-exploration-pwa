import { cn } from '@/lib/utils';

export type FactTone = 'default' | 'caution' | 'danger' | 'success';

export interface Fact {
  readonly label: string;
  readonly value: string;
  /** Colours the value: caution for a warning, danger for a debt, success for a surplus. */
  readonly tone?: FactTone;
  /** Draws the row heavier, for a total. */
  readonly emphasis?: boolean;
}

export interface FactListProps {
  readonly facts: readonly Fact[];
  readonly ariaLabel?: string;
  readonly className?: string;
}

const TONE_CLASSES: Record<FactTone, string> = {
  default: 'text-foreground',
  caution: 'text-warning',
  danger: 'text-danger',
  success: 'text-success',
};

/**
 * FactList — elemental label/value rows for a sheet or a statement: terms of a loan, a
 * balance sheet. Values are right-aligned and mono so columns of credits line up.
 */
export function FactList({ facts, ariaLabel, className }: FactListProps) {
  return (
    <dl aria-label={ariaLabel} className={cn('space-y-1 text-sm', className)}>
      {facts.map((fact) => (
        <div
          key={fact.label}
          className={cn(
            'flex items-baseline justify-between gap-3',
            fact.emphasis && 'border-t border-border pt-1 font-semibold'
          )}
        >
          <dt className="text-muted-foreground">{fact.label}</dt>
          <dd className={cn('font-mono', TONE_CLASSES[fact.tone ?? 'default'])}>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
