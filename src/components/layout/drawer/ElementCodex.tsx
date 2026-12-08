import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { cn } from '@/lib/utils';

interface ElementCodexProps {
  /** Atomic numbers discovered so far, live from the reducer. */
  discoveredElementIds: readonly number[];
  /** Undiscovered atomic numbers that a revealed system hints at. */
  hintedElementIds?: readonly number[];
}

function cellTone(discovered: boolean, hinted: boolean) {
  if (discovered) return 'success';
  return hinted ? 'caution' : 'neutral';
}

function CodexCell({
  el,
  discovered,
  hinted,
}: {
  el: PeriodicElement;
  discovered: boolean;
  hinted: boolean;
}) {
  const hintNote = hinted ? ' - hinted nearby' : '';
  return (
    <StatusBadge
      tone={cellTone(discovered, hinted)}
      compact
      className={cn(
        'flex aspect-square items-center justify-center p-1 font-mono text-label leading-none'
      )}
      title={`${el.atomicNumber}: ${el.name} (${el.symbol})${hintNote}`}
    >
      {el.symbol}
    </StatusBadge>
  );
}

function CodexGrid({
  discovered,
  hinted,
}: {
  discovered: readonly number[];
  hinted: readonly number[];
}) {
  return (
    <div className="scrollbar-visible max-h-[280px] overflow-y-auto overscroll-contain rounded-lg border border-border bg-card p-2">
      <p className="mb-1 text-label text-muted-foreground">118 elements · H → Og</p>
      <div className="grid grid-cols-18 gap-1.5">
        {ELEMENTS.map((el) => (
          <CodexCell
            key={el.symbol}
            el={el}
            discovered={discovered.includes(el.atomicNumber)}
            hinted={hinted.includes(el.atomicNumber)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * ElementCodex — 118-element Periodic Discovery grid with its X / 118 counter,
 * highlighting state.discoveredElementIds live as elements are mined. Rendered
 * inside the Goals (Achievements) tab.
 */
export function ElementCodex({ discoveredElementIds, hintedElementIds = [] }: ElementCodexProps) {
  const progress = Math.min(100, (discoveredElementIds.length / 118) * 100);
  const complete = discoveredElementIds.length >= 118;
  return (
    <section aria-label="Discovery Codex" className="space-y-2">
      <div className="rounded-lg border border-border/50 bg-background/20 p-2">
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-medium text-secondary-foreground">Discovery Codex</p>
          <StatusBadge tone={complete ? 'success' : 'neutral'} compact>
            {discoveredElementIds.length} / 118
          </StatusBadge>
        </div>
        <ProgressMeter value={progress} label="Discovery Progress" showValue />
        {complete ? <p className="mt-1 text-label text-success">ENDLESS MODE UNLOCKED</p> : null}
      </div>
      <CodexGrid discovered={discoveredElementIds} hinted={hintedElementIds} />
    </section>
  );
}
