import { StatusBadge } from '@/components/elements/StatusBadge';
import { cn } from '@/lib/utils';
import { REACTOR } from '../constants';
import type { CoreIgnitionMode, CoreIgnitionSimState } from '../types';
import { bandLabel, formatRemaining } from './reactorView';
import { isWindowLow } from './reactorTone';

function ObjectiveLine({ mode }: { readonly mode: CoreIgnitionMode }) {
  const playing = mode === 'PLAYING';
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-2.5 py-2">
      <span className="text-xs font-semibold text-foreground">
        Stabilize temp ({bandLabel(REACTOR.TEMP_BAND)}) &amp; density (
        {bandLabel(REACTOR.DENSITY_BAND)})
      </span>
      <StatusBadge tone={playing ? 'action' : 'neutral'} compact>
        {playing ? 'ACTIVE' : 'ENDED'}
      </StatusBadge>
    </div>
  );
}

export interface ReactorHeaderProps {
  readonly state: CoreIgnitionSimState;
}

/** The reactor's name, the window still open, and the band the run is holding to. */
export function ReactorHeader({ state }: ReactorHeaderProps) {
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
              isWindowLow(state.step) ? 'text-danger' : 'text-primary'
            )}
          >
            {formatRemaining(state.step)}
          </p>
        </div>
      </div>
      <ObjectiveLine mode={state.mode} />
    </header>
  );
}
