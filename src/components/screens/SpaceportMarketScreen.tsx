import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControls';
import { ModalSheet } from '@/components/elements/ModalSheet';
import { DropdownAndMenu } from '@/components/elements/DropdownAndMenu';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { getElementBySymbol } from '@/lib/game';

interface TradeRecord {
  symbol: string;
  qty: number;
  direction: 'buy' | 'sell';
}

interface TradeFormProps {
  selectedSymbol: string;
  onBuy?: (element: PeriodicElement, qty: number) => void;
  onSell?: (element: PeriodicElement, qty: number) => void;
  onLeaveMarket?: () => void;
}

function TradeDropdown({ selectedSymbol, onBuy, onSell, onLeaveMarket }: TradeFormProps) {
  const el = getElementBySymbol(selectedSymbol) ?? ELEMENTS[0];
  const bid = Math.floor(el.baselineValue * 0.7);
  const ask = Math.max(Math.ceil(el.baselineValue * 1.1), Math.floor(el.baselineValue * 1.4) + 1);

  return (
    <div className="w-full space-y-2 rounded-lg border border-border bg-card p-3">
      <p className="text-xs font-medium text-secondary-foreground">Trade</p>
      <DropdownAndMenu
        value={selectedSymbol}
        onSelect={(v) => onBuy?.(getElementBySymbol(v) ?? ELEMENTS[0], 1)}
        placeholder="Select Element"
        options={ELEMENTS.map((e) => ({
          value: e.symbol,
          label: `${e.symbol} — ${e.name} (${e.baselineValue}cr)`,
        }))}
      />
      <div className="flex gap-2">
        <ActionButton variant="default" className="flex-1" onClick={() => onBuy?.(el, 1)}>
          Buy @ {bid}
        </ActionButton>
        <ActionButton variant="secondary" className="flex-1" onClick={() => onSell?.(el, 1)}>
          Sell @ {ask}
        </ActionButton>
      </div>
      <ActionButton variant="outline" className="w-full" onClick={onLeaveMarket}>
        Leave Market
      </ActionButton>
    </div>
  );
}

function TradeModal({
  onAccept,
  onClose,
  tradeDirection,
}: {
  onAccept: () => void;
  onClose: () => void;
  tradeDirection: 'buy' | 'sell';
}) {
  return (
    <ModalSheet
      title="Trade Executed"
      primaryActionLabel="OK"
      onPrimaryAction={onAccept}
      secondaryActionLabel={tradeDirection === 'buy' ? 'Cancel' : undefined}
      onSecondaryAction={onClose}
    >
      <p className="text-xs text-muted-foreground">Trade confirmation modal.</p>
    </ModalSheet>
  );
}

function TradePanel({
  credits,
  onBuy,
  onSell,
  onLeaveMarket,
}: {
  credits: number;
  onBuy?: (element: PeriodicElement, qty: number) => void;
  onSell?: (element: PeriodicElement, qty: number) => void;
  onLeaveMarket?: () => void;
}) {
  const [selectedSymbol, setSelectedSymbol] = useState('Fe');
  const [qty, setQty] = useState(1);

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <TradeDropdown
        selectedSymbol={selectedSymbol}
        onBuy={onBuy}
        onSell={onSell}
        onLeaveMarket={onLeaveMarket}
      />
      <div className="flex gap-2">
        <ActionButton
          variant="outline"
          className="flex-1"
          onClick={() => setQty((q) => Math.max(1, q - 1))}
        >
          -
        </ActionButton>
        <span className="font-mono text-xs">{qty}</span>
        <ActionButton
          variant="outline"
          className="flex-1"
          onClick={() => setQty((q) => Math.min(10, q + 1))}
        >
          +
        </ActionButton>
      </div>
      <ActionButton variant="outline" className="w-full" onClick={onLeaveMarket}>
        Leave Market
      </ActionButton>
    </div>
  );
}

export function SpaceportMarketScreen({
  credits = 0,
  cargoHold,
  discoveredCount,
  onBuy,
  onSell,
  onLeaveMarket,
  onTrade,
}: {
  credits: number;
  cargoHold?: { symbol: string; quantity: number }[];
  discoveredCount?: number;
  onBuy?: (element: PeriodicElement, qty: number) => void;
  onSell?: (element: PeriodicElement, qty: number) => void;
  onLeaveMarket?: () => void;
  onTrade?: (record: TradeRecord) => void;
}) {
  return (
    <TradePanel credits={credits} onBuy={onBuy} onSell={onSell} onLeaveMarket={onLeaveMarket} />
  );
}
