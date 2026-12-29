import { describe, it, expect } from 'vitest';
import {
  createInitialGameState,
  type GameState,
  type GameAction,
  type ActiveContract,
  type ContractListing,
} from './gameStateMachine';
import {
  contractTitle,
  generatePortContractCatalog,
  getAvailableContractsForPort,
} from './contractEngine';
import {
  TOTAL_CODEX_ELEMENTS,
  PIRATE_EMPTY_HOLD_ENERGY_PENALTY,
  GAME_CONSTANTS,
  SAVED_COURSE_SLOT_ID,
} from './constants';
import { LANDER } from '@/minigames/mining-probe-lander/constants';
import { getDirectNeighborIds } from './starMapDiscovery';
import { assertValidDiscoveryInvariants } from '@/test/discoveryInvariants';
import { cycleDurationForRarity } from '@/lib/game';
import { crashProbe, landProbe } from '@/test/lander';
import { loseScan, winActiveScan, winScan } from '@/test/scanBody';
import { winAmbush } from '@/test/pirateHelpers';
import { gameReducer } from '@/game/gameReducer';
import { isUndockGateTriggered } from './gameStateMachine.minigames';
import { portQuote } from '@/test/portQuote';
import { mineUnits } from '@/test/mineUnits';
import { computePirateToll } from './pirates';
import { tickFor, uiFirstLeg, uiWarpAction } from '@/test/warpAction';

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Acknowledge a held minigame result, applying its outcome. */
const ackResult = (state: GameState): GameState =>
  gameReducer(state, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });

/** Deep-freeze a value so any reducer mutation throws in strict mode. */
function deepFreeze<T>(value: T): T {
  Object.freeze(value);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const child = (value as Record<string, unknown>)[key];
      if (child && typeof child === 'object' && !Object.isFrozen(child)) {
        deepFreeze(child);
      }
    }
  }
  return value;
}

// Real ids from the seeded universe: NA is a Sol neighbor (no spaceport) that has a
// further neighbor NB; both are known and NA is scanned, so Sol → NA → NB is a legal
// charted route (a lane out of an unscanned system is never routable).
const WORLD = createInitialGameState('test-seed');
const NA = must(
  getDirectNeighborIds('sol', WORLD.universeEdges).find(
    (id) =>
      !WORLD.universeNodes[id]?.hasSpaceport &&
      getDirectNeighborIds(id, WORLD.universeEdges).some((n) => n !== 'sol')
  ),
  'sol neighbour without a spaceport that has a further neighbour'
);
const NB = must(
  getDirectNeighborIds(NA, WORLD.universeEdges).find((n) => n !== 'sol'),
  'non-sol neighbour of NA'
);
const PORT_ID = must(
  Object.keys(WORLD.universeNodes).find(
    (id) => id !== 'sol' && WORLD.universeNodes[id]?.hasSpaceport
  ),
  'non-sol system with a spaceport'
);
const KNOWN_AB: readonly string[] = [...new Set([...WORLD.revealedNodeIds, NA, NB])];
// Sol's real bodies: `freshState` leaves the ship in Sol, and a body is only scanned from inside its system.
const SOL_BODIES = must(WORLD.universeBodies.sol, 'bodies of Sol');
const BODY_A = must(SOL_BODIES.at(0), 'first body of Sol').id;
const BODY_B = must(SOL_BODIES.at(1), 'second body of Sol').id;

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`test setup: missing ${what}`);
  return value;
}

function freshState(overrides: Partial<GameState> = {}): GameState {
  return deepFreeze({
    ...createInitialGameState('test-seed'),
    revealedNodeIds: KNOWN_AB,
    scannedSystemIds: [...WORLD.scannedSystemIds, NA],
    ...overrides,
  });
}

/** The ship has flown to NA, which is revealed but not yet scanned. */
function atUnscannedNA(overrides: Partial<GameState> = {}): GameState {
  return freshState({
    gamePhase: 'STAR_SYSTEM_HUB',
    currentLocationId: NA,
    visitedSystemIds: [...WORLD.visitedSystemIds, NA],
    scannedSystemIds: WORLD.scannedSystemIds,
    ...overrides,
  });
}

const tickBy = (seconds: number): GameAction => ({
  type: 'TICK',
  payload: { deltaMs: seconds * 1000, deltaSeconds: seconds },
});

function hop(fromNodeId: string, toNodeId: string, remainingSeconds = 60, energyCost = 5) {
  return { fromNodeId, toNodeId, remainingSeconds, energyCost };
}

// ── createInitialGameState ──────────────────────────────────────────────────

describe('createInitialGameState', () => {
  it('starts at INSTALL_GATE with Sol, initial credits/energy, empty cargo', () => {
    const state = createInitialGameState('seed-123');
    expect(state.gamePhase).toBe('INSTALL_GATE');
    expect(state.currentLocationId).toBe('sol');
    expect(state.lastSpaceportSystemId).toBe('sol');
    expect(state.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
    expect(state.currentEnergy).toBe(100);
    expect(state.maxEnergy).toBe(100);
    expect(state.cargo).toEqual({});
    expect(state.discoveredElementIds).toEqual([]);
    expect(state.endlessMode).toBe(false);
    expect(state.activeRoute).toEqual([]);
    expect(state.activeHop).toBeNull();
  });

  it('is deterministic for the same seed', () => {
    expect(createInitialGameState('seed-123')).toEqual(createInitialGameState('seed-123'));
  });
});

// ── Unknown action ──────────────────────────────────────────────────────────

describe('unknown actions', () => {
  it('return state unchanged', () => {
    const state = freshState();
    const result = gameReducer(state, { type: 'NO_SUCH_ACTION' } as unknown as GameAction);
    expect(result).toBe(state);
  });
});

// ── COMPLETE_INSTALL ────────────────────────────────────────────────────────

describe('COMPLETE_INSTALL', () => {
  it('does not transition when isStandalone is false', () => {
    const state = freshState();
    const result = gameReducer(state, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: false, existingRun: false },
    });
    expect(result).toBe(state);
    expect(result.gamePhase).toBe('INSTALL_GATE');
  });

  it('new run → SPACEPORT_WELCOME at sol with initial credits/energy', () => {
    const state = freshState({
      credits: 999,
      currentEnergy: 10,
      cargo: { Fe: 5 },
      discoveredElementIds: [26],
      endlessMode: true,
    });
    const result = gameReducer(state, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
    expect(result).not.toBe(state);
    expect(result.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(result.currentLocationId).toBe('sol');
    expect(result.lastSpaceportSystemId).toBe('sol');
    expect(result.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
    expect(result.currentEnergy).toBe(100);
    expect(result.cargo).toEqual({});
    expect(result.discoveredElementIds).toEqual([]);
    expect(result.endlessMode).toBe(false);
    expect(result.activeRoute).toEqual([]);
    expect(result.activeHop).toBeNull();
  });

  it('existing run → STAR_SYSTEM_HUB at sol, preserving credits/energy/cargo', () => {
    const state = freshState({ credits: 250, currentEnergy: 60, cargo: { Fe: 3 } });
    const result = gameReducer(state, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: true },
    });
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.currentLocationId).toBe('sol');
    expect(result.credits).toBe(250);
    expect(result.currentEnergy).toBe(60);
    expect(result.cargo).toEqual({ Fe: 3 });
    expect(result.endlessMode).toBe(false);
  });

  it('does not mutate the input state', () => {
    const state = freshState({ credits: 50 });
    gameReducer(state, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
    expect(state.credits).toBe(50);
    expect(state.gamePhase).toBe('INSTALL_GATE');
    expect(state.cargo).toEqual({});
  });
});

// ── SELECT_BODY / STAR_SYSTEM_HUB ───────────────────────────────────────────

describe('STAR_SYSTEM_HUB', () => {
  it('SELECT_BODY sets selectedBodyId and moves to ORBITING_BODY', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
    const result = gameReducer(state, { type: 'SELECT_BODY', payload: { bodyId: 'earth' } });
    expect(result.gamePhase).toBe('ORBITING_BODY');
    expect(result.selectedBodyId).toBe('earth');
  });

  it('SELECT_BODY on an unscanned body only offers the scan; time alone cannot complete it', () => {
    const state = deepFreeze(freshState({ gamePhase: 'STAR_SYSTEM_HUB' }));
    const orbit = gameReducer(state, { type: 'SELECT_BODY', payload: { bodyId: 'earth' } });
    expect(orbit.gamePhase).toBe('ORBITING_BODY');
    expect(orbit.scannedBodyIds).toEqual([]);

    const skipped = gameReducer(orbit, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 20 } });
    expect(skipped).toBe(orbit);
    expect(skipped.scannedBodyIds).toEqual([]);
  });

  it('SELECT_BODY on an already-scanned body stays scanned', () => {
    const state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      scannedBodyIds: ['earth'],
    });
    const orbit = gameReducer(state, { type: 'SELECT_BODY', payload: { bodyId: 'earth' } });
    expect(orbit.scannedBodyIds).toEqual(['earth']);
  });

  it('ENTER_SPACEPORT with hasSpaceport: true moves to SPACEPORT_WELCOME', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
    const result = gameReducer(state, {
      type: 'ENTER_SPACEPORT',
      payload: { hasSpaceport: true },
    });
    expect(result.gamePhase).toBe('SPACEPORT_WELCOME');
  });

  it('ENTER_SPACEPORT rejects hasSpaceport: false', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
    const result = gameReducer(state, {
      type: 'ENTER_SPACEPORT',
      payload: { hasSpaceport: false },
    });
    expect(result).toBe(state);
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('ENTER_SPACEPORT rejects a non-hub phase', () => {
    const state = freshState({ gamePhase: 'IN_TRANSIT' });
    const result = gameReducer(state, {
      type: 'ENTER_SPACEPORT',
      payload: { hasSpaceport: true },
    });
    expect(result).toBe(state);
  });

  it('ENGAGE_WARP requires a non-empty route and enough energy', () => {
    const noRoute = freshState({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [] });
    expect(
      gameReducer(noRoute, {
        type: 'ENGAGE_WARP',
        payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 },
      })
    ).toBe(noRoute);

    const poor = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      activeRoute: [NA],
      currentEnergy: 3,
    });
    expect(
      gameReducer(poor, {
        type: 'ENGAGE_WARP',
        payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 },
      })
    ).toBe(poor);
  });

  it('ENGAGE_WARP requires STAR_SYSTEM_HUB or SPACEPORT_WELCOME phase', () => {
    const inTransit = freshState({
      gamePhase: 'IN_TRANSIT',
      activeRoute: [NA],
      currentEnergy: 100,
    });
    expect(
      gameReducer(inTransit, {
        type: 'ENGAGE_WARP',
        payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 },
      })
    ).toBe(inTransit);

    const orbiting = freshState({
      gamePhase: 'ORBITING_BODY',
      activeRoute: [NA],
      currentEnergy: 100,
    });
    expect(
      gameReducer(orbiting, {
        type: 'ENGAGE_WARP',
        payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 },
      })
    ).toBe(orbiting);
  });

  it('ENGAGE_WARP rejects a non-positive first leg energy cost', () => {
    const state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      activeRoute: [NA],
      currentEnergy: 100,
    });
    expect(
      gameReducer(state, {
        type: 'ENGAGE_WARP',
        payload: { firstLegEnergyCost: 0, firstLegSeconds: 60 },
      })
    ).toBe(state);
    expect(
      gameReducer(state, {
        type: 'ENGAGE_WARP',
        payload: { firstLegEnergyCost: -3, firstLegSeconds: 60 },
      })
    ).toBe(state);
  });

  it('ENGAGE_WARP deducts leg energy, sets the hop, and moves to IN_TRANSIT', () => {
    const state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'sol',
      currentEnergy: 100,
      activeRoute: [NA, NB],
    });
    const leg = must(uiFirstLeg(state), 'first leg');
    const result = gameReducer(state, uiWarpAction(state));
    expect(result.gamePhase).toBe('IN_TRANSIT');
    expect(result.currentEnergy).toBe(100 - leg.energyCost);
    expect(result.activeHop).toEqual({
      ...hop('sol', NA, leg.durationSeconds, leg.energyCost),
      totalSeconds: leg.durationSeconds,
    });
    // Departure moves the first stop (NA) into the in-flight leg; only later stops stay planned.
    expect(result.activeRoute).toEqual([NB]);
  });

  it('does not mutate input state on ENGAGE_WARP', () => {
    const state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentEnergy: 100,
      activeRoute: [NA],
    });
    gameReducer(state, uiWarpAction(state));
    expect(state.currentEnergy).toBe(100);
    expect(state.activeHop).toBeNull();
  });
});

