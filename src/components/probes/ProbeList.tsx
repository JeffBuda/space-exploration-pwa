import { MenuRow } from '@/components/elements/MenuRow';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { ProbeFleetRows, ProbeRowStatus, ProbeRowView } from '@/lib/probeFleetView';

const STATUS_TONE: Readonly<Record<ProbeRowStatus, StatusTone>> = {
  flying: 'success',
  faulted: 'caution',
  lost: 'neutral',
};

/** One probe: its name, where it is headed, what it has found, and a status badge. */
export function ProbeRow({
  row,
  onOpen,
}: {
  row: ProbeRowView;
  onOpen: (probeId: string) => void;
}) {
  return (
    <MenuRow
      title={row.name}
      subtitle={row.progress}
      detail={row.counts}
      trailing={
        <StatusBadge tone={STATUS_TONE[row.status]} compact>
          {row.statusLabel}
        </StatusBadge>
      }
      ariaLabel={`${row.name}. ${row.statusLabel}. ${row.progress}. ${row.counts}`}
      onClick={() => onOpen(row.id)}
      className="lg:max-w-none"
    />
  );
}

function RowGroup({
  label,
  rows,
  onOpen,
}: {
  label: string;
  rows: readonly ProbeRowView[];
  onOpen: (probeId: string) => void;
}) {
  return (
    <ul
      aria-label={label}
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-muted/30"
    >
      {rows.map((row) => (
        <li key={row.id}>
          <ProbeRow row={row} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

/** Every probe, one row each: the ones still flying first, then those that lost contact. */
export function ProbeList({
  rows,
  onOpen,
}: {
  rows: ProbeFleetRows;
  onOpen: (probeId: string) => void;
}) {
  if (rows.active.length === 0 && rows.lost.length === 0) {
    return <p className="p-1 text-sm text-muted-foreground">No probes launched yet.</p>;
  }
  return (
    <div className="space-y-3">
      {rows.active.length > 0 ? (
        <RowGroup label="Probes in flight" rows={rows.active} onOpen={onOpen} />
      ) : null}
      {rows.lost.length > 0 ? (
        <section className="space-y-1">
          <h3 className="text-xs font-medium text-secondary-foreground">Lost contact</h3>
          <RowGroup label="Probes that lost contact" rows={rows.lost} onOpen={onOpen} />
        </section>
      ) : null}
    </div>
  );
}
