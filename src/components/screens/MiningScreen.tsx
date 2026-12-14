import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { SpeedUpButton } from '@/components/elements/SpeedUpButton';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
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
          {credits.toLocaleString()} CR
        </StatusBadge>
        <StatusBadge tone="neutral" compact>
          {held} units held
        </StatusBadge>
        <StatusBadge tone="neutral" compact>
          0 EN/m (Mining)
        </StatusBadge>
      </div>
    </div>
  );
}

function MiningElementRow({
  element,
  active,
  isNew,
  onSelect,
}: {
  element: PeriodicElement;
  active: boolean;
  isNew: boolean;
  onSelect: (symbol: string) => void;
}) {
  const cycleSeconds = cycleDurationForRarity(element.rarity);
  return (
    <ActionButton
      variant={active ? 'secondary' : 'outline'}
      aria-pressed={active}
      onClick={() => onSelect(element.symbol)}
      className={cn(
        'flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-xs transition-colors',
        active && 'ring-1 ring-primary/70'
      )}
    >
      <div className="flex items-center gap-2">
        <StatusBadge tone="neutral" compact className="font-mono font-bold">
          {element.symbol}
        </StatusBadge>
        <span className="text-label">{element.name}</span>
      </div>
      <div className="flex items-center gap-1">
        {isNew ? (
          <StatusBadge tone={active ? 'neutral' : 'success'} compact>
            New
          </StatusBadge>
        ) : null}
        <StatusBadge tone="neutral" compact>
          {element.rarity}
        </StatusBadge>
        <StatusBadge tone="neutral" compact className="font-mono text-label">
          {formatDuration(cycleSeconds)}
        </StatusBadge>
      </div>
    </ActionButton>
  );
}

function MiningElementList({
  elements,
  selectedSymbol,
  discoveredElementIds,
  onSelect,
}: {
  elements: PeriodicElement[];
  selectedSymbol: string | null;
  discoveredElementIds: readonly number[];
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
 * CTA buttons (Tap to accelerate, Take Off) are rendered via the Screen's actionDock prop.
 * Element to Mine section is stacked towards the bottom of the content area.
 */
/** The landed body's picture behind the mining content: centred, cropped, under a scrim. */
function MiningBodyBackground({ spec }: { spec: BodyVisualSpec }) {
  return (
    <div
      data-testid="mining-body-background"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute top-1/2 left-1/2 aspect-square w-[150%] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-60">
        <Suspense fallback={null}>
          <CelestialBodyArt spec={spec} decorative />
        </Suspense>
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-background/55 via-background/35 to-background/65" />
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
    <div className="relative flex flex-col items-center justify-start gap-4 overflow-hidden p-4">
      {visualSpec ? <MiningBodyBackground spec={visualSpec} /> : null}
      <div className="relative flex w-full flex-col items-center gap-4">
        <MiningHead bodyName={bodyName} el={el} credits={credits} cargo={cargo} />
        <div className="w-full space-y-2 rounded-lg border border-border bg-card p-3">
          <MiningCycle element={el} progressSeconds={cycleProgressSeconds} />
          <MiningElementList
            elements={elements}
            selectedSymbol={el?.symbol ?? null}
            discoveredElementIds={discoveredElementIds}
            onSelect={onSelectElement}
          />
        </div>
      </div>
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
