import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { REACTOR } from '../constants';
import { qFactorHundredths } from '../sim';
import type { CoreIgnitionConfig, CoreIgnitionSimState } from '../types';
import { formatQ, formatSeconds, secondsLeft } from './reactorView';

interface ReadoutProps {
  readonly label: string;
  readonly value: string;
}

function Readout({ label, value }: ReadoutProps) {
  return (
    <div className="rounded-lg border border-border bg-background/70 px-2.5 py-2">
      <div className="text-label tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="font-mono text-sm font-bold text-foreground tabular-nums">{value}</div>
    </div>
  );
}

export interface ReactorHeaderProps {
  readonly config: CoreIgnitionConfig;
  readonly state: CoreIgnitionSimState;
}

/** The Q reading, the countdown, the ignition lock and the burn progress. */
export function ReactorHeader({ config, state }: ReactorHeaderProps) {
  const q = qFactorHundredths(state.gauges);
  const progress = (state.burnSteps * 100) / config.targetBurnSteps;
  return (
    <header className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-label font-semibold tracking-wider text-muted-foreground uppercase">
            Fusion Containment Trim
          </p>
          <h1 className="text-title font-bold text-foreground">Core Ignition</h1>
        </div>
        <StatusBadge tone={q >= REACTOR.IGNITION_Q ? 'success' : 'neutral'}>
          {formatQ(q)}
        </StatusBadge>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Readout label="Countdown" value={`${String(secondsLeft(state.step))} s`} />
        <Readout
          label="Ignition lock"
          value={`${formatSeconds(state.burnSteps)} / ${formatSeconds(config.targetBurnSteps)}`}
        />
      </div>
      <ProgressMeter
        value={progress}
        label="Net-positive burn progress (1.00Q or more)"
        showValue
      />
    </header>
  );
}
