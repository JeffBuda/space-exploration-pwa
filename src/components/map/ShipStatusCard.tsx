import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import type { MapBadgeKind } from '@/lib/mapBadges';
import type { ShipStatusView } from '@/lib/shipStatus';
import { MapBadgeKey } from './MapBadgeKey';

function StatusLine({
  heading,
  items,
  muted = false,
}: {
  heading: string;
  items: readonly string[];
  muted?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <p className={muted ? 'text-label text-muted-foreground' : 'text-label text-foreground'}>
      <span className="font-semibold tracking-wide uppercase">{heading}: </span>
      {items.join(' · ')}
    </p>
  );
}

function CollapseToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <ActionButton
      variant="ghost"
      iconOnly
      className="pointer-events-auto ml-auto size-11 min-h-0 min-w-0 xl:size-8"
      aria-expanded={open}
      aria-label={open ? 'Hide ship status details' : 'Show ship status details'}
      onClick={onToggle}
    >
      <Chevron aria-hidden className="size-4" />
    </ActionButton>
  );
}

export interface ShipStatusCardProps extends ShipStatusView {
  /** The badge kinds on the map right now: the card explains each one. */
  badgeKinds?: readonly MapBadgeKind[];
  /** Phones open it collapsed to the state and place; desktop opens it in full. */
  defaultOpen?: boolean;
}

/**
 * ShipStatusCard — where the ship is and what it can do from there, kept on the Star Map so the
 * player never has to guess which commands the current game state allows. It is information only:
 * the screen's one call to action lives in the dock.
 */
export function ShipStatusCard({
  label,
  tone,
  place,
  canDo,
  notFromHere,
  chartNote,
  badgeKinds = [],
  defaultOpen = true,
}: ShipStatusCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section
      data-testid="ship-status"
      aria-label="Ship status"
      className={cn(
        'max-w-full space-y-1 rounded-xl border border-border bg-popover/95 p-2 text-popover-foreground shadow-md backdrop-blur-sm',
        open ? 'w-72' : 'w-fit'
      )}
    >
      <div className="flex items-center gap-2">
        <StatusBadge tone={tone} compact>
          {label}
        </StatusBadge>
        <span className="truncate text-body font-semibold">{place}</span>
        <CollapseToggle open={open} onToggle={() => setOpen((current) => !current)} />
      </div>
      {open ? (
        <>
          <StatusLine heading="Here" items={canDo} />
          <StatusLine heading="Not from here" items={notFromHere} muted />
          <p className="text-label text-muted-foreground">{chartNote}</p>
          <MapBadgeKey kinds={badgeKinds} />
        </>
      ) : null}
    </section>
  );
}
