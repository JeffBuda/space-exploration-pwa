import { CargoHoldList } from '@/components/game/CargoHoldList';
import type { CargoSlot } from '@/engine/mapTypes';

interface CargoTabProps {
  cargoHold?: CargoSlot[];
}

/**
 * CargoTab — inventory list of collected elements in the hold.
 * Unlimited capacity per design; empty-hold state included.
 */
export function CargoTab({ cargoHold = [] }: CargoTabProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Cargo Hold</p>
      {cargoHold.length === 0 ? (
        <p className="text-sm text-muted-foreground">Hold Empty</p>
      ) : (
        <CargoHoldList cargoHold={cargoHold} />
      )}
    </div>
  );
}
