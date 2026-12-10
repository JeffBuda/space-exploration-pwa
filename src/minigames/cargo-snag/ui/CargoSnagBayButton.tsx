import { ActionButton, type ActionButtonProps } from '@/components/elements/ActionButton';
import type { CargoSnagBayTone, CargoSnagBayView } from './cargoSnagView';

const TONE_VARIANT: Record<CargoSnagBayTone, ActionButtonProps['variant']> = {
  HIDDEN: 'outline',
  CHAIN: 'secondary',
  CLEARED: 'default',
  MISMATCH: 'destructive',
};

export interface CargoSnagBayButtonProps {
  readonly view: CargoSnagBayView;
  readonly onFlip: (bay: number) => void;
}

/** One cargo bay: a touch target whose variant follows its tone. */
export function CargoSnagBayButton({ view, onFlip }: CargoSnagBayButtonProps) {
  return (
    <ActionButton
      variant={TONE_VARIANT[view.tone]}
      disabled={view.disabled}
      aria-label={view.ariaLabel}
      onClick={() => {
        onFlip(view.bay);
      }}
      className="aspect-square h-auto px-1 text-sm font-bold tabular-nums"
    >
      {view.face}
    </ActionButton>
  );
}
