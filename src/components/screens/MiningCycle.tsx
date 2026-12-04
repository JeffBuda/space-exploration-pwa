import { useCallback, useEffect, useRef } from 'react';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';
import { cycleDurationForRarity } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';

export interface MiningCycleProps {
  element: PeriodicElement | null;
  onCycleComplete: (payload: { elementSymbol: string; atomicNumber: number }) => void;
}

function CyclePanel({
  cycle,
  cycleDuration,
  onAccelerate,
  disabled,
}: {
  cycle: ReturnType<typeof useCountdownTimer>;
  cycleDuration: number;
  onAccelerate: (skip: number) => void;
  disabled: boolean;
}) {
  const progress =
    cycleDuration > 0 ? ((cycleDuration - cycle.remainingSeconds) / cycleDuration) * 100 : 0;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Extraction Cycle</p>
      <ProgressMeter label="Cycle" value={progress} showValue className="w-full" />
      <CadenceClickerButton
        label="Accelerate Extraction"
        onTap={onAccelerate}
        disabled={disabled}
      />
    </div>
  );
}

export function MiningCycle({ element, onCycleComplete }: MiningCycleProps) {
  const cycleDuration = element ? cycleDurationForRarity(element.rarity) : 0;
  const mountedRef = useRef(true);
  const cycleRef = useRef<ReturnType<typeof useCountdownTimer> | null>(null);

  const handleCycleComplete = useCallback(() => {
    if (!element || !mountedRef.current) return;
    onCycleComplete({ elementSymbol: element.symbol, atomicNumber: element.atomicNumber });
    cycleRef.current?.reset();
    cycleRef.current?.start();
  }, [element, onCycleComplete, mountedRef]);

  const cycle = useCountdownTimer({
    durationSeconds: cycleDuration,
    onComplete: handleCycleComplete,
  });

  useEffect(() => {
    cycleRef.current = cycle;
  }, [cycle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // `cycle.reset`/`start`/`setDuration` are stable useCallback identities, so
  // `cycle` itself need not be a dependency — including it would reset the
  // running cycle on every re-render (its object identity changes per render).
  useEffect(() => {
    if (!element) {
      cycle.pause();
      return;
    }
    cycle.setDuration(cycleDuration);
    cycle.reset();
    cycle.start();
  }, [element, cycleDuration]);

  const handleAccelerate = useCallback(
    (skip: number) => {
      cycle.advance(skip);
    },
    [cycle]
  );

  return (
    <CyclePanel
      cycle={cycle}
      cycleDuration={cycleDuration}
      onAccelerate={handleAccelerate}
      disabled={!element}
    />
  );
}
