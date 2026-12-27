import { StatusBadge } from '@/components/elements/StatusBadge';
import type { BodyVisualSpec } from '@/engine/celestialAppearance';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';
import { OrbitingColony, type OrbitingColonyControls } from './OrbitingColony';
import { OrbitingHero } from './OrbitingHero';

export interface OrbitingScreenProps {
  bodyName: string;
  /** Moons orbiting this body; the count is shown beside the name when non-zero. */
  moonCount: number;
  /** Whether the body has been scanned (minables revealed). */
  isScanned: boolean;
  /** Exact minable Periodic Table elements — only populated when isScanned. */
  minableElements: PeriodicElement[];
  /** Why the last landing attempt on this body was lost, shown until the next descent. */
  landerNotice?: string;
  /** Why the last scan of this body did not take, shown while it is still unscanned. */
  scanNotice?: string;
  /** Canonical appearance of this body, painted in the hero banner above the colony card. */
  visualSpec?: BodyVisualSpec;
  /** The colony card's data and actions: the offer, the build under way or the running colony. */
  colony: OrbitingColonyControls;
}

function OrbitNotice({ text }: { text: string }) {
  return (
    <div role="status" className="w-full rounded-lg border border-danger bg-danger-bg px-3 py-2">
      <p className="text-xs font-medium text-danger">{text}</p>
    </div>
  );
}

function MinableElementRow({
  element,
  cycleSeconds,
}: {
  element: PeriodicElement;
  cycleSeconds: number;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-background/20 px-2 py-1.5">
      <div className="flex items-center gap-2">
        <StatusBadge tone="neutral" compact className="font-mono font-bold">
          {element.symbol}
        </StatusBadge>
        <span className="text-xs">{element.name}</span>
      </div>
      <div className="flex items-center gap-1">
        <StatusBadge tone="neutral" compact>
          {element.rarity}
        </StatusBadge>
        <StatusBadge tone="neutral" compact className="font-mono text-label">
          {formatDuration(cycleSeconds)}
        </StatusBadge>
      </div>
    </div>
  );
}

function ScannedElementsPanel({ elements }: { elements: PeriodicElement[] }) {
  return (
    <div className="w-full space-y-1">
      <p className="text-xs font-medium text-secondary-foreground">Minable Elements</p>
      <div className="space-y-0.5">
        {elements.map((element) => (
          <MinableElementRow
            key={element.symbol}
            element={element}
            cycleSeconds={cycleDurationForRarity(element.rarity)}
          />
        ))}
      </div>
    </div>
  );
}

function PreScanPanel({ bodyName }: { bodyName: string }) {
  return (
    <div className="flex w-full items-center gap-2 rounded-lg border border-border/50 bg-background/20 px-3 py-2">
      <StatusBadge tone="caution" compact>
        Unscanned
      </StatusBadge>
      <p className="text-xs text-muted-foreground">
        Run the orbital scan of {bodyName} to reveal its minable elements.
      </p>
    </div>
  );
}

function BodyPanel({
  bodyName,
  isScanned,
  elements,
}: {
  bodyName: string;
  isScanned: boolean;
  elements: PeriodicElement[];
}) {
  if (!isScanned) return <PreScanPanel bodyName={bodyName} />;
  return <ScannedElementsPanel elements={elements} />;
}

/**
 * OrbitingScreen — the orbit sheet's body: the hero banner of the body, the colony card (offer,
 * build under way or running colony) and, until a build takes its room, what is known of the body:
 * the offer of the orbital scan or the minable elements it revealed. Every call to action is in
 * the dock (OrbitingActionDock); the colony card's own buttons are secondary.
 */
export function OrbitingScreen({
  bodyName,
  moonCount,
  isScanned,
  minableElements,
  landerNotice,
  scanNotice,
  visualSpec,
  colony,
}: OrbitingScreenProps) {
  const { status } = colony;
  return (
    <div className="flex flex-col gap-2.5 p-3">
      <OrbitingHero
        bodyName={bodyName}
        moonCount={moonCount}
        isScanned={isScanned}
        colonySharePct={status.kind === 'active' ? status.profitSharePct : null}
        visualSpec={visualSpec}
      />
      {landerNotice ? <OrbitNotice text={landerNotice} /> : null}
      {scanNotice ? <OrbitNotice text={scanNotice} /> : null}
      <OrbitingColony bodyName={bodyName} controls={colony} />
      {status.kind === 'establishing' ? null : (
        <BodyPanel bodyName={bodyName} isScanned={isScanned} elements={minableElements} />
      )}
    </div>
  );
}

export { OrbitingActionDock, type OrbitingActionDockProps } from './OrbitingActionDock';
