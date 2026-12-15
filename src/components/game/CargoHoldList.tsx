import { cn } from '@/lib/utils';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ELEMENTS } from '@/lib/elements';
import { RARITY_COLORS, RARITY_BG } from '@/lib/game';
import { formatWholeNumber } from '@/lib/formatNumber';

interface CargoSlot {
  symbol: string;
  quantity: number;
}

/**
 * One hold row, left to right: abbreviation, full name, rarity, then the
 * count in the hold right-justified at the row's end.
 */
function CargoHoldRow({ symbol, quantity }: CargoSlot) {
  const element = ELEMENTS.find((e) => e.symbol === symbol);
  if (!element) return null;
  return (
    <div className={cn('flex items-center gap-2 rounded-lg border p-2', RARITY_BG[element.rarity])}>
      <span className={cn('font-mono font-bold', RARITY_COLORS[element.rarity])}>
        {element.symbol}
      </span>
      <span className="min-w-0 flex-1 truncate text-label text-foreground">{element.name}</span>
      <StatusBadge tone="neutral" compact>
        {element.rarity}
      </StatusBadge>
      <span className="ml-auto min-w-8 text-right font-mono text-body font-bold text-foreground tabular-nums">
        {formatWholeNumber(quantity)}
      </span>
    </div>
  );
}

export function CargoHoldList({ cargoHold }: { cargoHold: CargoSlot[] }) {
  if (cargoHold.length === 0) {
    return <p className="text-xs text-muted-foreground">Empty hold</p>;
  }
  return (
    <div className="max-h-[40vh] space-y-1 overflow-y-auto">
      {cargoHold.map((slot) => (
        <CargoHoldRow key={slot.symbol} symbol={slot.symbol} quantity={slot.quantity} />
      ))}
    </div>
  );
}
