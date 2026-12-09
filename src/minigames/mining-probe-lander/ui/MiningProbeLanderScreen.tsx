import { Shield, ShieldAlert } from 'lucide-react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { LanderBriefing } from './LanderBriefing';
import { LanderCanvas } from './LanderCanvas';
import type { LanderStepSubscribe } from './useLanderPainter';
import { LanderTelemetry } from './LanderTelemetry';
import { LanderThrusters, type ThrusterName } from './LanderThrusters';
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
 */
export function MiningProbeLanderScreen(props: MiningProbeLanderScreenProps) {
  const { config, stage, state, telemetry, thrust } = props;
  return (
    <div className="flex flex-col gap-3 p-3">
      <LanderHeader bodyName={props.bodyName} safety={props.safety} />
      <LanderTelemetry telemetry={telemetry} config={config} />
      <div className="relative mx-auto aspect-[4/5] max-h-[44dvh] w-full overflow-hidden rounded-lg border border-border">
        <LanderCanvas
          config={config}
          initial={state}
          onStep={props.onStep}
          label={canvasLabel(telemetry)}
        />
        {stage === 'ready' ? <LanderBriefing config={config} onLaunch={props.onLaunch} /> : null}
      </div>
      <LanderThrusters thrust={thrust} disabled={stage !== 'playing'} onHold={props.onHold} />
    </div>
  );
}
