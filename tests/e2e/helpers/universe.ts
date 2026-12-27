/**
 * Shared deterministic universe fixtures for the Playwright UAT suites.
 *
 * The game now generates the whole sector from a seed, so tests must not
 * hard-code star or body names. Everything here is derived from the same
 * `generateUniverseFromSeed` output the app persists in `GameState`.
 */
import {
  createInitialGameState,
  generateUniverseFromSeed,
  getDirectNeighborIds,
  getKnownUniverseSubgraph,
  marketAt,
  revealAdjacentOnSystemScan,
  type CelestialBody,
  type GameState,
  type PortPrice,
} from '../../../src/lib/universe';

/** The seed every seeded UAT run is built from. */
export const UAT_SEED = 'uat-seed-2026';

/** The canonical generated sector shared by all UAT fixtures. */
export const UAT_UNIVERSE = generateUniverseFromSeed(UAT_SEED);

/** Build a complete, valid run state (universe included) with test overrides. */
export function buildSeedState(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(UAT_SEED), ...overrides };
}

/** The starting seed of a first launch (`usePersistentGame`): the universe a new device plays. */
const FRESH_DEVICE_SEED = 'sol-prime-001';

/** A first-launch run at the install gate, as a new device starts it. */
export function buildFreshDeviceState(): GameState {
  return createInitialGameState(FRESH_DEVICE_SEED);
}

/** The elements Sol lists in `state`, in atomic-number order. A Spaceport lists only a seeded subset. */
export function listedAtSol(state: Pick<GameState, 'portMarkets'>): PortPrice[] {
  return Object.values(marketAt(state.portMarkets, 'sol').prices);
}

/** An element Sol lists, for tests that need one market row and do not care which. */
export function firstListedAtSol(state: Pick<GameState, 'portMarkets'>): PortPrice {
  const [first] = listedAtSol(state);
  if (!first) throw new Error('generated Sol lists no elements');
  return first;
}

/** Display name for a generated system id (falls back to the id). */
export function nodeName(id: string): string {
  return UAT_UNIVERSE.universeNodes[id]?.name ?? id;
}

/** Direct 1-hop neighbors of Sol in the generated sector. */
export const SOL_NEIGHBOR_IDS: readonly string[] = getDirectNeighborIds(
  'sol',
  UAT_UNIVERSE.universeEdges
);

/** First Sol body with at least one minable element. */
export function getSafeSolBody(): CelestialBody {
  const bodies = UAT_UNIVERSE.universeBodies.sol ?? [];
  const body = bodies.find((b) => b.minableElements.length > 0);
  if (!body) throw new Error('generated Sol has no minable body');
  return body;
}

/** First body outside Sol with at least one minable element, with its system id. */
export function getFarBody(): { systemId: string; body: CelestialBody } {
  for (const [systemId, bodies] of Object.entries(UAT_UNIVERSE.universeBodies)) {
    const body = systemId === 'sol' ? undefined : bodies.find((b) => b.minableElements.length > 0);
    if (body) return { systemId, body };
  }
  throw new Error('generated sector has no minable body outside Sol');
}

/** First direct neighbor of Sol (deterministic). */
export function getFirstNeighborId(): string {
  const id = SOL_NEIGHBOR_IDS[0];
  if (!id) throw new Error('generated Sol has no neighbors');
  return id;
}

/** Second direct neighbor of Sol, or the first when only one exists. */
export function getSecondNeighborId(): string {
  return SOL_NEIGHBOR_IDS[1] ?? getFirstNeighborId();
}

/** Systems the player knows at new-game start: Sol plus its 1..5 direct neighbors. */
export const INITIAL_KNOWN_IDS: readonly string[] = UAT_UNIVERSE.revealedNodeIds;

/**
 * A Sol neighbor with no spaceport (arrival lands in the HUB) whose own neighbors are
 * still hidden under fog of war until it is scanned.
 */
export function getFrontierNeighborId(): string {
  const known = new Set(INITIAL_KNOWN_IDS);
  const hasHiddenNeighbors = (id: string): boolean =>
    getDirectNeighborIds(id, UAT_UNIVERSE.universeEdges).some((n) => !known.has(n));
  const candidates = SOL_NEIGHBOR_IDS.filter(hasHiddenNeighbors);
  const id = candidates.find((n) => !UAT_UNIVERSE.universeNodes[n]?.hasSpaceport) ?? candidates[0];
  if (!id) throw new Error('generated Sol has no neighbor with hidden neighbors');
  return id;
}

/** Known system ids after scanning `systemId` on top of the starting horizon. */
export function getKnownIdsAfterScan(systemId: string): readonly string[] {
  return revealAdjacentOnSystemScan(
    UAT_UNIVERSE.universeNodes,
    INITIAL_KNOWN_IDS,
    ['sol'],
    systemId,
    UAT_UNIVERSE.universeEdges
  ).revealedNodeIds;
}

/** Display names of the systems present in the known subgraph for `revealedIds`. */
export function knownNodeNames(revealedIds: readonly string[]): string[] {
  return Object.values(
    getKnownUniverseSubgraph(
      UAT_UNIVERSE.universeNodes,
      UAT_UNIVERSE.universeEdges,
      revealedIds,
      UAT_UNIVERSE.scannedSystemIds
    ).knownNodes
  ).map((n) => n.name);
}
