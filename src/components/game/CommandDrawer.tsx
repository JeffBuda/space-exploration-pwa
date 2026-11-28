import { useState } from 'react';
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';
import { ActionButton } from '@/components/elements/ActionButton';
import { X } from 'lucide-react';
import { CommandDrawerBody } from './CommandDrawerBody';
import { getElementBySymbol } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';

interface CommandDrawerProps {
  energy: number;
  cargoHold: { symbol: string; quantity: number }[];
  discoveredCount: number;
  codexComplete: boolean;
  onMine: (element: PeriodicElement) => void;
  onRecharge: () => void;
}

export function CommandDrawer({
  energy,
  cargoHold,
  discoveredCount,
  codexComplete,
  onMine,
  onRecharge,
}: CommandDrawerProps) {
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const totalUnits = cargoHold.reduce((sum, c) => sum + c.quantity, 0);

  const element = selectedSymbol ? getElementBySymbol(selectedSymbol) : undefined;
  const handleMine = () => {
    if (element) onMine(element);
  };

  return (
    <Drawer snapPoints={[0.15, 0.35, 0.65]} activeSnapPoint={0.35}>
      <DrawerTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-md bg-primary py-3 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/30"
        >
          <X className="h-4 w-4" /> Command Drawer
        </button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[65vh]">
        <DrawerHeader>
          <DrawerTitle>Command Drawer</DrawerTitle>
          <DrawerDescription>Select an element to mine or recharge</DrawerDescription>
        </DrawerHeader>

        <CommandDrawerBody
          cargoHold={cargoHold}
          selectedSymbol={selectedSymbol}
          onSelect={setSelectedSymbol}
          energy={energy}
          onMine={handleMine}
          onRecharge={onRecharge}
          codexComplete={codexComplete}
          discoveredCount={discoveredCount}
        />

        <DrawerFooter>
          <ActionButton variant="secondary">Close</ActionButton>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
