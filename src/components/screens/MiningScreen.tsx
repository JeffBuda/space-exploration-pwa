import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { SpeedUpButton } from '@/components/elements/SpeedUpButton';
import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from '@/lib/formatNumber';
import { lookup } from '@/lib/records';
import { type PeriodicElement } from '@/lib/elements';
import { lazy, Suspense } from 'react';
import { cn } from '@/lib/utils';
import type { BodyVisualSpec } from '@/engine/celestialAppearance';

/** Lazy so the planet painter stays out of the main bundle until a body is landed on. */
const CelestialBodyArt = lazy(async () => ({
  default: (await import('@/components/celestial/CelestialBodyArt')).CelestialBodyArt,
}));
import { MiningCycle } from './MiningCycle';

export interface MiningScreenProps {
  /** HUD bar: current credits */
  credits: number;
  bodyName: string;
  /** The landed body's minable Periodic Table elements. */
  elements: PeriodicElement[];
  selectedElement: PeriodicElement | null;
  cargo: Readonly<Record<string, number>>;
  /** Atomic numbers already in the Codex; the rest are badged New. */
  discoveredElementIds: readonly number[];
  onSelectElement: (symbol: string) => void;
  /** Engine-owned seconds accrued toward the current extraction cycle. */
  cycleProgressSeconds: number;
  /** Canonical appearance of the landed body; rendered as a decorative background layer. */
  visualSpec?: BodyVisualSpec;
}

function MiningHead({
  bodyName,
  el,
  credits,
  cargo,
}: {
  bodyName?: string;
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
        <StatusBadge tone="neutral" compact>
          {formatCredits(credits)} CR
        </StatusBadge>
        <StatusBadge tone="neutral" compact>
          {formatWholeNumber(held)} in cargo
        </StatusBadge>
        <StatusBadge tone="neutral" compact>
          0 Energy/min while mining
        </StatusBadge>
      </div>
    </div>
  );
}

/**
 * One minable element, left to right: abbreviation, full name, rarity, then
 * the count held right-justified. `New` stays beside the name for Codex finds.
 */
function MiningElementRow({
  element,
  active,
  isNew,
  heldCount,
  onSelect,
}: {
  element: PeriodicElement;
  active: boolean;
  isNew: boolean;
  heldCount: number;
  onSelect: (symbol: string) => void;
}) {
  return (
    <ActionButton
      variant={active ? 'secondary' : 'outline'}
      aria-pressed={active}
      onClick={() => onSelect(element.symbol)}
      className={cn(
        'flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors',
        active && 'ring-1 ring-primary/70'
      )}
    >
      <StatusBadge tone="neutral" compact className="font-mono font-bold">
        {element.symbol}
      </StatusBadge>
      <span className="text-label">{element.name}</span>
      {isNew ? (
        <StatusBadge tone={active ? 'neutral' : 'success'} compact>
          New
        </StatusBadge>
      ) : null}
      <span className="ml-auto flex items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {element.rarity}
        </StatusBadge>
        <span className="min-w-8 text-right font-mono text-label font-bold tabular-nums">
          {formatWholeNumber(heldCount)}
        </span>
      </span>
    </ActionButton>
  );
}

function MiningElementList({
  elements,
  selectedSymbol,
  discoveredElementIds,
  cargo,
  onSelect,
}: {
  elements: PeriodicElement[];
  selectedSymbol: string | null;
  discoveredElementIds: readonly number[];
  cargo: Readonly<Record<string, number>>;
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
            isNew={!discoveredElementIds.includes(element.atomicNumber)}
            heldCount={lookup(cargo, element.symbol) ?? 0}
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
 * logs the codex entry per completed cycle); Tap to accelerate applies the
 * exponential time-skip clicker to the active cycle. Landing auto-selects the first
 * minable element so the cycle starts immediately.
 * When the landed body has no minable elements, the cycle timer and element list
 * are replaced by an explanatory message; there is nothing to mine.
 * CTA buttons (Tap to accelerate, Take Off) are rendered via the Screen's actionDock prop.
 */
/**
 * The landed body as an in-flow figure above the countdown: sized so the
 * whole planet disc sits inside the frame (never cropped by the card or
 * the screen edge), decorative and tap-transparent.
 */
function MiningPlanetFigure({ spec }: { spec: BodyVisualSpec }) {
  return (
    <div
      data-testid="mining-planet"
      aria-hidden="true"
      className="pointer-events-none mx-auto aspect-square w-[min(58vw,220px)] shrink-0"
    >
      <Suspense fallback={null}>
        <CelestialBodyArt spec={spec} decorative />
      </Suspense>
    </div>
  );
}

export function MiningScreen({
  credits,
  bodyName,
  elements,
  selectedElement,
  cargo,
  discoveredElementIds,
  onSelectElement,
  cycleProgressSeconds,
  visualSpec,
}: MiningScreenProps) {
  const el = selectedElement;

  return (
    <div className="flex min-h-full flex-col items-center gap-4 p-4">
      <MiningHead bodyName={bodyName} el={el} credits={credits} cargo={cargo} />
      {visualSpec ? <MiningPlanetFigure spec={visualSpec} /> : null}
      {elements.length === 0 ? (
        <p className="text-body text-muted-foreground">There is nothing to mine on {bodyName}.</p>
      ) : (
        // Countdown card pinned low in the main content, below the planet.
        <div className="mt-auto w-full space-y-2 rounded-lg border border-border bg-card p-3">
          <MiningCycle element={el} progressSeconds={cycleProgressSeconds} />
          <MiningElementList
            elements={elements}
            selectedSymbol={el?.symbol ?? null}
            discoveredElementIds={discoveredElementIds}
            cargo={cargo}
            onSelect={onSelectElement}
          />
        </div>
      )}
    </div>
  );
}

export interface MiningActionDockProps {
  /** True once an element is being extracted (Tap to accelerate is live). */
  canAccelerate: boolean;
  /** Cadence-clicker tap on Tap to accelerate (shell dispatches TIME_SKIP_CLICK). */
  onAccelerate: (comboTier: number) => void;
  /** Fired when the player taps Take Off / Leave Surface. */
  onTakeOff: () => void;
}

/**
 * MiningActionDock — state-change action bar for landed mining.
 * Primary: Tap to accelerate (cadence clicker). Secondary: Take Off / Leave Surface.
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
      <SpeedUpButton
        label="Tap to accelerate"
        onTap={(_skip, tier) => onAccelerate(tier)}
        disabled={!canAccelerate}
      />
    </ActionDockGrid>
  );
}
