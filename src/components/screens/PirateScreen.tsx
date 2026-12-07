import { ShieldAlert } from 'lucide-react';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { PirateAmbushPanel } from '@/components/map/PirateAmbushPanel';

export interface PirateScreenProps {
  /** Engine evasion meter (0-100): pirates drain it, Evasive Maneuvers fills it. */
  evasionProgress: number;
}

/**
 * PirateScreen — standard PIRATE_ENCOUNTER gameplay screen.
 *
 * A tug-of-war: the pirates pull the evasion meter toward 0 every tick (engine TICK),
 * each Evasive Maneuvers tap pushes it toward 100 (engine EVASIVE_MANEUVERS). Whoever
 * reaches their end first wins: 100 resumes the hop, 0 hands the pirates the toll.
 * The TopHudBar and BottomDrawer stay visible; the CTA lives in the action dock.
 */
export function PirateScreen({ evasionProgress }: PirateScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <PirateAmbushPanel progress={evasionProgress} phase="active" />
    </div>
  );
}

export interface PirateScreenActionDockProps {
  /** Fired on every tap with the cadence combo tier (shell dispatches EVASIVE_MANEUVERS). */
  onEvasiveManeuvers: (comboTier: number) => void;
}

/**
 * PirateScreenActionDock — the ambush's one CTA: a cadence clicker, so a faster
 * tap rhythm builds a combo that pushes the meter harder.
 */
export function PirateScreenActionDock({ onEvasiveManeuvers }: PirateScreenActionDockProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <CadenceClickerButton
        label="Evasive Maneuvers!"
        icon={<ShieldAlert className="h-4 w-4 shrink-0" />}
        onTap={(_skip, tier) => onEvasiveManeuvers(tier)}
        className="w-full items-stretch"
      />
    </div>
  );
}