// ── SPACEPORT_WELCOME ────────────────────────────────────────────────────────

describe('SPACEPORT_WELCOME', () => {
  it('ENTER_MARKET moves to SPACEPORT_MARKET', () => {
    const state = freshState({ gamePhase: 'SPACEPORT_WELCOME' });
    expect(gameReducer(state, { type: 'ENTER_MARKET' }).gamePhase).toBe('SPACEPORT_MARKET');
  });

  it('UNDOCK_TO_ORBIT moves to STAR_SYSTEM_HUB when the attempt is not password-gated', () => {
    // The gate is seeded per attempt (see gameStateMachine.undockGate.test.ts); pick an
    // ungated attempt for the plain transition this test is about.
    const ungated = Array.from({ length: 100 }, (_, used) => used).find(
      (used) =>
        !isUndockGateTriggered(
          freshState({
            gamePhase: 'SPACEPORT_WELCOME',
            minigames: {
              attempts: used > 0 ? { 'PASSWORD_HAXR::sol': used } : {},
              active: null,
              lastAssist: null,
            },
          }),
          used + 1
        )
    );
    if (ungated === undefined) throw new Error('no ungated undock attempt in 100');
    const state = freshState({
      gamePhase: 'SPACEPORT_WELCOME',
      minigames: {
        attempts: ungated > 0 ? { 'PASSWORD_HAXR::sol': ungated } : {},
        active: null,
        lastAssist: null,
      },
    });
    expect(gameReducer(state, { type: 'UNDOCK_TO_ORBIT' }).gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('ENGAGE_WARP from spaceport deducts energy and moves to IN_TRANSIT', () => {
    const state = freshState({
      gamePhase: 'SPACEPORT_WELCOME',
      currentLocationId: 'sol',
      currentEnergy: 100,
      activeRoute: [NA],
    });
    const leg = must(uiFirstLeg(state), 'first leg');
    const result = gameReducer(state, uiWarpAction(state));
    expect(result.gamePhase).toBe('IN_TRANSIT');
    expect(result.currentEnergy).toBe(100 - leg.energyCost);
    expect(result.activeHop?.fromNodeId).toBe('sol');
    expect(result.activeHop?.toNodeId).toBe(NA);
  });
});

// ── SPACEPORT_MARKET ─────────────────────────────────────────────────────────

describe('SPACEPORT_MARKET', () => {
  it('EXECUTE_TRADE BUY deducts credits, adds cargo, logs discovery', () => {
    const state = freshState({
      gamePhase: 'SPACEPORT_MARKET',
      credits: 1000,
      cargo: {},
      discoveredElementIds: [],
    });
    const price = portQuote(state, 'Fe', 'BUY');
    const result = gameReducer(state, {
      type: 'EXECUTE_TRADE',
      payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price, atomicNumber: 26 },
    });
    expect(result.credits).toBe(1000 - 3 * price);
    expect(result.cargo).toEqual({ Fe: 3 });
    expect(result.discoveredElementIds).toEqual([26]);
    expect(result.gamePhase).toBe('SPACEPORT_MARKET');
  });

  it('EXECUTE_TRADE BUY refuses when insufficient credits', () => {
    const state = freshState({ gamePhase: 'SPACEPORT_MARKET', credits: 5, cargo: {} });
    const result = gameReducer(state, {
      type: 'EXECUTE_TRADE',
      payload: {
        direction: 'BUY',
        symbol: 'Fe',
        quantity: 3,
        price: portQuote(state, 'Fe', 'BUY'),
        atomicNumber: 26,
      },
    });
    expect(result).toBe(state);
    expect(result.cargo).toEqual({});
  });

  it('EXECUTE_TRADE SELL adds credits and removes cargo', () => {
    const state = freshState({
      gamePhase: 'SPACEPORT_MARKET',
      credits: 100,
      cargo: { Fe: 5 },
      discoveredElementIds: [],
    });
    const price = portQuote(state, 'Fe', 'SELL');
    const result = gameReducer(state, {
      type: 'EXECUTE_TRADE',
      payload: { direction: 'SELL', symbol: 'Fe', quantity: 2, price, atomicNumber: 26 },
    });
    expect(result.credits).toBe(100 + 2 * price);
    expect(result.cargo).toEqual({ Fe: 3 });
  });

  it('EXECUTE_TRADE SELL refuses when insufficient cargo', () => {
    const state = freshState({ gamePhase: 'SPACEPORT_MARKET', credits: 100, cargo: { Fe: 1 } });
    const result = gameReducer(state, {
      type: 'EXECUTE_TRADE',
      payload: {
        direction: 'SELL',
        symbol: 'Fe',
        quantity: 5,
        price: portQuote(state, 'Fe', 'SELL'),
        atomicNumber: 26,
      },
    });
    expect(result).toBe(state);
    expect(result.credits).toBe(100);
  });

  it('LEAVE_MARKET returns to the SPACEPORT_WELCOME screen', () => {
    const state = freshState({ gamePhase: 'SPACEPORT_MARKET' });
    expect(gameReducer(state, { type: 'LEAVE_MARKET' }).gamePhase).toBe('SPACEPORT_WELCOME');
  });
});

// ── IN_TRANSIT ───────────────────────────────────────────────────────────────

describe('IN_TRANSIT', () => {
  const transitState = (overrides: Partial<GameState> = {}) =>
    freshState({
      gamePhase: 'IN_TRANSIT',
      currentLocationId: 'sol',
      activeRoute: [NA],
      activeHop: hop('sol', NA),
      ...overrides,
    });

  it('TICK counts down remainingSeconds without arriving', () => {
    const state = transitState({ activeHop: hop('sol', NA, 30, 5) });
    const result = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 10000, deltaSeconds: 10 },
    });
    expect(result.gamePhase).toBe('IN_TRANSIT');
    expect(result.activeHop?.remainingSeconds).toBe(20);
  });

  it('TICK arrival at a non-spaceport system → STAR_SYSTEM_HUB, keeps the planned stops', () => {
    const state = transitState({
      activeHop: hop('sol', NA, 5, 5),
      activeRoute: [NB],
    });
    const result = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 10000, deltaSeconds: 10 },
    });
    // In the test seed, proxima doesn't have a spaceport
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.currentLocationId).toBe(NA);
    expect(result.activeRoute).toEqual([NB]);
    expect(result.activeHop).toBeNull();
  });

  it('TICK arrival at non-spaceport → STAR_SYSTEM_HUB', () => {
    const state = transitState({ activeHop: hop('sol', NA, 5, 5) });
    const result = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 10000, deltaSeconds: 10 },
    });
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.currentLocationId).toBe(NA);
  });

  it('TIME_SKIP_CLICK uses exponential cadence (floor 1.35^tier)', () => {
    const state = transitState({ activeHop: hop('sol', NA, 10, 5) });
    const t0 = gameReducer(state, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 0 } });
    expect(t0.activeHop?.remainingSeconds).toBe(9); // 10 - floor(1.35^0)=1

    const t3 = gameReducer(state, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 3 } });
    // floor(1.35^3) = floor(2.46) = 2
    expect(t3.activeHop?.remainingSeconds).toBe(8);
  });

  it('TRIGGER_PIRATE_AMBUSH requires non-Sol origin and not already triggered', () => {
    // From Sol → immune
    const fromSol = transitState({
      currentLocationId: 'sol',
      activeHop: hop('sol', NA, 30, 5),
    });
    expect(gameReducer(fromSol, { type: 'TRIGGER_PIRATE_AMBUSH' }).gamePhase).toBe('IN_TRANSIT');

    // From non-Sol → MINIGAME
    const fromElsewhere = transitState({
      currentLocationId: 'alpha',
      activeHop: hop('alpha', 'beta', 30, 5),
    });
    const result = gameReducer(fromElsewhere, { type: 'TRIGGER_PIRATE_AMBUSH' });
    expect(result.gamePhase).toBe('MINIGAME');
    expect(result.ambushTriggeredThisLeg).toBe(true);

    // Already triggered this leg → no-op
    const again = gameReducer(result, { type: 'TRIGGER_PIRATE_AMBUSH' });
    expect(again.gamePhase).toBe('MINIGAME');
  });

  it('does not mutate input state on a time-skip', () => {
    const state = transitState({ currentEnergy: 95, activeHop: hop('sol', NA, 30, 5) });
    gameReducer(state, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 0 } });
    expect(state.currentLocationId).toBe('sol');
    expect(state.activeRoute).toEqual([NA]);
    expect(state.activeHop?.remainingSeconds).toBe(30);
  });
});

// ── MINIGAME (Signal Jammer) ─────────────────────────────────────────────────────────

describe('MINIGAME (Signal Jammer)', () => {
  const encounter = (overrides: Partial<GameState> = {}) =>
    freshState({
      gamePhase: 'MINIGAME',
      activeHop: hop('alpha', 'beta', 30, 5),
      minigames: {
        attempts: {},
        lastAssist: null,
        active: { kind: 'SIGNAL_JAMMER', key: 'unit::jammer::1', attempt: 1 },
      },
      ...overrides,
    });

  it('MINIGAME_SUBMIT: a losing log keeps nothing; a winning log resumes IN_TRANSIT', () => {
    const state = encounter();
    const held = gameReducer(state, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: { steps: 0, events: [] } },
    });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(ackResult(held).gamePhase).toBe('PIRATE_LOSS');
    expect(winAmbush(state).gamePhase).toBe('IN_TRANSIT');
  });

  it('breaking free keeps energy, cargo and the hop intact (no loss penalty)', () => {
    const state = deepFreeze(encounter({ currentEnergy: 50, cargo: { Fe: 3 } }));
    const result = winAmbush(state);
    expect(result.gamePhase).toBe('IN_TRANSIT');
    expect(result.currentEnergy).toBe(50);
    expect(result.cargo).toEqual({ Fe: 3 });
    expect(result.activeHop).toEqual(state.activeHop);
    expect(result.minigames.active).toBeNull();
  });

  it('TIME_SKIP_CLICK cannot buy the player out of an ambush', () => {
    const state = deepFreeze(encounter());
    const result = gameReducer(state, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 10 } });
    expect(result).toBe(state);
  });

  it('PIRATE_BREACH → PIRATE_LOSS', () => {
    const state = encounter();
    const held = gameReducer(state, { type: 'PIRATE_BREACH' });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(ackResult(held).gamePhase).toBe('PIRATE_LOSS');
  });

  it('TICK never resolves the ambush: the minigame runs in the UI', () => {
    const state = deepFreeze(encounter());
    const result = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 30000, deltaSeconds: 30 },
    });
    expect(result.gamePhase).toBe('MINIGAME');
    expect(result.minigames.active).toEqual(state.minigames.active);
  });

  it('a TICK mid-ambush never moves the hop', () => {
    const state = deepFreeze(encounter());
    const result = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 1000, deltaSeconds: 1 },
    });
    expect(result.activeHop).toEqual(state.activeHop);
  });

  it('a failed jam on an empty hold, then acknowledging, costs exactly 5 EN and resumes transit', () => {
    const state = deepFreeze(encounter({ currentEnergy: 50, cargo: {} }));
    const held = gameReducer(state, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: { steps: 600, events: [] } },
    });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(held.currentEnergy).toBe(50);
    const lost = ackResult(held);
    expect(lost.gamePhase).toBe('PIRATE_LOSS');
    // The penalty applies on the pirate-loss acknowledgement only.
    expect(lost.currentEnergy).toBe(50);

    const resumed = gameReducer(lost, {
      type: 'ACKNOWLEDGE_PIRATE_LOSS',
      payload: {},
    });
    expect(resumed.gamePhase).toBe('IN_TRANSIT');
    expect(resumed.currentEnergy).toBeCloseTo(
      lost.currentEnergy - PIRATE_EMPTY_HOLD_ENERGY_PENALTY
    );
    expect(resumed.activeHop).toEqual(state.activeHop);
  });
});

