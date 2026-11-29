import { useState } from 'react';
import { PirateAmbushOverlay } from '@/components/map/PirateAmbushOverlay';

export interface PirateScreenProps {
  remainingSeconds: number;
  charge: number;
  threshold: number;
  comboTier: number;
  secondsPerTap: number;
  onTap: () => void;
  cargoLost?: string | null;
  phase: 'none' | 'active' | 'evaded' | 'failed';
  onDismiss?: () => void;
  onEvade?: () => void;
  onFail?: () => void;
}

/**
 * PirateScreen — full-screen mid-hop pirate ambush (PIRATE_ENCOUNTER).
 * Evade / Pulse Thrusters cadence clicker fills evasion meter against
 * countdown; evade → continue transit, fail → PirateLossScreen.
 */
export function PirateScreen({
  remainingSeconds,
  charge,
  threshold,
  comboTier,
  secondsPerTap,
  onTap,
  cargoLost,
  phase,
  onDismiss,
  onEvade,
  onFail,
}: PirateScreenProps) {
  const [phaseState, setPhaseState] = useState<'none' | 'active' | 'evaded' | 'failed'>(phase);

  const handleDismiss = () => {
    onDismiss?.();
    setPhaseState('none');
  };

  const handleOverlayTap = () => {
    if (phaseState !== 'active') return;
    onTap();
    if (charge + 1 >= threshold) {
      setPhaseState('evaded');
      onEvade?.();
    } else {
      setPhaseState('failed');
      onFail?.();
    }
  };

  const handleOverlayDismiss = () => {
    setPhaseState('none');
    onDismiss?.();
  };

  return (
    <PirateAmbushOverlay
      remainingSeconds={remainingSeconds}
      charge={charge}
      threshold={threshold}
      comboTier={comboTier}
      secondsPerTap={secondsPerTap}
      onTap={handleOverlayTap}
      cargoLost={cargoLost}
      phase={phaseState}
      onDismiss={handleOverlayDismiss}
    />
  );
}
