import { useState } from 'react';
import { X, Zap } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { CommandDrawerBody } from './CommandDrawerBody';
import { cn } from '@/lib/utils';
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

/**
 * CommandDrawer — non-modal, collapsible command panel (no Vaul/portals).
 * Renders in place; opening expands the panel downward, closing collapses it
 * with a CSS height transition. The middle viewport behind it stays visible
 * and interactive at all times.
 */
export function CommandDrawer({
  energy,
  cargoHold,
  discoveredCount,
  codexComplete,
  onMine,
  onRecharge,
}: CommandDrawerProps) {
  const [open, setOpen] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const totalUnits = cargoHold.reduce((sum, c) => sum + c.quantity, 0);

  const element = selectedSymbol ? getElementBySymbol(selectedSymbol) : undefined;
  const handleMine = () => {
    if (element) onMine(element);
  };

  return (
    <div className="flex w-full flex-col">
      <ActionButton
        variant="default"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Collapse Command Drawer' : 'Open Command Drawer'}
        className="flex w-full touch-manipulation select-none items-center justify-center gap-2 rounded-md bg-primary py-3 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/30 active:bg-primary-active"
      >
        {open ? <X className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
        <span>Command Drawer</span>
      </ActionButton>
      <div
        className={cn(
          'overflow-hidden transition-all duration-200 ease-out',
          open ? 'max-h-[60vh]' : 'max-h-0'
        )}
      >
        <div className="space-y-4 border-t border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary-foreground">Command</span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {totalUnits} units cargo · {discoveredCount} / 118 codex
            </span>
          </div>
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
          <div className="flex justify-end">
            <ActionButton variant="secondary" onClick={() => setOpen(false)}>
              Close
            </ActionButton>
          </div>
        </div>
      </div>
    </div>
  );
}