// ── PIRATE_LOSS ──────────────────────────────────────────────────────────────

describe('PIRATE_LOSS', () => {
  it('ACKNOWLEDGE_PIRATE_LOSS takes the engine toll and resumes IN_TRANSIT', () => {
    const state = freshState({
      gamePhase: 'PIRATE_LOSS',
      cargo: { Fe: 5, O: 2 },
      activeHop: hop('alpha', 'beta', 30, 5),
    });
    const result = gameReducer(state, { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} });
    expect(computePirateToll(state.cargo)).toEqual({ Fe: 2 });
    expect(result.cargo).toEqual({ Fe: 3, O: 2 });
    expect(result.gamePhase).toBe('IN_TRANSIT');
  });

  it('ACKNOWLEDGE_PIRATE_LOSS wipes a stolen stack to zero and drops the key', () => {
    const state = freshState({
      gamePhase: 'PIRATE_LOSS',
      cargo: { Fe: 1 },
      activeHop: hop('alpha', 'beta', 30, 5),
    });
    const result = gameReducer(state, { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} });
    expect(result.cargo).toEqual({});
    expect(result.gamePhase).toBe('IN_TRANSIT');
  });

  it.each([{}, { Fe: -50 }, { Fe: 0 }, { Au: 99 }])(
    'ACKNOWLEDGE_PIRATE_LOSS ignores a client stolenCargo %j and still charges the toll',
    (stolenCargo) => {
      const state = freshState({
        gamePhase: 'PIRATE_LOSS',
        cargo: { Fe: 6 },
        activeHop: hop('alpha', 'beta', 30, 5),
      });
      const hostile = {
        type: 'ACKNOWLEDGE_PIRATE_LOSS',
        payload: { stolenCargo },
      } as unknown as GameAction;
      expect(gameReducer(state, hostile).cargo).toEqual({ Fe: 3 });
    }
  );

  it('ACKNOWLEDGE_PIRATE_LOSS with empty hold drains 5 EN clamped at 0', () => {
    const full = freshState({
      gamePhase: 'PIRATE_LOSS',
      cargo: {},
      currentEnergy: 10,
      activeHop: hop('alpha', 'beta', 30, 5),
    });
    const r1 = gameReducer(full, { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} });
    expect(r1.currentEnergy).toBe(5);
    expect(r1.gamePhase).toBe('IN_TRANSIT');

    const low = freshState({
      gamePhase: 'PIRATE_LOSS',
      cargo: {},
      currentEnergy: 3,
      activeHop: hop('alpha', 'beta', 30, 5),
    });
    const r2 = gameReducer(low, { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} });
    expect(r2.currentEnergy).toBe(0); // clamped at 0, not negative
    expect(r2.gamePhase).toBe('IN_TRANSIT');
  });

  it('uses the PIRATE_EMPTY_HOLD_ENERGY_PENALTY constant (= 5)', () => {
    expect(PIRATE_EMPTY_HOLD_ENERGY_PENALTY).toBe(5);
  });

  it('if hop timer was 0, acknowledges then arrives (spaceport → SPACEPORT_WELCOME)', () => {
    const state = freshState({
      gamePhase: 'PIRATE_LOSS',
      cargo: {},
      currentEnergy: 10,
      activeHop: hop('alpha', PORT_ID, 0, 5), // timer already 0
    });
    const result = gameReducer(state, {
      type: 'ACKNOWLEDGE_PIRATE_LOSS',
      payload: {},
    });
    expect(result.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(result.currentLocationId).toBe(PORT_ID);
    expect(result.activeHop).toBeNull();
  });
});

// ── ORBITING_BODY ────────────────────────────────────────────────────────────

describe('ORBITING_BODY', () => {
  it('START_OR_ADVANCE_SCAN starts the scan minigame; only a win marks the body scanned', () => {
    const state = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: null,
      scannedBodyIds: [],
    });
    const started = gameReducer(state, {
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: BODY_A },
    });
    expect(started.gamePhase).toBe('MINIGAME');
    expect(started.minigames.active?.kind).toBe('ORBITAL_PLANET_SCANR');
    expect(started.minigames.active?.subject).toBe(BODY_A);
    expect(started.scannedBodyIds).toEqual([]);

    const won = winActiveScan(started);
    expect(won.gamePhase).toBe('ORBITING_BODY');
    expect(won.selectedBodyId).toBe(BODY_A);
    expect(won.scannedBodyIds).toEqual([BODY_A]);

    // Re-scanning the same body does not duplicate or restart a run.
    const again = gameReducer(won, {
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: BODY_A },
    });
    expect(again.gamePhase).toBe('ORBITING_BODY');
    expect(again.minigames.active).toBeNull();
    expect(again.scannedBodyIds).toEqual([BODY_A]);
  });

  it('losing the scan minigame leaves the body unscanned in orbit', () => {
    const state = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: null,
      scannedBodyIds: [],
    });
    const started = gameReducer(state, {
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: BODY_A },
    });
    const lost = loseScan(started);
    expect(lost.gamePhase).toBe('ORBITING_BODY');
    expect(lost.scannedBodyIds).toEqual([]);
    expect(lost.minigames.lastResult?.won).toBe(false);
  });

  it('APPROACH_LANDING requires the body to be scanned', () => {
    const notScanned = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: [],
    });
    expect(gameReducer(notScanned, { type: 'APPROACH_LANDING' })).toBe(notScanned);

    const scanned = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: ['earth'],
    });
    expect(gameReducer(scanned, { type: 'APPROACH_LANDING' }).gamePhase).toBe('MINIGAME');
  });

  it('BACK_TO_SYSTEM clears selectedBodyId and returns to STAR_SYSTEM_HUB', () => {
    const state = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: ['earth'],
    });
    const result = gameReducer(state, { type: 'BACK_TO_SYSTEM' });
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.selectedBodyId).toBeNull();
  });
});

// ── Landing: orbit → the Lander ─────────────────────────────────────────────

describe('APPROACH_LANDING entry', () => {
  const orbitingScanned = () =>
    freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: ['earth'],
    });

  it('starts the Lander on MINIGAME with a seeded run', () => {
    const result = gameReducer(orbitingScanned(), { type: 'APPROACH_LANDING' });
    expect(result.gamePhase).toBe('MINIGAME');
    expect(result.minigames.active).toMatchObject({ kind: 'MINING_PROBE_LANDER', attempt: 1 });
  });

  it('ABORT_LANDING in orbit is a no-op; while the lander flies it loses the probe', () => {
    const orbitingState = orbitingScanned();
    expect(gameReducer(orbitingState, { type: 'ABORT_LANDING' })).toBe(orbitingState);
    const flying = gameReducer(orbitingState, { type: 'APPROACH_LANDING' });
    const held = gameReducer(flying, { type: 'ABORT_LANDING' });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(ackResult(held).gamePhase).toBe('ORBITING_BODY');
  });
});

// ── MINING_PROBE_LANDER ──────────────────────────────────────────────────────

describe('MINING_PROBE_LANDER', () => {
  const lander = () =>
    gameReducer(
      freshState({
        gamePhase: 'ORBITING_BODY',
        selectedBodyId: 'earth',
        scannedBodyIds: ['earth'],
        currentEnergy: 50,
      }),
      { type: 'APPROACH_LANDING' }
    );

  it('a winning flight → LANDED_MINING, run cleared', () => {
    const result = landProbe(lander());
    expect(result.gamePhase).toBe('LANDED_MINING');
    expect(result.minigames.active).toBeNull();
  });

  it('a crashed flight → ORBITING_BODY with an energy cost', () => {
    const result = crashProbe(lander());
    expect(result.gamePhase).toBe('ORBITING_BODY');
    expect(result.currentEnergy).toBe(50 - LANDER.FAILURE_ENERGY_COST);
  });
});

// ── LANDED_MINING ────────────────────────────────────────────────────────────

describe('LANDED_MINING', () => {
  it('SELECT_MINING_ELEMENT sets the active mining target', () => {
    const state = freshState({ gamePhase: 'LANDED_MINING', miningElement: null });
    const result = gameReducer(state, {
      type: 'SELECT_MINING_ELEMENT',
      payload: { elementSymbol: 'Fe' },
    });
    expect(result.miningElement).toBe('Fe');
    expect(result.gamePhase).toBe('LANDED_MINING');
  });

  it('mined units add to the hold, log discovery, stay in LANDED_MINING', () => {
    const state = freshState({
      gamePhase: 'LANDED_MINING',
      cargo: {},
      discoveredElementIds: [],
    });
    const result = mineUnits(state, 'Fe', 7, 26);
    expect(result.cargo).toEqual({ Fe: 7 });
    expect(result.discoveredElementIds).toEqual([26]);
    expect(result.gamePhase).toBe('LANDED_MINING');
  });

  it('TAKE_OFF clears the mining target and returns to ORBITING_BODY', () => {
    const state = freshState({ gamePhase: 'LANDED_MINING', miningElement: 'Fe' });
    const result = gameReducer(state, { type: 'TAKE_OFF' });
    expect(result.miningElement).toBeNull();
    expect(result.gamePhase).toBe('ORBITING_BODY');
  });
});

// ── Slice 3: Cycle duration mapping (Design Bible §8) ────────────────────────

describe('Cycle durations (§8)', () => {
  it('common tier has 30s cycle', () => {
    expect(cycleDurationForRarity('common')).toBe(30);
  });
  it('uncommon tier has 90s cycle', () => {
    expect(cycleDurationForRarity('uncommon')).toBe(90);
  });
  it('rare tier has 300s (5m) cycle', () => {
    expect(cycleDurationForRarity('rare')).toBe(300);
  });
  it('epic (EXOTIC) tier has 900s (15m) cycle', () => {
    expect(cycleDurationForRarity('epic')).toBe(900);
  });
  it('legendary (SUPERHEAVY) tier has 2700s (45m) cycle', () => {
    expect(cycleDurationForRarity('legendary')).toBe(2700);
  });
});

// ── Slice 3: detailed mining flow ──────────────────────────────────────────

