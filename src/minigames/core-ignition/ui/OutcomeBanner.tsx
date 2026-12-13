import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import { qFactorHundredths } from '../sim';
import type { CoreIgnitionConfig, CoreIgnitionSimState } from '../types';
import { ENDED_COPY, formatQ, formatSeconds } from './reactorView';
import { reactorStatus } from './reactorTone';

function OutcomeStat({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/70 px-2.5 py-2">
      <dt className="text-label tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="font-mono text-sm font-bold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

export interface OutcomeBannerProps {
  readonly config: CoreIgnitionConfig;
  readonly state: CoreIgnitionSimState;
}

/** Names how the run ended, with the final yield and the burn banked; nothing shows while PLAYING. */
export function OutcomeBanner({ config, state }: OutcomeBannerProps) {
  if (state.mode === 'PLAYING') return null;
  const copy = ENDED_COPY[state.mode];
  const status = reactorStatus(state.mode, state.gauges, config);
  const won = state.mode === 'WON';
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-2.5 rounded-xl border p-3',
        won ? 'border-success-border bg-success-bg/40' : 'border-danger-border bg-danger-bg/40'
      )}
    >
      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      <div>
        <p className="text-sm font-bold text-foreground">{copy.title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{copy.detail}</p>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <OutcomeStat label="Final Q" value={formatQ(qFactorHundredths(state.gauges, config))} />
        <OutcomeStat
          label="Burn banked"
          value={`${formatSeconds(state.burnSteps)} / ${formatSeconds(config.targetBurnSteps)}`}
        />
      </dl>
    </div>
  );
}
