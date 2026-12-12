import { Shield, ShieldAlert } from 'lucide-react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { LanderBriefing } from './LanderBriefing';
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
  safety: 'Safe' | 'Unsafe';
  config: LanderConfig;
  stage: MinigameStage;
  /** The sim as of the last HUD update (about 10 Hz); the canvas paints every step itself. */
  state: LanderSimState;
  /** The landed body's canonical appearance; tints the canvas sky/terrain when present. */
  visualSpec?: BodyVisualSpec;
  telemetry: Telemetry;
  thrust: LanderThrust;
  onStep: LanderStepSubscribe;
  onLaunch: () => void;
  onHold: (thruster: ThrusterName, held: boolean) => void;
}

function canvasLabel({ altitude, vy, fuel }: Telemetry): string {
  return `Probe lander view. Altitude ${String(altitude)} metres, descending ${vy.toFixed(1)} metres per second, fuel ${String(Math.round(fuel))} percent.`;
}

function LanderHeader({
  bodyName,
  safety,
}: Pick<MiningProbeLanderScreenProps, 'bodyName' | 'safety'>) {
  const unsafe = safety === 'Unsafe';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
      <StatusBadge
        tone={unsafe ? 'danger' : 'success'}
        compact
        icon={unsafe ? <ShieldAlert /> : <Shield />}
      >
        {safety}
      </StatusBadge>
    </div>
  );
}

/**
 * MiningProbeLanderScreen (MINING_PROBE_LANDER): fly the probe onto a flat pad, or take the
 * d100 from the action dock. It renders the run the host plays; the reducer judges it.
 *
 * The thruster pad is what you fly with, so it must never scroll out of reach. The header,
 * readouts and pad keep their size; the canvas starts at 44dvh and shrinks, down to a floor
 * that still holds the briefing, when the shell is shorter. A shell too short even for that
 * scrolls, with the pad pinned to its bottom edge.
 */
export function MiningProbeLanderScreen(props: MiningProbeLanderScreenProps) {
  const { config, stage, state, telemetry, thrust } = props;
  return (
    <div className="flex h-full flex-col gap-3 px-3 pt-3">
      <LanderHeader bodyName={props.bodyName} safety={props.safety} />
      <LanderTelemetry telemetry={telemetry} config={config} />
      <div
        data-testid="lander-stage"
        className="relative min-h-[12rem] w-full flex-[0_1_44dvh] overflow-hidden rounded-lg border border-border"
      >
        <LanderCanvas
          config={config}
          initial={state}
          onStep={props.onStep}
          visualSpec={props.visualSpec}
          label={canvasLabel(telemetry)}
        />
        {stage === 'ready' ? <LanderBriefing config={config} onLaunch={props.onLaunch} /> : null}
      </div>
      <div className="sticky bottom-0 z-10 -mx-3 shrink-0 bg-background px-3 pt-1 pb-3">
        <LanderThrusters thrust={thrust} disabled={stage !== 'playing'} onHold={props.onHold} />
      </div>
    </div>
  );
}
