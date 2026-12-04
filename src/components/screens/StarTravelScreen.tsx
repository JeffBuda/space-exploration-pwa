import { useState, useCallback, useEffect } from 'react';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { useCadenceClicker } from '@/hooks/useCadenceClicker';
import { calculateTravelTimeSeconds, formatRemainingTime } from '@/lib/game';

export interface StarTravelScreenProps {
  fromNodeId: string;
  toNodeId: string;
  distanceLY: number;
  energyCost: number;
  onTimeSkip: () => void;
  onCancelHop: () => void;
  onEmergencyDrop: (progressRatio: number) => void;
  droppedAt?: string | null;
  arrivedAt?: string | null;
  phase: 'transit' | 'arrived' | 'dropped' | 'none';
}

function TransitCard({
  fromNodeId,
  toNodeId,
  distanceLY,
  energyCost,
  secondsRemaining,
  onTimeSkip,
  onCancelHop,
  onEmergencyDrop,
  phase,
}: {
  fromNodeId: string;
  toNodeId: string;
  distanceLY: number;
  energyCost: number;
  secondsRemaining: number;
  onTimeSkip: () => void;
  onCancelHop: () => void;
  onEmergencyDrop: (progressRatio: number) => void;
  phase: StarTravelScreenProps['phase'];
}) {
  return (
    <div className="w-full max-w-[360px] space-y-4 rounded-2xl border border-border bg-card p-5 shadow-2xl">
      <div className="text-sm font-semibold text-foreground">
        {fromNodeId} → {toNodeId}
      </div>
      <div className="space-y-1 text-center">
        <ProgressMeter value={1 - secondsRemaining / calculateTravelTimeSeconds(distanceLY)} />
        <div className="text-center font-mono text-2xl font-bold text-primary">
          {formatRemainingTime(secondsRemaining)}
        </div>
        <div className="text-[10px] uppercase text-muted-foreground">Remaining</div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancelHop}
          className="flex-1 rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] py-2.5 text-xs font-bold text-[hsl(var(--color-danger))]"
        >
          ✕ Cancel Hop (Emergency Drop)
        </button>
        <button
          type="button"
          className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-bold text-primary-foreground"
          onClick={onTimeSkip}
        >
          Time-Skip
        </button>
      </div>
    </div>
  );
}

/**
 * StarTravelScreen — full-viewport single-leg warp transit (IN_TRANSIT).
 * Live remaining-time countdown, goal-gradient progress bar, and Cancel Hop (Emergency Drop).
 */
export function StarTravelScreen({
  fromNodeId,
  toNodeId,
  distanceLY,
  energyCost,
  onTimeSkip,
  onCancelHop,
  onEmergencyDrop,
  droppedAt,
  arrivedAt,
  phase,
}: StarTravelScreenProps) {
  const cadence = useCadenceClicker();
  const [secondsRemaining, setSecondsRemaining] = useState(calculateTravelTimeSeconds(distanceLY));

  const handleTimeSkip = useCallback(() => {
    if (phase !== 'transit') return;
    const skip = Math.min(Math.floor(Math.pow(1.35, cadence.comboTier + 1)), 300);
    onTimeSkip?.();
    setSecondsRemaining((prev) => Math.max(0, prev - skip));
  }, [onTimeSkip, cadence.comboTier, phase]);

  useEffect(() => {
    if (phase !== 'transit') return;
    const id = setInterval(() => {
      setSecondsRemaining((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  const handleCancel = useCallback(() => {
    onCancelHop?.();
    console.log('Cancel hop called');
  }, [onCancelHop]);

  const handleEmergency = useCallback(
    (ratio: number) => {
      onEmergencyDrop(ratio);
      console.log('Emergency drop at', ratio);
    },
    [onEmergencyDrop]
  );

  return (
    <div className="fixed inset-0 z-50 flex select-none flex-col items-center justify-center bg-background/95 p-6 font-sans backdrop-blur-sm">
      <TransitCard
        fromNodeId={fromNodeId}
        toNodeId={toNodeId}
        distanceLY={distanceLY}
        energyCost={energyCost}
        secondsRemaining={secondsRemaining}
        onTimeSkip={handleTimeSkip}
        onCancelHop={handleCancel}
        onEmergencyDrop={handleEmergency}
        phase={phase}
      />
    </div>
  );
}
