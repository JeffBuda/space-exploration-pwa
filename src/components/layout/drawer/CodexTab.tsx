import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ELEMENTS, type ElementRarity, type PeriodicElement } from '@/lib/elements';
import { cn } from '@/lib/utils';

interface CodexTabProps {
  /** Atomic numbers discovered so far, live from the reducer. */
  discoveredElementIds: readonly number[];
}

function rarityTone(rarity: ElementRarity) {
  switch (rarity) {
    case 'common':
    case 'uncommon':
      return 'secondary';
    case 'rare':
      return 'alert';
    case 'epic':
    case 'legendary':
      return 'destructive';
  }
}

function CodexCell({ el, discovered }: { el: PeriodicElement; discovered: boolean }) {
  return (
    <StatusBadge
      tone={discovered ? 'active' : 'inactive'}
      compact
      className={cn('aspect-square p-0.5 font-mono text-[8px] leading-none')}
      title={`${el.atomicNumber}: ${el.name} (${el.symbol})`}
    >
      {el.symbol}
    </StatusBadge>
  );
}

function CodexGrid({ discovered }: { discovered: readonly number[] }) {
  return (
    <div className="max-h-[280px] overflow-y-auto overscroll-contain rounded-lg border border-border bg-card p-2">
      <p className="mb-1 text-[10px] text-muted-foreground">118 elements · H → Og</p>
      <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-0.5">
        {ELEMENTS.map((el) => (
          <CodexCell key={el.symbol} el={el} discovered={discovered.includes(el.atomicNumber)} />
        ))}
      </div>
    </div>
  );
}

/**
 * CodexTab — 118-element Periodic Discovery grid highlighting
 * state.discoveredElementIds live as elements are mined.
 */
export function CodexTab({ discoveredElementIds = [] }: CodexTabProps) {
  const progress = Math.min(100, (discoveredElementIds.length / 118) * 100);
  const complete = discoveredElementIds.length >= 118;
  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-border/50 bg-background/20 p-2">
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-medium text-secondary-foreground">Discovery Codex</p>
          <StatusBadge tone={complete ? 'active' : 'default'} compact>
            {discoveredElementIds.length} / 118
          </StatusBadge>
        </div>
        <ProgressMeter value={progress} label="Discovery Progress" showValue />
        {complete && <p className="mt-1 text-[10px] text-success">ENDLESS MODE UNLOCKED</p>}
      </div>
      <CodexGrid discovered={discoveredElementIds} />
    </div>
  );
}