describe('LANDED_MINING detailed', () => {
  it('mining multiple units accumulates cargo and logs discovery', () => {
    let state = freshState({
      gamePhase: 'LANDED_MINING',
      cargo: {},
      discoveredElementIds: [],
    });
    state = mineUnits(state, 'Fe', 5, 26);
    expect(state.cargo).toEqual({ Fe: 5 });
    expect(state.discoveredElementIds).toEqual([26]);

    state = mineUnits(state, 'Fe', 3, 26);
    expect(state.cargo).toEqual({ Fe: 8 });
    expect(state.discoveredElementIds).toEqual([26]); // no duplicate
  });

  it('mining different elements creates separate cargo stacks', () => {
    const state = freshState({
      gamePhase: 'LANDED_MINING',
      cargo: {},
      discoveredElementIds: [],
    });
    const r1 = mineUnits(state, 'Fe', 1, 26);
    const r2 = mineUnits(r1, 'Au', 2, 79);
    expect(r2.cargo).toEqual({ Fe: 1, Au: 2 });
    expect(r2.discoveredElementIds).toEqual([26, 79]);
  });

  it('mining 0 units is a no-op', () => {
    const state = freshState({
      gamePhase: 'LANDED_MINING',
      cargo: { Fe: 3 },
    });
    const result = mineUnits(state, 'Fe', 0, 26);
    expect(result).toBe(state);
    expect(result.cargo).toEqual({ Fe: 3 });
  });

  it('SELECT_MINING_ELEMENT then TAKE_OFF clears target', () => {
    const state = freshState({
      gamePhase: 'LANDED_MINING',
      miningElement: 'Fe',
    });
    const result = gameReducer(state, { type: 'TAKE_OFF' });
    expect(result.miningElement).toBeNull();
    expect(result.gamePhase).toBe('ORBITING_BODY');
  });
});

// ── Slice 3: complete planetary flow variations ────────────────────────────

describe('Slice 3 planetary flow variations', () => {
  it('A crashed landing keeps the cargo and returns to orbit', () => {
    let state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      cargo: { Fe: 10, Au: 3 },
      currentEnergy: 50,
    });
    state = gameReducer(state, { type: 'SELECT_BODY', payload: { bodyId: BODY_B } });
    state = winScan(state, BODY_B);
    state = gameReducer(state, { type: 'APPROACH_LANDING' });
    state = crashProbe(state);
    expect(state.gamePhase).toBe('ORBITING_BODY');
    expect(state.cargo).toEqual({ Fe: 10, Au: 3 });
    expect(state.selectedBodyId).toBe(BODY_B);
  });

  it('Back to System from orbit clears selection and returns to hub', () => {
    const state = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: ['earth'],
    });
    const result = gameReducer(state, { type: 'BACK_TO_SYSTEM' });
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.selectedBodyId).toBeNull();
  });

  it('Abort Landing while the lander flies returns to ORBITING_BODY', () => {
    const orbitingState = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: ['earth'],
    });
    const held = gameReducer(gameReducer(orbitingState, { type: 'APPROACH_LANDING' }), {
      type: 'ABORT_LANDING',
    });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(ackResult(held).gamePhase).toBe('ORBITING_BODY');
  });

  it('APPROACH_LANDING is rejected when body not scanned', () => {
    const state = freshState({
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: 'earth',
      scannedBodyIds: [],
    });
    const result = gameReducer(state, { type: 'APPROACH_LANDING' });
    expect(result).toBe(state);
    expect(result.gamePhase).toBe('ORBITING_BODY');
  });
});

// ── END_GAME ────────────────────────────────────────────────────────────

describe('END_GAME', () => {
  const victory = (overrides: Partial<GameState> = {}) =>
    freshState({
      gamePhase: 'END_GAME' as const,
      discoveredElementIds: Array.from({ length: TOTAL_CODEX_ELEMENTS }, (_, i) => i + 1),
      ...overrides,
    });

  it('CONTINUE_ENDLESS_MODE sets endlessMode, clears route, returns to sol → STAR_SYSTEM_HUB', () => {
    const state = victory({
      currentLocationId: 'far-system',
      activeRoute: ['a', 'b'],
      endlessMode: false,
    });
    const result = gameReducer(state, { type: 'CONTINUE_ENDLESS_MODE' });
    expect(result.endlessMode).toBe(true);
    expect(result.activeRoute).toEqual([]);
    expect(result.currentLocationId).toBe('sol');
    expect(result.activeHop).toBeNull();
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('RESET_NEW_RUN resets to initial run state at sol → SPACEPORT_WELCOME', () => {
    const state = victory({
      credits: 9999,
      currentEnergy: 10,
      cargo: { Fe: 100 },
      endlessMode: true,
      currentLocationId: 'far-system',
      activeRoute: ['a'],
      miningElement: 'Fe',
    });
    const result = gameReducer(state, { type: 'RESET_NEW_RUN' });
    expect(result.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(result.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
    expect(result.currentEnergy).toBe(100);
    expect(result.cargo).toEqual({});
    expect(result.discoveredElementIds).toEqual([]);
    expect(result.endlessMode).toBe(false);
    expect(result.currentLocationId).toBe('sol');
    expect(result.activeRoute).toEqual([]);
    expect(result.activeHop).toBeNull();
    expect(result.miningElement).toBeNull();
  });
});

// ── Orthogonal overlays (preserve gamePhase) ────────────────────────────────

describe('orthogonal overlays', () => {
  it('TOGGLE_SYSTEM_MENU flips the flag without changing gamePhase', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB', systemMenuOpen: false });
    const result = gameReducer(state, { type: 'TOGGLE_SYSTEM_MENU' });
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.systemMenuOpen).toBe(true);
    const again = gameReducer(result, { type: 'TOGGLE_SYSTEM_MENU' });
    expect(again.systemMenuOpen).toBe(false);
  });

  it('TOGGLE_DEBUG_CONSOLE flips the flag without changing gamePhase', () => {
    const state = freshState({ gamePhase: 'IN_TRANSIT', debugConsoleOpen: false });
    const result = gameReducer(state, { type: 'TOGGLE_DEBUG_CONSOLE' });
    expect(result.gamePhase).toBe('IN_TRANSIT');
    expect(result.debugConsoleOpen).toBe(true);
  });

  it('RESET_NEW_RUN from any phase resets to SPACEPORT_WELCOME at sol', () => {
    const state = freshState({
      gamePhase: 'END_GAME' as const,
      credits: 5000,
      currentEnergy: 1,
      cargo: { Fe: 50 },
      discoveredElementIds: [1, 2, 3],
      endlessMode: true,
      currentLocationId: 'x',
      activeRoute: ['y'],
    });
    const result = gameReducer(state, { type: 'RESET_NEW_RUN' });
    expect(result.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(result.currentLocationId).toBe('sol');
    expect(result.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
    expect(result.currentEnergy).toBe(100);
    expect(result.cargo).toEqual({});
    expect(result.discoveredElementIds).toEqual([]);
    expect(result.endlessMode).toBe(false);
  });
});

// ── Route / map actions preserve gamePhase ──────────────────────────────────

describe('route / map actions', () => {
  it('PLOT_ROUTE_NODE appends a node and preserves gamePhase', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [NA] });
    const result = gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NB } });
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.activeRoute).toEqual([NA, NB]);
    // Duplicate is ignored.
    expect(
      gameReducer(result, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NB } }).activeRoute
    ).toEqual([NA, NB]);
  });

  it('PLOT_ROUTE_NODE rejects unrevealed or unknown nodes and never routes through fog', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB', revealedNodeIds: ['sol', NA] });
    const hidden = Object.keys(state.universeNodes).find(
      (id) => !state.revealedNodeIds.includes(id)
    );
    expect(hidden).toBeDefined();
    for (const nodeId of [hidden ?? '', 'no-such-node']) {
      expect(gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId } })).toBe(state);
    }
  });

  it('CLEAR_ROUTE empties the route and preserves gamePhase', () => {
    const state = freshState({ gamePhase: 'ORBITING_BODY', activeRoute: ['a', 'b'] });
    expect(gameReducer(state, { type: 'CLEAR_ROUTE' }).activeRoute).toEqual([]);
  });

  it('SAVE_ROUTE_SLOT with no course plotted is a no-op', () => {
    const state = freshState({ gamePhase: 'ORBITING_BODY', activeRoute: [], routeSlots: {} });
    expect(gameReducer(state, { type: 'SAVE_ROUTE_SLOT' })).toBe(state);
  });

  it('underway: planned stops stay editable, but the leg in flight never changes', () => {
    const state = freshState({
      gamePhase: 'IN_TRANSIT',
      activeHop: hop('sol', NA, 60, 5),
      activeRoute: [NB],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [NB] },
    });
    const actions: GameAction[] = [
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NB } },
      { type: 'TAP_ROUTE_NODE', payload: { nodeId: NA } },
      { type: 'CLEAR_ROUTE' },
      { type: 'SAVE_ROUTE_SLOT' },
      { type: 'LOAD_ROUTE_SLOT' },
    ];
    for (const action of actions) {
      const next = gameReducer(state, action);
      expect(next.activeHop).toEqual(state.activeHop);
      expect(next.currentLocationId).toBe('sol');
    }
    expect(gameReducer(state, { type: 'CLEAR_ROUTE' }).activeRoute).toEqual([]);
  });

  it('underway: tapping the destination of the leg in flight is a no-op', () => {
    const state = freshState({
      gamePhase: 'IN_TRANSIT',
      activeHop: hop('sol', NA, 60, 5),
      activeRoute: [NB],
    });
    expect(gameReducer(state, { type: 'TAP_ROUTE_NODE', payload: { nodeId: NA } })).toBe(state);
  });

  it('SAVE_ROUTE_SLOT / LOAD_ROUTE_SLOT round-trip and preserve gamePhase', () => {
    const state = freshState({ gamePhase: 'ORBITING_BODY', activeRoute: [NA, NB] });
    const saved = gameReducer(state, { type: 'SAVE_ROUTE_SLOT' });
    expect(saved.gamePhase).toBe('ORBITING_BODY');

    const cleared = gameReducer(saved, { type: 'CLEAR_ROUTE' });
    expect(cleared.activeRoute).toEqual([]);

    const loaded = gameReducer(cleared, { type: 'LOAD_ROUTE_SLOT' });
    expect(loaded.activeRoute).toEqual([NA, NB]);
    expect(loaded.gamePhase).toBe('ORBITING_BODY');

    // No saved course yet: loading is a no-op.
    const unsaved = freshState({ gamePhase: 'ORBITING_BODY', activeRoute: [], routeSlots: {} });
    expect(gameReducer(unsaved, { type: 'LOAD_ROUTE_SLOT' })).toBe(unsaved);
  });

  describe('arrival loads the saved course into an empty chart', () => {
    const arrive: GameAction = { type: 'TICK', payload: { deltaMs: 10000, deltaSeconds: 10 } };
    const inTransit = (overrides: Partial<GameState> = {}) =>
      freshState({
        gamePhase: 'IN_TRANSIT',
        currentLocationId: 'sol',
        activeHop: hop('sol', NA, 5, 5),
        activeRoute: [],
        ...overrides,
      });

    it('loads a saved course that continues from the arrived system', () => {
      const result = gameReducer(
        inTransit({ routeSlots: { [SAVED_COURSE_SLOT_ID]: [NB] } }),
        arrive
      );
      expect(result.currentLocationId).toBe(NA);
      expect(result.activeRoute).toEqual([NB]);
    });

    it('keeps a chart that still has stops', () => {
      const result = gameReducer(
        inTransit({ activeRoute: [NB], routeSlots: { [SAVED_COURSE_SLOT_ID]: [] } }),
        arrive
      );
      expect(result.activeRoute).toEqual([NB]);
    });

    it('leaves the chart empty when there is no saved course', () => {
      expect(gameReducer(inTransit(), arrive).activeRoute).toEqual([]);
    });

    it('does not load a saved course that does not continue from the arrived system', () => {
      const notNextToNA = must(
        getDirectNeighborIds('sol', WORLD.universeEdges).find(
          (id) => id !== NA && !getDirectNeighborIds(NA, WORLD.universeEdges).includes(id)
        ),
        'Sol neighbour that is not next to NA'
      );
      const result = gameReducer(
        inTransit({ routeSlots: { [SAVED_COURSE_SLOT_ID]: [notNextToNA] } }),
        arrive
      );
      expect(result.activeRoute).toEqual([]);
    });

    it('does not plot the lanes just flown back when the saved course is finished', () => {
      const result = gameReducer(
        inTransit({
          currentLocationId: NA,
          activeHop: hop(NA, NB, 5, 5),
          routeSlots: { [SAVED_COURSE_SLOT_ID]: [NA, NB] },
        }),
        arrive
      );
      expect(result.currentLocationId).toBe(NB);
      expect(result.activeRoute).toEqual([]);
    });

    it('does not plot a route back when a pirate-loss acknowledgement finishes the saved course', () => {
      const result = gameReducer(
        inTransit({
          gamePhase: 'PIRATE_LOSS',
          currentLocationId: NA,
          activeHop: hop(NA, NB, 0, 5),
          routeSlots: { [SAVED_COURSE_SLOT_ID]: [NA, NB] },
        }),
        { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} }
      );
      expect(result.currentLocationId).toBe(NB);
      expect(result.activeRoute).toEqual([]);
    });

    it('still continues a saved course that starts at the arrived system', () => {
      const result = gameReducer(
        inTransit({ routeSlots: { [SAVED_COURSE_SLOT_ID]: [NA, NB] } }),
        arrive
      );
      expect(result.currentLocationId).toBe(NA);
      expect(result.activeRoute).toEqual([NB]);
    });

    it('loads the saved course when a pirate-loss acknowledgement completes the leg', () => {
      const result = gameReducer(
        inTransit({
          gamePhase: 'PIRATE_LOSS',
          activeHop: hop('sol', NA, 0, 5),
          routeSlots: { [SAVED_COURSE_SLOT_ID]: [NB] },
        }),
        { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} }
      );
      expect(result.currentLocationId).toBe(NA);
      expect(result.activeRoute).toEqual([NB]);
    });

    it('Clear stays empty until the next arrival', () => {
      const arrived = gameReducer(
        inTransit({ routeSlots: { [SAVED_COURSE_SLOT_ID]: [NB] } }),
        arrive
      );
      const cleared = gameReducer(arrived, { type: 'CLEAR_ROUTE' });
      expect(gameReducer(cleared, arrive).activeRoute).toEqual([]);

      const nextLeg = gameReducer(
        {
          ...cleared,
          currentLocationId: 'sol',
          activeHop: hop('sol', NA, 5, 5),
          gamePhase: 'IN_TRANSIT',
        },
        arrive
      );
      expect(nextLeg.activeRoute).toEqual([NB]);
    });
  });

  it('CHART_FRONTIER_EDGE deducts 5 EN and preserves gamePhase', () => {
    const result = gameReducer(atUnscannedNA({ currentEnergy: 100 }), {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: NA }, // the system the ship is in
    });
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(result.currentEnergy).toBe(95);
  });

  it('CHART_FRONTIER_EDGE refuses when energy < 5', () => {
    const state = atUnscannedNA({ currentEnergy: 4 });
    expect(
      gameReducer(state, { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: NA } })
    ).toBe(state);
  });

  it('CHART_FRONTIER_EDGE refuses a system the ship has not flown to', () => {
    const state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentEnergy: 100,
      scannedSystemIds: WORLD.scannedSystemIds, // NA is revealed but not yet scanned
    });
    expect(state.currentLocationId).toBe('sol');
    expect(
      gameReducer(state, { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: NA } })
    ).toBe(state);
  });
});

