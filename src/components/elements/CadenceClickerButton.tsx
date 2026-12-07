import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ActionButton } from './ActionButton';
import { Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CLICKER_DECAY_MS } from '@/lib/game';

export interface CadenceClickerButtonProps {
  label?: string;
  /** Leading icon (default: a lightning bolt). */
  icon?: ReactNode;
  initialComboTier?: number;
  onTap?: (skip: number, tier: number) => void;
  disabled?: boolean;
  showFeedback?: boolean;
  className?: string;
}

function CadenceFeedback({
  comboTier,
  secondsPerTap,
}: {
  comboTier: number;
  secondsPerTap: number;
}) {
  const tierLabel = comboTier <= 0 ? 'unit' : comboTier <= 3 ? 'units (2x–4x)' : 'units (8x+)';
  return (
    <p className="font-mono text-[10px] text-muted-foreground">
      Combo: {comboTier}x · Per tap: {secondsPerTap} {tierLabel}
    </p>
  );
}

/**
 * CadenceClickerButton — elemental button with exponential tap acceleration.
 * First tap = 1 unit, then scales via Math.pow(1.35, tier). Resets to 1
 * after >1s pause. Caps at tier 20.
 */
function CadenceClickerButton({
  label = 'Time-Skip',
  icon = <Zap className="h-4 w-4 shrink-0" />,
  initialComboTier = 0,
  onTap,
  disabled = false,
  showFeedback = true,
  className,
}: CadenceClickerButtonProps) {
  const [comboTier, setComboTier] = useState(initialComboTier);
  const [secondsPerTap, setSecondsPerTap] = useState(1);
  const [lastTap, setLastTap] = useState(0);
  const decayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDecay = useCallback(() => {
    if (decayTimer.current !== null) {
      clearTimeout(decayTimer.current);
      decayTimer.current = null;
    }
  }, []);

  const tap = useCallback(
    (now: number) => {
      if (disabled) return 0;
      clearDecay();
      const newCombo = now - lastTap > CLICKER_DECAY_MS ? 0 : Math.min(comboTier + 1, 20);
      setComboTier(newCombo);
      setLastTap(now);
      const skip = newCombo <= 0 ? 1 : Math.floor(Math.pow(1.35, newCombo));
      setSecondsPerTap(skip);
      decayTimer.current = setTimeout(() => {
        setComboTier(0);
        setSecondsPerTap(1);
        decayTimer.current = null;
      }, CLICKER_DECAY_MS);
      onTap?.(skip, newCombo);
      return skip;
    },
    [comboTier, lastTap, disabled, onTap, clearDecay]
  );

  return (
    <div className={cn('flex flex-col items-start gap-1.5', className)}>
      <ActionButton
        onClick={() => tap(Date.now())}
        disabled={disabled}
        className="min-w-[140px] justify-center gap-2 text-center transition-transform active:scale-[0.98]"
      >
        {icon}
        <span>{label}</span>
      </ActionButton>
      {showFeedback ? (
        <CadenceFeedback comboTier={comboTier} secondsPerTap={secondsPerTap} />
      ) : null}
    </div>
  );
}

export { CadenceClickerButton };
