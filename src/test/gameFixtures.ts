/**
 * Shared fixtures for the property-based engine test suite
 * (`src/engine/gameStateMachine.properties.*.test.ts`).
 *
 * Kept in `src/test/` so every sibling suite builds states from the same seed
 * and port, and stays under the per-file line budget. Test-only module.
 */
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { marketAt } from '@/engine/portMarkets';

export const FIXTURE_SEED = 'properties-seed-2026';
export const PORT_ID = 'sol';

export function hub(): GameState {
  return gameReducer(createInitialGameState(FIXTURE_SEED), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

/** Job Board with the whole seeded universe revealed, scanned and charted. */
export function knownUniverseJobBoard(): GameState {
  const jobHub = gameReducer(hub(), { type: 'ENTER_JOB_BOARD' });
  const nodeIds = Object.keys(jobHub.universeNodes);
  return {
    ...jobHub,
    revealedNodeIds: nodeIds,
    scannedSystemIds: nodeIds,
    probeChartedEdgeIds: jobHub.universeEdges.map((edge) => edge.id),
  };
}

export const jobBoard = knownUniverseJobBoard();
export const CONTRACT_CATALOG = getAvailableContractsForPort(jobBoard, PORT_ID);
export const PORT_MARKET = marketAt(createInitialGameState(FIXTURE_SEED).portMarkets, PORT_ID);

export function marketState(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState(FIXTURE_SEED),
    gamePhase: 'SPACEPORT_MARKET',
    cargo: {},
    ...overrides,
  };
}

export function miningState(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(FIXTURE_SEED), gamePhase: 'LANDED_MINING', ...overrides };
}