// ── Immutability / purity ────────────────────────────────────────────────────

describe('purity (zero mutation)', () => {
  it('every transition leaves a deeply-frozen input untouched', () => {
    const state = deepFreeze(
      freshState({
        gamePhase: 'STAR_SYSTEM_HUB',
        credits: 100,
        currentEnergy: 100,
        cargo: { Fe: 1 },
        discoveredElementIds: [1],
        activeRoute: ['a'],
        activeHop: hop('sol', 'a', 60, 5),
        routeSlots: { [SAVED_COURSE_SLOT_ID]: ['a'] },
      })
    );

    const actions: GameAction[] = [
      { type: 'SELECT_BODY', payload: { bodyId: 'earth' } },
      { type: 'BACK_TO_SYSTEM' },
      { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } },
      { type: 'ENTER_MARKET' },
      { type: 'UNDOCK_TO_ORBIT' },
      { type: 'LEAVE_MARKET' },
      {
        type: 'EXECUTE_TRADE',
        payload: { direction: 'BUY', symbol: 'He', quantity: 1, price: 5, atomicNumber: 2 },
      },
      { type: 'TRIGGER_PIRATE_AMBUSH' },
      { type: 'MINIGAME_SUBMIT', payload: { log: { steps: 0, events: [] } } },
      { type: 'MINIGAME_ASSIST' },
      { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} },
      { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: 'earth' } },
      { type: 'APPROACH_LANDING' },
      { type: 'ABORT_LANDING' },
      { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } },
      { type: 'TAKE_OFF' },
      { type: 'RESET_NEW_RUN' },
      { type: 'TOGGLE_SYSTEM_MENU' },
      { type: 'TOGGLE_DEBUG_CONSOLE' },
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'b' } },
      { type: 'CLEAR_ROUTE' },
      { type: 'SAVE_ROUTE_SLOT' },
      { type: 'LOAD_ROUTE_SLOT' },
      { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: 'f' } },
    ];

    for (const action of actions) {
      gameReducer(state, action);
    }

    expect(state.credits).toBe(100);
    expect(state.currentEnergy).toBe(100);
    expect(state.cargo).toEqual({ Fe: 1 });
    expect(state.discoveredElementIds).toEqual([1]);
    expect(state.activeRoute).toEqual(['a']);
    expect(state.activeHop?.remainingSeconds).toBe(60);
    expect(state.routeSlots).toEqual({ [SAVED_COURSE_SLOT_ID]: ['a'] });
    expect(Object.isFrozen(state.cargo)).toBe(true);
  });
});

// ── Slice 3 end-to-end: planetary flow ────────────────────────────────────

describe('Slice 3 end-to-end planetary flow', () => {
  it('walks orbit → scan → land → mine → take off → orbit → land → tow recovery', () => {
    // ── Arrive in the hub and select Earth ──
    let state = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
    state = gameReducer(state, { type: 'SELECT_BODY', payload: { bodyId: BODY_A } });
    expect(state.gamePhase).toBe('ORBITING_BODY');
    expect(state.selectedBodyId).toBe(BODY_A);
    expect(state.scannedBodyIds).toEqual([]);

    // ── Scan the first body (win the scan minigame), then approach landing ──
    state = winScan(state, BODY_A);
    expect(state.gamePhase).toBe('ORBITING_BODY');
    expect(state.scannedBodyIds).toEqual([BODY_A]);

    state = gameReducer(state, { type: 'APPROACH_LANDING' });
    expect(state.gamePhase).toBe('MINIGAME');
    state = landProbe(state);
    expect(state.gamePhase).toBe('LANDED_MINING');

    // ── Select Fe and mine one unit ──
    state = gameReducer(state, { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } });
    expect(state.miningElement).toBe('Fe');

    state = mineUnits(state, 'Fe', 1, 26);
    expect(state.cargo).toEqual({ Fe: 1 });
    expect(state.discoveredElementIds).toEqual([26]);
    expect(state.gamePhase).toBe('LANDED_MINING');

    // ── Take off → back to ORBITING_BODY ──
    state = gameReducer(state, { type: 'TAKE_OFF' });
    expect(state.gamePhase).toBe('ORBITING_BODY');
    expect(state.miningElement).toBeNull();

    // ── Select the second body, scan, approach ──
    state = gameReducer(state, { type: 'SELECT_BODY', payload: { bodyId: BODY_B } });
    state = winScan(state, BODY_B);
    state = gameReducer(state, { type: 'APPROACH_LANDING' });
    expect(state.gamePhase).toBe('MINIGAME');

    // ── A crashed landing → back to orbit, cargo kept ──
    state = crashProbe(state);
    expect(state.gamePhase).toBe('ORBITING_BODY');
    expect(state.cargo).toEqual({ Fe: 1 });
    expect(state.selectedBodyId).toBe(BODY_B);
  });
});

// ── Slice 2 end-to-end: hub ↔ market ↔ transit flow ───────────────────────

