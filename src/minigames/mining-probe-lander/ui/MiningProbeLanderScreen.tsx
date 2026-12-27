import { LanderCanvas } from './LanderCanvas';
import type { LanderStepSubscribe } from './useLanderPainter';
import { LanderTelemetry } from './LanderTelemetry';
import { LanderThrusters, type ThrusterName } from './LanderThrusters';
import type { BodyVisualSpec } from '@/engine/celestialAppearance';
import type { LanderConfig, LanderSimState, LanderThrust } from '../types';
import type { LanderTelemetry as Telemetry } from './landerView';

import type { MinigameStage } from '@/minigames/host/hostTypes';

export interface MiningProbeLanderScreenProps {
  bodyName: string;
  config: LanderConfig;
  stage: MinigameStage;
  /** The sim as of the last HUD update (about 10 Hz); the canvas paints every step itself. */
  state: LanderSimState;
  /** The landed body's canonical appearance; tints the canvas sky/terrain when present. */
  visualSpec?: BodyVisualSpec;
  telemetry: Telemetry;
  thrust: LanderThrust;
  onStep: LanderStepSubscribe;
  onHold: (thruster: ThrusterName, held: boolean) => void;
}

function canvasLabel({ altitude, vy, fuel }: Telemetry): string {
  return `Probe lander view. Altitude ${String(altitude)} metres, descending ${vy.toFixed(1)} metres per second, fuel ${String(Math.round(fuel))} percent.`;
}

/**
 * MiningProbeLanderScreen (MINING_PROBE_LANDER): fly the probe onto a flat pad. It renders the
 * run the host plays, chromeless; the reducer judges it. The body header stays: which body it is
 * is a gameplay fact, not shell chrome (the telemetry readouts are gameplay too).
 *
 * The thruster pad is what you fly with, so the whole screen must fit the viewport: the header,
 * readouts and pad keep their size, and the canvas takes 40% of the viewport height (11 to 26rem).
 * The fullscreen stage centers the column.
 */
export function MiningProbeLanderScreen(props: MiningProbeLanderScreenProps) {
  const { config, stage, state, telemetry, thrust } = props;
  return (
    <div className="flex flex-col gap-3 p-3">
      <h2 className="text-lg font-bold text-foreground">{props.bodyName}</h2>
      <LanderTelemetry telemetry={telemetry} config={config} />
      <div
        data-testid="lander-stage"
        className="relative h-[clamp(11rem,40dvh,26rem)] w-full overflow-hidden rounded-lg border border-border"
      >
        <LanderCanvas
          config={config}
          initial={state}
          onStep={props.onStep}
          visualSpec={props.visualSpec}
          label={canvasLabel(telemetry)}
        />
      </div>
      <LanderThrusters thrust={thrust} disabled={stage !== 'playing'} onHold={props.onHold} />
    </div>
  );
}
