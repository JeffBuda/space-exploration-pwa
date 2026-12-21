import { StatusBadge } from '@/components/elements/StatusBadge';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { IdeElement } from './element';

interface StateViewerPanelProps {
  readonly scriptView: Readonly<Record<string, unknown>>;
  readonly gameState: GameState;
}

function engineTruthSummary(state: GameState): Readonly<Record<string, unknown>> {
  const allNodeIds = Object.keys(state.universeNodes);
  return {
    originalSeed: state.originalSeed,
    gamePhase: state.gamePhase,
    elapsedSeconds: state.elapsedSeconds,
    credits: state.credits,
    currentEnergy: state.currentEnergy,
    maxEnergy: state.maxEnergy,
    currentLocationId: state.currentLocationId,
    activeRoute: state.activeRoute,
    activeHop: state.activeHop,
    revealedNodeCount: state.revealedNodeIds.length,
    universeNodeCount: allNodeIds.length,
    universeNodeIds: allNodeIds,
    universeEdgeCount: state.universeEdges.length,
    scannedSystemIds: state.scannedSystemIds,
    scannedBodyIds: state.scannedBodyIds,
    cargo: state.cargo,
    discoveredElementIds: state.discoveredElementIds,
    minigames: {
      activeKind: state.minigames.active?.kind ?? null,
      pendingResult: state.minigames.pendingResult?.result ?? null,
    },
  };
}

function StatePane({
  title,
  badge,
  tone,
  jsonLabel,
  json,
}: {
  readonly title: string;
  readonly badge: string;
  readonly tone: 'neutral' | 'caution';
  readonly jsonLabel: string;
  readonly json: string;
}): IdeElement {
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col gap-1 rounded-md border border-border p-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold">{title}</h2>
        <StatusBadge tone={tone} compact>
          {badge}
        </StatusBadge>
      </div>
      <pre
        role="tabpanel"
        tabIndex={0}
        aria-label={jsonLabel}
        className="max-h-64 overflow-auto rounded bg-muted/40 p-2 font-mono text-xs"
      >
        {json}
      </pre>
    </section>
  );
}

export function StateViewerPanel({ scriptView, gameState }: StateViewerPanelProps): IdeElement {
  return (
    <div className="grid grid-cols-1 gap-2 lg:grid-cols-2" aria-label="State viewer">
      <StatePane
        title="What the script sees"
        badge="Read-only"
        tone="neutral"
        jsonLabel="Script view JSON"
        json={JSON.stringify(scriptView, null, 2)}
      />
      <StatePane
        title="Engine truth"
        badge="scripts cannot see this"
        tone="caution"
        jsonLabel="Engine truth JSON"
        json={JSON.stringify(engineTruthSummary(gameState), null, 2)}
      />
    </div>
  );
}