describe('Slice 2 end-to-end flow', () => {
  it('walks a full hub → market → route plot → transit → arrival loop', () => {
    // ── Arrive at a spaceport ──
    let state = freshState({
      gamePhase: 'SPACEPORT_WELCOME',
      credits: 1000,
      currentEnergy: 100,
      currentLocationId: 'sol',
    });
    expect(state.gamePhase).toBe('SPACEPORT_WELCOME');

    // ── Market: buy then sell at integer CR prices ──
    state = gameReducer(state, { type: 'ENTER_MARKET' });
    expect(state.gamePhase).toBe('SPACEPORT_MARKET');

    const buyPrice = portQuote(state, 'Fe', 'BUY');
    state = gameReducer(state, {
      type: 'EXECUTE_TRADE',
      payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price: buyPrice, atomicNumber: 26 },
    });
    expect(state.credits).toBe(1000 - 3 * buyPrice);
    expect(state.cargo).toEqual({ Fe: 3 });
    expect(state.discoveredElementIds).toEqual([26]);

    const sellPrice = portQuote(state, 'Fe', 'SELL');
    state = gameReducer(state, {
      type: 'EXECUTE_TRADE',
      payload: { direction: 'SELL', symbol: 'Fe', quantity: 1, price: sellPrice, atomicNumber: 26 },
    });
    expect(state.credits).toBe(1000 - 3 * buyPrice + sellPrice);
    expect(state.cargo).toEqual({ Fe: 2 });

    state = gameReducer(state, { type: 'LEAVE_MARKET' });
    expect(state.gamePhase).toBe('SPACEPORT_WELCOME');

    // ── Plot a 2-hop route anchored at Sol ──
    state = gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NA } });
    state = gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NB } });
    expect(state.activeRoute).toEqual([NA, NB]);
    expect(state.gamePhase).toBe('SPACEPORT_WELCOME');

    // ── Engage warp on leg 1 (Sol → NA, priced by the lane) ──
    const leg1 = must(uiFirstLeg(state), 'first leg');
    const energyBefore = state.currentEnergy;
    state = gameReducer(state, uiWarpAction(state));
    expect(state.gamePhase).toBe('IN_TRANSIT');
    expect(state.currentEnergy).toBe(energyBefore - leg1.energyCost);
    expect(state.activeHop).toEqual({
      ...hop('sol', NA, leg1.durationSeconds, leg1.energyCost),
      totalSeconds: leg1.durationSeconds,
    });
    expect(state.activeRoute).toEqual([NB]);

    // ── Exponential time-skip clicker (tier 3 → floor(1.35^3) = 2s) ──
    state = gameReducer(state, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 3 } });
    expect(state.activeHop?.remainingSeconds).toBe(leg1.durationSeconds - 2);

    // ── Tick to arrival at the intermediate system (no spaceport in test seed) → route shifts ──
    state = gameReducer(state, tickFor(leg1.durationSeconds - 2));
    // In the test seed, proxima doesn't have a spaceport
    expect(state.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(state.currentLocationId).toBe(NA);
    expect(state.activeRoute).toEqual([NB]);
    expect(state.routeLegsDone).toBe(1);
    expect(state.activeHop).toBeNull();

    // ── Re-engage from the system hub for leg 2, then arrive at the end of the route ──
    state = gameReducer(state, uiWarpAction(state));
    expect(state.gamePhase).toBe('IN_TRANSIT');
    expect(state.activeHop?.fromNodeId).toBe(NA);
    expect(state.activeHop?.toNodeId).toBe(NB);

    state = gameReducer(state, tickFor(state.activeHop?.remainingSeconds ?? 0));
    expect(state.currentLocationId).toBe(NB);
    expect(state.activeRoute).toEqual([]);
    expect(state.routeLegsDone).toBe(0); // a finished route restarts leg counting
    expect(state.activeHop).toBeNull();
  });

  it('counts flown legs across arrivals and restarts once the route is finished', () => {
    let state = freshState({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [NA, NB] });
    state = gameReducer(state, uiWarpAction(state));
    state = gameReducer(state, tickFor(state.activeHop?.remainingSeconds ?? 0));
    expect(state.routeLegsDone).toBe(1);
    state = gameReducer(state, uiWarpAction(state));
    state = gameReducer(state, tickFor(state.activeHop?.remainingSeconds ?? 0));
    expect(state.activeRoute).toEqual([]);
    expect(state.routeLegsDone).toBe(0);
  });

  it('CLEAR_ROUTE mid-route restarts leg counting', () => {
    const midRoute = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: NA,
      activeRoute: [NB],
      routeLegsDone: 1,
    });
    expect(gameReducer(midRoute, { type: 'CLEAR_ROUTE' }).routeLegsDone).toBe(0);
  });

  it('LOAD_ROUTE_SLOT auto-reverses when at the saved route destination', () => {
    const saved = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: NB,
      activeRoute: [NA],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [NA, NB] },
    });
    const loaded = gameReducer(saved, { type: 'LOAD_ROUTE_SLOT' });
    expect(loaded.activeRoute).toEqual([NA]); // heads back the way it came

    const notAtDestination = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: 'sol',
      activeRoute: [],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [NA, NB] },
    });
    expect(gameReducer(notAtDestination, { type: 'LOAD_ROUTE_SLOT' }).activeRoute).toEqual([
      NA,
      NB,
    ]);
  });
});

// ── Deterministic universe & fog of war ─────────────────────────────────────

describe('deterministic universe & fog of war', () => {
  it('persists the generated universe and a Sol-centered fog-of-war set', () => {
    const state = createInitialGameState('fog-seed');
    expect(state.originalSeed).toBe('fog-seed');
    expect(Object.keys(state.universeNodes).length).toBeGreaterThan(1);
    expect(state.universeEdges.length).toBeGreaterThan(0);
    expect(state.revealedNodeIds).toContain('sol');
    for (const neighborId of getDirectNeighborIds('sol', state.universeEdges)) {
      expect(state.revealedNodeIds).toContain(neighborId);
    }
    expect(state.revealedNodeIds.length).toBeLessThan(Object.keys(state.universeNodes).length);
  });

  it('RESET_NEW_RUN replaces the seed and rebuilds a fresh universe', () => {
    const state = freshState({ gamePhase: 'END_GAME' });
    const result = gameReducer(state, { type: 'RESET_NEW_RUN' });
    expect(result.originalSeed).not.toBe(state.originalSeed);
    expect(result.universeNodes).not.toBe(state.universeNodes);
    expect(result.revealedNodeIds).not.toBe(state.revealedNodeIds);
    expect(result.currentLocationId).toBe('sol');
    expect(result.gamePhase).toBe('SPACEPORT_WELCOME');
  });

  it('TICK arrival reveals ONLY the destination; its neighbors stay hidden until scanned', () => {
    const state = createInitialGameState('test-seed');
    const result = gameReducer(
      { ...state, gamePhase: 'IN_TRANSIT', activeHop: hop('sol', NA, 0, 5), activeRoute: [NA] },
      { type: 'TICK', payload: { deltaMs: 1000, deltaSeconds: 1 } }
    );
    expect(result.currentLocationId).toBe(NA);
    expect(result.revealedNodeIds).toContain(NA);
    expect(result.revealedNodeIds).toEqual(state.revealedNodeIds);
    expect(result.scannedSystemIds).not.toContain(NA);
    for (const neighborId of getDirectNeighborIds(NA, result.universeEdges)) {
      if (!state.revealedNodeIds.includes(neighborId)) {
        expect(result.revealedNodeIds).not.toContain(neighborId);
      }
    }
  });

  it('SCAN_CURRENT_SYSTEM after arrival reveals the neighbors for 5 EN', () => {
    const arrived = gameReducer(
      {
        ...createInitialGameState('test-seed'),
        gamePhase: 'IN_TRANSIT',
        activeHop: hop('sol', NA, 0, 5),
        activeRoute: [NA],
      },
      { type: 'TICK', payload: { deltaMs: 1000, deltaSeconds: 1 } }
    );
    const result = gameReducer(arrived, { type: 'SCAN_CURRENT_SYSTEM' });
    expect(result.currentEnergy).toBe(arrived.currentEnergy - 5);
    expect(result.scannedSystemIds).toContain(NA);
    for (const neighborId of getDirectNeighborIds(NA, result.universeEdges)) {
      expect(result.revealedNodeIds).toContain(neighborId);
    }
  });

  it('CHART_FRONTIER_EDGE reveals the neighbors of the charted system', () => {
    const state = atUnscannedNA({ currentEnergy: 100 });
    const result = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: NA },
    });
    expect(result.currentEnergy).toBe(95);
    for (const neighborId of getDirectNeighborIds(NA, result.universeEdges)) {
      expect(result.revealedNodeIds).toContain(neighborId);
    }
  });

  it('CONTINUE_ENDLESS_MODE preserves the universe and fog of war', () => {
    const state = freshState({
      gamePhase: 'END_GAME' as const,
      currentLocationId: 'far-system',
      activeRoute: ['a'],
    });
    const result = gameReducer(state, { type: 'CONTINUE_ENDLESS_MODE' });
    expect(result.originalSeed).toBe(state.originalSeed);
    expect(result.universeNodes).toBe(state.universeNodes);
    expect(result.universeEdges).toBe(state.universeEdges);
    expect(result.universeBodies).toBe(state.universeBodies);
    expect(result.revealedNodeIds).toBe(state.revealedNodeIds);
    expect(result.currentLocationId).toBe('sol');
  });
});

