import { useCallback, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { ActionButton } from '@/components/elements/ActionButton';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { PirateAmbushPanel } from '@/components/map/PirateAmbushPanel';
import { useCadenceClicker } from '@/hooks/useCadenceClicker';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';

/** Charge units required to fill the evasion meter (100%). */
const EVASION_THRESHOLD = 10;

export interface PirateScreenProps {
  /** Ambush countdown duration in seconds. */
  remainingSeconds: number;
  /** Fired when the countdown expires before the meter fills. */
  onFail: () => void;
  /** Fired once the evasion meter is full (enables the dock's Continue Transit). */
  onResolved?: () => void;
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
 * The countdown (requestAnimationFrame delta) races the clicker: fill the meter
 * first → Evasion Successful → Continue Transit resumes the hop with 0 cargo
 * lost; the timer expiring first → PIRATE_BREACH → PirateLossScreen.
 */
export function PirateScreen({
  remainingSeconds,
  onFail,
  onResolved,
  systemName,
  credits,
  energy,
  regenLabel,
}: PirateScreenProps) {
  const [charge, setCharge] = useState(0);
  const { remainingSeconds: secondsLeft, pause } = useCountdownTimer({
    durationSeconds: remainingSeconds,
    onComplete: onFail,
    autoStart: true,
  });
  const { comboTier, secondsPerTap } = useCadenceClicker();

  const resolved = charge >= EVASION_THRESHOLD;

  const handleTap = useCallback(
    (skip: number) => {
      if (resolved) return;
      const next = Math.min(EVASION_THRESHOLD, charge + skip);
      setCharge(next);
      if (next >= EVASION_THRESHOLD) {
        // Meter full: freeze the countdown and hand the continue decision to
        // the action dock (Continue Transit).
        pause();
        onResolved?.();
      }
    },
    [charge, resolved, pause, onResolved]
  );

  const pct = Math.round((charge / EVASION_THRESHOLD) * 100);
  const phase = resolved ? 'evaded' : secondsLeft <= 0 ? 'failed' : 'active';

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar
        systemName={systemName}
        credits={credits}
        energy={energy}
        regenLabel={regenLabel}
      />
      <PirateAmbushPanel remainingSeconds={secondsLeft} charge={pct} phase={phase} />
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
