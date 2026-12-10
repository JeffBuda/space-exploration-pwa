import { cn } from '@/lib/utils';
import type { CoreIgnitionMode } from '../types';
import { ENDED_COPY } from './reactorView';

/** Names how the run ended; nothing shows while the reactor is still PLAYING. */
export function OutcomeBanner({ mode }: { readonly mode: CoreIgnitionMode }) {
  if (mode === 'PLAYING') return null;
  const copy = ENDED_COPY[mode];
  return (
    <div
      role="status"
      className={cn(
        'rounded-xl border p-3',
        mode === 'WON' ? 'border-success-border bg-success-bg' : 'border-danger-border bg-danger-bg'
      )}
    >
      <div className="text-xs font-bold tracking-wider uppercase">{copy.title}</div>
      <p className="mt-1 text-xs text-muted-foreground">{copy.detail}</p>
    </div>
  );
}
