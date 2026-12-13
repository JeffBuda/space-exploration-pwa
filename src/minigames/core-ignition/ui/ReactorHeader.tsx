import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import type { CoreIgnitionConfig, CoreIgnitionMode, CoreIgnitionSimState } from '../types';
import { bandLabel, formatRemaining } from './reactorView';
import { isWindowLow } from './reactorTone';

function ObjectiveLine({
  mode,
  config,
}: {
  readonly mode: CoreIgnitionMode;
  readonly config: CoreIgnitionConfig;
}) {
  const playing = mode === 'PLAYING';
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-2.5 py-2">
      <span className="text-xs font-semibold text-foreground">
        Stabilize temp ({bandLabel({ MIN: config.tempBand.min, MAX: config.tempBand.max })}) &amp;
        density ({bandLabel({ MIN: config.densityBand.min, MAX: config.densityBand.max })})
      </span>
      <StatusBadge tone={playing ? 'action' : 'neutral'} compact>
        {playing ? 'ACTIVE' : 'ENDED'}
      </StatusBadge>
    </div>
  );
}

export interface ReactorHeaderProps {
  readonly state: CoreIgnitionSimState;
  readonly config: CoreIgnitionConfig;
}

/** The reactor's name, the window still open, and the band the run is holding to. */
export function ReactorHeader({ state, config }: ReactorHeaderProps) {
  return (
    <header className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex items-center gap-1.5 text-label font-semibold tracking-wider text-muted-foreground uppercase">
            <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
            MK-IV Tokamak
          </p>
          <h1 className="text-title font-bold text-foreground">Core Ignition</h1>
        </div>
        <div className="text-right">
          <p className="text-label font-semibold tracking-wider text-muted-foreground uppercase">
            Window
          </p>
          <p
            className={cn(
              'font-mono text-lg font-bold tabular-nums',
              isWindowLow(state.step, config.windowSteps) ? 'text-danger' : 'text-primary'
            )}
          >
            {formatRemaining(state.step, config.windowSteps)}
          </p>
        </div>
      </div>
      <ObjectiveLine mode={state.mode} config={config} />
    </header>
  );
}
