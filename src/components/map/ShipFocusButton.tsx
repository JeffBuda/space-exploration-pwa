import { LocateFixed, Orbit, type LucideIcon } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';
import type { ShipFocusStep } from '@/lib/shipFocus';

const STEP_FACE: Record<ShipFocusStep, { label: string; Icon: LucideIcon }> = {
  recenter: { label: 'Re-center Ship', Icon: LocateFixed },
  orbit: { label: 'Zoom to system orbit', Icon: Orbit },
  locked: { label: 'Ship centered', Icon: LocateFixed },
};

export interface ShipFocusButtonProps {
  step: ShipFocusStep;
  onPress: () => void;
  /** Translucent, so the map shows through when the bar floats over it. */
  floating?: boolean;
}

/**
 * ShipFocusButton — the one map control for "take me to my ship". Its icon and name always say what
 * the next tap does: re-centre first, then zoom in to the system orbit, then it rests, dimmed,
 * once the ship is centred at the system view.
 */
export function ShipFocusButton({ step, onPress, floating = false }: ShipFocusButtonProps) {
  const { label, Icon } = STEP_FACE[step];
  return (
    <ActionButton
      variant="outline"
      size="icon"
      data-testid="ship-focus-button"
      data-step={step}
      aria-label={label}
      title={label}
      disabled={step === 'locked'}
      className={floating ? FLOATING_SURFACE_CLASS : undefined}
      onClick={onPress}
    >
      <Icon aria-hidden className="size-5" />
    </ActionButton>
  );
}
