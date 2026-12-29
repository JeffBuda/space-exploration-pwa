import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';

export interface DialRowProps {
  readonly label: string;
  readonly detail: string;
  readonly value: number;
  readonly max: number;
  /** False when the reactor has no EN left to give. */
  readonly canRaise: boolean;
  readonly onChange: (value: number) => void;
}

/** An allocation of nothing, or to a system that cannot take any, shows muted so the live ones stand out. */
const INERT = 'border-border/40 bg-transparent text-muted-foreground/60';
const LIVE = 'border-primary/60 text-foreground';

/** One reactor dial: its name and state, then lower, the EN it holds, and raise. */
export function DialRow({ label, detail, value, max, canRaise, onChange }: DialRowProps) {
  const locked = max === 0;
  return (
    <div className={cn('flex items-center gap-2', locked && 'opacity-60')}>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-tight font-medium">{label}</p>
        <p className="truncate text-label text-muted-foreground tabular-nums">{detail}</p>
      </div>
      <ActionButton
        variant="outline"
        size="icon"
        aria-label={`Lower ${label}`}
        disabled={value <= 0}
        onClick={() => {
          onChange(value - 1);
        }}
      >
        -
      </ActionButton>
      <StatusBadge
        tone="neutral"
        className={cn('min-w-14 justify-center font-mono tabular-nums', value > 0 ? LIVE : INERT)}
      >
        {`${String(value)} EN`}
      </StatusBadge>
      <ActionButton
        variant="outline"
        size="icon"
        aria-label={`Raise ${label}`}
        disabled={!canRaise || value >= max}
        onClick={() => {
          onChange(value + 1);
        }}
      >
        +
      </ActionButton>
    </div>
  );
}
