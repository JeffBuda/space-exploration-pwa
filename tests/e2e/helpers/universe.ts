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
  getAdjacentNodeIds,
  type CelestialBody,
  type GameState,
} from '../../../src/lib/universe';

/** The seed every seeded UAT run is built from. */
export const UAT_SEED = 'uat-seed-2026';

/** The canonical generated sector shared by all UAT fixtures. */
export const UAT_UNIVERSE = generateUniverseFromSeed(UAT_SEED);

/** Build a complete, valid run state (universe included) with test overrides. */
export function buildSeedState(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(UAT_SEED), ...overrides };
}

/** Display name for a generated system id (falls back to the id). */
export function nodeName(id: string): string {
  return UAT_UNIVERSE.universeNodes[id]?.name ?? id;
}

/** Direct 1-hop neighbors of Sol in the generated sector. */
export const SOL_NEIGHBOR_IDS: readonly string[] = getAdjacentNodeIds(
  'sol',
  UAT_UNIVERSE.universeEdges
);

/** Build a contiguous chain of `length` node ids starting at `start`. */
export function buildChain(length: number, start = 'sol'): string[] {
  const chain = [start];
  while (chain.length < length) {
    const last = chain[chain.length - 1];
    const next = getAdjacentNodeIds(last, UAT_UNIVERSE.universeEdges).find(
      (id) => !chain.includes(id)
    );
    if (!next) break;
    chain.push(next);
  }
  return chain;
}

/** First Sol body that is Safe and has at least one minable element. */
export function getSafeSolBody(): CelestialBody {
  const bodies = UAT_UNIVERSE.universeBodies['sol'] ?? [];
  const body = bodies.find((b) => b.safety === 'Safe' && b.minableElements.length > 0);
  if (!body) throw new Error('generated Sol has no Safe minable body');
  return body;
}

/** First Unsafe body anywhere in the generated sector, with its system id. */
export function getUnsafeBody(): { systemId: string; body: CelestialBody } {
  for (const [systemId, bodies] of Object.entries(UAT_UNIVERSE.universeBodies)) {
    const body = bodies.find((b) => b.safety === 'Unsafe');
    if (body) return { systemId, body };
  }
  throw new Error('generated sector has no Unsafe body');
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
