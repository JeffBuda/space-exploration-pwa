import type { GameState } from '@/engine/gameStateMachine.types';
import type { IdeElement } from './element';

interface ScriptViewPanelProps {
  readonly scriptView: Readonly<Record<string, unknown>>;
}

interface EngineTruthPanelProps {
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

function JsonView({
  label,
  value,
}: {
  readonly label: string;
  readonly value: unknown;
}): IdeElement {
  return (
    <pre aria-label={label} className="p-2 font-mono text-xs">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export function ScriptViewPanel({ scriptView }: ScriptViewPanelProps): IdeElement {
  return <JsonView label="Script view JSON" value={scriptView} />;
}

export function EngineTruthPanel({ gameState }: EngineTruthPanelProps): IdeElement {
  return <JsonView label="Engine truth JSON" value={engineTruthSummary(gameState)} />;
}
