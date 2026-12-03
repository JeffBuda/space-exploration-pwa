import { TopHudBar } from '@/components/game/TopHudBar';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { CargoHoldList } from '@/components/game/CargoHoldList';
import { PIRATE_EMPTY_HOLD_ENERGY_PENALTY } from '@/engine/constants';
import { ShieldAlert, HeartPulse } from 'lucide-react';

export interface PirateLossScreenProps {
  stolenCargo?: { symbol: string; name: string; quantity: number }[];
  energy?: number;
  maxEnergy?: number;
  hasEmptyHold?: boolean;
  onContinueTransit?: () => void;
  /** HUD bar metrics */
  systemName: string;
  credits: number;
  regenLabel?: string;
}

/**
 * PirateLossScreen — defeat resolution (PIRATE_LOSS). Shows stolen cargo,
 * empty-hold override ("Hold Breached — Cargo Hold Was Empty (0 Units Stolen)"),
 * -5 EN thruster-damage penalty clamped at 0 EN, Continue Transit.
 */
export function PirateLossScreen({
  stolenCargo = [],
  energy = 0,
  maxEnergy = 100,
  hasEmptyHold = false,
  onContinueTransit,
  systemName,
  credits,
  regenLabel,
}: PirateLossScreenProps) {
  // Empty hold → thruster-damage energy penalty (clamped at 0 by the reducer).
  // Non-empty hold → cargo stolen; no energy penalty.
  const damage = hasEmptyHold ? PIRATE_EMPTY_HOLD_ENERGY_PENALTY : 0;
  const clampedEnergy = Math.max(0, energy - damage);

  const stolenCargoList = hasEmptyHold
    ? []
    : stolenCargo.map((c) => ({ symbol: c.symbol, quantity: c.quantity }));

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar
        systemName={systemName}
        credits={credits}
        energy={energy ?? 0}
        regenLabel={regenLabel}
      />
      <div className="flex items-center gap-2 text-center">
        <StatusBadge tone="destructive" compact>
          <ShieldAlert className="h-3 w-3" /> Captured
        </StatusBadge>
        <h2 className="text-lg font-bold text-foreground">Pirate Loss</h2>
      </div>
      {hasEmptyHold && (
        <div className="bg-destructive-bg w-full rounded-lg border border-destructive/50 p-3 text-center">
          <p className="text-sm font-bold text-destructive">
            Hold Breached — Cargo Hold Was Empty (0 Units Stolen)
          </p>
        </div>
      )}
      {stolenCargoList.length > 0 && (
        <div className="w-full rounded-lg border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-medium text-secondary-foreground">Stolen Cargo</p>
          <CargoHoldList cargoHold={stolenCargoList} />
        </div>
      )}
      <div className="w-full space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-center">
        <p className="text-xs text-secondary-foreground">Thrust Damage</p>
        <p className="font-mono font-bold text-destructive">-{damage} EN Thruster Damage</p>
        <p className="font-mono text-xs text-muted-foreground">
          Energy now: {clampedEnergy} / {maxEnergy}
        </p>
      </div>
      <ActionButton variant="default" className="w-full" onClick={onContinueTransit}>
        <HeartPulse className="mr-2 h-4 w-4" /> Continue Transit
      </ActionButton>
    </div>
  );
}
