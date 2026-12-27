/**
 * Shared engine fixtures: a frozen base universe and one representative, self-consistent state
 * for every GamePhase plus the landing run. Engine suites start from these states.
 */
import { createInitialGameState, type GamePhase, type GameState } from '@/engine/gameStateMachine';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import type { CelestialBody } from '@/engine/universeGenerator';
import { MINIGAME_DEFS } from '@/minigames';
import { deepFreeze } from './deepFreeze';

export const INVARIANTS_SEED = 'engine-invariants-seed-2026';

export function must<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new Error(`test setup: missing ${what}`);
  return value;
}

export const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// ── Universe fixtures (real ids from the seeded universe) ───────────────────

export const BASE: GameState = deepFreeze(createInitialGameState(INVARIANTS_SEED));
export const NODE_IDS = Object.keys(BASE.universeNodes);
export const SOL_NEIGHBORS = getDirectNeighborIds('sol', BASE.universeEdges);
/** Neighbours of `id` other than Sol (Sol is pirate-immune and auto-reverses routes). */
export const nonSolNeighbors = (id: string): readonly string[] =>
  getDirectNeighborIds(id, BASE.universeEdges).filter((n) => n !== 'sol' && n !== id);
export const NODE_A = must(
  SOL_NEIGHBORS.find((id) => nonSolNeighbors(id).length > 0),
  'sol neighbour with a non-sol neighbour'
);
export const NODE_B = must(nonSolNeighbors(NODE_A)[0], 'non-sol neighbour of A');
export const PORT_NODE = must(
  NODE_IDS.find((id) => id !== 'sol' && BASE.universeNodes[id]?.hasSpaceport),
  'non-sol spaceport node'
);
export const NO_PORT_NODE = must(
  NODE_IDS.find((id) => id !== 'sol' && !BASE.universeNodes[id]?.hasSpaceport),
  'non-sol no-port node'
);
export const UNREVEALED_NODE = must(
  NODE_IDS.find((id) => !BASE.revealedNodeIds.includes(id)),
  'unrevealed node'
);

function findMineableBody(inSystem: (systemId: string) => boolean): {
  systemId: string;
  body: CelestialBody;
} {
  for (const [id, bodies] of Object.entries(BASE.universeBodies)) {
    const body = inSystem(id) ? bodies.find((b) => b.minableElements.length > 0) : undefined;
    if (body) return { systemId: id, body };
  }
  throw new Error('test setup: no body with something to mine');
}
/** The first body in Sol that holds something to mine. */
export const SOL_BODY = findMineableBody((id) => id === 'sol');
/** `SOL_BODY` under the name the PyBot tests still import. */
export const SAFE = findMineableBody((id) => id === 'sol');
/** The first body outside Sol that holds something to mine. */
export const FAR_BODY = findMineableBody((id) => id !== 'sol');

export const hop = (from: string, to: string, remainingSeconds = 60, energyCost = 5) => ({
  fromNodeId: from,
  toNodeId: to,
  remainingSeconds,
  energyCost,
});

export function make(overrides: Partial<GameState> = {}): GameState {
  return { ...BASE, ...overrides };
}

/** A and B are both known and A is scanned (its lanes are charted), so A→B is plottable. */
export const KNOWN_AB: Partial<GameState> = {
  revealedNodeIds: [...new Set([...BASE.revealedNodeIds, NODE_A, NODE_B])],
  scannedSystemIds: [...new Set([...BASE.scannedSystemIds, NODE_A])],
};

export const transit = (o: Partial<GameState> = {}): GameState =>
  make({
    gamePhase: 'IN_TRANSIT',
    currentLocationId: 'sol',
    currentEnergy: 95,
    activeRoute: [NODE_A],
    activeHop: hop('sol', NODE_A),
    ...o,
  });

export const orbiting = (o: Partial<GameState> = {}): GameState =>
  make({
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: SOL_BODY.body.id,
    ...o,
  });

