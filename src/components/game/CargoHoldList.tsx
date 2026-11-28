import { cn } from '@/lib/utils';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ELEMENTS } from '@/lib/elements';
import { RARITY_COLORS, RARITY_BG } from '@/lib/game';

interface CargoSlot {
  symbol: string;
  quantity: number;
}

export function CargoHoldList({ cargoHold }: { cargoHold: CargoSlot[] }) {
  if (cargoHold.length === 0) {
    return <p className="text-xs text-muted-foreground">Empty hold</p>;
  }
  return (
    <div className="max-h-[40vh] space-y-1 overflow-y-auto">
      {cargoHold.map((slot) => {
        const element = ELEMENTS.find((e) => e.symbol === slot.symbol);
        if (!element) return null;
        return (
          <div
            key={element.symbol}
            className={cn(
              'flex items-center justify-between rounded-lg border p-2',
              RARITY_BG[element.rarity]
            )}
          >
            <span className={cn('font-mono font-bold', RARITY_COLORS[element.rarity])}>
              {element.symbol}
            </span>
            <StatusBadge tone="default" compact>
              {slot.quantity}
            </StatusBadge>
          </div>
        );
      })}
    </div>
  );
}
