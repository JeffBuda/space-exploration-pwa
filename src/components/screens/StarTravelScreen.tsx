import { ActionDockGrid, DockFullWidth } from '@/components/elements/ActionDockGrid';
import { LaneProgress } from '@/components/elements/LaneProgress';
import { SpeedUpButton } from '@/components/elements/SpeedUpButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';
import { cn } from '@/lib/utils';

/** One line in the "While you wait" list; `chips` lists names such as minerals. */
export interface WaitCard {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly chips?: readonly string[];
}

export interface StarTravelScreenProps {
  /** Display names of the hop's origin and target systems. */
  fromName: string;
  toName: string;
  energyCost: number;
  legsRemaining: number;
  /** Time left on this leg, `2:57`. */
  arrivesIn: string;
  /** Wall-clock arrival time, e.g. `7:42 PM`. */
  arrivalClock: string;
  /** How far along the lane, 0–100. */
  progress: number;
  waitCards: readonly WaitCard[];
}

function computeLegsLabel(legsRemaining: number): string {
  if (legsRemaining > 0) {
    return `${legsRemaining} leg${legsRemaining > 1 ? 's' : ''} remaining`;
  }
  return 'Final leg';
}

function WaitCardChips({ chips }: { chips: readonly string[] }) {
  if (chips.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {chips.map((chip) => (
        <StatusBadge key={chip} tone="neutral" compact>
          {chip}
        </StatusBadge>
      ))}
    </div>
  );
}

function WhileYouWait({ cards }: { cards: readonly WaitCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section aria-label="While you wait" className="w-full space-y-2 xl:hidden">
      <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
        While you wait
      </h3>
      <ul className="flex flex-col gap-2">
        {cards.map((card) => (
          <li key={card.id} className="rounded-lg border border-border bg-card p-3">
            <p className="text-body font-semibold text-foreground">{card.title}</p>
            <p className="text-label text-muted-foreground">{card.detail}</p>
            <WaitCardChips chips={card.chips ?? []} />
          </li>
        ))}
      </ul>
    </section>
  );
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

type TransitInfoPanelProps = StarTravelScreenProps;

/** The countdown, lane progress and wait cards, floating translucent over the bottom of the map. */
function TransitInfoPanel({
  fromName,
  toName,
  energyCost,
  legsRemaining,
  arrivesIn,
  arrivalClock,
  progress,
  waitCards,
}: TransitInfoPanelProps) {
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
      <LaneProgress label="Warp progress" fromName={fromName} toName={toName} progress={progress} />
      <div className="flex items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {computeLegsLabel(legsRemaining)}
        </StatusBadge>
        <StatusBadge tone="neutral" compact>
          {energyCost} EN
        </StatusBadge>
      </div>
      <WhileYouWait cards={waitCards} />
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
