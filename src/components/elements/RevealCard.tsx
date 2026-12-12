import { StatusBadge } from '@/components/elements/StatusBadge';
import { RARITY_COLORS, type PeriodicElement } from '@/lib/game';
import { cn } from '@/lib/utils';

export interface RevealNeighbour {
  readonly symbol: string;
  readonly atomicNumber: number;
  readonly discovered: boolean;
}

export interface RevealCardProps {
  element: PeriodicElement;
  period: number;
  /** Table column; null for the lanthanides and actinides. */
  group: number | null;
  discoveredCount: number;
  totalCount: number;
  /** Elements next to this one in its row, this one included. */
  neighbours: readonly RevealNeighbour[];
  /** The next lead for the Codex, or null when there is none. */
  hint: string | null;
}

function ElementTile({ element }: { element: PeriodicElement }) {
  return (
    <div className={cn('relative', RARITY_COLORS[element.rarity])}>
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-xl bg-current opacity-30 blur-xl motion-safe:animate-pulse"
      />
      <div className="relative flex h-28 w-28 flex-col items-center justify-center rounded-xl border-2 border-current bg-card shadow-lg">
        <span className="text-label">{element.atomicNumber}</span>
        <span className="text-display font-bold">{element.symbol}</span>
      </div>
    </div>
  );
}

function NeighbourRow({
  neighbours,
  current,
}: {
  neighbours: readonly RevealNeighbour[];
  current: number;
}) {
  return (
    <ul
      data-ux-layout-group="reveal-neighbours"
      className="flex justify-center gap-1.5"
      aria-label="Nearby elements"
    >
      {neighbours.map((n) => (
        <li key={n.atomicNumber}>
          <StatusBadge
            tone={n.atomicNumber === current ? 'action' : n.discovered ? 'success' : 'neutral'}
            compact
            className="font-mono"
            title={n.discovered ? 'In your Codex' : 'Not found yet'}
          >
            {n.symbol}
          </StatusBadge>
        </li>
      ))}
    </ul>
  );
}

/** RevealCard — the body of the first-discovery moment: tile, name, table position, Codex count. */
export function RevealCard({
  element,
  period,
  group,
  discoveredCount,
  totalCount,
  neighbours,
  hint,
}: RevealCardProps) {
  return (
    <div
      data-ux-layout-group="reveal-card"
      className="flex flex-col items-center gap-3 text-center"
    >
      <ElementTile element={element} />
      <div>
        <p className="text-title font-bold text-foreground">{element.name}</p>
        <p className="text-label text-muted-foreground">
          {element.rarity} · Period {period} · {group === null ? 'f-block' : `Group ${group}`}
        </p>
      </div>
      <StatusBadge tone="success">
        Codex {discoveredCount} / {totalCount}
      </StatusBadge>
      <NeighbourRow neighbours={neighbours} current={element.atomicNumber} />
      {hint ? <p className="text-body text-secondary-foreground">{hint}</p> : null}
    </div>
  );
}
