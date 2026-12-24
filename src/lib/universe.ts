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
export { createSeededHackBot } from '../engine/hackBotTemplates';
export type { ContractListing, GameState } from '../engine/gameStateMachine.types';
export {
  describeBodyVisual,
  getBodyVisualSpec,
  getStarVisualSpec,
  type BodyVisualSpec,
  type StarVisualSpec,
} from '../engine/celestialAppearance';
export { computeRouteSummary } from '../engine/routeEngine';
export { getAvailableContractsForPort } from '../engine/contractEngine';
export { marketAt } from '../engine/portMarkets';
export type { PortPrice } from '../engine/portMarket.types';
