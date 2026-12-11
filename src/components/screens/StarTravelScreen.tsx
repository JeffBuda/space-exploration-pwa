import { ActionButton } from '@/components/elements/ActionButton';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { LaneProgress } from '@/components/elements/LaneProgress';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Zap } from 'lucide-react';
import { useTapCombo } from '@/hooks/useTapCombo';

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
    <section aria-label="While you wait" className="w-full space-y-2">
      <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
        While you wait
      </h3>
      <ul className="space-y-2">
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
 * StarTravelScreen — single-leg warp transit (IN_TRANSIT).
 * Every number is derived by the app layer from the engine's hop timer; this only lays it out.
 * CTA buttons (Tap to go faster, Emergency drop…) rendered via Screen's actionDock prop.
 */
export function StarTravelScreen({
  fromName,
  toName,
  energyCost,
  legsRemaining,
  arrivesIn,
  arrivalClock,
  progress,
  waitCards,
}: StarTravelScreenProps) {
  return (
    <div className="flex flex-col items-center gap-4 p-4">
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
  /** Display name of the hop origin: the system an Emergency drop returns to. */
  fromName: string;
  /** Fired when the player taps Tap to go faster (time-skip) with the tap's combo tier. */
  onTimeSkip: (comboTier: number) => void;
  /** Fired when the player confirms the Emergency drop. */
  onCancelHop: () => void;
}

/**
 * StarTravelActionDock — state-change action bar for in-transit.
 * Owns the time-skip cadence clicker. Renders:
 * - Tap to go faster (the primary tap)
 * - Emergency drop… (ghost; asks for confirmation, then cancels the hop)
 */
export function StarTravelActionDock({
  fromName,
  onTimeSkip,
  onCancelHop,
}: StarTravelActionDockProps) {
  const { secondsPerTap, tap } = useTapCombo((_skipSeconds, tier) => onTimeSkip(tier));

  return (
    <ActionDockGrid>
      <DockBack>
        <ConfirmAction
          label="Emergency drop…"
          variant="ghost"
          className="w-full"
          title="Emergency drop?"
          description={`Return to ${fromName}? Energy already spent on this leg is not refunded and your route is cleared.`}
          confirmLabel="Drop out"
          onConfirm={onCancelHop}
        />
      </DockBack>
      <ActionButton variant="default" onClick={tap} className="min-h-[72px] w-full min-w-[44px]">
        <Zap className="mr-2 h-4 w-4" /> Tap to go faster ×{secondsPerTap}
      </ActionButton>
    </ActionDockGrid>
  );
}
