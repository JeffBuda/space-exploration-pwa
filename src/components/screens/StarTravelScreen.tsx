import { ActionDockGrid, DockFullWidth } from '@/components/elements/ActionDockGrid';
import { SpeedUpButton } from '@/components/elements/SpeedUpButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';
import { cn } from '@/lib/utils';

export interface StarTravelScreenProps {
  /** Display name of the hop's target system. */
  toName: string;
  energyCost: number;
  /** Time left on this leg, `2:57`. */
  arrivesIn: string;
  /** Wall-clock arrival time, e.g. `7:42 PM`. */
  arrivalClock: string;
}

/**
 * StarTravelScreen — the in-transit countdown (IN_TRANSIT), floating over the bottom of the live
 * Star Map, where the ship flies its lane and the player can still pan, zoom and plan the next
 * stops. Every number is derived by the app layer from the engine's hop timer; this only lays it
 * out. The Tap to go faster CTA is the shell's action dock.
 */
export function StarTravelScreen(info: StarTravelScreenProps) {
  return (
    <div
      data-testid="transit-info"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex max-h-[min(70%,calc(100%-9rem))] flex-col xl:max-h-[min(70%,calc(100%-4.5rem))]"
    >
      <TransitInfoPanel {...info} />
    </div>
  );
}

/** The countdown and energy cost, floating translucent over the bottom of the map. */
function TransitInfoPanel({ toName, energyCost, arrivesIn, arrivalClock }: StarTravelScreenProps) {
  return (
    <div
      className={cn(
        'pointer-events-auto relative mt-auto flex flex-col items-center gap-4 overflow-y-auto overscroll-contain rounded-t-2xl border-t border-border p-4 xl:w-full xl:gap-2 xl:py-2',
        FLOATING_SURFACE_CLASS
      )}
    >
      <div className="space-y-1 text-center">
        <p className="text-label tracking-wide text-muted-foreground uppercase">Warp to {toName}</p>
        <p className="font-mono text-display font-bold text-primary">Arrives in {arrivesIn}</p>
        <p className="text-body text-secondary-foreground">Around {arrivalClock}</p>
      </div>
      <div className="flex items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {energyCost} EN
        </StatusBadge>
      </div>
    </div>
  );
}

/**
 * The same countdown as one line for the map toolbar, beside Edit Route / Inspect. Desktop shows
 * this instead of the floating panel so the map keeps its full height.
 */
export function TransitToolbarInfo({
  toName,
  energyCost,
  arrivesIn,
  arrivalClock,
}: StarTravelScreenProps) {
  return (
    <div
      data-testid="transit-info"
      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-body"
    >
      <span className="text-label tracking-wide text-muted-foreground uppercase">
        Warp to {toName}
      </span>
      <span className="font-mono font-bold text-primary">Arrives in {arrivesIn}</span>
      <span className="text-secondary-foreground">Around {arrivalClock}</span>
      <StatusBadge tone="neutral" compact>
        {energyCost} EN
      </StatusBadge>
    </div>
  );
}

export interface StarTravelActionDockProps {
  /** Fired when the player taps Tap to go faster (time-skip) with the tap's combo tier. */
  onTimeSkip: (comboTier: number) => void;
}

/** StarTravelActionDock — the in-transit action bar: one shared SpeedUpButton. */
export function StarTravelActionDock({ onTimeSkip }: StarTravelActionDockProps) {
  return (
    <ActionDockGrid>
      <DockFullWidth>
        <SpeedUpButton onTap={(_skipSeconds, tier) => onTimeSkip(tier)} />
      </DockFullWidth>
    </ActionDockGrid>
  );
}
