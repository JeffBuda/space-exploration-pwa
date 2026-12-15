import { StatusBadge } from '@/components/elements/StatusBadge';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { formatWholeNumber } from '@/lib/formatNumber';
import { periodicPosition } from '@/lib/periodicPosition';
import { cn } from '@/lib/utils';

export interface EndGamePeriodicTableProps {
  /** Atomic numbers discovered this run. */
  readonly discoveredElementIds: readonly number[];
}

/** Grid placement in the standard 18-column table; the f-block drops to rows 9–10. */
function placement(element: PeriodicElement): { row: number; column: number } {
  const { period, group } = periodicPosition(element.atomicNumber);
  if (group !== null) return { row: period, column: group };
  return period === 6
    ? { row: 9, column: element.atomicNumber - 54 }
    : { row: 10, column: element.atomicNumber - 86 };
}

function TableCell({ element, discovered }: { element: PeriodicElement; discovered: boolean }) {
  const { row, column } = placement(element);
  return (
    <StatusBadge
      tone={discovered ? 'success' : 'neutral'}
      compact
      aria-label={`${element.name} (${element.symbol}), ${discovered ? 'discovered' : 'not discovered'}`}
      className={cn(
        'flex aspect-square h-auto items-center justify-center p-0.5 font-mono text-label leading-none',
        !discovered && 'opacity-40'
      )}
      style={{ gridRow: row, gridColumn: column }}
    >
      {element.symbol}
    </StatusBadge>
  );
}

function TableLegend({ discoveredCount }: { discoveredCount: number }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
        Periodic Table
      </h3>
      <StatusBadge tone={discoveredCount === ELEMENTS.length ? 'success' : 'neutral'} compact>
        {formatWholeNumber(discoveredCount)} / {formatWholeNumber(ELEMENTS.length)} discovered
      </StatusBadge>
    </div>
  );
}

/**
 * EndGamePeriodicTable — the run's discovery map in true periodic layout
 * (18 columns, f-block below), sized to read cleanly in a screenshot. Discovered
 * cells are filled success; the rest are dimmed so the gaps show at a glance.
 */
export function EndGamePeriodicTable({ discoveredElementIds }: EndGamePeriodicTableProps) {
  const discovered = new Set(discoveredElementIds);
  return (
    <section
      aria-label={`Periodic table: ${discoveredElementIds.length} of ${ELEMENTS.length} elements discovered`}
      data-testid="endgame-periodic-table"
      className="w-full max-w-md space-y-3 rounded-lg border border-border bg-muted/30 p-4"
    >
      <TableLegend discoveredCount={discoveredElementIds.length} />
      <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
        {ELEMENTS.map((element) => (
          <TableCell
            key={element.symbol}
            element={element}
            discovered={discovered.has(element.atomicNumber)}
          />
        ))}
      </div>
      <p className="text-label text-muted-foreground">
        Filled = discovered this run · dimmed = never found
      </p>
    </section>
  );
}
