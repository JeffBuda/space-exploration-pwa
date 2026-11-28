import { CargoHoldList } from './CargoHoldList';
import { ElementSelector } from './ElementSelector';
import { MiningControls } from './MiningControls';
import { CodexProgress } from './CodexProgress';

interface DrawerBodyProps {
  cargoHold: { symbol: string; quantity: number }[];
  selectedSymbol: string | null;
  onSelect: (symbol: string) => void;
  energy: number;
  onMine: () => void;
  onRecharge: () => void;
  codexComplete: boolean;
  discoveredCount: number;
}

export function CommandDrawerBody({
  cargoHold,
  selectedSymbol,
  onSelect,
  energy,
  onMine,
  onRecharge,
  codexComplete,
  discoveredCount,
}: DrawerBodyProps) {
  return (
    <div className="space-y-4 p-3">
      <CargoHoldList cargoHold={cargoHold} />
      <ElementSelector selectedSymbol={selectedSymbol} onSelect={onSelect} />
      <MiningControls
        selectedSymbol={selectedSymbol}
        energy={energy}
        onMine={onMine}
        onRecharge={onRecharge}
      />
      <CodexProgress discoveredCount={discoveredCount} complete={codexComplete} />
    </div>
  );
}
