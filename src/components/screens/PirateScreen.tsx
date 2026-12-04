import { useCallback, useRef, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { ActionButton } from '@/components/elements/ActionButton';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { PirateAmbushPanel } from '@/components/map/PirateAmbushPanel';
import { GAME_CONSTANTS } from '@/engine/constants';

/** Charge units required to fill the evasion meter (100%). */
const EVASION_THRESHOLD = 10;

export interface PirateScreenProps {
  /** Current ambush remaining seconds (from engine state). */
  ambushRemainingSeconds: number;
  /** Fired when the evasion meter is full (enables Continue Transit). */
  onResolved?: () => void;
  /** Fired when player taps Pulse Thrusters (dispatches TIME_SKIP_CLICK). */
  onTimeSkip?: (comboTier: number) => void;
  /** HUD bar metrics */
  systemName: string;
  credits: number;
  energy: number;
  regenLabel?: string;
}

/**
 * PirateScreen — standard PIRATE_ENCOUNTER gameplay screen.
 *
 * Scrollable middle content: ambush countdown, evasion progress meter, and the
 * Pulse Thrusters cadence clicker. The primary Continue Transit CTA is rendered
 * by PirateScreenActionDock in the fixed bottom action dock (above the drawer
 * tab bar), so the TopHudBar and BottomDrawer stay visible and accessible.
 *
 * The ambush countdown is driven by the centralized TICK action in App.tsx.
 * The evasion meter is filled by the player via the cadence clicker.
 * Fill the meter first → Evasion Successful → Continue Transit resumes the hop.
 * The timer expiring first (ambushRemainingSeconds <= 0) → PIRATE_LOSS (handled by centralized tick).
 */
export function PirateScreen({
  ambushRemainingSeconds,
  onResolved,
  onTimeSkip,
  systemName,
  credits,
  energy,
  regenLabel,
}: PirateScreenProps) {
  const [charge, setCharge] = useState(0);
  const [comboTier, setComboTier] = useState(0);
  const [secondsPerTap, setSecondsPerTap] = useState(1);
  const lastTapRef = useRef(0);

  const resolved = charge >= EVASION_THRESHOLD;

  const handleTap = useCallback(
    (skip: number) => {
      if (resolved) return;
      const next = Math.min(EVASION_THRESHOLD, charge + skip);
      setCharge(next);
      // Dispatch TIME_SKIP_CLICK to reduce ambushRemainingSeconds in engine
      onTimeSkip?.(comboTier);
      // Update cadence clicker state
      const now = performance.now();
      const newCombo =
        now - lastTapRef.current > GAME_CONSTANTS.CLICKER_DECAY_MS
          ? 0
          : Math.min(comboTier + 1, 20);
      setComboTier(newCombo);
      lastTapRef.current = now;
      const nextSkip =
        newCombo <= 0 ? 1 : Math.floor(Math.pow(GAME_CONSTANTS.CLICKER_COMBO_BASE, newCombo));
      setSecondsPerTap(nextSkip);
      if (next >= EVASION_THRESHOLD) {
        onResolved?.();
      }
    },
    [charge, comboTier, onResolved, onTimeSkip]
  );

  const pct = Math.round((charge / EVASION_THRESHOLD) * 100);
  const phase = resolved ? 'evaded' : ambushRemainingSeconds <= 0 ? 'failed' : 'active';

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar
        systemName={systemName}
        credits={credits}
        energy={energy}
        regenLabel={regenLabel}
      />
      <PirateAmbushPanel remainingSeconds={ambushRemainingSeconds} charge={pct} phase={phase} />
      {!resolved ? (
        <>
          <CadenceClickerButton
            label="Pulse Thrusters"
            onTap={handleTap}
            className="min-w-[140px]"
          />
          <p className="text-[10px] text-muted-foreground">
            Combo {comboTier}x &middot; +{secondsPerTap} charge per tap
          </p>
        </>
      ) : (
        <p className="text-[10px] text-muted-foreground">
          Evasion complete — tap Continue Transit to resume the hop
        </p>
      )}
    </div>
  );
}

export interface PirateScreenActionDockProps {
  /** Resumes the hop (EVADE_PULSE evaded) once the meter is full. */
  onContinueTransit: () => void;
  /** Whether the evasion meter is full. Default: false. */
  resolved?: boolean;
}

/**
 * PirateScreenActionDock — state-change action bar for the pirate ambush.
 * Primary: Continue Transit (enabled once the evasion meter is full).
 */
export function PirateScreenActionDock({
  onContinueTransit,
  resolved = false,
}: PirateScreenActionDockProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton
        variant="default"
        className="min-h-[48px] w-full min-w-[44px]"
        onClick={onContinueTransit}
        disabled={!resolved}
      >
        <HeartPulse className="mr-2 h-4 w-4" /> Continue Transit
      </ActionButton>
    </div>
  );
}
