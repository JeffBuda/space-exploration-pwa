import { useCallback, useState } from 'react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { useCadenceClicker } from '@/hooks/useCadenceClicker';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';
import { PirateAmbushOverlay } from '@/components/map/PirateAmbushOverlay';

/** Charge units required to fill the evasion meter (100%). */
const EVASION_THRESHOLD = 10;

export interface PirateScreenProps {
  /** Ambush countdown duration in seconds. */
  remainingSeconds: number;
  onEvade: () => void;
  onFail: () => void;
  onDismiss: () => void;
  /** HUD bar metrics */
  systemName: string;
  credits: number;
  energy: number;
  regenLabel?: string;
}

/**
 * PirateScreen — full-screen mid-hop pirate ambush (PIRATE_ENCOUNTER).
 * A countdown timer (requestAnimationFrame delta) runs against the cadence
 * Evade / Pulse Thrusters clicker that fills the evasion meter:
 * evade (meter reaches 100% first) → continue transit with 0 cargo lost;
 * timer expires first → PIRATE_BREACH → PirateLossScreen.
 */
export function PirateScreen({
  remainingSeconds,
  onEvade,
  onFail,
  onDismiss,
  systemName,
  credits,
  energy,
  regenLabel,
}: PirateScreenProps) {
  const [charge, setCharge] = useState(0);
  const timer = useCountdownTimer({
    durationSeconds: remainingSeconds,
    onComplete: onFail,
    autoStart: true,
  });
  const { comboTier, secondsPerTap } = useCadenceClicker();

  const handleTap = useCallback(
    (skip: number) => {
      const next = Math.min(EVASION_THRESHOLD, charge + skip);
      setCharge(next);
      if (next >= EVASION_THRESHOLD) onEvade();
    },
    [charge, onEvade]
  );

  const pct = Math.round((charge / EVASION_THRESHOLD) * 100);
  const phase =
    charge >= EVASION_THRESHOLD ? 'evaded' : timer.remainingSeconds <= 0 ? 'failed' : 'active';

  return (
    <div className="z-60 fixed inset-0 flex flex-col items-center justify-start bg-background/95 p-6 pt-14 backdrop-blur-sm">
      <TopHudBar
        systemName={systemName}
        credits={credits}
        energy={energy}
        regenLabel={regenLabel}
      />
      <PirateAmbushOverlay
        remainingSeconds={timer.remainingSeconds}
        charge={pct}
        phase={phase}
        onDismiss={onDismiss}
      />
      <CadenceClickerButton
        label="Pulse Thrusters"
        onTap={handleTap}
        className="mt-6 min-w-[140px]"
      />
      <p className="mt-2 text-[10px] text-muted-foreground">
        Combo {comboTier}x &middot; +{secondsPerTap} charge per tap
      </p>
    </div>
  );
}
