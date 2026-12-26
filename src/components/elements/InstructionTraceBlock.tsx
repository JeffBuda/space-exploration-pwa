import { useMemo, useState } from 'react';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { ActionButton } from './ActionButton';

export interface InstructionTraceBlockProps<T> {
  /** The metered charges of a run; their count labels the button (a charge can cost more than 1 instruction). */
  readonly trace: readonly T[];
  /** Words the whole trace as fixed-column text. Called only while the block is open. */
  readonly format: (trace: readonly T[]) => string;
}

function countLabel(count: number): string {
  return count === 1 ? '1 trace entry' : `${String(count)} trace entries`;
}

/** A closed "Show N trace entries" button that opens to the run's instruction trace as monospace text. */
export function InstructionTraceBlock<T>({ trace, format }: InstructionTraceBlockProps<T>) {
  const [open, setOpen] = useState(false);
  const text = useMemo(() => (open ? format(trace) : ''), [open, format, trace]);
  return (
    <div className="mt-1">
      <ActionButton
        variant="ghost"
        size="sm"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {`${open ? 'Hide' : 'Show'} ${countLabel(trace.length)}`}
      </ActionButton>
      {open ? (
        <ScrollRegion
          aria-label="Instruction trace"
          className="mt-1 max-h-64 overflow-auto rounded bg-muted/40 p-2"
        >
          <pre className="font-mono text-label whitespace-pre">{text}</pre>
        </ScrollRegion>
      ) : null}
    </div>
  );
}
