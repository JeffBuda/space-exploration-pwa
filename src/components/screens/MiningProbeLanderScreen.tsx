import { Dices, Shield, ShieldAlert } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { LanderBriefing } from '@/components/lander/LanderBriefing';
import { LanderCanvas } from '@/components/lander/LanderCanvas';
import type { LanderStepSubscribe } from '@/hooks/useLanderPainter';
import { LanderOutcome } from '@/components/lander/LanderOutcome';
import { LanderTelemetry } from '@/components/lander/LanderTelemetry';
import { LanderThrusters, type ThrusterName } from '@/components/lander/LanderThrusters';
import { LANDER } from '@/minigames/mining-probe-lander/constants';
import type {
  LanderConfig,
  LanderSimState,
  LanderThrust,
} from '@/minigames/mining-probe-lander/types';
import type { LanderTelemetry as Telemetry } from '@/lib/landerView';

export type LanderStage = 'ready' | 'flying' | 'ended';

export interface MiningProbeLanderScreenProps {
  bodyName: string;
  safety: 'Safe' | 'Unsafe';
  config: LanderConfig;
  stage: LanderStage;
  /** The sim as of the last HUD update (about 10 Hz); the canvas paints every step itself. */
  state: LanderSimState;
  telemetry: Telemetry;
  thrust: LanderThrust;
  onStep: LanderStepSubscribe;
  onLaunch: () => void;
  onHold: (thruster: ThrusterName, held: boolean) => void;
  /** Hands the finished flight to the reducer, which replays it and decides. */
  onContinue: () => void;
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
 * d100 from the action dock. It renders the run the container plays; the reducer judges it.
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
        {stage === 'ended' ? <LanderOutcome state={state} onContinue={props.onContinue} /> : null}
      </div>
      <LanderThrusters thrust={thrust} disabled={stage !== 'flying'} onHold={props.onHold} />
    </div>
  );
}

export interface MiningProbeLanderActionDockProps {
  onAcceptRoll: () => void;
  onAbort: () => void;
}

/** Dock for the lander: call it off (the probe is lost), or take the d100 and skip the flight. */
export function MiningProbeLanderActionDock({
  onAcceptRoll,
  onAbort,
}: MiningProbeLanderActionDockProps) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="outline" className="w-full" onClick={onAbort}>
          Abort Landing
        </ActionButton>
      </DockBack>
      <ActionButton variant="secondary" onClick={onAcceptRoll}>
        <Dices className="mr-2 h-4 w-4 shrink-0" />
        Roll d100 instead ({LANDER.D100_SUCCESS_THRESHOLD}+ lands)
      </ActionButton>
    </ActionDockGrid>
  );
}
