import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { MINIGAME } from '@/engine/constants';
import type { MinigameStage } from '@/minigames/host/hostTypes';
import type { OrbitalPlanetScanrViewConfig, OrbitalPlanetScanrSimState } from '../types';
import { describeBodyVisual } from '@/engine/celestialAppearance';
import { clarityPercent } from '@/components/celestial/planetField';
import { PlanetPixelCanvas } from './PlanetPixelCanvas';
import type { ScanStepSubscribe } from './usePlanetPainter';
import type { OrbitalPlanetScanrControls } from './useOrbitalPlanetScanrControls';

export interface OrbitalPlanetScanrScreenProps {
  readonly config: OrbitalPlanetScanrViewConfig;
  readonly stage: MinigameStage;
  readonly state: OrbitalPlanetScanrSimState;
  readonly controls: OrbitalPlanetScanrControls;
  readonly onStep: ScanStepSubscribe;
}

const QUARTER = 25;

const remainingSteps = (state: OrbitalPlanetScanrSimState, windowSteps: number): number =>
  Math.max(0, windowSteps - state.step);

function secondsLeft(state: OrbitalPlanetScanrSimState, windowSteps: number): string {
  const tenths = Math.floor((remainingSteps(state, windowSteps) * 10) / MINIGAME.STEPS_PER_SECOND);
  return `${String(Math.floor(tenths / 10))}.${String(tenths % 10)}`;
}

function timeTone(percentLeft: number) {
  if (percentLeft < 30) return 'danger';
  return percentLeft < 60 ? 'caution' : 'action';
}

/** One announcement per quarter of clarity, so a screen reader hears a few lines, not every scan. */
function announcement(clarity: number): string {
  return `Scan ${String(Math.floor(clarity / QUARTER) * QUARTER)} percent clear`;
}

function ScanTimer({
  state,
  windowSteps,
}: {
  readonly state: OrbitalPlanetScanrSimState;
  readonly windowSteps: number;
}) {
  const percentLeft = (remainingSteps(state, windowSteps) * 100) / windowSteps;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-label text-muted-foreground tabular-nums">{`${secondsLeft(state, windowSteps)} s left`}</p>
      <ProgressMeter
        value={percentLeft}
        tone={timeTone(percentLeft)}
        ariaLabel="Time left to finish the scan"
      />
    </div>
  );
}

/**
 * OrbitalPlanetScanrScreen: the planet (whole disc in frame) in the upper part, a mosaic that
 * sharpens with each scan, then the scan count and countdown timer low in the content, and
 * the Scan CTA pinned to the bottom.
 */
export function OrbitalPlanetScanrScreen({
  config,
  stage,
  state,
  controls,
  onStep,
}: OrbitalPlanetScanrScreenProps) {
  const target = config.targetResolutionSteps;
  const clarity = clarityPercent(state.scanProgress, target);
  return (
    <div className="flex h-full flex-col gap-3 p-3 pt-[max(0.75rem,var(--sat))] pb-[max(0.75rem,var(--sab))]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-foreground">Orbital Planet Scanr</h2>
        <StatusBadge tone={clarity === 100 ? 'success' : 'action'} compact>
          <span className="tabular-nums">{`${String(clarity)}% clear`}</span>
        </StatusBadge>
      </div>
      {/* Width is capped by viewport height too, so the square frame (and the
          whole planet disc inside it) always fits above the countdown. The
          frame never stretches: the spacer below absorbs spare height. */}
      <div
        data-testid="scan-planet-frame"
        className="mx-auto aspect-square w-full max-w-[min(100%,50dvh)] shrink-0 overflow-hidden rounded-lg border border-border bg-card"
      >
        <PlanetPixelCanvas
          spec={config.visualSpec}
          targetResolutionSteps={target}
          onStep={onStep}
          label={`${describeBodyVisual(config.visualSpec)}, ${String(clarity)} percent clear`}
        />
      </div>
      <p role="status" className="sr-only">
        {announcement(clarity)}
      </p>
      <div className="mt-auto flex flex-col gap-2">
        <p className="text-sm font-bold tabular-nums">
          {`Scans ${String(state.scanProgress)} of ${String(target)}`}
        </p>
        <ScanTimer state={state} windowSteps={config.windowSteps} />
      </div>
      <ActionButton
        variant="default"
        className="w-full"
        disabled={stage !== 'playing'}
        onClick={controls.onScan}
        aria-keyshortcuts="Space Enter"
      >
        Scan
      </ActionButton>
    </div>
  );
}
