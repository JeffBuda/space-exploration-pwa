import { cn } from '@/lib/utils';
import { PASSWORD_HAXR } from '../constants';
import type { SlotStatus, SlotView } from './haxrView';

const SLOT_CLASSES: Readonly<Record<SlotStatus, string>> = {
  locked: 'border-success-border bg-success-bg text-success',
  active: 'animate-ship-pulse border-primary bg-primary/15 text-primary ring-2 ring-primary/40',
  pending: 'border-border bg-background text-muted-foreground',
  missed: 'border-danger-border bg-danger-bg text-danger',
};

function Slot({ slot }: { slot: SlotView }) {
  return (
    <li
      className={cn(
        'flex h-12 w-10 items-center justify-center rounded-lg border font-mono text-lg font-bold tabular-nums transition-colors duration-150',
        SLOT_CLASSES[slot.status]
      )}
    >
      <span aria-hidden="true">{slot.glyph}</span>
      <span className="sr-only">{slot.label}</span>
    </li>
  );
}

function SlotGroup({ slots }: { slots: readonly SlotView[] }) {
  return (
    <ol className="flex items-center gap-1.5">
      {slots.map((slot) => (
        <Slot key={slot.index} slot={slot} />
      ))}
    </ol>
  );
}

/** The six cipher slots as two groups of three, left to right. */
export function CipherSlots({ slots }: { slots: readonly SlotView[] }) {
  const { GROUP_SIZE } = PASSWORD_HAXR;
  return (
    <div role="group" aria-label="Cipher code" className="flex items-center justify-center gap-2.5">
      <SlotGroup slots={slots.slice(0, GROUP_SIZE)} />
      <span aria-hidden="true" className="font-mono text-base font-bold text-muted-foreground">
        -
      </span>
      <SlotGroup slots={slots.slice(GROUP_SIZE)} />
    </div>
  );
}
