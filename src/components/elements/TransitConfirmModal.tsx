import { AlertTriangle, Clock, ShieldAlert } from 'lucide-react';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { GAME_CONSTANTS } from '@/engine/constants';
import type {
  TransitConfirmationVariant,
  TransitConfirmationView,
} from '@/engine/gameStateMachine.types';
import { formatDuration } from '@/lib/game';
import { formatDisplayNumber, formatWholeNumber } from '@/lib/formatNumber';
import { cn } from '@/lib/utils';

export interface TransitConfirmModalProps {
  open: boolean;
  view: TransitConfirmationView;
  onConfirm: () => void;
  onAbort: () => void;
}

/** A routine departure has no badge: only a variant that needs the player's attention gets one. */
const VARIANT_BADGE: Record<
  Exclude<TransitConfirmationVariant, 'standard'>,
  { tone: StatusTone; label: string }
> = {
  low_energy: { tone: 'caution', label: 'Low energy reserve' },
  low_credits: { tone: 'caution', label: 'Low credits' },
  both_low: { tone: 'caution', label: 'Low reserves' },
  insufficient_energy: { tone: 'danger', label: 'Insufficient energy' },
  debt_warning: { tone: 'danger', label: 'Credit strain — bankruptcy limit' },
};

const whole = formatWholeNumber;
const PASSIVE_SOLAR_REGEN_LABEL = formatDisplayNumber(GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN, {
  maximumFractionDigits: 1,
});

/** Projected balances after launch, tinted when either reserve is strained. */
function ProjectionLine({ view }: { view: TransitConfirmationView }) {
  const strained = view.isLowEnergy || view.isCreditStrained || view.energyShortfall > 0;
  return (
    <p
      data-testid="transit-projection"
      className={cn(
        'font-mono text-sm',
        strained ? 'font-semibold text-[hsl(var(--color-warning))]' : 'text-muted-foreground'
      )}
    >
      After departure: {whole(view.projectedEnergyAfterLaunch)} EN ·{' '}
      {whole(view.projectedCreditsAfterDeparture)} CR
    </p>
  );
}

function ReserveWarnings({ view }: { view: TransitConfirmationView }) {
  const recharge = `Solar arrays recharge at +${PASSIVE_SOLAR_REGEN_LABEL} EN/min — Abort to wait and recharge.`;
  return (
    <>
      {view.energyShortfall > 0 ? (
        <p className="text-sm font-medium text-[hsl(var(--color-danger))]">
          Need {whole(view.energyShortfall)} more EN to depart. {recharge}
        </p>
      ) : null}
      {view.isLowEnergy ? (
        <p className="text-sm text-[hsl(var(--color-warning))]">
          Thin energy reserves on arrival ({whole(view.projectedEnergyAfterLaunch)} EN left).{' '}
          {recharge}
        </p>
      ) : null}
      {view.isDebtWarning ? (
        <p className="text-sm font-medium text-[hsl(var(--color-danger))]">
          Upfront transit burn of {whole(view.upfrontExpenseCredits)} CR would take the balance to{' '}
          {whole(view.projectedCreditsAfterDeparture)} CR, below the bankruptcy limit. Departure is
          blocked — earn credits before departing; the destination needs to pay off.
        </p>
      ) : view.isCreditStrained ? (
        <p className="text-sm text-[hsl(var(--color-warning))]">
          Upfront transit burn of {whole(view.upfrontExpenseCredits)} CR leaves{' '}
          {whole(view.projectedCreditsAfterDeparture)} CR
          {view.projectedCreditsAfterDeparture < 0 ? ' — a negative balance' : ''}; the destination
          needs to pay off.
        </p>
      ) : null}
    </>
  );
}

function ContextCallouts({ view }: { view: TransitConfirmationView }) {
  return (
    <>
      {view.nearestContractRemainingSeconds !== null ? (
        <p className="flex items-center gap-2 text-sm text-foreground">
          <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          Active contract deadline: {formatDuration(view.nearestContractRemainingSeconds)} remaining
        </p>
      ) : null}
      {view.hasPirateRisk ? (
        <p className="flex items-center gap-2 text-sm text-[hsl(var(--color-warning))]">
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          {view.pirateLaneKnown
            ? 'Known pirated lane: pirate interdiction likely on this leg.'
            : 'Uncharted / non-Sol sector: pirate interdiction possible.'}
        </p>
      ) : null}
    </>
  );
}

/**
 * TransitConfirmModal — pre-departure confirmation for one hop. Shows the travel
 * time, energy and upfront credit burn, current and projected balances, and any
 * reserve, contract or pirate warnings. Abort changes nothing; Begin Transit is
 * disabled when the hop cannot launch.
 */
export function TransitConfirmModal({ open, view, onConfirm, onAbort }: TransitConfirmModalProps) {
  const badge = view.variant === 'standard' ? null : VARIANT_BADGE[view.variant];
  return (
    <ModalSheet
      variant="adaptive"
      explicitDismiss
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onAbort();
      }}
      title={`Transit to ${view.destinationSystemName}`}
      primaryActionLabel="Begin Transit"
      onPrimaryAction={onConfirm}
      primaryActionDisabled={!view.canDepart}
      secondaryActionLabel="Abort"
      onSecondaryAction={onAbort}
    >
      {badge ? (
        <StatusBadge tone={badge.tone}>
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          {badge.label}
        </StatusBadge>
      ) : null}
      <p className="text-sm text-foreground">
        Traveling from {view.currentSystemName} to {view.destinationSystemName} will take{' '}
        {view.travelDuration} and expend {whole(view.energyCost)} EN.
      </p>
      <p className="text-sm text-foreground">
        While traveling you&apos;ll incur {whole(view.upfrontExpenseCredits)} CR based on travel
        duration.
      </p>
      <p className="text-sm text-foreground">
        You currently have {whole(view.currentEnergy)} EN and {whole(view.currentCredits)} CR.
      </p>
      <ProjectionLine view={view} />
      <ReserveWarnings view={view} />
      <ContextCallouts view={view} />
      <p className="text-sm font-medium text-foreground">
        Once engaged, the ship is committed until it arrives. Abort keeps your plotted course.
      </p>
    </ModalSheet>
  );
}
