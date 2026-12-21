import { formatWholeNumber } from '@/lib/formatNumber';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { RouteSheetView } from '@/lib/routeSheetView';

export interface RouteSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: RouteSheetView;
  onEngage: () => void;
  onClear: () => void;
  /** The stop list under the facts. */
  children?: React.ReactNode;
}

/** The numbers for one planned route: hops, energy, time and what is left on arrival. */
function RouteFacts({ view }: { view: RouteSheetView }) {
  const arrive =
    view.arriveWith === null
      ? 'Not enough energy'
      : `Arrive with ${formatWholeNumber(view.arriveWith)} EN`;
  return (
    <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
      <span className="font-semibold">
        {view.hops === 1 ? '1 hop' : `${formatWholeNumber(view.hops)} hops`}
      </span>
      <span className="font-mono">{formatWholeNumber(view.energyCost)} EN</span>
      <span className="font-mono">{view.duration}</span>
      <span className="text-muted-foreground">{arrive}</span>
    </p>
  );
}

/** Route peek: what a planned route costs and risks, with Begin Transit one tap away where warp is allowed. */
export function RouteSheet({
  open,
  onOpenChange,
  view,
  onEngage,
  onClear,
  children,
}: RouteSheetProps) {
  return (
    <ModalSheet
      variant="sheet"
      explicitDismiss
      open={open}
      onOpenChange={onOpenChange}
      title={`Route to ${view.destination}`}
      primaryActionLabel={view.warpAvailable ? 'Begin Transit' : undefined}
      onPrimaryAction={onEngage}
      primaryActionDisabled={view.blockedReason !== null}
      secondaryActionLabel="Clear"
      onSecondaryAction={onClear}
    >
      <StatusBadge tone={view.safety.tone}>{view.safety.label}</StatusBadge>
      <RouteFacts view={view} />
      {view.stakes ? <p className="text-sm text-foreground">{view.stakes}</p> : null}
      {view.blockedReason ? (
        <p className="text-sm text-[hsl(var(--color-danger))]">{view.blockedReason}</p>
      ) : null}
      {children}
    </ModalSheet>
  );
}
