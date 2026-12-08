/**
 * Library-layer facade over the pure engine universe generator.
 *
 * The E2E boundary policy forbids `tests/e2e/**` from importing `src/engine/**`
 * directly. This module re-exports the deterministic generation API so test
 * fixtures can build the same hard-coded-seed universe the app persists,
 * without crossing that boundary.
 */
export { generateUniverseFromSeed, type CelestialBody } from '../engine/universeGenerator';
export {
  getDirectNeighborIds,
  getKnownUniverseSubgraph,
  revealAdjacentOnSystemScan,
} from '../engine/starMapDiscovery';
export { createInitialGameState } from '../engine/gameStateMachine';
export type { ContractListing, GameState } from '../engine/gameStateMachine.types';
export { computeD100Roll } from '../engine/signalJammer';
export { computeRouteSummary } from '../engine/routeEngine';
export { getAvailableContractsForPort } from '../engine/contractEngine';
