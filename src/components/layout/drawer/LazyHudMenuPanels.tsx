import { Suspense, lazy } from 'react';
import type { DebugTabProps } from './DebugTab';
import type { GameTabProps } from './GameTab';

const DebugTab = lazy(async () => {
  const { DebugTab: Panel } = await import('./DebugTab');
  return { default: Panel };
});

const GameTab = lazy(async () => {
  const { GameTab: Panel } = await import('./GameTab');
  return { default: Panel };
});

/**
 * The HUD-menu panels load on first use: most sessions never open Game/Developer,
 * so their code (and the minigame tuning UI) stays out of the entry bundle. The
 * PWA precache holds the chunks, so they also load offline.
 */
export function LazyDebugTab(props: DebugTabProps) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <DebugTab {...props} />
    </Suspense>
  );
}

export function LazyGameTab(props: GameTabProps) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <GameTab {...props} />
    </Suspense>
  );
}
