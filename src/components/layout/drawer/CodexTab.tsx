import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { RARITY_COLORS } from '@/lib/game';
import { cn } from '@/lib/utils';

interface CodexTabProps {
  discoveredCount?: number;
}

function CodexCell({ el, discovered }: { el: PeriodicElement; discovered: boolean }) {
  return (
    <button
      type="button"
      disabled={!discovered}
      className={cn(
        'aspect-square rounded border p-0.5 font-mono text-[8px] transition-colors',
        discovered
          ? 'border-primary bg-secondary/40 text-foreground'
          : 'border-border bg-muted/30 text-muted-foreground/40'
      )}
      title={`${el.atomicNumber}: ${el.name} (${el.symbol})`}
    >
      <div className={cn('font-bold leading-none', RARITY_COLORS[el.rarity])}>{el.symbol}</div>
      <div className="text-[6px] leading-none">{el.atomicNumber}</div>
    </button>
  );
}

function CodexGrid({ discoveredCount }: { discoveredCount: number }) {
  return (
    <div className="max-h-[280px] overflow-y-auto overscroll-contain rounded-lg border border-border bg-card p-2">
      <p className="mb-1 text-[10px] text-muted-foreground">118 elements · H → Og</p>
      <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-0.5">
        {ELEMENTS.map((el) => (
          <CodexCell key={el.symbol} el={el} discovered={el.atomicNumber <= discoveredCount} />
        ))}
      </div>
    </div>
  );
}

/**
 * CodexTab — 118-element periodic discovery grid with progress and status.
 */
export function CodexTab({ discoveredCount = 0 }: CodexTabProps) {
  const progress = Math.min(100, (discoveredCount / 118) * 100);
  const complete = discoveredCount >= 118;
  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-border/50 bg-background/20 p-2">
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-medium text-secondary-foreground">Discovery Codex</p>
          <StatusBadge tone={complete ? 'active' : 'default'} compact>
            {discoveredCount} / 118
          </StatusBadge>
        </div>
        <ProgressMeter value={progress} label="Discovery Progress" showValue />
        {complete && <p className="mt-1 text-[10px] text-success">ENDLESS MODE UNLOCKED</p>}
      </div>
      <CodexGrid discoveredCount={discoveredCount} />
    </div>
  );
}