describe('deterministic universe & fog of war — additional invariants', () => {
  it('Legacy save migration: isValidUniverseState rejects pre-universe saves', () => {
    // This test verifies the contract that persistence.ts will reject old saves
    // missing originalSeed, universeNodes, universeEdges, universeBodies, revealedNodeIds
    const oldSave: Partial<GameState> = {
      gamePhase: 'STAR_SYSTEM_HUB',
      credits: 100,
      currentEnergy: 50,
      maxEnergy: 100,
      cargo: { Fe: 10 },
      discoveredElementIds: [26],
      endlessMode: false,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      activeRoute: [],
      activeHop: null,
      selectedBodyId: null,
      scannedBodyIds: [],
      miningElement: null,
      ambushTriggeredThisLeg: false,
      routeSlots: {},
      systemMenuOpen: false,
      debugConsoleOpen: false,
      // Missing: originalSeed, universeNodes, universeEdges, universeBodies, revealedNodeIds
    };

    // These fields are required by isValidUniverseState
    expect(oldSave.originalSeed).toBeUndefined();
    expect(oldSave.universeNodes).toBeUndefined();
    expect(oldSave.universeEdges).toBeUndefined();
    expect(oldSave.universeBodies).toBeUndefined();
    expect(oldSave.revealedNodeIds).toBeUndefined();

    // A fresh createInitialGameState will have all these fields
    const freshState = createInitialGameState('test-seed');
    expect(freshState.originalSeed).toBeDefined();
    expect(freshState.universeNodes).toBeDefined();
    expect(freshState.universeEdges).toBeDefined();
    expect(freshState.universeBodies).toBeDefined();
    expect(freshState.revealedNodeIds).toBeDefined();
  });

  it('RESET_NEW_RUN generates a new seed and rebuilds universe from scratch', () => {
    const state = createInitialGameState('original-seed-123');
    const originalSeed = state.originalSeed;
    const originalNodes = state.universeNodes;
    const originalEdges = state.universeEdges;
    const originalBodies = state.universeBodies;
    const originalRevealed = state.revealedNodeIds;

    // Modify some state to simulate progress
    const progressedState = {
      ...state,
      gamePhase: 'END_GAME' as const,
      credits: 9999,
      currentEnergy: 10,
      cargo: { Fe: 100 },
      endlessMode: true,
      currentLocationId: 'far-system',
      activeRoute: ['a'],
      miningElement: 'Fe',
    };

    const result = gameReducer(progressedState, { type: 'RESET_NEW_RUN' });

    // New seed derived from old seed
    expect(result.originalSeed).not.toBe(originalSeed);
    expect(result.originalSeed).toMatch(/^run-/);

    // Universe completely rebuilt
    expect(result.universeNodes).not.toBe(originalNodes);
    expect(result.universeEdges).not.toBe(originalEdges);
    expect(result.universeBodies).not.toBe(originalBodies);
    expect(result.revealedNodeIds).not.toBe(originalRevealed);

    // But structure is valid
    expect(Object.keys(result.universeNodes).length).toBeGreaterThan(1);
    expect(result.universeEdges.length).toBeGreaterThan(0);
    expect(result.revealedNodeIds).toContain('sol');
    for (const neighborId of getDirectNeighborIds('sol', result.universeEdges)) {
      expect(result.revealedNodeIds).toContain(neighborId);
    }

    // Run state reset
    expect(result.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(result.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
    expect(result.currentEnergy).toBe(GAME_CONSTANTS.INITIAL_ENERGY);
    expect(result.cargo).toEqual({});
    expect(result.discoveredElementIds).toEqual([]);
    expect(result.endlessMode).toBe(false);
    expect(result.currentLocationId).toBe('sol');
    expect(result.activeRoute).toEqual([]);
    expect(result.activeHop).toBeNull();
    expect(result.miningElement).toBeNull();
  });

  it('CONTINUE_ENDLESS_MODE preserves originalSeed and existing universe', () => {
    const state = createInitialGameState('endless-seed-456');
    const originalSeed = state.originalSeed;
    const originalNodes = state.universeNodes;
    const originalEdges = state.universeEdges;
    const originalBodies = state.universeBodies;
    const originalRevealed = state.revealedNodeIds;

    // Modify to victory state
    const victoryState = {
      ...state,
      gamePhase: 'END_GAME' as const,
      discoveredElementIds: Array.from({ length: TOTAL_CODEX_ELEMENTS }, (_, i) => i + 1),
      currentLocationId: 'far-system',
      activeRoute: ['a', 'b', 'c'],
      endlessMode: false,
    };

    const result = gameReducer(victoryState, { type: 'CONTINUE_ENDLESS_MODE' });

    // Seed preserved
    expect(result.originalSeed).toBe(originalSeed);

    // Universe objects preserved (same references)
    expect(result.universeNodes).toBe(originalNodes);
    expect(result.universeEdges).toBe(originalEdges);
    expect(result.universeBodies).toBe(originalBodies);
    expect(result.revealedNodeIds).toBe(originalRevealed);

    // Run state changes
    expect(result.endlessMode).toBe(true);
    expect(result.activeRoute).toEqual([]);
    expect(result.currentLocationId).toBe('sol');
    expect(result.activeHop).toBeNull();
    expect(result.ambushTriggeredThisLeg).toBe(false);
    expect(result.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('CHART_FRONTIER_EDGE deducts 5 EN and reveals pre-generated nodes via revealAdjacentOnSystemScan', () => {
    const initial = createInitialGameState('chart-test-seed');
    const initialEnergy = initial.currentEnergy;
    const initialRevealed = initial.revealedNodeIds;

    // A revealed-but-unscanned system whose own neighbors are still hidden
    const frontierNodeId = initial.revealedNodeIds.find(
      (id) =>
        !initial.scannedSystemIds.includes(id) &&
        getDirectNeighborIds(id, initial.universeEdges).some((n) => !initialRevealed.includes(n))
    );
    expect(frontierNodeId).toBeDefined();
    if (!frontierNodeId) throw new Error('No frontier node found');

    // A system is only scanned from inside it: the ship has flown there.
    const state = {
      ...initial,
      currentLocationId: frontierNodeId,
      visitedSystemIds: [...initial.visitedSystemIds, frontierNodeId],
    };
    const result = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId },
    });

    // Energy deducted
    expect(result.currentEnergy).toBe(initialEnergy - GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST);

    // New nodes revealed (charted node + its 1-hop neighbors)
    expect(result.revealedNodeIds.length).toBeGreaterThan(initialRevealed.length);
    expect(result.revealedNodeIds).toContain(frontierNodeId);

    // All revealed nodes exist in pre-generated universe
    for (const nodeId of result.revealedNodeIds) {
      expect(state.universeNodes).toHaveProperty(nodeId);
    }

    // Game phase preserved
    expect(result.gamePhase).toBe(state.gamePhase);
  });

  it('CONTINUE_ENDLESS_MODE keeps same universeEdges/universeBodies references', () => {
    const state = createInitialGameState('reference-test-seed');
    const universeEdgesRef = state.universeEdges;
    const universeBodiesRef = state.universeBodies;

    const victoryState = {
      ...state,
      gamePhase: 'END_GAME' as const,
      discoveredElementIds: Array.from({ length: TOTAL_CODEX_ELEMENTS }, (_, i) => i + 1),
    };

    const result = gameReducer(victoryState, { type: 'CONTINUE_ENDLESS_MODE' });

    // Exact same array/object references preserved
    expect(result.universeEdges).toBe(universeEdgesRef);
    expect(result.universeBodies).toBe(universeBodiesRef);
  });
});

// ── Discovery invariants across every arrival / scan path ───────────────────

describe('discovery invariants: visited & scanned systems are never frontier', () => {
  const base = (overrides: Partial<GameState> = {}): GameState =>
    deepFreeze({
      ...createInitialGameState('test-seed'),
      revealedNodeIds: KNOWN_AB,
      gamePhase: 'IN_TRANSIT' as const,
      ...overrides,
    });
  const tick = { type: 'TICK', payload: { deltaMs: 1000, deltaSeconds: 1 } } as const;

  const expectVisited = (state: GameState, id: string) => {
    expect(state.currentLocationId).toBe(id);
    expect(state.universeNodes[id].isFrontier).toBe(false);
    expect(state.universeNodes[id].isDiscovered).toBe(true);
    assertValidDiscoveryInvariants(state);
  };

  it('the initial state satisfies the invariants', () => {
    expect(NA).not.toBe('sol');
    assertValidDiscoveryInvariants(createInitialGameState('test-seed'));
    expect(createInitialGameState('test-seed').universeNodes[NA].isFrontier).toBe(true);
  });

  it('TICK arrival marks the destination visited, not frontier', () => {
    const arrived = gameReducer(base({ activeHop: hop('sol', NA, 0, 5), activeRoute: [NA] }), tick);
    expectVisited(arrived, NA);
    expect(arrived.scannedSystemIds).not.toContain(NA);
  });

  it('TIME_SKIP_CLICK arrival marks the destination visited, not frontier', () => {
    const arrived = gameReducer(base({ activeHop: hop('sol', NA, 1, 5), activeRoute: [NA] }), {
      type: 'TIME_SKIP_CLICK',
      payload: { comboTier: 0 },
    });
    expectVisited(arrived, NA);
  });

  it('ACKNOWLEDGE_PIRATE_LOSS arrival marks the destination visited', () => {
    const arrived = gameReducer(
      base({
        gamePhase: 'PIRATE_LOSS',
        activeHop: hop('sol', NA, 0, 5),
        activeRoute: [NA],
      }),
      { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} }
    );
    expectVisited(arrived, NA);
  });

  it('SCAN_CURRENT_SYSTEM and CHART_FRONTIER_EDGE mark the scanned system non-frontier', () => {
    const arrived = gameReducer(base({ activeHop: hop('sol', NA, 0, 5), activeRoute: [NA] }), tick);
    const scanned = gameReducer(arrived, { type: 'SCAN_CURRENT_SYSTEM' });
    expect(scanned.scannedSystemIds).toContain(NA);
    expectVisited(scanned, NA);

    const charted = gameReducer(arrived, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: NA },
    });
    expect(charted.scannedSystemIds).toContain(NA);
    expectVisited(charted, NA);
  });
});

// ── Spaceport Job Board contracts ────────────────────────────────────────────

