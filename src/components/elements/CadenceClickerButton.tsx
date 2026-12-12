import { type ReactNode } from 'react';
import { ActionButton } from './ActionButton';
import { Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTapCombo } from '@/hooks/useTapCombo';

export interface CadenceClickerButtonProps {
  label?: string;
  /** Leading icon (default: a lightning bolt). */
  icon?: ReactNode;
  onTap?: (skip: number, tier: number) => void;
  disabled?: boolean;
  showFeedback?: boolean;
  /** A 72px-tall thumb-zone target for the main tap of a screen. */
  tall?: boolean;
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
    <p className="font-mono text-label text-muted-foreground">
      Combo: {comboTier}x · Per tap: {secondsPerTap} {tierLabel}
    </p>
  );
}

/** Elemental tap button. The combo rules live in the engine (`tapCombo`); this only renders and forwards taps. */
function CadenceClickerButton({
  label = 'Time-Skip',
  icon = <Zap className="h-4 w-4 shrink-0" />,
  onTap,
  disabled = false,
  showFeedback = true,
  tall = false,
  className,
}: CadenceClickerButtonProps) {
  const { tier, secondsPerTap, tap } = useTapCombo(onTap);
  return (
    <div className={cn('flex flex-col items-start gap-1.5', className)}>
      <ActionButton
        onClick={tap}
        disabled={disabled}
        className={cn(
          'min-w-[140px] justify-center gap-2 text-center transition-transform active:scale-[0.98]',
          tall && 'min-h-[72px] w-full text-base'
        )}
      >
        {icon}
        <span>{label}</span>
      </ActionButton>
      {showFeedback ? <CadenceFeedback comboTier={tier} secondsPerTap={secondsPerTap} /> : null}
    </div>
  );
}

export { CadenceClickerButton };
