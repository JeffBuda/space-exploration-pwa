import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { CargoHoldList } from '@/components/game/CargoHoldList';
import { PIRATE_EMPTY_HOLD_ENERGY_PENALTY } from '@/engine/constants';
import type { AssistRoll } from '@/engine/minigames/minigame.types';
import type { LossTeaching } from '@/lib/pirateTeaching';
import { ShieldAlert, HeartPulse } from 'lucide-react';

export interface PirateLossScreenProps {
  stolenCargo?: { symbol: string; name: string; quantity: number }[];
  hasEmptyHold?: boolean;
  /** Set when the player took the d100 skip and lost the roll. */
  skipRoll?: AssistRoll;
  /** The lane now marked ☠ on the chart, and what to do next. */
  teaching?: LossTeaching;
}

function D100Result({ skipRoll }: { skipRoll: AssistRoll }) {
  return (
    <p className="w-full rounded-lg border border-border bg-muted/30 p-3 text-center text-sm">
      d100 roll: <span className="font-mono font-bold">{skipRoll.roll}</span> (needed{' '}
      {skipRoll.threshold}+)
    </p>
  );
}

/** What to remember from the loss: the lane is marked, and the one next step. */
function LossLessons({ teaching }: { teaching: LossTeaching }) {
  return (
    <div className="w-full space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-sm">
      {teaching.laneLine ? <p className="font-semibold text-danger">{teaching.laneLine}</p> : null}
      <p className="text-secondary-foreground">
        <span className="font-semibold text-foreground">Next:</span> {teaching.nextStep.title} ·{' '}
        {teaching.nextStep.detail}
      </p>
    </div>
  );
}

/**
 * PirateLossScreen — defeat resolution (PIRATE_LOSS). Shows stolen cargo,
 * empty-hold override ("Hold Breached — Cargo Hold Was Empty (0 Units Stolen)"),
 * -5 EN thruster-damage penalty clamped at 0 EN, Continue Transit.
 */
export function PirateLossScreen({
  stolenCargo = [],
  hasEmptyHold = false,
  skipRoll,
  teaching,
}: PirateLossScreenProps) {
  // Empty hold → thruster-damage energy penalty (clamped at 0 by the reducer).
  // Non-empty hold → cargo stolen; no energy penalty.
  const damage = hasEmptyHold ? PIRATE_EMPTY_HOLD_ENERGY_PENALTY : 0;

  const stolenCargoList = hasEmptyHold
    ? []
    : stolenCargo.map((c) => ({ symbol: c.symbol, quantity: c.quantity }));

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex items-center gap-2 text-center">
        <StatusBadge tone="danger" compact>
          <ShieldAlert className="h-3 w-3" /> Captured
        </StatusBadge>
        <h2 className="text-lg font-bold text-foreground">Pirate Loss</h2>
      </div>
      {skipRoll ? <D100Result skipRoll={skipRoll} /> : null}
      {hasEmptyHold ? (
        <div className="w-full rounded-lg border border-danger-border bg-danger-bg p-3 text-center">
          <p className="text-sm font-bold text-danger">
            Hold Breached — Cargo Hold Was Empty (0 Units Stolen)
          </p>
        </div>
      ) : null}
      {stolenCargoList.length > 0 && (
        <div className="w-full rounded-lg border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-medium text-secondary-foreground">Stolen Cargo</p>
          <CargoHoldList cargoHold={stolenCargoList} />
        </div>
      )}
      {damage > 0 ? (
        <div className="w-full space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-center">
          <p className="text-xs text-secondary-foreground">Thrust Damage</p>
          <p className="font-mono font-bold text-danger">-{damage} EN Thruster Damage</p>
        </div>
      ) : null}
      {teaching ? <LossLessons teaching={teaching} /> : null}
    </div>
  );
}

export interface PirateLossActionDockProps {
  onContinueTransit?: () => void;
}

/** PirateLossActionDock — primary Continue Transit CTA for the Screen action dock. */
export function PirateLossActionDock({ onContinueTransit }: PirateLossActionDockProps) {
  return (
    <ActionButton
      variant="default"
      className="min-h-[48px] w-full min-w-[44px]"
      onClick={onContinueTransit}
    >
      <HeartPulse className="mr-2 h-4 w-4" /> Continue Transit
    </ActionButton>
  );
}
