import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';

export interface DialRowProps {
  readonly label: string;
  readonly detail: string;
  readonly value: number;
  readonly max: number;
  /** False when the reactor has no EN left to give. */
  readonly canRaise: boolean;
  readonly onChange: (value: number) => void;
}

/** One reactor dial: its name and state, then lower, the EN it holds, and raise. */
export function DialRow({ label, detail, value, max, canRaise, onChange }: DialRowProps) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-tight font-medium">{label}</p>
        <p className="truncate text-label text-muted-foreground">{detail}</p>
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
      <StatusBadge tone="action" className="min-w-14 justify-center font-mono">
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
