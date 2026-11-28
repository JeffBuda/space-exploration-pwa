import { ActionButton } from '@/components/elements/ActionButton';
import { Package, Zap } from 'lucide-react';
import { calculateWarpEnergyCost } from '@/lib/game';

interface MiningControlsProps {
  selectedSymbol: string | null;
  energy: number;
  onMine: () => void;
  onRecharge: () => void;
}

export function MiningControls({
  selectedSymbol,
  energy,
  onMine,
  onRecharge,
}: MiningControlsProps) {
  const cost = calculateWarpEnergyCost(1);
  const canMine = Boolean(selectedSymbol) && energy >= cost;
  return (
    <div className="mt-3 space-y-2">
      <ActionButton
        variant={canMine ? 'default' : 'secondary'}
        className="w-full"
        disabled={!canMine}
        onClick={onMine}
      >
        <Package className="mr-1 h-4 w-4" /> Mine Selected Element
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onRecharge}>
        <Zap className="mr-1 h-4 w-4" /> Recharge Energy (+100)
      </ActionButton>
    </div>
  );
}
