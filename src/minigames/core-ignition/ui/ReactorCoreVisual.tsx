import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { REACTOR } from '../constants';
import { qFactorHundredths } from '../sim';
import type { CoreIgnitionConfig, CoreIgnitionSimState } from '../types';
import { formatQ, formatSeconds } from './reactorView';
import { reactorStatus, torusPalette, type ReactorStatus } from './reactorTone';
import { ReactorTorus } from './ReactorTorus';

interface YieldReadoutProps {
  readonly qHundredths: number;
  readonly status: ReactorStatus;
}

function YieldReadout({ qHundredths, status }: YieldReadoutProps) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div>
        <p className="text-label font-semibold tracking-wider text-muted-foreground uppercase">
          Net yield (Q-factor)
        </p>
        <p className="font-mono text-2xl font-bold text-foreground tabular-nums">
          {formatQ(qHundredths)}
        </p>
      </div>
      <StatusBadge tone={status.tone} compact>
        {status.label}
      </StatusBadge>
    </div>
  );
}

interface SustainLockProps {
  readonly config: CoreIgnitionConfig;
  readonly burnSteps: number;
}

function SustainLock({ config, burnSteps }: SustainLockProps) {
  const percent =
    config.targetBurnSteps > 0
      ? Math.min(100, Math.round((burnSteps * 100) / config.targetBurnSteps))
      : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold tracking-wide text-muted-foreground uppercase">
          Sustain lock (Q ≥ 1.0)
        </span>
        <span className="font-mono font-bold text-success tabular-nums">
          {formatSeconds(burnSteps)} / {formatSeconds(config.targetBurnSteps)}
        </span>
      </div>
      <ProgressMeter value={percent} ariaLabel="Ignition sustain lock" />
    </div>
  );
}

export interface ReactorCoreVisualProps {
  readonly config: CoreIgnitionConfig;
  readonly state: CoreIgnitionSimState;
}

/** The Q yield, the animated reactor core and the sustain lock that banks the burn. */
export function ReactorCoreVisual({ config, state }: ReactorCoreVisualProps) {
  const qHundredths = qFactorHundredths(state.gauges, config);
  const status = reactorStatus(state.mode, state.gauges, config);
  const ignited = qHundredths >= REACTOR.IGNITION_Q;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-2.5">
      <div className="shrink-0">
        <ReactorTorus
          gauges={state.gauges}
          step={state.step}
          palette={torusPalette(status.tone)}
          active={state.mode === 'PLAYING'}
          ignited={ignited}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <YieldReadout qHundredths={qHundredths} status={status} />
        <SustainLock config={config} burnSteps={state.burnSteps} />
      </div>
    </div>
  );
}
