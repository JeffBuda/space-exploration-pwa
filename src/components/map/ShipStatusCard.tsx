import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { ShipStatusView } from '@/lib/shipStatus';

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
      className="ml-auto size-8 min-h-0 min-w-0"
      aria-expanded={open}
      aria-label={open ? 'Hide ship status details' : 'Show ship status details'}
      onClick={onToggle}
    >
      <Chevron aria-hidden className="size-4" />
    </ActionButton>
  );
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
}: ShipStatusView) {
  const [open, setOpen] = useState(true);
  return (
    <section
      data-testid="ship-status"
      aria-label="Ship status"
      className="w-80 max-w-full space-y-1 rounded-xl border border-border bg-popover/95 p-2 text-popover-foreground shadow-md backdrop-blur-sm"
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
        </>
      ) : null}
    </section>
  );
}
