import { useCallback, useEffect, useRef } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';

export interface MiningScreenProps {
  bodyName: string;
  /** The landed body's minable Periodic Table elements. */
  elements: PeriodicElement[];
  selectedElement: PeriodicElement | null;
  cargo: Readonly<Record<string, number>>;
  credits: number;
  onSelectElement: (symbol: string) => void;
  /** Fired whenever an extraction cycle completes: { elementSymbol, atomicNumber }. */
  onCycleComplete: (payload: { elementSymbol: string; atomicNumber: number }) => void;
  onTakeOff: () => void;
}

function MiningHead({
  bodyName,
  el,
  credits,
  cargo,
}: {
  bodyName: string;
  el: PeriodicElement | null;
  credits: number;
  cargo: Readonly<Record<string, number>>;
}) {
  const held = el ? (cargo[el.symbol] ?? 0) : 0;
  return (
    <MiningHeader name={bodyName ?? el?.name ?? 'Surface Mining'} credits={credits} held={held} />
  );
}

function MiningHeader({ name, credits, held }: { name: string; credits: number; held: number }) {
  return (
    <div className="flex w-full items-center justify-between">
      <h2 className="text-lg font-bold text-foreground">{name}</h2>
      <div className="flex items-center gap-2">
        <StatusBadge tone="default" compact>
          {credits.toLocaleString()} CR
        </StatusBadge>
        <StatusBadge tone="default" compact>
          {held} units held
        </StatusBadge>
        <StatusBadge tone="inactive" compact>
          0 EN/m (Mining)
        </StatusBadge>
      </div>
    </div>
  );
}

function rarityTone(rarity: PeriodicElement['rarity']) {
  switch (rarity) {
    case 'common':
    case 'uncommon':
      return 'secondary';
    case 'rare':
      return 'alert';
    case 'epic':
    case 'legendary':
      return 'destructive';
  }
}

function MiningElementRow({
  element,
  active,
  onSelect,
}: {
  element: PeriodicElement;
  active: boolean;
  onSelect: (symbol: string) => void;
}) {
  const cycleSeconds = cycleDurationForRarity(element.rarity);
  return (
    <ActionButton
      variant={active ? 'default' : 'outline'}
      onClick={() => onSelect(element.symbol)}
      className="flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors"
    >
      <div className="flex items-center gap-2">
        <StatusBadge tone="default" compact className="font-mono font-bold">
          {element.symbol}
        </StatusBadge>
        <span className="text-xs text-foreground">{element.name}</span>
      </div>
      <div className="flex items-center gap-1">
        <StatusBadge tone={rarityTone(element.rarity)} compact className="text-[10px]">
          {element.rarity}
        </StatusBadge>
        <StatusBadge tone="secondary" compact className="font-mono text-[10px]">
          {formatDuration(cycleSeconds)}
        </StatusBadge>
      </div>
    </ActionButton>
  );
}

function MiningElementList({
  elements,
  selectedSymbol,
  onSelect,
}: {
  elements: PeriodicElement[];
  selectedSymbol: string | null;
  onSelect: (symbol: string) => void;
}) {
  return (
    <div className="w-full space-y-1">
      <p className="text-xs font-medium text-secondary-foreground">Element to Mine</p>
      <div className="space-y-0.5">
        {elements.map((element) => (
          <MiningElementRow
            key={element.symbol}
            element={element}
            active={selectedSymbol === element.symbol}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}

function CyclePanel({
  cycle,
  cycleDuration,
  onAccelerate,
  disabled,
}: {
  cycle: ReturnType<typeof useCountdownTimer>;
  cycleDuration: number;
  onAccelerate: (skip: number) => void;
  disabled: boolean;
}) {
  const progress =
    cycleDuration > 0 ? ((cycleDuration - cycle.remainingSeconds) / cycleDuration) * 100 : 0;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-secondary-foreground">Extraction Cycle</p>
      <ProgressMeter label="Cycle" value={progress} showValue className="w-full" />
      <CadenceClickerButton
        label="Accelerate Extraction"
        onTap={onAccelerate}
        disabled={disabled}
      />
    </div>
  );
}

function MiningCycle({
  element,
  onCycleComplete,
}: {
  element: PeriodicElement | null;
  onCycleComplete: (payload: { elementSymbol: string; atomicNumber: number }) => void;
}) {
  const cycleDuration = element ? cycleDurationForRarity(element.rarity) : 0;
  const mountedRef = useRef(true);
  const cycleRef = useRef<ReturnType<typeof useCountdownTimer> | null>(null);

  const handleCycleComplete = useCallback(() => {
    if (!element || !mountedRef.current) return;
    onCycleComplete({ elementSymbol: element.symbol, atomicNumber: element.atomicNumber });
    cycleRef.current?.reset();
    cycleRef.current?.start();
  }, [element, onCycleComplete, mountedRef]);

  const cycle = useCountdownTimer({
    durationSeconds: cycleDuration,
    onComplete: handleCycleComplete,
  });

  useEffect(() => {
    cycleRef.current = cycle;
  }, [cycle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!element) {
      cycle.pause();
      return;
    }
    cycle.setDuration(cycleDuration);
    cycle.reset();
    cycle.start();
  }, [element, cycleDuration, cycle]);

  const handleAccelerate = useCallback(
    (skip: number) => {
      cycle.advance(skip);
    },
    [cycle]
  );

  return (
    <CyclePanel
      cycle={cycle}
      cycleDuration={cycleDuration}
      onAccelerate={handleAccelerate}
      disabled={!element}
    />
  );
}

/**
 * MiningScreen — surface continuous idle mining (LANDED_MINING).
 * Select an element from the landed body's minable list; the extraction cycle
 * runs continuously (requestAnimationFrame deltas) until the element changes or
 * the player takes off. Each completed cycle dispatches ADVANCE_MINING (1 unit,
 * atomic number logged to the codex). Accelerate Extraction applies the
 * exponential time-skip clicker to the active cycle.
 */
export function MiningScreen({
  bodyName = 'Surface',
  elements = [],
  selectedElement = null,
  cargo = {},
  credits = 0,
  onSelectElement,
  onCycleComplete,
  onTakeOff,
}: MiningScreenProps) {
  const el = selectedElement;

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <MiningHead bodyName={bodyName} el={el} credits={credits} cargo={cargo} />
      <div className="w-full space-y-2 rounded-lg border border-border bg-card p-3">
        <MiningElementList
          elements={elements}
          selectedSymbol={el?.symbol ?? null}
          onSelect={onSelectElement}
        />
        <MiningCycle element={el} onCycleComplete={onCycleComplete} />
      </div>
      <ActionButton variant="outline" className="w-full" onClick={onTakeOff}>
        Take Off / Leave Surface
      </ActionButton>
    </div>
  );
}
