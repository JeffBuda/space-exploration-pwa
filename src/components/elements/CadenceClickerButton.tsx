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
  /** A 72px-tall thumb-zone target for the main tap of a screen. */
  tall?: boolean;
  className?: string;
}

/** Elemental tap button. The combo rules live in the engine (`tapCombo`); this only renders and forwards taps. */
function CadenceClickerButton({
  label = 'Time-Skip',
  icon = <Zap className="h-4 w-4 shrink-0" />,
  onTap,
  disabled = false,
  tall = false,
  className,
}: CadenceClickerButtonProps) {
  const { tap } = useTapCombo(onTap);
  return (
    <div className={cn('flex flex-col items-start gap-1.5', className)}>
      <ActionButton
        variant="default"
        onClick={tap}
        disabled={disabled}
        exemptFromDockSettle
        className={cn(
          'min-w-[140px] justify-center gap-2 text-center transition-transform active:scale-[0.98]',
          tall && 'min-h-[72px] w-full text-base'
        )}
      >
        {icon}
        <span>{label}</span>
      </ActionButton>
    </div>
  );
}

export { CadenceClickerButton };
