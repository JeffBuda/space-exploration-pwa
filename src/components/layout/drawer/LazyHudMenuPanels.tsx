import { Suspense, useState, type ComponentType } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { lazyFromLoader, type ChunkLoader } from '@/lib/lazyChunk';
import { FaultBoundary } from '@/components/ui/FaultBoundary';
import type { DebugTabProps } from './DebugTab';
import type { GameTabProps } from './GameTab';
import { debugPanelLoader, gamePanelLoader } from './hudMenuPanelLoaders';

const identity = <P,>(component: ComponentType<P>): ComponentType<P> => component;

function PanelLoadFailed({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-muted-foreground">This panel could not be loaded.</p>
      <ActionButton variant="outline" size="sm" onClick={onRetry}>
        Retry loading the panel
      </ActionButton>
    </div>
  );
}

/** A lazily loaded HUD-menu panel whose failed chunk can be retried in place. */
function LazyPanel<P>({
  loader,
  panelProps,
}: {
  readonly loader: ChunkLoader<ComponentType<P>>;
  readonly panelProps: P & object;
}) {
  const [attempt, setAttempt] = useState(0);
  const [Panel, setPanel] = useState(() => lazyFromLoader(loader, identity));
  const onRetry = () => {
    loader.reset();
    setPanel(lazyFromLoader(loader, identity));
    setAttempt((value) => value + 1);
  };
  return (
    <FaultBoundary key={attempt} fallback={<PanelLoadFailed onRetry={onRetry} />}>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Panel {...panelProps} />
      </Suspense>
    </FaultBoundary>
  );
}

/**
 * The HUD-menu panels load on first use: most sessions never open Game/Developer,
 * so their code (and the minigame tuning UI) stays out of the entry bundle. The
 * PWA precache holds the chunks, so they also load offline. A failed first fetch
 * (a fresh device still precaching) retries and offers a Retry tap instead of
 * waiting for a reload.
 */
export function LazyDebugTab(props: DebugTabProps) {
  return <LazyPanel loader={debugPanelLoader} panelProps={props} />;
}

export function LazyGameTab(props: GameTabProps) {
  return <LazyPanel loader={gamePanelLoader} panelProps={props} />;
}
