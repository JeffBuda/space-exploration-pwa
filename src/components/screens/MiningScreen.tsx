import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';
import { MiningCycle } from './MiningCycle';

export interface MiningScreenProps {
  /** HUD bar: current credits */
  credits: number;
  bodyName: string;
  /** The landed body's minable Periodic Table elements. */
  elements: PeriodicElement[];
  selectedElement: PeriodicElement | null;
  cargo: Readonly<Record<string, number>>;
  onSelectElement: (symbol: string) => void;
  /** Engine-owned seconds accrued toward the current extraction cycle. */
  cycleProgressSeconds: number;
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

/**
 * MiningScreen — surface continuous idle mining (LANDED_MINING).
 * Select an element from the landed body's minable list; the extraction cycle
 * runs continuously (requestAnimationFrame deltas) until the element changes or
 * the player takes off. The cycle timer is engine-owned (TICK adds a unit and
 * logs the codex entry per completed cycle); Accelerate Extraction applies the
 * exponential time-skip clicker to the active cycle. Landing auto-selects the first
 * minable element so the cycle starts immediately.
 * CTA buttons (Accelerate Extraction, Take Off) are rendered via the Screen's actionDock prop.
 * Element to Mine section is stacked towards the bottom of the content area.
 */
export function MiningScreen({
  credits,
  bodyName = 'Surface',
  elements = [],
  selectedElement = null,
  cargo = {},
  onSelectElement,
  cycleProgressSeconds,
}: MiningScreenProps) {
  const el = selectedElement;

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <MiningHead bodyName={bodyName} el={el} credits={credits} cargo={cargo} />
      <div className="w-full space-y-2 rounded-lg border border-border bg-card p-3">
        <MiningCycle element={el} progressSeconds={cycleProgressSeconds} />
        <MiningElementList
          elements={elements}
          selectedSymbol={el?.symbol ?? null}
          onSelect={onSelectElement}
        />
      </div>
    </div>
  );
}

export interface MiningActionDockProps {
  /** True once an element is being extracted (Accelerate Extraction is live). */
  canAccelerate: boolean;
  /** Cadence-clicker tap on Accelerate Extraction (shell dispatches TIME_SKIP_CLICK). */
  onAccelerate: (comboTier: number) => void;
  /** Fired when the player taps Take Off / Leave Surface. */
  onTakeOff: () => void;
}

/**
 * MiningActionDock — state-change action bar for landed mining.
 * Primary: Accelerate Extraction (cadence clicker). Secondary: Take Off / Leave Surface.
 */
export function MiningActionDock({
  canAccelerate,
  onAccelerate,
  onTakeOff,
}: MiningActionDockProps) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton
          variant="secondary"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onTakeOff}
        >
          Take Off / Leave Surface
        </ActionButton>
      </DockBack>
      <CadenceClickerButton
        label="Accelerate Extraction"
        onTap={(_skip, tier) => onAccelerate(tier)}
        disabled={!canAccelerate}
        className="w-full items-stretch"
      />
    </ActionDockGrid>
  );
}