/** Orbiting a scanned body: ready to start the landing run. */
export const landing = (o: Partial<GameState> = {}): GameState =>
  make({
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: SOL_BODY.body.id,
    scannedBodyIds: [SOL_BODY.body.id],
    ...o,
  });

export const mining = (o: Partial<GameState> = {}): GameState =>
  make({
    gamePhase: 'LANDED_MINING',
    selectedBodyId: SOL_BODY.body.id,
    scannedBodyIds: [SOL_BODY.body.id],
    miningElement: 'Fe',
    ...o,
  });

/** A representative, self-consistent state for each phase. */
export const PHASE_STATES: Record<GamePhase, GameState> = {
  INSTALL_GATE: make(),
  STAR_SYSTEM_HUB: make({ gamePhase: 'STAR_SYSTEM_HUB', cargo: { Fe: 4 }, credits: 50 }),
  SPACEPORT_WELCOME: make({ gamePhase: 'SPACEPORT_WELCOME', cargo: { Fe: 4 }, credits: 50 }),
  SPACEPORT_MARKET: make({ gamePhase: 'SPACEPORT_MARKET', cargo: { Fe: 4 }, credits: 50 }),
  SPACEPORT_JOB_BOARD: make({ gamePhase: 'SPACEPORT_JOB_BOARD', cargo: { Fe: 4 }, credits: 50 }),
  SPACEPORT_BANK: make({ gamePhase: 'SPACEPORT_BANK', cargo: { Fe: 4 }, credits: 50 }),
  IN_TRANSIT: transit({ cargo: { Fe: 4 }, credits: 50 }),
  MINIGAME: transit({
    gamePhase: 'MINIGAME',
    currentLocationId: NODE_A,
    activeHop: hop(NODE_A, NODE_B),
    activeRoute: [NODE_B],
    ambushTriggeredThisLeg: true,
    cargo: { Fe: 4 },
    credits: 50,
    minigames: {
      ...INITIAL_MINIGAMES,
      active: {
        kind: MINIGAME_DEFS.SIGNAL_JAMMER.kind,
        key: 'invariants::jammer::1',
        attempt: 1,
        traits: MINIGAME_DEFS.SIGNAL_JAMMER.traits,
      },
    },
  }),
  PIRATE_LOSS: transit({
    gamePhase: 'PIRATE_LOSS',
    currentLocationId: NODE_A,
    activeHop: hop(NODE_A, NODE_B, 10),
    activeRoute: [NODE_B],
    ambushTriggeredThisLeg: true,
    cargo: { Fe: 4 },
    credits: 50,
  }),
  ORBITING_BODY: orbiting({ cargo: { Fe: 4 }, credits: 50 }),
  LANDED_MINING: mining({ cargo: { Fe: 4 }, credits: 50 }),
  END_GAME: make({
    gamePhase: 'END_GAME',
    discoveredElementIds: range(1, TOTAL_CODEX_ELEMENTS),
    cargo: { Fe: 4 },
    credits: 50,
  }),
};

/** A landing in flight: the Lander on the MINIGAME phase, next to the Jammer in PHASE_STATES. */
export const LANDER_STATE = make({
  gamePhase: 'MINIGAME',
  currentLocationId: FAR_BODY.systemId,
  selectedBodyId: FAR_BODY.body.id,
  scannedBodyIds: [FAR_BODY.body.id],
  cargo: { Fe: 4 },
  credits: 50,
  minigames: {
    ...INITIAL_MINIGAMES,
    active: {
      kind: MINIGAME_DEFS.MINING_PROBE_LANDER.kind,
      key: 'invariants::lander::1',
      attempt: 1,
      context: must(
        MINIGAME_DEFS.MINING_PROBE_LANDER.entry,
        'a lander entry'
      )(make({ gamePhase: 'ORBITING_BODY', selectedBodyId: FAR_BODY.body.id })).context,
      subject: FAR_BODY.body.id,
      traits: MINIGAME_DEFS.MINING_PROBE_LANDER.traits,
    },
  },
});
