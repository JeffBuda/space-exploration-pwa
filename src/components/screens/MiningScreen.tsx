import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { DropdownAndMenu } from '@/components/elements/DropdownAndMenu';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { AlertTriangle } from 'lucide-react';

interface MiningScreenProps {
  credits?: number;
  cargoHold?: { symbol: string; quantity: number }[];
  discoveredCount?: number;
  energy?: number;
  maxEnergy?: number;
  selectedElement?: PeriodicElement | null;
  elements?: PeriodicElement[];
  onSelectElement?: (symbol: string) => void;
  onAccelerateExtraction?: (skipSeconds: number) => void;
  onTakeOff?: () => void;
  onLogVictory?: () => void;
}

function resolveElement(
  selectedElement: PeriodicElement | null,
  elements: PeriodicElement[]
): PeriodicElement | null {
  if (selectedElement) return selectedElement;
  return elements[0] ?? null;
}

function resolveHeld(
  cargoHold: { symbol: string; quantity: number }[],
  symbol: string | null
): number {
  if (!symbol) return 0;
  const slot = cargoHold.find((c) => c.symbol === symbol);
  return slot ? slot.quantity : 0;
}

function resolveName(el: PeriodicElement | null): string {
  return el ? el.name : 'Surface Mining';
}

function resolveSkip(tier: number): number {
  return tier > 0 ? Math.floor(Math.pow(1.35, tier)) : 1;
}

function MiningHeader({
  name,
  credits,
  held,
  energy,
}: {
  name: string;
  credits: number;
  held: number;
  energy: number;
}) {
  return (
    <div className="flex w-full items-center justify-between">
      <h2 className="text-lg font-bold text-foreground">{name}</h2>
      <div className="flex items-center gap-2">
        <StatusBadge tone="default" compact>
          {credits.toLocaleString()} CR
        </StatusBadge>
        <StatusBadge tone="destructive" compact>
          0 EN/m
        </StatusBadge>
        <span className="text-[10px] text-muted-foreground">(Mining)</span>
      </div>
    </div>
  );
}

function MiningControls({
  elements,
  selectedElement,
  onSelect,
  held,
  cycleSeconds,
  onAccelerate,
  onTakeOff,
  onLogVictory,
}: {
  elements: PeriodicElement[];
  selectedElement: PeriodicElement | null;
  onSelect: (symbol: string) => void;
  held: number;
  cycleSeconds: number;
  onAccelerate: (skip: number, tier: number) => void;
  onTakeOff: () => void;
  onLogVictory: () => void;
}) {
  const complete = cycleSeconds <= 0;
  return (
    <div className="w-full space-y-2 rounded-lg border border-border bg-card p-3">
      <p className="text-xs font-medium text-secondary-foreground">Select Element</p>
      <DropdownAndMenu
        value={selectedElement?.symbol ?? 'Iron'}
        onSelect={onSelect}
        placeholder="Select Element"
        options={elements.map((e) => ({
          value: e.symbol,
          label: `${e.symbol} — ${e.name} (${e.extractionDuration}s)`,
        }))}
      />
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>Quantity</span>
        <span className="font-mono font-bold">{held}</span>
      </div>
      <p className="text-xs font-medium text-secondary-foreground">Extraction Cycle</p>
      <ProgressMeter
        value={Math.max(0, Math.min(100, ((30 - cycleSeconds) / 30) * 100))}
        label="Cycle"
        showValue
        className="w-full"
      />
      {complete ? (
        <div className="flex gap-2">
          <ActionButton variant="destructive" className="flex-1" onClick={onLogVictory}>
            <AlertTriangle className="mr-2 h-4 w-4" /> Log 118th Element → Victory
          </ActionButton>
          <ActionButton variant="outline" className="flex-1" onClick={onTakeOff}>
            Take Off
          </ActionButton>
        </div>
      ) : (
        <CadenceClickerButton label="Accelerate Extraction" onTap={onAccelerate} />
      )}
    </div>
  );
}

/**
 * MiningScreen — surface continuous idle mining (LANDED_MINING).
 * 0 EN/min active solar regen badge, Select Element dropdown, continuous
 * cycle progress bar, Accelerate Extraction cadence clicker incrementing cargo,
 * Take Off / Leave Surface, log-118th-element victory button.
 */
export function MiningScreen({
  credits = 0,
  cargoHold = [],
  discoveredCount = 0,
  energy = 100,
  maxEnergy = 100,
  selectedElement = null,
  elements = ELEMENTS.slice(0, 10),
  onSelectElement,
  onAccelerateExtraction,
  onTakeOff,
  onLogVictory,
}: MiningScreenProps) {
  const [cycleSeconds, setCycleSeconds] = useState(30);
  const el = resolveElement(selectedElement, elements);
  const held = resolveHeld(cargoHold, el?.symbol ?? null);

  const handleAccelerate = (_skip: number, tier: number) => {
    const skip = resolveSkip(tier);
    setCycleSeconds((prev) => Math.max(0, prev - skip));
    onAccelerateExtraction?.(skip);
  };

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <MiningHeader name={resolveName(el)} credits={credits} held={held} energy={energy} />
      <MiningControls
        elements={elements}
        selectedElement={selectedElement}
        onSelect={(v) => onSelectElement?.(v)}
        held={held}
        cycleSeconds={cycleSeconds}
        onAccelerate={handleAccelerate}
        onTakeOff={() => onTakeOff?.()}
        onLogVictory={() => onLogVictory?.()}
      />
    </div>
  );
}
