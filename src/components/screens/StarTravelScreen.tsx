import { ActionDockGrid, DockFullWidth } from '@/components/elements/ActionDockGrid';
import { SpeedUpButton } from '@/components/elements/SpeedUpButton';

export interface StarTravelActionDockProps {
  /** Fired when the player taps Tap to go faster (time-skip) with the tap's combo tier. */
  onTimeSkip: (comboTier: number) => void;
}

/**
 * StarTravelActionDock — the in-transit action bar: one shared SpeedUpButton. The countdown
 * itself is drawn on the Star Map under the moving ship (see `TransitReadout`).
 */
export function StarTravelActionDock({ onTimeSkip }: StarTravelActionDockProps) {
  return (
    <ActionDockGrid>
      <DockFullWidth>
        <SpeedUpButton onTap={(_skipSeconds, tier) => onTimeSkip(tier)} />
      </DockFullWidth>
    </ActionDockGrid>
  );
}
