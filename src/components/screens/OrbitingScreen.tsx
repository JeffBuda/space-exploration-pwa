import { StatusBadge } from '@/components/elements/StatusBadge';
import { lazy, Suspense } from 'react';
import { describeBodyVisual, type BodyVisualSpec } from '@/engine/celestialAppearance';
import type { MiningColony } from '@/engine/colony.types';
import { cycleDurationForRarity, formatDuration } from '@/lib/game';
import { type PeriodicElement } from '@/lib/elements';
import { noop } from '@/lib/noop';
import { ColonyEstablishPanel } from './ColonyEstablishPanel';

/** Lazy so the planet painter stays out of the main bundle until a body is orbited. */
const CelestialBodyArt = lazy(async () => ({
  default: (await import('@/components/celestial/CelestialBodyArt')).CelestialBodyArt,
}));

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
  /** Canonical appearance of this body; rendered full-width above the elements/hints. */
  visualSpec?: BodyVisualSpec;
  /** Current earned profit-share tier of the establishment (0..25). */
  establishmentTier: number;
  /** Progress toward the next tier, 0..100. */
  establishmentProgressPct: number;
  /** Seconds until the establishment reaches the next tier. */
  establishmentSecondsToNext: number;
  /** Whether a colony is being established on this body right now. */
  establishing: boolean;
  /** Active colony on this body, if any (one per body at most). */
  colony: MiningColony | null;
  /** Fired per tap to accelerate the in-progress establishment. */
  onAccelerateColonyBuild?: (comboTier: number) => void;
  /** Fired to lock in the earned profit-share tier and activate the colony. */
  onFinishColony?: () => void;
}

function MoonCountBadge({ moonCount }: { moonCount: number }) {
  if (moonCount === 0) return null;
  return (
    <StatusBadge tone="neutral" compact>
      {moonCount} {moonCount === 1 ? 'moon' : 'moons'}
    </StatusBadge>
  );
}

function LanderNotice({ text }: { text: string }) {
  return (
    <div role="status" className="w-full rounded-lg border border-danger bg-danger-bg p-3">
      <p className="text-xs font-medium text-danger">{text}</p>
    </div>
  );
}

function ScanNotice({ text }: { text: string }) {
  return (
    <div role="status" className="w-full rounded-lg border border-danger bg-danger-bg p-3">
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
    <div className="flex w-full flex-col items-center gap-2 rounded-lg border border-border/50 bg-background/20 p-3">
      <StatusBadge tone="caution" compact>
        Unscanned
      </StatusBadge>
      <p className="text-center text-xs text-muted-foreground">
        Run the orbital scan of {bodyName} to reveal its minable elements.
      </p>
    </div>
  );
}

/**
 * OrbitingScreen — focused orbital view around a celestial body: its name, moon count and,
 * until it is scanned, the offer to run the orbital scan. Winning that scan marks the body
 * scanned in the engine and reveals its minable elements here.
 * CTA buttons are rendered via the Screen's actionDock prop.
 */
export function OrbitingScreen({
  bodyName,
  moonCount,
  isScanned,
  minableElements,
  landerNotice,
  scanNotice,
  visualSpec,
  establishmentTier,
  establishmentProgressPct,
  establishmentSecondsToNext,
  establishing,
  colony,
  onAccelerateColonyBuild,
  onFinishColony,
}: OrbitingScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex flex-wrap items-center justify-center gap-2 text-center">
        <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
        <MoonCountBadge moonCount={moonCount} />
        {colony ? (
          <StatusBadge tone="success" compact>
            Colony active · {colony.profitSharePct}% profit share
          </StatusBadge>
        ) : null}
      </div>

      {landerNotice ? <LanderNotice text={landerNotice} /> : null}
      {scanNotice ? <ScanNotice text={scanNotice} /> : null}

      {visualSpec ? (
        <div
          data-testid="orbiting-body-art"
          className="mx-auto aspect-square w-full max-w-[min(100%,50dvh)] overflow-hidden rounded-lg border border-border bg-card"
        >
          <Suspense fallback={null}>
            <CelestialBodyArt
              spec={visualSpec}
              muted={!isScanned}
              label={`${bodyName}: ${describeBodyVisual(visualSpec)}${isScanned ? '' : ', unscanned'}`}
            />
          </Suspense>
        </div>
      ) : null}

      {!isScanned ? (
        <PreScanPanel bodyName={bodyName} />
      ) : establishing ? (
        <ColonyEstablishPanel
          tier={establishmentTier}
          progressPct={establishmentProgressPct}
          secondsToNext={establishmentSecondsToNext}
          onAccelerate={onAccelerateColonyBuild ?? noop}
          onFinish={onFinishColony ?? noop}
        />
      ) : (
        <ScannedElementsPanel elements={minableElements} />
      )}
    </div>
  );
}

export { OrbitingActionDock, type OrbitingActionDockProps } from './OrbitingActionDock';
