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
        <p className="font-mono text-3xl font-bold text-foreground tabular-nums">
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
          Ignition sustain lock (Q ≥ 1.0)
        </span>
        <span className="font-mono font-bold text-success tabular-nums">
          {formatSeconds(burnSteps)} / {formatSeconds(config.targetBurnSteps)}
        </span>
      </div>
      <ProgressMeter value={percent} ariaLabel="Ignition sustain lock" tone="success" />
    </div>
  );
}

export interface ReactorCoreVisualProps {
  readonly config: CoreIgnitionConfig;
  readonly state: CoreIgnitionSimState;
}

/** The Q yield, the animated reactor core and the sustain lock that banks the burn. */
export function ReactorCoreVisual({ config, state }: ReactorCoreVisualProps) {
  const qHundredths = qFactorHundredths(state.gauges);
  const status = reactorStatus(state.mode, state.gauges);
  const ignited = qHundredths >= REACTOR.IGNITION_Q;
  return (
    <section
      aria-label="Reactor yield"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3"
    >
      <YieldReadout qHundredths={qHundredths} status={status} />
      <div className="flex justify-center">
        <ReactorTorus
          gauges={state.gauges}
          step={state.step}
          palette={torusPalette(status.tone)}
          active={state.mode === 'PLAYING'}
          ignited={ignited}
        />
      </div>
      <SustainLock config={config} burnSteps={state.burnSteps} />
    </section>
  );
}