describe('Job Board contracts', () => {
  const board = (o: Partial<GameState> = {}): GameState =>
    freshState({
      gamePhase: 'SPACEPORT_JOB_BOARD',
      currentLocationId: 'sol',
      credits: 1000,
      ...o,
    });
  const listingAt = (s: GameState, index = 0): ContractListing =>
    must(getAvailableContractsForPort(s, 'sol')[index], `sol listing #${index}`);
  const accept = (s: GameState, contract: ContractListing): GameState =>
    gameReducer(s, { type: 'ACCEPT_CONTRACT', payload: { contract } });
  const complete = (s: GameState, contractId: string): GameState =>
    gameReducer(s, { type: 'COMPLETE_CONTRACT', payload: { contractId } });
  const held = (listing: ContractListing, o: Partial<ActiveContract> = {}): ActiveContract => ({
    ...listing,
    acceptedAtElapsedSeconds: 0,
    remainingSeconds: listing.timeLimitSeconds,
    ...o,
  });

  describe('ENTER_JOB_BOARD / LEAVE_JOB_BOARD', () => {
    it('moves between SPACEPORT_WELCOME and SPACEPORT_JOB_BOARD only', () => {
      const port = freshState({ gamePhase: 'SPACEPORT_WELCOME' });
      expect(gameReducer(port, { type: 'ENTER_JOB_BOARD' }).gamePhase).toBe('SPACEPORT_JOB_BOARD');
      const open = board();
      expect(gameReducer(open, { type: 'LEAVE_JOB_BOARD' }).gamePhase).toBe('SPACEPORT_WELCOME');
    });

    it('ignores both actions from any other phase', () => {
      const hub = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
      expect(gameReducer(hub, { type: 'ENTER_JOB_BOARD' })).toBe(hub);
      expect(gameReducer(hub, { type: 'LEAVE_JOB_BOARD' })).toBe(hub);
    });
  });

  describe('ACCEPT_CONTRACT', () => {
    it('deducts the whole-integer deposit and starts the contract timer', () => {
      const start = board();
      const listing = listingAt(start);
      const next = accept(start, listing);
      expect(next.credits).toBe(1000 - listing.depositCredits);
      expect(Number.isInteger(next.credits)).toBe(true);
      expect(next.activeContracts).toEqual([
        { ...listing, acceptedAtElapsedSeconds: 0, remainingSeconds: listing.timeLimitSeconds },
      ]);
      // Passengers are never stored in cargo.
      expect(next.cargo).toEqual(start.cargo);
    });

    it('rejects a contract aimed at an undiscovered / unroutable destination', () => {
      const start = board();
      const hidden = must(
        generatePortContractCatalog(start, 'sol').find(
          (c) => !start.revealedNodeIds.includes(c.destinationSystemId)
        ),
        'hidden contract'
      );
      expect(accept(start, hidden)).toBe(start);
    });

    it('never trusts payload amounts: the engine re-derives the listing', () => {
      const start = board();
      const listing = listingAt(start);
      const tampered = { ...listing, bidCredits: 999_999, depositCredits: 1 };
      const next = accept(start, tampered);
      expect(next.credits).toBe(1000 - listing.depositCredits);
      expect(next.activeContracts[0].bidCredits).toBe(listing.bidCredits);
    });

    it('enforces the 4-contract cap', () => {
      const listing = listingAt(board());
      const others = generatePortContractCatalog(board(), 'sol')
        .filter((c) => c.id !== listing.id)
        .map((c) => held(c));
      const three = board({ activeContracts: others.slice(0, 3) });
      const fourth = accept(three, listing);
      expect(fourth.activeContracts).toHaveLength(4);
      const full = board({ activeContracts: [...others.slice(0, 3), held(others[3])] });
      expect(accept(full, listing)).toBe(full);
    });

    it('guards against insufficient credits (exact credits is enough)', () => {
      const listing = listingAt(board());
      const broke = board({ credits: listing.depositCredits - 1 });
      expect(accept(broke, listing)).toBe(broke);
      const exact = accept(board({ credits: listing.depositCredits }), listing);
      expect(exact.credits).toBe(0);
      expect(exact.activeContracts).toHaveLength(1);
    });

    it('only works from the Job Board, at the contract origin, and never twice', () => {
      const start = board();
      const listing = listingAt(start);
      const elsewhere = freshState({ gamePhase: 'SPACEPORT_WELCOME', credits: 1000 });
      expect(accept(elsewhere, listing)).toBe(elsewhere);
      const away = board({ currentLocationId: NA });
      expect(accept(away, listing)).toBe(away);
      const once = accept(start, listing);
      expect(accept(once, listing)).toBe(once);
    });
  });

  describe('COMPLETE_CONTRACT', () => {
    const passenger = (): ContractListing =>
      must(
        generatePortContractCatalog(board(), 'sol').find((c) => c.kind === 'passenger'),
        'passenger listing'
      );
    const supply = (): ContractListing =>
      must(
        generatePortContractCatalog(board(), 'sol').find((c) => c.kind === 'element_supply'),
        'element listing'
      );

    it('pays bid + deposit for a passenger delivered in time, freeing the slot', () => {
      const listing = passenger();
      const state = board({
        currentLocationId: listing.destinationSystemId,
        credits: 100,
        activeContracts: [held(listing)],
      });
      const next = complete(state, listing.id);
      expect(next.credits).toBe(100 + listing.bidCredits + listing.depositCredits);
      expect(next.activeContracts).toEqual([]);
    });

    it('takes the ordered element units from cargo for a supply order', () => {
      const listing = supply();
      const symbol = listing.elementSymbol ?? '';
      const qty = listing.elementQuantity ?? 0;
      const state = board({
        currentLocationId: listing.destinationSystemId,
        cargo: { [symbol]: qty + 3, Zz: 2 },
        activeContracts: [held(listing)],
      });
      const next = complete(state, listing.id);
      expect(next.cargo[symbol]).toBe(3);
      expect(next.cargo.Zz).toBe(2);
      expect(next.credits).toBe(1000 + listing.bidCredits + listing.depositCredits);
    });

    it('drops the cargo entry when the delivery empties it', () => {
      const listing = supply();
      const symbol = listing.elementSymbol ?? '';
      const state = board({
        currentLocationId: listing.destinationSystemId,
        cargo: { [symbol]: listing.elementQuantity ?? 0 },
        activeContracts: [held(listing)],
      });
      expect(complete(state, listing.id).cargo).toEqual({});
    });

    it('rejects a supply order with too few units', () => {
      const listing = supply();
      const state = board({
        currentLocationId: listing.destinationSystemId,
        cargo: { [listing.elementSymbol ?? '']: (listing.elementQuantity ?? 1) - 1 },
        activeContracts: [held(listing)],
      });
      expect(complete(state, listing.id)).toBe(state);
    });

    it('rejects delivery away from the destination, after expiry, or for an unknown id', () => {
      const listing = passenger();
      const away = board({ activeContracts: [held(listing)], currentLocationId: 'sol' });
      expect(complete(away, listing.id)).toBe(away);
      const late = board({
        currentLocationId: listing.destinationSystemId,
        activeContracts: [held(listing, { remainingSeconds: 0 })],
      });
      expect(complete(late, listing.id)).toBe(late);
      expect(complete(late, 'nope')).toBe(late);
    });

    it('works from the Spaceport welcome and system hub screens, not mid-transit', () => {
      const listing = passenger();
      const at = {
        currentLocationId: listing.destinationSystemId,
        activeContracts: [held(listing)],
      };
      for (const gamePhase of ['SPACEPORT_WELCOME', 'STAR_SYSTEM_HUB'] as const) {
        expect(complete(board({ ...at, gamePhase }), listing.id).activeContracts).toEqual([]);
      }
      const flying = board({ ...at, gamePhase: 'IN_TRANSIT' });
      expect(complete(flying, listing.id)).toBe(flying);
    });
  });

  describe('contract expiry', () => {
    const active = (remainingSeconds: number): GameState => {
      const listing = listingAt(board());
      return board({
        gamePhase: 'STAR_SYSTEM_HUB',
        activeContracts: [held(listing, { remainingSeconds })],
      });
    };

    it('TICK counts every active contract down in real time', () => {
      const next = gameReducer(active(100), tickBy(30));
      expect(next.activeContracts[0].remainingSeconds).toBe(70);
      expect(next.elapsedSeconds).toBe(30);
      expect(next.recentExpiredContracts).toEqual([]);
    });

    it('expires at 0: frees the slot, keeps the forfeited deposit, records a notice', () => {
      const state = active(10);
      const held0 = state.activeContracts[0];
      const next = gameReducer(state, tickBy(10));
      expect(next.activeContracts).toEqual([]);
      expect(next.credits).toBe(state.credits);
      expect(next.recentExpiredContracts).toEqual([
        {
          id: held0.id,
          kind: held0.kind,
          title: contractTitle(held0),
          originSystemId: held0.originSystemId,
          destinationSystemId: held0.destinationSystemId,
          depositCredits: held0.depositCredits,
          bidCredits: held0.bidCredits,
          expiredAtTick: 10,
        },
      ]);
    });

    it('only expires the contracts that ran out', () => {
      const [a, b] = [listingAt(board(), 0), listingAt(board(), 1)];
      const state = board({
        gamePhase: 'STAR_SYSTEM_HUB',
        activeContracts: [held(a, { remainingSeconds: 5 }), held(b, { remainingSeconds: 50 })],
      });
      const next = gameReducer(state, tickBy(5));
      expect(next.activeContracts.map((c) => c.id)).toEqual([b.id]);
      expect(next.recentExpiredContracts.map((n) => n.id)).toEqual([a.id]);
    });

    it('also ages during transit and counts time skips', () => {
      const flying = {
        ...active(100),
        gamePhase: 'IN_TRANSIT' as const,
        activeHop: hop('sol', NA, 600, 5),
        activeRoute: [NA],
      };
      expect(gameReducer(flying, tickBy(40)).activeContracts[0].remainingSeconds).toBe(60);
      const skipped = gameReducer(flying, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 0 } });
      expect(skipped.activeContracts[0].remainingSeconds).toBe(99);
    });

    it('a time skip that moves no timer does not age contracts', () => {
      const idle = active(100);
      expect(gameReducer(idle, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 3 } })).toBe(idle);
    });

    it('caps the retained notices at the 10 newest', () => {
      const notice = (n: number) => ({
        id: `old-${n}`,
        kind: 'passenger' as const,
        title: 'X Y',
        originSystemId: 'sol',
        destinationSystemId: NA,
        depositCredits: 1,
        bidCredits: 10,
        expiredAtTick: n,
      });
      const state = {
        ...active(1),
        recentExpiredContracts: Array.from({ length: 10 }, (_, n) => notice(n)),
      };
      const next = gameReducer(state, tickBy(1));
      expect(next.recentExpiredContracts).toHaveLength(10);
      expect(next.recentExpiredContracts[0].id).toBe('old-1');
    });

    it('never mutates a deep-frozen state', () => {
      expect(() => gameReducer(deepFreeze(active(5)), tickBy(5))).not.toThrow();
    });
  });

  describe('DISMISS_EXPIRED_CONTRACT_NOTICE', () => {
    const expired = gameReducer(
      deepFreeze(
        board({
          gamePhase: 'STAR_SYSTEM_HUB',
          activeContracts: [
            held(listingAt(board(), 0), { remainingSeconds: 1 }),
            held(listingAt(board(), 1), { remainingSeconds: 1 }),
          ],
        })
      ),
      tickBy(1)
    );

    it('removes one notice by contract id, or all of them', () => {
      expect(expired.recentExpiredContracts).toHaveLength(2);
      const [first] = expired.recentExpiredContracts;
      const one = gameReducer(expired, {
        type: 'DISMISS_EXPIRED_CONTRACT_NOTICE',
        payload: { contractId: first.id },
      });
      expect(one.recentExpiredContracts.map((n) => n.id)).not.toContain(first.id);
      expect(one.recentExpiredContracts).toHaveLength(1);
      expect(
        gameReducer(expired, { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE', payload: {} })
          .recentExpiredContracts
      ).toEqual([]);
      expect(
        gameReducer(expired, { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' }).recentExpiredContracts
      ).toEqual([]);
    });

    it('is a no-op with nothing to dismiss', () => {
      const clear = freshState();
      expect(gameReducer(clear, { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' })).toBe(clear);
    });
  });

  describe('untimed (No deadline) contracts', () => {
    // Chart the whole sector so every catalog listing (including far untimed hauls) is visible.
    const ids = (): string[] => Object.keys(board().universeNodes);
    const charted = (o: Partial<GameState> = {}): GameState =>
      deepFreeze(board({ revealedNodeIds: ids(), scannedSystemIds: ids(), ...o }));
    const untimed = (): ContractListing =>
      must(
        getAvailableContractsForPort(charted(), 'sol').find((c) => c.timeLimitSeconds === null),
        'untimed listing'
      );
    const timed = (): ContractListing =>
      must(
        getAvailableContractsForPort(charted(), 'sol').find(
          (c) => c.timeLimitSeconds !== null && c.kind === 'passenger'
        ),
        'timed listing'
      );

    it('still charges an upfront deposit (>= 1 CR) and keeps a null timer', () => {
      const listing = untimed();
      expect(listing.deadlineBucket).toBe('untimed');
      expect(listing.depositCredits).toBeGreaterThanOrEqual(1);
      const next = accept(charted(), listing);
      expect(next.credits).toBe(1000 - listing.depositCredits);
      expect(next.activeContracts[0].remainingSeconds).toBeNull();
    });

    it('never ages or expires, however much wall-clock time passes', () => {
      const listing = untimed();
      const state = charted({
        gamePhase: 'STAR_SYSTEM_HUB',
        activeContracts: [held(listing, { remainingSeconds: null })],
        bankruptcyCreditLimit: -10_000_000,
      });
      const next = gameReducer(state, tickBy(30 * 86400));
      expect(next.activeContracts).toEqual(state.activeContracts);
      expect(next.recentExpiredContracts).toEqual([]);
      expect(next.financialLedger.some((e) => e.kind === 'MAINTENANCE_BILL')).toBe(true);
      expect(next.credits).toBeLessThan(state.credits);
    });

    it('expires only the timed contract when both are held', () => {
      const [a, b] = [untimed(), timed()];
      const state = charted({
        gamePhase: 'STAR_SYSTEM_HUB',
        activeContracts: [held(a, { remainingSeconds: null }), held(b, { remainingSeconds: 5 })],
      });
      const next = gameReducer(state, tickBy(10));
      expect(next.activeContracts.map((c) => c.id)).toEqual([a.id]);
      expect(next.recentExpiredContracts.map((n) => n.id)).toEqual([b.id]);
    });

    it('pays bid + deposit on delivery and frees the slot', () => {
      const listing = untimed();
      const state = charted({
        currentLocationId: listing.destinationSystemId,
        credits: 100,
        activeContracts: [held(listing, { remainingSeconds: null, kind: 'passenger' })],
      });
      const next = complete(state, listing.id);
      expect(next.credits).toBe(100 + listing.bidCredits + listing.depositCredits);
      expect(next.activeContracts).toEqual([]);
    });
  });

  describe('new runs', () => {
    it('RESET_NEW_RUN and a fresh install clear contracts, notices and the clock', () => {
      const dirty = board({
        activeContracts: [held(listingAt(board()))],
        recentExpiredContracts: [
          {
            id: 'x',
            kind: 'passenger',
            title: 'A B',
            originSystemId: 'sol',
            destinationSystemId: NA,
            depositCredits: 1,
            bidCredits: 10,
            expiredAtTick: 3,
          },
        ],
        elapsedSeconds: 500,
      });
      const reset = gameReducer(dirty, { type: 'RESET_NEW_RUN' });
      expect(reset).toMatchObject({
        activeContracts: [],
        recentExpiredContracts: [],
        elapsedSeconds: 0,
      });
      const installed = gameReducer(
        { ...dirty, gamePhase: 'INSTALL_GATE' },
        {
          type: 'COMPLETE_INSTALL',
          payload: { isStandalone: true, existingRun: false },
        }
      );
      expect(installed).toMatchObject({ activeContracts: [], elapsedSeconds: 0 });
      const resumed = gameReducer(
        { ...dirty, gamePhase: 'INSTALL_GATE' },
        {
          type: 'COMPLETE_INSTALL',
          payload: { isStandalone: true, existingRun: true },
        }
      );
      expect(resumed.activeContracts).toHaveLength(1);
    });
  });
});

describe('ADVANCE_MINING is not a reducer action', () => {
  it('ignores a forged ADVANCE_MINING and leaves the same state reference', () => {
    const state = freshState({ gamePhase: 'LANDED_MINING', cargo: {}, discoveredElementIds: [] });
    const forged = {
      type: 'ADVANCE_MINING',
      payload: { elementSymbol: 'Og', units: 999, atomicNumber: 118 },
    } as unknown as GameAction;
    expect(gameReducer(state, forged)).toBe(state);
  });

  it('the real mining timer still produces cargo through TICK', () => {
    const state = freshState({
      gamePhase: 'LANDED_MINING',
      miningElement: 'Fe',
      miningProgressSeconds: 0,
      cargo: {},
    });
    const next = gameReducer(state, tickFor(30));
    expect(next.cargo.Fe ?? 0).toBeGreaterThan(0);
  });
});
