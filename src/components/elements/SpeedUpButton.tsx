import { type ReactNode } from 'react';
import { Zap } from 'lucide-react';
import { ActionButton } from './ActionButton';
import { useTapCombo } from '@/hooks/useTapCombo';
import { cn } from '@/lib/utils';

export interface SpeedUpButtonProps {
  /** Button text before the multiplier; defaults to the warp wording. */
  label?: string;
  /** Leading icon (default: a lightning bolt). */
  icon?: ReactNode;
  /** Fired per tap with the tap's skip seconds and combo tier (for `TIME_SKIP_CLICK`). */
  onTap?: (skipSeconds: number, comboTier: number) => void;
  disabled?: boolean;
  /** A 72px-tall, full-width thumb-zone target (default). Set false for an inline button. */
  tall?: boolean;
  /** Show the `×N` skip multiplier, which grows as rapid taps raise the combo tier. */
  showMultiplier?: boolean;
  className?: string;
}

/**
 * SpeedUpButton — the shared tap-to-go-faster button (⚡ label ×N).
 * All tuning (combo growth, decay, tier cap) comes from `TIME_SKIP_CONFIG`
 * in `src/engine/constants.ts` via the engine's `tapCombo` rules; this only
 * renders the current multiplier and forwards taps. Balance the mechanic by
 * editing that one config — no component or hook changes needed.
 */
function SpeedUpButton({
  label = 'Tap to go faster',
  icon = <Zap className="h-4 w-4 shrink-0" />,
  onTap,
  disabled = false,
  tall = true,
  showMultiplier = true,
  className,
}: SpeedUpButtonProps) {
  const { secondsPerTap, tap } = useTapCombo(onTap);
  return (
    <ActionButton
      variant="default"
      onClick={tap}
      disabled={disabled}
      exemptFromDockSettle
      className={cn(
        'justify-center gap-2 text-center',
        tall ? 'min-h-[72px] w-full text-base' : 'min-w-[140px]',
        className
      )}
    >
      {icon}
      <span>
        {label}
        {showMultiplier ? ` ×${secondsPerTap}` : ''}
      </span>
    </ActionButton>
  );
}

export { SpeedUpButton };
