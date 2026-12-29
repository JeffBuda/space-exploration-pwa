/**
 * Bottom-Up Engine Pass 1 — exhaustive state, transition & invariant suite.
 *
 * Exercises every `GamePhase`, every `GameAction` branch/guard, and the global
 * state invariants across `gameStateMachine.ts`, `.transitions.ts`, `.orbits.ts`
 * and `universeGenerator.ts`.
 *
 * Rules honoured here:
 *  - Pure engine only: no React / DOM imports, no `Date.now()` / `Math.random()`.
 *  - Every reducer input is recursively frozen so any mutation throws.
 *  - Deterministic seed + explicit numeric inputs only.
 *  - Global invariants are asserted after EVERY reducer step (see `reduce`).
 */
import { afterAll, describe, expect, it } from 'vitest';
import {
  createInitialGameState,
  type GameAction,
  type GamePhase,
  type GameState,
} from './gameStateMachine';
import { INITIAL_PYBOT_SLICE } from './gameStateMachine.pybot';
import {
  COLONY_CONSTANTS,
  GAME_CONSTANTS,
  PIRATE_EMPTY_HOLD_ENERGY_PENALTY,
  SAVED_COURSE_SLOT_ID,
  TOTAL_CODEX_ELEMENTS,
} from './constants';
import { INITIAL_MINIGAMES } from './gameStateMachine.minigames';
import { landerContext } from '@/minigames/mining-probe-lander/def';
import { MINIGAME_DEFS } from '@/minigames';
import { crashProbe, landProbe } from '@/test/lander';
import { loseScan, winActiveScan } from '@/test/scanBody';
import { winAmbush } from '@/test/pirateHelpers';
import { portQuote } from '@/test/portQuote';
import { mineUnits } from '@/test/mineUnits';
import { computePirateToll } from './pirates';
import { uiFirstLeg, uiWarpAction } from '@/test/warpAction';
import { marketAt } from './portMarkets';
import { lookup } from '@/lib/records';
import { FULL_PERIODIC_ELEMENTS } from './universeElements';
import { generateUniverseFromSeed } from './universeGenerator';
import {
  getDirectNeighborIds,
  getKnownUniverseSubgraph,
  revealAdjacentOnSystemScan,
  revealArrivedSystemOnly,
} from './starMapDiscovery';
import { getAvailableContractsForPort } from './contractEngine';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { ALL_PHASES, assertGameInvariants, hasDuplicates } from '@/test/stateInvariants';
import {
  BASE,
  INVARIANTS_SEED,
  KNOWN_AB,
  LANDER_STATE,
  NODE_A,
  NODE_B,
  NO_PORT_NODE,
  PHASE_STATES,
  PORT_NODE,
  SOL_BODY,
  UNREVEALED_NODE,
  FAR_BODY,
  hop,
  landing,
  make,
  mining,
  must,
  orbiting,
  range,
  transit,
  NODE_IDS,
} from '@/test/phaseStates';

// ═════════════════════════════════════════════════════════════════════════════
// Harness
// ═════════════════════════════════════════════════════════════════════════════

const SEED = INVARIANTS_SEED;

type ActionType = GameAction['type'];
type ActionOf<K extends ActionType> = Extract<GameAction, { type: K }>;

// ── Reducer wrappers ────────────────────────────────────────────────────────

/** Freeze input → reduce → assert invariants. Does not record coverage. */
function reduce(state: GameState, action: GameAction): GameState {
  const next = gameReducer(deepFreeze(state), action);
  assertGameInvariants(next, action.type);
  return next;
}

const exercised = new Set<ActionType>();

/** Same as `reduce`, but records the action type in the coverage ledger. */
function run(state: GameState, action: GameAction): GameState {
  exercised.add(action.type);
  return reduce(state, action);
}

/** Apply actions in order, asserting invariants after each step. */
function runAll(state: GameState, actions: readonly GameAction[]): GameState {
  return actions.reduce<GameState>((acc, action) => run(acc, action), state);
}

/** One representative, valid payload per action (typed exhaustively). */
const SAMPLE_ACTIONS: { [K in ActionType]: ActionOf<K> } = {
  COMPLETE_INSTALL: {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: true },
  },
  SELECT_BODY: { type: 'SELECT_BODY', payload: { bodyId: SOL_BODY.body.id } },
  ENTER_SPACEPORT: { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } },
  ESTABLISH_COLONY: { type: 'ESTABLISH_COLONY', payload: { bodyId: SOL_BODY.body.id } },
  ENGAGE_WARP: { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 5, firstLegSeconds: 60 } },
  ENTER_MARKET: { type: 'ENTER_MARKET' },
  UNDOCK_TO_ORBIT: { type: 'UNDOCK_TO_ORBIT' },
  LEAVE_MARKET: { type: 'LEAVE_MARKET' },
  ENTER_JOB_BOARD: { type: 'ENTER_JOB_BOARD' },
  LEAVE_JOB_BOARD: { type: 'LEAVE_JOB_BOARD' },
  ENTER_BANK: { type: 'ENTER_BANK' },
  LEAVE_BANK: { type: 'LEAVE_BANK' },
  TAKE_LOAN: { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } },
  PAYOFF_LOAN: { type: 'PAYOFF_LOAN', payload: { loanId: 'no-such-loan' } },
  ACCEPT_CONTRACT: {
    type: 'ACCEPT_CONTRACT',
    payload: {
      contract: {
        id: 'job-sol-0',
        kind: 'passenger',
        distanceTier: 'local',
        deadlineBucket: 'session',
        passengerName: 'Test Pilot',
        originSystemId: 'sol',
        destinationSystemId: NODE_B,
        hopCount: 1,
        timeLimitSeconds: 600,
        bidCredits: 200,
        depositCredits: 20,
      },
    },
  },
  COMPLETE_CONTRACT: { type: 'COMPLETE_CONTRACT', payload: { contractId: 'job-sol-0' } },
  DISMISS_EXPIRED_CONTRACT_NOTICE: { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' },
  FINISH_COLONY: { type: 'FINISH_COLONY', payload: { bodyId: SOL_BODY.body.id } },
  REMOVE_COLONY: { type: 'REMOVE_COLONY', payload: { bodyId: SOL_BODY.body.id } },
  EXECUTE_TRADE: {
    type: 'EXECUTE_TRADE',
    payload: { direction: 'BUY', symbol: 'Fe', quantity: 1, price: 10, atomicNumber: 26 },
  },
  TICK: { type: 'TICK', payload: { deltaMs: 1000, deltaSeconds: 1 } },
  TIME_SKIP_CLICK: { type: 'TIME_SKIP_CLICK', payload: { comboTier: 3 } },
  TRIGGER_PIRATE_AMBUSH: { type: 'TRIGGER_PIRATE_AMBUSH' },
  MINIGAME_SUBMIT: { type: 'MINIGAME_SUBMIT', payload: { log: { steps: 0, events: [] } } },
  MINIGAME_ACKNOWLEDGE_RESULT: { type: 'MINIGAME_ACKNOWLEDGE_RESULT' },
  MINIGAME_ASSIST: { type: 'MINIGAME_ASSIST' },
  MINIGAME_ABORT: { type: 'MINIGAME_ABORT' },
  PIRATE_BREACH: { type: 'PIRATE_BREACH' },
  ACKNOWLEDGE_PIRATE_LOSS: {
    type: 'ACKNOWLEDGE_PIRATE_LOSS',
    payload: { destinationHasSpaceport: false },
  },
  START_OR_ADVANCE_SCAN: { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: SOL_BODY.body.id } },
  APPROACH_LANDING: { type: 'APPROACH_LANDING' },
  BACK_TO_SYSTEM: { type: 'BACK_TO_SYSTEM' },
  ABORT_LANDING: { type: 'ABORT_LANDING' },
  SELECT_MINING_ELEMENT: { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } },
  TAKE_OFF: { type: 'TAKE_OFF' },
  CONTINUE_ENDLESS_MODE: { type: 'CONTINUE_ENDLESS_MODE' },
  RESET_NEW_RUN: { type: 'RESET_NEW_RUN' },
  TOGGLE_SYSTEM_MENU: { type: 'TOGGLE_SYSTEM_MENU' },
  TOGGLE_DEBUG_CONSOLE: { type: 'TOGGLE_DEBUG_CONSOLE' },
  PLOT_ROUTE_NODE: { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NODE_A } },
  TAP_ROUTE_NODE: { type: 'TAP_ROUTE_NODE', payload: { nodeId: NODE_A } },
  CLEAR_ROUTE: { type: 'CLEAR_ROUTE' },
  SAVE_ROUTE_SLOT: { type: 'SAVE_ROUTE_SLOT' },
  LOAD_ROUTE_SLOT: { type: 'LOAD_ROUTE_SLOT' },
  SCAN_CURRENT_SYSTEM: { type: 'SCAN_CURRENT_SYSTEM' },
  CHART_FRONTIER_EDGE: { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: NODE_A } },
  BUY_PROBE: { type: 'BUY_PROBE', payload: { tierId: 'recon_mk1' } },
  LAUNCH_PROBE: { type: 'LAUNCH_PROBE', payload: { tierId: 'recon_mk1', direction: 'N' } },
  UPDATE_PROBE_SCRIPT: {
    type: 'UPDATE_PROBE_SCRIPT',
    payload: { probeId: 'p1', scriptName: 'Recon', source: 'def main():\n    return None\n' },
  },
  PROBE_STEP: {
    type: 'PROBE_STEP',
    payload: { probeId: 'p1', memory: {}, rng: { words: [], index: 0 }, fault: null },
  },
  PROBE_CLEAR_FAULT: { type: 'PROBE_CLEAR_FAULT', payload: { probeId: 'p1' } },
  DISMISS_PROBE_NOTICE: { type: 'DISMISS_PROBE_NOTICE' },
  ACK_DISCOVERY: { type: 'ACK_DISCOVERY' },
  NOTE_CREATE: { type: 'NOTE_CREATE', payload: { title: 't', body: 'b' } },
  NOTE_UPDATE: { type: 'NOTE_UPDATE', payload: { id: 'note-1', patch: { body: 'x' } } },
  NOTE_DELETE: { type: 'NOTE_DELETE', payload: { id: 'note-1' } },
  HACK_BOT_ARM: {
    type: 'HACK_BOT_ARM',
    payload: { botId: 'bot-1', source: '', isRestoredDefault: true },
  },
  HACK_BOT_COPY_TO_NOTE: {
    type: 'HACK_BOT_COPY_TO_NOTE',
    payload: { botId: 'bot-1', currentEditorSource: 'x' },
  },
  HACK_BOT_BREACH: { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } },
  HACK_BOT_SET_SETTLEMENT: {
    type: 'HACK_BOT_SET_SETTLEMENT',
    payload: { botId: 'bot-1', settlement: 'skim' },
  },
  HACK_BOT_PAUSE: { type: 'HACK_BOT_PAUSE', payload: { botId: 'bot-1' } },
  HACK_BOT_RESUME: { type: 'HACK_BOT_RESUME', payload: { botId: 'bot-1' } },
  DISMISS_FINANCIAL_ALERT: { type: 'DISMISS_FINANCIAL_ALERT' },
  DEBUG_SET_BANKRUPTCY_LIMIT: {
    type: 'DEBUG_SET_BANKRUPTCY_LIMIT',
    payload: { limitCredits: -250 },
  },
  DEBUG_SET_CREDITS: { type: 'DEBUG_SET_CREDITS', payload: { credits: 12345 } },
  DEBUG_SET_ENERGY: { type: 'DEBUG_SET_ENERGY', payload: { energy: 50 } },
  DEBUG_MOVE_PLAYER: { type: 'DEBUG_MOVE_PLAYER', payload: { placeId: 'sol' } },
  DEBUG_SPAWN: {
    type: 'DEBUG_SPAWN',
    payload: { kind: 'probe_hold', tierId: 'recon_mk1', count: 2 },
  },
  DEBUG_REMOVE: { type: 'DEBUG_REMOVE', payload: { kind: 'pirate', edgeId: 'no-such-lane' } },
  DEBUG_NEW_RUN: { type: 'DEBUG_NEW_RUN', payload: { seed: 'tester-seed' } },
  DEBUG_REVEAL: { type: 'DEBUG_REVEAL', payload: { systemIds: ['no-such-system'], scan: true } },
  DEBUG_SKIP_TIME: { type: 'DEBUG_SKIP_TIME', payload: { seconds: 3600 } },
  DEBUG_SET_MINIGAME_PARAM: {
    type: 'DEBUG_SET_MINIGAME_PARAM',
    payload: { kind: 'SIGNAL_JAMMER', paramId: 'tolerancePercent', value: 20 },
  },
  DEBUG_RESET_MINIGAME_PARAMS: { type: 'DEBUG_RESET_MINIGAME_PARAMS', payload: {} },
  DEBUG_START_MINIGAME: { type: 'DEBUG_START_MINIGAME', payload: { kind: 'SIGNAL_JAMMER' } },
  START_MINIGAME: { type: 'START_MINIGAME', payload: { kind: 'CARGO_SNAG' } },
  SET_TUTORIAL_ENABLED: { type: 'SET_TUTORIAL_ENABLED', payload: { enabled: false } },
  RESET_TUTORIAL: { type: 'RESET_TUTORIAL' },
  SET_TUTORIAL_SCREEN_UNDERSTOOD: {
    type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD',
    payload: { screenId: 'star-system-hub', understood: true },
  },
  PYBOT_ACTIVATE: {
    type: 'PYBOT_ACTIVATE',
    payload: {
      scriptId: 'sample',
      scriptName: 'Sample',
      source: 'def main():\n    return None\n',
      languageVersion: 1,
    },
  },
  PYBOT_PAUSE: { type: 'PYBOT_PAUSE' },
  PYBOT_RESUME: { type: 'PYBOT_RESUME' },
  PYBOT_DEACTIVATE: { type: 'PYBOT_DEACTIVATE' },
  PYBOT_RESET_MEMORY: { type: 'PYBOT_RESET_MEMORY' },
  PYBOT_PATCH_MEMORY: { type: 'PYBOT_PATCH_MEMORY', payload: { patch: {} } },
  PYBOT_STEP: {
    type: 'PYBOT_STEP',
    payload: { commit: INITIAL_PYBOT_SLICE, actions: [] },
  },
};
const ALL_ACTION_TYPES = Object.keys(SAMPLE_ACTIONS) as ActionType[];

const trade = (
  direction: 'BUY' | 'SELL',
  quantity: number,
  price: number,
  symbol = 'Fe',
  atomicNumber = 26
): GameAction => ({
  type: 'EXECUTE_TRADE',
  payload: { direction, symbol, quantity, price, atomicNumber },
});

const tick = (deltaSeconds: number): GameAction => ({
  type: 'TICK',
  payload: { deltaMs: deltaSeconds * 1000, deltaSeconds },
});

const skip = (comboTier: number): GameAction => ({
  type: 'TIME_SKIP_CLICK',
  payload: { comboTier },
});

/** Mining credit has no action: apply it the way the engine's timer does, then check invariants. */
const mine =
  (units: number, atomicNumber: number, elementSymbol = 'Fe') =>
  (state: GameState): GameState => {
    const next = mineUnits(deepFreeze(state), elementSymbol, units, atomicNumber);
    assertGameInvariants(next, 'mine');
    return next;
  };

// ═════════════════════════════════════════════════════════════════════════════
// 0. Harness self-checks
// ═════════════════════════════════════════════════════════════════════════════

describe('harness', () => {
  it('fixtures are real, deterministic universe ids', () => {
    expect(BASE).toEqual(createInitialGameState(SEED));
    expect(NODE_IDS).toHaveLength(54);
    expect(BASE.universeNodes[NODE_A]).toBeDefined();
    expect(BASE.universeNodes[NODE_B]).toBeDefined();
    expect(BASE.universeNodes[PORT_NODE]?.hasSpaceport).toBe(true);
    expect(BASE.universeNodes[NO_PORT_NODE]?.hasSpaceport).toBe(false);
    expect(SOL_BODY.body.minableElements.length).toBeGreaterThan(0);
    expect(FAR_BODY.systemId).not.toBe('sol');
  });

  it('deepFreeze makes a mutating reducer throw', () => {
    const frozen = deepFreeze(make({ cargo: { Fe: 1 } }));
    expect(() => {
      (frozen.cargo as Record<string, number>).Fe = 99;
    }).toThrow(TypeError);
    expect(() => {
      (frozen.revealedNodeIds as string[]).push('x');
    }).toThrow(TypeError);
  });

  it('the action table covers the whole GameAction union (86 members)', () => {
    expect(ALL_ACTION_TYPES).toHaveLength(86);
    expect(new Set(ALL_ACTION_TYPES).size).toBe(86);
  });

  it('unknown action types return the same state reference', () => {
    const state = deepFreeze(make());
    expect(gameReducer(state, { type: 'NOPE' } as unknown as GameAction)).toBe(state);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 1. Phase reachability — step through the real reducer from INSTALL_GATE
// ═════════════════════════════════════════════════════════════════════════════

describe('GamePhase reachability (all 13 phases)', () => {
  it('visits every GamePhase through real transitions, with invariants at each step', () => {
    const visited = new Set<GamePhase>([BASE.gamePhase]);
    const record = (s: GameState): GameState => {
      visited.add(s.gamePhase);
      return s;
    };
    const go = (s: GameState, ...actions: GameAction[]): GameState => record(runAll(s, actions));

    let s = make();
    expect(s.gamePhase).toBe('INSTALL_GATE');

    // Install → port → market → hub
    s = go(s, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
    expect(s.gamePhase).toBe('SPACEPORT_WELCOME');
    s = go(s, { type: 'ENTER_JOB_BOARD' });
    expect(s.gamePhase).toBe('SPACEPORT_JOB_BOARD');
    s = go(s, { type: 'LEAVE_JOB_BOARD' });
    s = go(s, { type: 'ENTER_BANK' });
    expect(s.gamePhase).toBe('SPACEPORT_BANK');
    s = go(s, { type: 'LEAVE_BANK' });
    expect(s.gamePhase).toBe('SPACEPORT_WELCOME');
    s = go(s, { type: 'ENTER_MARKET' });
    expect(s.gamePhase).toBe('SPACEPORT_MARKET');
    s = go(s, { type: 'LEAVE_MARKET' });
    expect(s.gamePhase).toBe('SPACEPORT_WELCOME');
    s = go(s, { type: 'UNDOCK_TO_ORBIT' });
    expect(s.gamePhase).toBe('STAR_SYSTEM_HUB');

    // Orbit → scan (win the minigame) → land (safe) → mine → take off
    s = go(s, { type: 'SELECT_BODY', payload: { bodyId: SOL_BODY.body.id } });
    expect(s.gamePhase).toBe('ORBITING_BODY');
    expect(s.scannedBodyIds).not.toContain(SOL_BODY.body.id);
    s = go(s, { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: SOL_BODY.body.id } });
    expect(s.gamePhase).toBe('MINIGAME');
    s = record(winActiveScan(s));
    expect(s.scannedBodyIds).toContain(SOL_BODY.body.id);
    s = go(s, { type: 'APPROACH_LANDING' });
    expect(s.gamePhase).toBe('MINIGAME');
    s = record(landProbe(s));
    expect(s.gamePhase).toBe('LANDED_MINING');
    s = mine(3, 26)(s);
    s = go(s, { type: 'TAKE_OFF' });
    expect(s.gamePhase).toBe('ORBITING_BODY');

    // A crashed landing returns the probe to orbit
    s = go(s, { type: 'APPROACH_LANDING' });
    expect(s.gamePhase).toBe('MINIGAME');
    s = record(crashProbe(s));
    expect(s.gamePhase).toBe('ORBITING_BODY');

    // Warp sol → A (pirate-immune), then A → B with an ambush
    s = go(s, { type: 'BACK_TO_SYSTEM' });
    s = go(s, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NODE_A } });
    s = go(s, uiWarpAction(s));
    expect(s.gamePhase).toBe('IN_TRANSIT');
    s = go(s, tick(s.activeHop?.remainingSeconds ?? 0));
    expect(s.currentLocationId).toBe(NODE_A);
    // Arrival only reveals A itself; scanning A charts its neighbors (incl. B).
    s = go(s, { type: 'SCAN_CURRENT_SYSTEM' });
    expect(s.scannedSystemIds).toContain(NODE_A);
    s = go(s, { type: 'PLOT_ROUTE_NODE', payload: { nodeId: NODE_B } });
    s = go(s, uiWarpAction(s));
    s = go(s, { type: 'TRIGGER_PIRATE_AMBUSH' });
    expect(s.gamePhase).toBe('MINIGAME');
    s = go(s, { type: 'PIRATE_BREACH' });
    expect(s.gamePhase).toBe('MINIGAME');
    s = go(s, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(s.gamePhase).toBe('PIRATE_LOSS');
    s = go(s, {
      type: 'ACKNOWLEDGE_PIRATE_LOSS',
      payload: { destinationHasSpaceport: false },
    });
    expect(s.gamePhase).toBe('IN_TRANSIT');

    // Codex victory via the 118th element
    s = go(s, tick(60));
    s = { ...s, gamePhase: 'LANDED_MINING', discoveredElementIds: range(1, 117) };
    s = record(mine(1, 118, 'Og')(s));
    expect(s.gamePhase).toBe('END_GAME');

    expect([...visited].sort()).toEqual([...ALL_PHASES].sort());
  });

  it.each(ALL_PHASES)('constructed %s state satisfies every invariant', (phase) => {
    const state = PHASE_STATES[phase];
    expect(state.gamePhase).toBe(phase);
    assertGameInvariants(state, `constructed ${phase}`);
  });

  it('a constructed landing run satisfies every invariant', () => {
    assertGameInvariants(LANDER_STATE, 'constructed landing');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. Phase × Action matrix — no action may corrupt phase or numeric fields
// ═════════════════════════════════════════════════════════════════════════════

describe('phase × action matrix (every phase and the landing, every action)', () => {
  const scenarios: readonly (readonly [string, GameState])[] = [
    ...ALL_PHASES.map((phase) => [phase, PHASE_STATES[phase]] as const),
    ['LANDER_RUN', LANDER_STATE],
  ];
  const cases = scenarios.flatMap(([name, state]) =>
    ALL_ACTION_TYPES.map((type) => [name, type, state] as const)
  );

  it.each(cases)('%s + %s keeps invariants, is pure and deterministic', (_name, type, state) => {
    const action = SAMPLE_ACTIONS[type];
    const a = reduce(state, action);
    const b = reduce(state, action);
    expect(a).toEqual(b);
  });

  it.each(cases)(
    '%s + %s never touches maxEnergy or the generated bodies',
    (_name, type, state) => {
      const next = reduce(state, SAMPLE_ACTIONS[type]);
      expect(next.maxEnergy).toBe(state.maxEnergy);
      if (type !== 'RESET_NEW_RUN' && type !== 'DEBUG_NEW_RUN') {
        expect(next.universeBodies).toBe(state.universeBodies);
        expect(next.universeEdges).toBe(state.universeEdges);
        expect(next.originalSeed).toBe(state.originalSeed);
      }
    }
  );
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Install, hub, spaceport & market
// ═════════════════════════════════════════════════════════════════════════════

describe('COMPLETE_INSTALL', () => {
  const dirty = make({
    credits: 999,
    currentEnergy: 10,
    cargo: { Fe: 5 },
    discoveredElementIds: [26],
    endlessMode: true,
    scannedBodyIds: ['x'],
    routeSlots: { a: ['b'] },
    systemMenuOpen: true,
    debugConsoleOpen: true,
    activeRoute: [NODE_A],
  });

  it('ignores a non-standalone install (same reference, still INSTALL_GATE)', () => {
    const state = make();
    expect(
      run(state, { type: 'COMPLETE_INSTALL', payload: { isStandalone: false, existingRun: true } })
    ).toBe(state);
  });

  it('new run resets economy, codex, scans and slots; lands in SPACEPORT_WELCOME at sol', () => {
    const r = run(dirty, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
    expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(r).toMatchObject({
      credits: GAME_CONSTANTS.INITIAL_CREDITS,
      currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
      cargo: {},
      discoveredElementIds: [],
      endlessMode: false,
      scannedBodyIds: [],
      routeSlots: {},
      activeRoute: [],
      activeHop: null,
      currentLocationId: 'sol',
      lastSpaceportSystemId: 'sol',
      systemMenuOpen: false,
      debugConsoleOpen: false,
    });
  });

  it('existing run → STAR_SYSTEM_HUB and preserves progress', () => {
    const r = run(dirty, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: true },
    });
    expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(r).toMatchObject({
      credits: 999,
      currentEnergy: 10,
      cargo: { Fe: 5 },
      discoveredElementIds: [26],
      endlessMode: true,
      activeRoute: [],
      systemMenuOpen: false,
      debugConsoleOpen: false,
    });
  });
});

describe('SELECT_BODY', () => {
  it('enters ORBITING_BODY with the scan still to run for an unscanned body', () => {
    const r = run(PHASE_STATES.STAR_SYSTEM_HUB, {
      type: 'SELECT_BODY',
      payload: { bodyId: SOL_BODY.body.id },
    });
    expect(r.gamePhase).toBe('ORBITING_BODY');
    expect(r.selectedBodyId).toBe(SOL_BODY.body.id);
    expect(r.scannedBodyIds).toEqual(PHASE_STATES.STAR_SYSTEM_HUB.scannedBodyIds);
  });

  it('keeps an already-scanned body scanned', () => {
    const state = make({
      gamePhase: 'STAR_SYSTEM_HUB',
      scannedBodyIds: [SOL_BODY.body.id],
    });
    const r = run(state, { type: 'SELECT_BODY', payload: { bodyId: SOL_BODY.body.id } });
    expect(r.scannedBodyIds).toEqual([SOL_BODY.body.id]);
  });
});

describe('ENTER_SPACEPORT', () => {
  it('moves HUB → SPACEPORT_WELCOME when the system has a spaceport', () => {
    const r = run(PHASE_STATES.STAR_SYSTEM_HUB, {
      type: 'ENTER_SPACEPORT',
      payload: { hasSpaceport: true },
    });
    expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
  });

  it('is ignored when the payload says there is no spaceport', () => {
    const state = PHASE_STATES.STAR_SYSTEM_HUB;
    expect(run(state, { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: false } })).toBe(state);
  });

  it('is refused at a system the universe gives no spaceport, whatever the payload says', () => {
    const state = { ...PHASE_STATES.STAR_SYSTEM_HUB, currentLocationId: NO_PORT_NODE };
    expect(run(state, { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })).toBe(state);
  });

  it('docks at a system the universe gives a spaceport, and charges the docking fee', () => {
    const state = { ...PHASE_STATES.STAR_SYSTEM_HUB, currentLocationId: PORT_NODE };
    const r = run(state, { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } });
    expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
  });

  it.each(ALL_PHASES.filter((p) => p !== 'STAR_SYSTEM_HUB'))('is ignored from %s', (phase) => {
    const state = PHASE_STATES[phase];
    expect(run(state, { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })).toBe(state);
  });
});

describe('ENGAGE_WARP', () => {
  const ready = make({ gamePhase: 'STAR_SYSTEM_HUB', ...KNOWN_AB, activeRoute: [NODE_A, NODE_B] });
  const legOf = (state: GameState) => must(uiFirstLeg(state), 'first leg');
  const engage = (cost: number, seconds = 60): GameAction => ({
    type: 'ENGAGE_WARP',
    payload: { firstLegEnergyCost: cost, firstLegSeconds: seconds },
  });

  it.each(['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'] as const)(
    'launches from %s with the payload the UI sends: spends the lane energy, moves route[0] into the leg in flight',
    (phase) => {
      const state = { ...ready, gamePhase: phase };
      const leg = legOf(state);
      const r = run(state, uiWarpAction(state));
      expect(r.gamePhase).toBe('IN_TRANSIT');
      expect(r.currentEnergy).toBe(state.currentEnergy - leg.energyCost);
      expect(r.activeHop).toEqual({
        fromNodeId: 'sol',
        toNodeId: NODE_A,
        remainingSeconds: leg.durationSeconds,
        totalSeconds: leg.durationSeconds,
        energyCost: leg.energyCost,
      });
      expect(r.activeRoute).toEqual([NODE_B]);
    }
  );

  it('may spend exactly all remaining energy (boundary) but not one more', () => {
    const { energyCost } = legOf(ready);
    const exact = { ...ready, currentEnergy: energyCost };
    const r = run(exact, uiWarpAction(exact));
    expect(r.currentEnergy).toBe(0);
    expect(r.gamePhase).toBe('IN_TRANSIT');
    const blocked = { ...ready, currentEnergy: energyCost - 0.5 };
    expect(run(blocked, uiWarpAction(blocked))).toBe(blocked);
  });

  it.each([0, -3, Number.NaN, 0.0001, Number.POSITIVE_INFINITY])(
    'rejects a payload energy cost the lane does not charge (%s)',
    (cost) => {
      expect(run(ready, engage(cost, legOf(ready).durationSeconds))).toBe(ready);
    }
  );

  it.each([0, 0.0001, -60, Number.NaN, Number.POSITIVE_INFINITY, 1])(
    'rejects a payload duration the lane does not take (%s)',
    (seconds) => {
      expect(run(ready, engage(legOf(ready).energyCost, seconds))).toBe(ready);
    }
  );

  it('rejects a cost that is one unit off in either direction', () => {
    const { energyCost, durationSeconds } = legOf(ready);
    expect(run(ready, engage(energyCost - 1, durationSeconds))).toBe(ready);
    expect(run(ready, engage(energyCost + 1, durationSeconds))).toBe(ready);
    expect(run(ready, engage(energyCost, durationSeconds - 60))).toBe(ready);
    expect(run(ready, engage(energyCost, durationSeconds + 60))).toBe(ready);
  });

  it('rejects a route that is not a contiguous chain from the current system (same reference)', () => {
    // B is known but is not adjacent to Sol: Sol → B is not a hyperlane.
    const skipped = { ...ready, activeRoute: [NODE_B] };
    expect(run(skipped, engage(5))).toBe(skipped);
    // First hop is fine but the second hop B → A runs back over a non-chain (duplicate stop).
    const repeated = { ...ready, activeRoute: [NODE_A, NODE_B, NODE_A] };
    expect(run(repeated, uiWarpAction(ready))).toBe(repeated);
    // The route may never contain the current system.
    const withOrigin = { ...ready, activeRoute: ['sol', NODE_A] };
    expect(run(withOrigin, uiWarpAction(ready))).toBe(withOrigin);
  });

  it('rejects an empty route', () => {
    const state = { ...ready, activeRoute: [] };
    expect(run(state, engage(5))).toBe(state);
  });

  it.each(ALL_PHASES.filter((p) => p !== 'STAR_SYSTEM_HUB' && p !== 'SPACEPORT_WELCOME'))(
    'rejects launching from %s',
    (phase) => {
      const state = {
        ...PHASE_STATES[phase],
        ...KNOWN_AB,
        currentLocationId: 'sol',
        activeRoute: [NODE_A],
        activeHop: null,
      };
      expect(run(state, uiWarpAction({ ...state, gamePhase: 'STAR_SYSTEM_HUB' }))).toBe(state);
    }
  );
});

describe('market navigation', () => {
  it('ENTER_MARKET: WELCOME → SPACEPORT_MARKET', () => {
    expect(run(PHASE_STATES.SPACEPORT_WELCOME, { type: 'ENTER_MARKET' }).gamePhase).toBe(
      'SPACEPORT_MARKET'
    );
  });
  it('LEAVE_MARKET: MARKET → SPACEPORT_WELCOME', () => {
    expect(run(PHASE_STATES.SPACEPORT_MARKET, { type: 'LEAVE_MARKET' }).gamePhase).toBe(
      'SPACEPORT_WELCOME'
    );
  });
  it('UNDOCK_TO_ORBIT: WELCOME → STAR_SYSTEM_HUB', () => {
    expect(run(PHASE_STATES.SPACEPORT_WELCOME, { type: 'UNDOCK_TO_ORBIT' }).gamePhase).toBe(
      'STAR_SYSTEM_HUB'
    );
  });
  it.each(['ENTER_MARKET', 'LEAVE_MARKET', 'UNDOCK_TO_ORBIT'] as const)(
    '%s only changes gamePhase',
    (type) => {
      const state = PHASE_STATES.SPACEPORT_WELCOME;
      const r = run(state, { type });
      expect({ ...r, gamePhase: state.gamePhase }).toEqual(state);
    }
  );
});

describe('EXECUTE_TRADE', () => {
  /** The first two elements the starting port lists: every trade below is priced against them. */
  const [LISTED, OTHER] = Object.values(marketAt(BASE.portMarkets, BASE.currentLocationId).prices);
  const SYMBOL = LISTED.symbol;
  const ATOMIC = LISTED.atomicNumber;
  /** The starting port's listings plus one more element, for trades on elements it does not list yet. */
  const withListing = (symbol: string): Partial<GameState> => ({
    portMarkets: {
      ...BASE.portMarkets,
      [BASE.currentLocationId]: {
        ...lookup(BASE.portMarkets, BASE.currentLocationId),
        [symbol]: { bid: 1, ask: 2 },
      },
    },
  });
  const market = (o: Partial<GameState> = {}) =>
    make({ gamePhase: 'SPACEPORT_MARKET', credits: 100, cargo: {}, ...o });
  const rich = (o: Partial<GameState> = {}) => market({ credits: 1_000_000, ...o });
  const buy = (state: GameState, quantity: number, symbol = SYMBOL, atomicNumber = ATOMIC) =>
    run(state, trade('BUY', quantity, portQuote(state, symbol, 'BUY'), symbol, atomicNumber));
  const sell = (state: GameState, quantity: number, symbol = SYMBOL, atomicNumber = ATOMIC) =>
    run(state, trade('SELL', quantity, portQuote(state, symbol, 'SELL'), symbol, atomicNumber));
  const expectRejected = (state: GameState, action: GameAction) => {
    const r = run(state, action);
    expect(r).toBe(state);
    expect(r.credits).toBe(state.credits);
    expect(r.cargo).toEqual(state.cargo);
  };

  it('BUY: pays the port ask, adds cargo and logs the discovery', () => {
    const state = rich();
    const r = buy(state, 3);
    expect(r.credits).toBe(state.credits - 3 * portQuote(state, SYMBOL, 'BUY'));
    expect(r.cargo).toEqual({ [SYMBOL]: 3 });
    expect(r.discoveredElementIds).toEqual([ATOMIC]);
    expect(r.gamePhase).toBe('SPACEPORT_MARKET');
  });

  it('BUY: stacks onto existing cargo and never double-logs a discovery', () => {
    const r = buy(rich({ cargo: { [SYMBOL]: 2 }, discoveredElementIds: [ATOMIC] }), 1);
    expect(r.cargo).toEqual({ [SYMBOL]: 3 });
    expect(r.discoveredElementIds).toEqual([ATOMIC]);
  });

  it('BUY: refuses when the hold cannot cover the ask', () => {
    const state = market({ credits: 0 });
    expectRejected(state, trade('BUY', 1, portQuote(state, SYMBOL, 'BUY')));
  });

  it('BUY: spending every credit is allowed (boundary), one credit short is rejected', () => {
    const exact = 10 * portQuote(rich(), SYMBOL, 'BUY');
    expect(buy(market({ credits: exact }), 10).credits).toBe(0);
    expectRejected(
      market({ credits: exact - 1 }),
      trade('BUY', 10, portQuote(rich(), SYMBOL, 'BUY'))
    );
  });

  it.each([0, -1])('rejects quantity %s for BUY and SELL', (quantity) => {
    const state = market({ cargo: { [SYMBOL]: 5 } });
    expect(buy(state, quantity)).toBe(state);
    expect(sell(state, quantity)).toBe(state);
  });

  it('SELL: credits the port bid and decrements cargo', () => {
    const state = market({ cargo: { [SYMBOL]: 5 } });
    const r = sell(state, 2);
    expect(r.credits).toBe(state.credits + 2 * portQuote(state, SYMBOL, 'SELL'));
    expect(r.cargo).toEqual({ [SYMBOL]: 3 });
  });

  it('SELL: removes the cargo key entirely when the stack hits zero', () => {
    const r = sell(market({ cargo: { [SYMBOL]: 2, [OTHER.symbol]: 1 } }), 2);
    expect(r.cargo).toEqual({ [OTHER.symbol]: 1 });
    expect(SYMBOL in r.cargo).toBe(false);
  });

  it('SELL: rejects selling more than held or an element not in the hold', () => {
    const state = market({ cargo: { [SYMBOL]: 1 } });
    expect(sell(state, 2)).toBe(state);
    expect(sell(state, 1, OTHER.symbol, OTHER.atomicNumber)).toBe(state);
  });

  it('SELL: does not log discoveries', () => {
    const r = sell(market({ cargo: { [SYMBOL]: 1 } }), 1);
    expect(r.discoveredElementIds).toEqual([]);
  });

  it('BUY of the 118th element → END_GAME when !endlessMode', () => {
    const r = buy(
      rich({ ...withListing('Og'), discoveredElementIds: range(1, 117) }),
      1,
      'Og',
      118
    );
    expect(r.gamePhase).toBe('END_GAME');
    expect(r.discoveredElementIds).toHaveLength(TOTAL_CODEX_ELEMENTS);
  });

  it('BUY of the 117th element does not end the run', () => {
    const r = buy(
      rich({ ...withListing('Ts'), discoveredElementIds: range(1, 116) }),
      1,
      'Ts',
      117
    );
    expect(r.gamePhase).toBe('SPACEPORT_MARKET');
  });

  it('BUY of the 118th element stays in SPACEPORT_MARKET when endlessMode', () => {
    const r = buy(
      rich({ ...withListing('Og'), endlessMode: true, discoveredElementIds: range(1, 117) }),
      1,
      'Og',
      118
    );
    expect(r.gamePhase).toBe('SPACEPORT_MARKET');
    expect(r.discoveredElementIds).toHaveLength(TOTAL_CODEX_ELEMENTS);
  });

  describe('the engine prices the trade from the port quote, not the payload', () => {
    it('rejects a BUY priced above or below the ask', () => {
      const state = rich();
      const ask = portQuote(state, SYMBOL, 'BUY');
      expectRejected(state, trade('BUY', 1, ask + 1));
      expectRejected(state, trade('BUY', 1, ask - 1));
      expectRejected(state, trade('BUY', 1, ask + 0.5));
    });

    it('rejects a BUY at the bid (the wrong side of the market)', () => {
      const state = rich();
      expectRejected(state, trade('BUY', 1, portQuote(state, SYMBOL, 'SELL')));
    });

    it('rejects a tampered SELL price, so an inflated bid mints no credits', () => {
      const state = market({ cargo: { [SYMBOL]: 5 } });
      const bid = portQuote(state, SYMBOL, 'SELL');
      expectRejected(state, trade('SELL', 2, bid * 100));
      expectRejected(state, trade('SELL', 2, bid + 1));
    });

    it('rejects a SELL at the ask (the wrong side of the market)', () => {
      const state = market({ cargo: { [SYMBOL]: 5 } });
      expectRejected(state, trade('SELL', 1, portQuote(state, SYMBOL, 'BUY')));
    });

    it('rejects a wrong atomic number for a quoted symbol', () => {
      const state = rich({ cargo: { [SYMBOL]: 5 } });
      expectRejected(state, trade('BUY', 1, portQuote(state, SYMBOL, 'BUY'), SYMBOL, ATOMIC + 1));
      expectRejected(state, trade('SELL', 1, portQuote(state, SYMBOL, 'SELL'), SYMBOL, ATOMIC + 1));
    });

    it('rejects a symbol the port has no quote for', () => {
      const state = rich({ cargo: { Zz: 5 } });
      expectRejected(state, trade('BUY', 1, 1, 'Zz', 999));
      expectRejected(state, trade('SELL', 1, 1, 'Zz', 999));
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. Transit: TICK, TIME_SKIP_CLICK
// ═════════════════════════════════════════════════════════════════════════════

describe('TICK', () => {
  it.each([0, -1, -0.5])('deltaSeconds %s is a no-op (same reference)', (delta) => {
    const state = transit();
    expect(run(state, tick(delta))).toBe(state);
  });

  it('regenerates solar energy at PASSIVE_SOLAR_REGEN_PER_MIN, capped at maxEnergy', () => {
    const r = run(make({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 50 }), tick(60));
    expect(r.currentEnergy).toBeCloseTo(50 + GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN, 9);
    const capped = run(make({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 99.9 }), tick(3600));
    expect(capped.currentEnergy).toBe(capped.maxEnergy);
  });

  it.each(
    ALL_PHASES.filter(
      (p) => !['IN_TRANSIT', 'ORBITING_BODY', 'MINIGAME', 'LANDED_MINING'].includes(p)
    )
  )('in %s only regenerates energy (plus maintenance accrual and the freighter fleet)', (phase) => {
    const state = { ...PHASE_STATES[phase], currentEnergy: 50 };
    const r = run(state, tick(30));
    expect({
      ...r,
      hackBots: state.hackBots,
      currentEnergy: 50,
      elapsedSeconds: state.elapsedSeconds,
      totalElapsedSeconds: state.totalElapsedSeconds,
      hourlyRemainderSeconds: state.hourlyRemainderSeconds,
      pendingMaintenanceCredits: state.pendingMaintenanceCredits,
    }).toEqual(state);
    expect(r.elapsedSeconds).toBe(30);
    if (phase === 'END_GAME') expect(r.hackBots).toEqual(state.hackBots);
    // A finished run no longer accrues maintenance.
    expect(r.hourlyRemainderSeconds).toBe(
      phase === 'END_GAME' ? state.hourlyRemainderSeconds : state.hourlyRemainderSeconds + 30
    );
  });

  describe('IN_TRANSIT', () => {
    it('counts the hop down without arriving', () => {
      const r = run(transit(), tick(10));
      expect(r.gamePhase).toBe('IN_TRANSIT');
      expect(r.activeHop?.remainingSeconds).toBe(50);
      expect(r.currentLocationId).toBe('sol');
    });

    it('arrival at a system without a spaceport → HUB; shifts route, reveals, resets ambush flag', () => {
      const state = transit({
        activeHop: hop('sol', NO_PORT_NODE, 5),
        activeRoute: [NODE_B],
        ambushTriggeredThisLeg: true,
      });
      const r = run(state, tick(5));
      expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
      expect(r.currentLocationId).toBe(NO_PORT_NODE);
      expect(r.activeRoute).toEqual([NODE_B]);
      expect(r.activeHop).toBeNull();
      expect(r.ambushTriggeredThisLeg).toBe(false);
      expect(r.revealedNodeIds).toContain(NO_PORT_NODE);
      // Arrival reveals ONLY the arrived system; its other neighbors stay hidden.
      expect(r.revealedNodeIds).toEqual(
        revealArrivedSystemOnly(state.revealedNodeIds, NO_PORT_NODE)
      );
      expect(r.scannedSystemIds).toEqual(state.scannedSystemIds);
    });

    it('arrival at a spaceport system → SPACEPORT_WELCOME', () => {
      const r = run(transit({ activeHop: hop('sol', PORT_NODE, 1), activeRoute: [] }), tick(100));
      expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
      expect(r.currentLocationId).toBe(PORT_NODE);
      expect(r.activeRoute).toEqual([]);
    });

    it('with no activeHop the phase is left alone', () => {
      const r = run(transit({ activeHop: null }), tick(10));
      expect(r.gamePhase).toBe('IN_TRANSIT');
    });
  });

  describe('ORBITING_BODY', () => {
    it('time passing never scans the body: only the scan minigame can', () => {
      const after = run(orbiting(), tick(500));
      expect(after.gamePhase).toBe('ORBITING_BODY');
      expect(after.scannedBodyIds).toEqual([]);
    });

    it('does not duplicate an already-scanned body', () => {
      const r = run(orbiting({ scannedBodyIds: [SOL_BODY.body.id] }), tick(5));
      expect(r.scannedBodyIds).toEqual([SOL_BODY.body.id]);
    });
  });

  describe('MINIGAME', () => {
    it('ticks never decide the ambush: the minigame runs in the UI, not on engine time', () => {
      const after = run(PHASE_STATES.MINIGAME, tick(60));
      expect(after.gamePhase).toBe('MINIGAME');
      expect(after.minigames).toBe(PHASE_STATES.MINIGAME.minigames);
    });

    it('a tick leaves a game on screen as it is: the world clock does not play it', () => {
      const live = PHASE_STATES.MINIGAME;
      expect(run(live, tick(1)).minigames).toEqual(live.minigames);
      expect(run(LANDER_STATE, tick(1)).minigames).toEqual(LANDER_STATE.minigames);
    });
  });

  it('timers at zero are inert (no phase change)', () => {
    for (const state of [orbiting(), landing()]) {
      expect(run(state, tick(10)).gamePhase).toBe(state.gamePhase);
    }
  });
});

describe('TIME_SKIP_CLICK', () => {
  const skipSeconds = (tier: number) => Math.floor(GAME_CONSTANTS.CLICKER_COMBO_BASE ** tier);

  it.each([
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 2],
    [5, 4],
    [8, 11],
    [10, 20],
  ])('comboTier %i skips floor(1.35^tier) = %i seconds of transit', (tier, seconds) => {
    expect(skipSeconds(tier)).toBe(seconds);
    const r = run(transit({ activeHop: hop('sol', NODE_A, 100) }), skip(tier));
    expect(r.activeHop?.remainingSeconds).toBe(100 - seconds);
  });

  it('skip size never decreases as the combo tier rises', () => {
    const sizes = range(0, 25).map(skipSeconds);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });

  it('a huge combo completes the hop without negative time (arrives, shifts route)', () => {
    const r = run(transit({ activeHop: hop('sol', NO_PORT_NODE, 30), activeRoute: [] }), skip(40));
    expect(r.activeHop).toBeNull();
    expect(r.currentLocationId).toBe(NO_PORT_NODE);
    expect(r.activeRoute).toEqual([]);
    expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('IN_TRANSIT without an activeHop is a no-op', () => {
    const state = transit({ activeHop: null });
    expect(run(state, skip(5))).toBe(state);
  });

  it('ORBITING_BODY: a scan is played, not time-skipped', () => {
    const state = orbiting();
    expect(run(state, skip(30))).toBe(state);
  });

  it.each(ALL_PHASES.filter((p) => !['IN_TRANSIT', 'LANDED_MINING'].includes(p)))(
    'is inert (same reference) in %s',
    (phase) => {
      const state = PHASE_STATES[phase];
      expect(run(state, skip(10))).toBe(state);
    }
  );
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. Pirates
// ═════════════════════════════════════════════════════════════════════════════

describe('pirates', () => {
  const ambushable = transit({
    currentLocationId: NODE_A,
    activeHop: hop(NODE_A, NODE_B),
    activeRoute: [NODE_B],
  });
  const ack = (destinationHasSpaceport?: boolean): GameAction => ({
    type: 'ACKNOWLEDGE_PIRATE_LOSS',
    payload: { destinationHasSpaceport },
  });
  const ackWithStolen = (stolenCargo: Record<string, number>): GameAction =>
    ({ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: { stolenCargo } }) as unknown as GameAction;

  describe('TRIGGER_PIRATE_AMBUSH', () => {
    it('fires on a non-Sol leg: MINIGAME, an attempt burned and keyed to the lane', () => {
      const r = run(ambushable, { type: 'TRIGGER_PIRATE_AMBUSH' });
      expect(r.gamePhase).toBe('MINIGAME');
      expect(r.ambushTriggeredThisLeg).toBe(true);
      expect(r.minigames.active).toMatchObject({ kind: 'SIGNAL_JAMMER', attempt: 1 });
      expect(r.minigames.attempts[`SIGNAL_JAMMER::${NODE_A}>${NODE_B}`]).toBe(1);
    });

    it('Sol is immune', () => {
      const state = transit({ activeHop: hop('sol', NODE_A) });
      expect(run(state, { type: 'TRIGGER_PIRATE_AMBUSH' })).toBe(state);
    });

    it('fires at most once per leg', () => {
      const once = run(ambushable, { type: 'TRIGGER_PIRATE_AMBUSH' });
      const back = winAmbush(once);
      expect(back.gamePhase).toBe('IN_TRANSIT');
      expect(run(back, { type: 'TRIGGER_PIRATE_AMBUSH' })).toBe(back);
    });

    it('re-arms after the leg completes', () => {
      const once = run(ambushable, { type: 'TRIGGER_PIRATE_AMBUSH' });
      const back = winAmbush(once);
      const arrived = run(back, tick(1000));
      expect(arrived.ambushTriggeredThisLeg).toBe(false);
      const nextLeg = {
        ...arrived,
        gamePhase: 'IN_TRANSIT' as const,
        activeHop: hop(NODE_B, NODE_A),
      };
      expect(run(nextLeg, { type: 'TRIGGER_PIRATE_AMBUSH' }).gamePhase).toBe('MINIGAME');
    });

    it('without a hop is a no-op', () => {
      const state = transit({ activeHop: null });
      expect(run(state, { type: 'TRIGGER_PIRATE_AMBUSH' })).toBe(state);
    });
  });

  describe('MINIGAME_SUBMIT / MINIGAME_ASSIST / PIRATE_BREACH', () => {
    const encounter = PHASE_STATES.MINIGAME;
    const active = encounter.minigames.active;
    if (!active) throw new Error('test setup: the encounter fixture has no active minigame');
    const submit = (log: unknown): GameAction => ({
      type: 'MINIGAME_SUBMIT',
      payload: { log: log as { steps: number; events: [] } },
    });
    const ack = (s: GameState): GameState => run(s, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    it('a winning log breaks free: IN_TRANSIT, minigame cleared, evasion counted', () => {
      const held = run(encounter, submit(MINIGAME_DEFS.SIGNAL_JAMMER.solve(active.key)));
      expect(held.gamePhase).toBe('MINIGAME');
      expect(held.minigames.pendingResult?.result.won).toBe(true);
      const r = ack(held);
      expect(r.gamePhase).toBe('IN_TRANSIT');
      expect(r.minigames.active).toBeNull();
      expect(r.minigames.pendingResult).toBeNull();
      expect(r.milestones.piratesEvadedCount).toBe(encounter.milestones.piratesEvadedCount + 1);
    });
    it('an empty log (AFK) or junk is a loss', () => {
      for (const log of [{ steps: 0, events: [] }, 'junk', null, { steps: -1, events: 5 }]) {
        const held = run(encounter, submit(log));
        expect(held.gamePhase).toBe('MINIGAME');
        const r = ack(held);
        expect(r.gamePhase).toBe('PIRATE_LOSS');
        expect(r.minigames.active).toBeNull();
      }
    });
    it('submitting outside an ambush is inert', () => {
      const state = PHASE_STATES.IN_TRANSIT;
      expect(run(state, submit(MINIGAME_DEFS.SIGNAL_JAMMER.solve(active.key)))).toBe(state);
    });
    it('MINIGAME_ASSIST resolves the ambush by the seeded roll and records it', () => {
      const held = run(encounter, { type: 'MINIGAME_ASSIST' });
      const roll = MINIGAME_DEFS.SIGNAL_JAMMER.assistRoll(active.key);
      expect(held.minigames.lastAssist).toEqual(roll);
      expect(held.gamePhase).toBe('MINIGAME');
      expect(held.minigames.lastResult ?? null).toBeNull();
      const r = ack(held);
      expect(r.gamePhase).toBe(roll.succeeded ? 'IN_TRANSIT' : 'PIRATE_LOSS');
      expect(r.minigames.active).toBeNull();
    });
    it('MINIGAME_ABORT and its alias PIRATE_BREACH lose the run on screen, and only then', () => {
      for (const type of ['MINIGAME_ABORT', 'PIRATE_BREACH'] as const) {
        const held = run(encounter, { type });
        expect(held.gamePhase).toBe('MINIGAME');
        expect(held.minigames.pendingResult?.result.won).toBe(false);
        const r = ack(held);
        expect(r.gamePhase).toBe('PIRATE_LOSS');
        expect(r.minigames.active).toBeNull();
        const calm = PHASE_STATES.STAR_SYSTEM_HUB;
        expect(run(calm, { type })).toBe(calm);
      }
    });
    it('MINIGAME_ASSIST outside an ambush is inert', () => {
      const state = PHASE_STATES.IN_TRANSIT;
      expect(run(state, { type: 'MINIGAME_ASSIST' })).toBe(state);
    });
    it('PIRATE_BREACH → PIRATE_LOSS and clears the minigame', () => {
      const r = ack(run(encounter, { type: 'PIRATE_BREACH' }));
      expect(r.gamePhase).toBe('PIRATE_LOSS');
      expect(r.minigames.active).toBeNull();
    });
    it('acknowledging with nothing held is a no-op, and a second acknowledge is too', () => {
      expect(ack(encounter)).toBe(encounter);
      const settled = ack(run(encounter, { type: 'PIRATE_BREACH' }));
      expect(ack(settled)).toBe(settled);
    });
  });

  describe('ACKNOWLEDGE_PIRATE_LOSS', () => {
    const loss = PHASE_STATES.PIRATE_LOSS;

    it('non-empty hold: removes the engine toll, energy untouched', () => {
      const cargo = { Fe: 4, Au: 2 };
      const r = run({ ...loss, cargo }, ack());
      const toll = computePirateToll(cargo);
      expect(Object.keys(toll)).toHaveLength(1);
      const [symbol, units] = Object.entries(toll)[0];
      expect(r.cargo[symbol] ?? 0).toBe(cargo[symbol as 'Fe' | 'Au'] - units);
      expect(r.currentEnergy).toBe(loss.currentEnergy);
    });

    it('a one-unit stack is taken whole and its key is deleted', () => {
      const r = run({ ...loss, cargo: { Fe: 1 } }, ack());
      expect(r.cargo).toEqual({});
      expect(r.currentEnergy).toBe(loss.currentEnergy);
    });

    it.each<Record<string, number>>([{}, { Fe: -50 }, { Fe: 0 }, { Xx: 5 }])(
      'a client stolenCargo %j is ignored: the toll is still charged and no cargo is minted',
      (stolenCargo) => {
        const state = { ...loss, cargo: { Fe: 6 } };
        const r = run(state, ackWithStolen(stolenCargo));
        expect(r.cargo).toEqual({ Fe: 3 });
      }
    );

    it('empty hold: -5 EN, cargo stays empty', () => {
      const r = run({ ...loss, cargo: {}, currentEnergy: 50 }, ack());
      expect(PIRATE_EMPTY_HOLD_ENERGY_PENALTY).toBe(5);
      expect(r.currentEnergy).toBe(45);
      expect(r.cargo).toEqual({});
    });

    it.each([3, 0])('empty hold: energy %s is clamped at 0 (never negative)', (energy) => {
      expect(run({ ...loss, cargo: {}, currentEnergy: energy }, ack()).currentEnergy).toBe(0);
    });

    it('mid-leg (time remaining) → resumes IN_TRANSIT with the hop intact', () => {
      const r = run(loss, ack());
      expect(r.gamePhase).toBe('IN_TRANSIT');
      expect(r.activeHop).toEqual(loss.activeHop);
      expect(r.currentLocationId).toBe(NODE_A);
    });

    it.each([
      [PORT_NODE, 'SPACEPORT_WELCOME'],
      [NO_PORT_NODE, 'STAR_SYSTEM_HUB'],
    ] as const)('hop already finished at %s → %s (read from the universe)', (to, phase) => {
      const done = { ...loss, activeHop: hop(NODE_A, to, 0), activeRoute: [NODE_A] };
      const r = run(done, ack());
      expect(r.gamePhase).toBe(phase);
      expect(r.currentLocationId).toBe(to);
      expect(r.activeRoute).toEqual([NODE_A]);
      expect(r.activeHop).toBeNull();
      expect(r.ambushTriggeredThisLeg).toBe(false);
      expect(r.revealedNodeIds).toContain(to);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. Orbits, landing, mining
// ═════════════════════════════════════════════════════════════════════════════

describe('START_OR_ADVANCE_SCAN', () => {
  const scan = (bodyId: string): GameAction => ({
    type: 'START_OR_ADVANCE_SCAN',
    payload: { bodyId },
  });

  it('first scan: selects the body and starts the scan run, still unscanned', () => {
    const r = run(PHASE_STATES.STAR_SYSTEM_HUB, scan(SOL_BODY.body.id));
    expect(r.gamePhase).toBe('MINIGAME');
    expect(r.minigames.active?.kind).toBe('ORBITAL_PLANET_SCANR');
    expect(r.minigames.active?.subject).toBe(SOL_BODY.body.id);
    expect(r.minigames.active?.context).toBe(SOL_BODY.body.id);
    expect(r.selectedBodyId).toBe(SOL_BODY.body.id);
    expect(r.scannedBodyIds).toEqual(PHASE_STATES.STAR_SYSTEM_HUB.scannedBodyIds);
  });

  it('winning the scan records the body once, back in orbit', () => {
    const started = run(PHASE_STATES.STAR_SYSTEM_HUB, scan(SOL_BODY.body.id));
    const r = winActiveScan(started);
    expect(r.gamePhase).toBe('ORBITING_BODY');
    expect(r.scannedBodyIds).toEqual([SOL_BODY.body.id]);
    expect(r.minigames.lastResult?.won).toBe(true);
  });

  it('losing the scan leaves the body unscanned in orbit, retryable', () => {
    const started = run(PHASE_STATES.STAR_SYSTEM_HUB, scan(SOL_BODY.body.id));
    const r = loseScan(started);
    expect(r.gamePhase).toBe('ORBITING_BODY');
    expect(r.scannedBodyIds).toEqual(PHASE_STATES.STAR_SYSTEM_HUB.scannedBodyIds);
    expect(r.minigames.lastResult?.won).toBe(false);
    const retry = run(r, scan(SOL_BODY.body.id));
    expect(retry.gamePhase).toBe('MINIGAME');
    expect(retry.minigames.active?.attempt).toBe(2);
  });

  it('re-scan of a scanned body: no duplicate entry and no new run', () => {
    const state = orbiting({ scannedBodyIds: [SOL_BODY.body.id] });
    const r = run(state, scan(SOL_BODY.body.id));
    expect(r.gamePhase).toBe('ORBITING_BODY');
    expect(r.minigames.active).toBeNull();
    expect(r.scannedBodyIds).toEqual([SOL_BODY.body.id]);
  });

  it('is independent of the system scan: it charts no lanes and spends no system-scan Energy', () => {
    const hubState = PHASE_STATES.STAR_SYSTEM_HUB;
    const r = winActiveScan(run(hubState, scan(SOL_BODY.body.id)));
    expect(r.scannedSystemIds).toEqual(hubState.scannedSystemIds);
    expect(r.revealedNodeIds).toEqual(hubState.revealedNodeIds);
  });

  it('refuses a body of another system, from the hub or from orbit', () => {
    const hubState = PHASE_STATES.STAR_SYSTEM_HUB;
    expect(FAR_BODY.systemId).not.toBe(hubState.currentLocationId);
    expect(run(hubState, scan(FAR_BODY.body.id))).toBe(hubState);
    const orbit = orbiting();
    expect(run(orbit, scan(FAR_BODY.body.id))).toBe(orbit);
  });

  it('refuses a body id that does not exist', () => {
    const hubState = PHASE_STATES.STAR_SYSTEM_HUB;
    expect(run(hubState, scan('no-such-body'))).toBe(hubState);
  });
});

describe('APPROACH_LANDING', () => {
  it('requires a selected, scanned body', () => {
    const none = orbiting({ selectedBodyId: null, scannedBodyIds: [SOL_BODY.body.id] });
    expect(run(none, { type: 'APPROACH_LANDING' })).toBe(none);
    const unscanned = orbiting({ scannedBodyIds: [] });
    expect(run(unscanned, { type: 'APPROACH_LANDING' })).toBe(unscanned);
  });

  it('starts the lander at once on a Safe body, burning an attempt', () => {
    const r = run(landing(), { type: 'APPROACH_LANDING' });
    expect(r.gamePhase).toBe('MINIGAME');
    expect(r.minigames.active?.kind).toBe('MINING_PROBE_LANDER');
    expect(r.minigames.active?.context).toBe(landerContext(SOL_BODY.body.id, SOL_BODY.body));
    expect(Object.values(r.minigames.attempts)).toEqual([1]);
  });

  it('starts the lander on a body in another system', () => {
    const r = run(
      landing({
        currentLocationId: FAR_BODY.systemId,
        selectedBodyId: FAR_BODY.body.id,
        scannedBodyIds: [FAR_BODY.body.id],
      }),
      { type: 'APPROACH_LANDING' }
    );
    expect(r.gamePhase).toBe('MINIGAME');
    expect(r.minigames.active?.context).toBe(landerContext(FAR_BODY.body.id, FAR_BODY.body));
  });

  it('treats an unknown body as a planet', () => {
    const r = run(landing({ selectedBodyId: 'no-such-body', scannedBodyIds: ['no-such-body'] }), {
      type: 'APPROACH_LANDING',
    });
    expect(r.gamePhase).toBe('MINIGAME');
    expect(r.minigames.active?.context).toBe('no-such-body|planet');
  });
});

describe('BACK_TO_SYSTEM / ABORT_LANDING / TAKE_OFF', () => {
  it('BACK_TO_SYSTEM clears the selection → HUB', () => {
    const r = run(orbiting(), { type: 'BACK_TO_SYSTEM' });
    expect(r).toMatchObject({
      gamePhase: 'STAR_SYSTEM_HUB',
      selectedBodyId: null,
    });
  });

  it('ABORT_LANDING in orbit is a no-op (same reference)', () => {
    const state = landing();
    expect(run(state, { type: 'ABORT_LANDING' })).toBe(state);
  });

  it('ABORT_LANDING while the lander flies loses the probe → ORBITING_BODY', () => {
    const held = run(LANDER_STATE, { type: 'ABORT_LANDING' });
    expect(held.gamePhase).toBe('MINIGAME');
    expect(held.minigames.pendingResult?.result.won).toBe(false);
    const r = run(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(r.gamePhase).toBe('ORBITING_BODY');
    expect(r.minigames.active).toBeNull();
  });

  it('TAKE_OFF clears the mining element → ORBITING_BODY', () => {
    const r = run(mining(), { type: 'TAKE_OFF' });
    expect(r).toMatchObject({ gamePhase: 'ORBITING_BODY', miningElement: null });
  });
});

describe('SELECT_MINING_ELEMENT', () => {
  it('records the element and stays in / enters LANDED_MINING', () => {
    const r = run(mining({ miningElement: null }), {
      type: 'SELECT_MINING_ELEMENT',
      payload: { elementSymbol: 'Au' },
    });
    expect(r).toMatchObject({ gamePhase: 'LANDED_MINING', miningElement: 'Au' });
  });
});

describe('mined units', () => {
  it.each([0, -1, -100])('units %s is rejected (same reference)', (units) => {
    const state = mining();
    expect(mine(units, 26)(state)).toBe(state);
  });

  it('adds whole units to the hold and logs the discovery', () => {
    const r = mine(3, 26)(mining());
    expect(r.cargo).toEqual({ Fe: 3 });
    expect(r.discoveredElementIds).toEqual([26]);
    expect(Number.isInteger(r.cargo.Fe)).toBe(true);
  });

  it('accumulates repeated mining without duplicate discoveries', () => {
    const r = mine(1, 79, 'Au')(mine(5, 26)(mine(2, 26)(mining())));
    expect(r.cargo).toEqual({ Fe: 7, Au: 1 });
    expect(r.discoveredElementIds).toEqual([26, 79]);
    expect(r.gamePhase).toBe('LANDED_MINING');
  });

  it('the 118th discovery → END_GAME when !endlessMode', () => {
    const r = mine(1, 118, 'Og')(mining({ discoveredElementIds: range(1, 117) }));
    expect(r.gamePhase).toBe('END_GAME');
    expect(r.cargo).toEqual({ Og: 1 });
  });

  it('mining an already-known 118th-set element does not re-trigger anything new', () => {
    const r = mine(1, 5, 'B')(mining({ discoveredElementIds: range(1, 116) }));
    expect(r.gamePhase).toBe('LANDED_MINING');
    expect(r.discoveredElementIds).toHaveLength(116);
  });

  it('the 118th discovery stays LANDED_MINING when endlessMode', () => {
    const r = mine(
      1,
      118,
      'Og'
    )(mining({ endlessMode: true, discoveredElementIds: range(1, 117) }));
    expect(r.gamePhase).toBe('LANDED_MINING');
    expect(r.discoveredElementIds).toHaveLength(TOTAL_CODEX_ELEMENTS);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. Victory & run lifecycle
// ═════════════════════════════════════════════════════════════════════════════

describe('CONTINUE_ENDLESS_MODE', () => {
  const won = PHASE_STATES.END_GAME;

  it('re-enters at Sol in endless mode, preserving seed, universe, codex, cargo, credits', () => {
    const state = {
      ...won,
      currentLocationId: NODE_A,
      activeRoute: [NODE_B],
      activeHop: hop(NODE_A, NODE_B),
    };
    const r = run(state, { type: 'CONTINUE_ENDLESS_MODE' });
    expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(r.endlessMode).toBe(true);
    expect(r.currentLocationId).toBe('sol');
    expect(r.activeRoute).toEqual([]);
    expect(r.activeHop).toBeNull();
    expect(r.originalSeed).toBe(state.originalSeed);
    expect(r.universeNodes).toBe(state.universeNodes);
    expect(r.universeEdges).toBe(state.universeEdges);
    expect(r.universeBodies).toBe(state.universeBodies);
    expect(r.discoveredElementIds).toEqual(state.discoveredElementIds);
    expect(r.cargo).toEqual(state.cargo);
    expect(r.credits).toBe(state.credits);
  });

  it('after continuing, further discoveries never re-trigger victory', () => {
    const r = mine(
      2,
      26
    )({
      ...runAll(won, [{ type: 'CONTINUE_ENDLESS_MODE' }]),
      gamePhase: 'LANDED_MINING',
      miningElement: 'Fe',
    });
    expect(r.gamePhase).toBe('LANDED_MINING');
  });
});

describe('RESET_NEW_RUN', () => {
  const dirty = make({
    gamePhase: 'END_GAME',
    credits: 9999,
    currentEnergy: 3,
    cargo: { Fe: 9 },
    discoveredElementIds: range(1, 118),
    endlessMode: true,
    currentLocationId: NODE_A,
    lastSpaceportSystemId: PORT_NODE,
    activeRoute: [NODE_B],
    activeHop: hop(NODE_A, NODE_B),
    selectedBodyId: SOL_BODY.body.id,
    scannedBodyIds: [SOL_BODY.body.id],
    miningElement: 'Fe',
    ambushTriggeredThisLeg: true,
    routeSlots: { a: [NODE_A] },
    minigames: { ...INITIAL_MINIGAMES, attempts: { 'SIGNAL_JAMMER::a>b': 3 } },
  });

  it('rebuilds a fresh deterministic universe and resets all progress', () => {
    const r = run(dirty, { type: 'RESET_NEW_RUN' });
    expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(r).toMatchObject({
      credits: GAME_CONSTANTS.INITIAL_CREDITS,
      currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
      cargo: {},
      discoveredElementIds: [],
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
      minigames: INITIAL_MINIGAMES,
    });
    expect(r.originalSeed).not.toBe(dirty.originalSeed);
    expect(r.universeNodes).toEqual(generateUniverseFromSeed(r.originalSeed).universeNodes);
    expect(r.revealedNodeIds).toEqual(generateUniverseFromSeed(r.originalSeed).revealedNodeIds);
  });

  it('is deterministic, and chained resets walk a deterministic seed chain', () => {
    const a1 = run(dirty, { type: 'RESET_NEW_RUN' });
    const a2 = run(dirty, { type: 'RESET_NEW_RUN' });
    expect(a1).toEqual(a2);
    const b1 = run(a1, { type: 'RESET_NEW_RUN' });
    expect(b1.originalSeed).not.toBe(a1.originalSeed);
    expect(run(a2, { type: 'RESET_NEW_RUN' }).originalSeed).toBe(b1.originalSeed);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 8. Overlays & route / map actions
// ═════════════════════════════════════════════════════════════════════════════

describe('overlays', () => {
  it.each(ALL_PHASES)(
    'TOGGLE_SYSTEM_MENU / TOGGLE_DEBUG_CONSOLE flip only their flag in %s',
    (phase) => {
      const state = PHASE_STATES[phase];
      const menu = run(state, { type: 'TOGGLE_SYSTEM_MENU' });
      expect(menu).toEqual({ ...state, systemMenuOpen: true });
      expect(run(menu, { type: 'TOGGLE_SYSTEM_MENU' })).toEqual(state);
      const dbg = run(state, { type: 'TOGGLE_DEBUG_CONSOLE' });
      expect(dbg).toEqual({ ...state, debugConsoleOpen: true });
      expect(run(dbg, { type: 'TOGGLE_DEBUG_CONSOLE' })).toEqual(state);
    }
  );
});

describe('route / map actions', () => {
  const plot = (nodeId: string): GameAction => ({ type: 'PLOT_ROUTE_NODE', payload: { nodeId } });
  const save = (): GameAction => ({ type: 'SAVE_ROUTE_SLOT' });
  const load = (): GameAction => ({ type: 'LOAD_ROUTE_SLOT' });
  const chart = (frontierNodeId: string): GameAction => ({
    type: 'CHART_FRONTIER_EDGE',
    payload: { frontierNodeId },
  });
  const hub = make({ gamePhase: 'STAR_SYSTEM_HUB', ...KNOWN_AB });
  /** The ship has flown to NODE_A, which is revealed but not yet scanned. */
  const atA = (o: Partial<GameState> = {}) =>
    make({ gamePhase: 'STAR_SYSTEM_HUB', currentLocationId: NODE_A, ...o });

  describe('PLOT_ROUTE_NODE / CLEAR_ROUTE', () => {
    it('appends in order and ignores duplicates (same reference)', () => {
      const r = runAll(hub, [plot(NODE_A), plot(NODE_B)]);
      expect(r.activeRoute).toEqual([NODE_A, NODE_B]);
      expect(run(r, plot(NODE_A))).toBe(r);
    });

    it('rejects unrevealed and nonexistent nodes without touching the route', () => {
      for (const nodeId of [UNREVEALED_NODE, 'no-such-node', 'constructor']) {
        expect(run(hub, plot(nodeId))).toBe(hub);
      }
    });

    it('plots multi-hop routes one adjacent hop at a time, never bridging', () => {
      // B is known but not adjacent to Sol: plotting it directly is rejected (no auto-bridge).
      expect(run(hub, plot(NODE_B))).toBe(hub);
      const viaA = runAll(hub, [plot(NODE_A), plot(NODE_B)]);
      expect(viaA.activeRoute).toEqual([NODE_A, NODE_B]);
      const knownSet = new Set(viaA.revealedNodeIds);
      for (const id of viaA.activeRoute) expect(knownSet.has(id)).toBe(true);
    });

    it('rejects plotting the current system or a node not adjacent to the tail (same reference)', () => {
      expect(run(hub, plot('sol'))).toBe(hub);
      const atA = run(hub, plot(NODE_A));
      expect(run(atA, plot('sol'))).toBe(atA);
      expect(atA.activeRoute).not.toContain('sol');
    });

    it('CLEAR_ROUTE empties the route', () => {
      expect(
        run(make({ activeRoute: [NODE_A, NODE_B] }), { type: 'CLEAR_ROUTE' }).activeRoute
      ).toEqual([]);
    });

    it.each(ALL_PHASES)('both preserve gamePhase in %s', (phase) => {
      const state = PHASE_STATES[phase];
      expect(run(state, plot('sol')).gamePhase).toBe(phase);
      expect(run(state, { type: 'CLEAR_ROUTE' }).gamePhase).toBe(phase);
    });
  });

  describe('TAP_ROUTE_NODE', () => {
    const tap = (nodeId: string): GameAction => ({ type: 'TAP_ROUTE_NODE', payload: { nodeId } });

    it('appends one adjacent hop at a time and rejects non-adjacent taps (same reference)', () => {
      expect(run(hub, tap(NODE_B))).toBe(hub);
      const r = runAll(hub, [tap(NODE_A), tap(NODE_B)]);
      expect(r.activeRoute).toEqual([NODE_A, NODE_B]);
    });

    it('pops the tail, truncates at an earlier stop, and clears on the current system', () => {
      const full = runAll(hub, [tap(NODE_A), tap(NODE_B)]);
      expect(run(full, tap(NODE_B)).activeRoute).toEqual([NODE_A]);
      expect(run(full, tap(NODE_A)).activeRoute).toEqual([NODE_A]);
      expect(run(full, tap('sol')).activeRoute).toEqual([]);
    });

    it('rejects unrevealed and nonexistent systems (same reference)', () => {
      for (const nodeId of [UNREVEALED_NODE, 'no-such-node', 'constructor']) {
        expect(run(hub, tap(nodeId))).toBe(hub);
      }
    });
  });

  describe('SAVE_ROUTE_SLOT / LOAD_ROUTE_SLOT', () => {
    it('saves the active route as the saved course and overwrites on re-save', () => {
      const first = runAll(hub, [plot(NODE_A), save()]);
      expect(first.routeSlots).toEqual({ [SAVED_COURSE_SLOT_ID]: [NODE_A] });
      const second = runAll(first, [plot(NODE_B), save()]);
      expect(second.routeSlots).toEqual({ [SAVED_COURSE_SLOT_ID]: [NODE_A, NODE_B] });
    });

    it('loads the saved course into activeRoute', () => {
      const state = make({
        ...KNOWN_AB,
        routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_A, NODE_B] },
        activeRoute: [NO_PORT_NODE],
      });
      expect(run(state, load()).activeRoute).toEqual([NODE_A, NODE_B]);
    });

    it('rejects a saved course that includes an unrevealed system (same reference)', () => {
      const state = make({ routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_A, UNREVEALED_NODE] } });
      expect(run(state, load())).toBe(state);
    });

    it('rejects a saved course that is not a contiguous chain from here (same reference)', () => {
      const state = make({ ...KNOWN_AB, routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_B] } }); // Sol → B is not a lane
      expect(run(state, load())).toBe(state);
    });

    it('loading with no saved course is a no-op (same reference)', () => {
      const state = make({ routeSlots: {} });
      expect(run(state, load())).toBe(state);
    });

    it('auto-reverses when already standing at the saved destination', () => {
      const state = make({
        ...KNOWN_AB,
        currentLocationId: NODE_B,
        routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_A, NODE_B] },
      });
      // Heads back the way it came: the leading stop equal to the current system is dropped.
      expect(run(state, load()).activeRoute).toEqual([NODE_A]);
    });

    it('an empty saved course loads as an empty route', () => {
      const state = make({ routeSlots: { [SAVED_COURSE_SLOT_ID]: [] }, activeRoute: [NODE_A] });
      expect(run(state, load()).activeRoute).toEqual([]);
    });

    it('save → load round-trips and never mutates the stored course', () => {
      const state = make({
        ...KNOWN_AB,
        currentLocationId: NODE_B,
        activeRoute: [NODE_A, NODE_B],
      });
      const saved = run(state, save());
      const loaded = run(saved, load());
      expect(loaded.activeRoute).toEqual([NODE_A]);
      expect(loaded.routeSlots).toEqual({ [SAVED_COURSE_SLOT_ID]: [NODE_A, NODE_B] });
    });

    it.each(ALL_PHASES)('both preserve gamePhase in %s', (phase) => {
      const state = { ...PHASE_STATES[phase], routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_A] } };
      expect(run(state, save()).gamePhase).toBe(phase);
      expect(run(state, load()).gamePhase).toBe(phase);
    });
  });

  describe('CHART_FRONTIER_EDGE (a system scan, made from inside the system)', () => {
    it('costs 5 EN, marks the system scanned and reveals its neighbours', () => {
      const state = atA({ currentEnergy: 50 });
      const r = run(state, chart(NODE_A));
      expect(GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST).toBe(5);
      expect(r.currentEnergy).toBe(45);
      expect(r.scannedSystemIds).toContain(NODE_A);
      for (const n of getDirectNeighborIds(NODE_A, state.universeEdges)) {
        expect(r.revealedNodeIds).toContain(n);
      }
      expect(r.revealedNodeIds.length).toBeGreaterThan(state.revealedNodeIds.length);
    });

    it('can spend exactly the last 5 EN, but not when below the cost', () => {
      expect(run(atA({ currentEnergy: 5 }), chart(NODE_A)).currentEnergy).toBe(0);
      const poor = atA({ currentEnergy: 4.99 });
      expect(run(poor, chart(NODE_A))).toBe(poor);
    });

    it('is a free no-op on an already-scanned system', () => {
      const state = make({ currentEnergy: 10 });
      expect(state.scannedSystemIds).toContain('sol');
      expect(run(state, chart('sol'))).toBe(state);
    });

    it('cannot scan a system that is not yet revealed (no fog-of-war bypass)', () => {
      const state = make({ currentEnergy: 50 });
      expect(run(state, chart(UNREVEALED_NODE))).toBe(state);
    });

    it('refuses a revealed system the ship has not flown to: no Energy, no scan, no new lanes', () => {
      const state = make({ currentEnergy: 50 });
      expect(state.currentLocationId).toBe('sol');
      expect(state.revealedNodeIds).toContain(NODE_A);
      expect(state.scannedSystemIds).not.toContain(NODE_A);
      expect(run(state, chart(NODE_A))).toBe(state);
    });

    it('is cumulative and preserves gamePhase', () => {
      const r = runAll(atA({ gamePhase: 'SPACEPORT_MARKET', currentEnergy: 20 }), [
        chart(NODE_A),
        chart(NODE_A),
      ]);
      expect(r.currentEnergy).toBe(15);
      expect(r.gamePhase).toBe('SPACEPORT_MARKET');
    });
  });

  describe('SCAN_CURRENT_SYSTEM', () => {
    const scan: GameAction = { type: 'SCAN_CURRENT_SYSTEM' };

    it('arriving at an unscanned system keeps its neighbours hidden until scanned', () => {
      const arrived = run(transit({ activeHop: hop('sol', NODE_A, 1) }), tick(5));
      expect(arrived.currentLocationId).toBe(NODE_A);
      expect(arrived.scannedSystemIds).not.toContain(NODE_A);
      const hidden = getDirectNeighborIds(NODE_A, arrived.universeEdges).filter(
        (n) => !BASE.revealedNodeIds.includes(n)
      );
      for (const n of hidden) expect(arrived.revealedNodeIds).not.toContain(n);
    });

    it('costs 5 EN, marks the current system scanned and reveals 1..5 neighbours', () => {
      const r = run(atA({ currentEnergy: 50 }), scan);
      expect(r.currentEnergy).toBe(45);
      expect(r.scannedSystemIds).toContain(NODE_A);
      const neighbours = getDirectNeighborIds(NODE_A, r.universeEdges);
      expect(neighbours.length).toBeGreaterThanOrEqual(1);
      expect(neighbours.length).toBeLessThanOrEqual(5);
      for (const n of neighbours) expect(r.revealedNodeIds).toContain(n);
    });

    it('charts lanes only: no body of the system is scanned by it', () => {
      const state = atA({ currentEnergy: 50 });
      expect(run(state, scan).scannedBodyIds).toEqual(state.scannedBodyIds);
    });

    it('counts once toward Frontier Cartographer, and not when it is refused', () => {
      const state = atA({ currentEnergy: 50 });
      const r = run(state, scan);
      expect(r.milestones.frontierEdgesChartedCount).toBe(
        state.milestones.frontierEdgesChartedCount + 1
      );
      expect(run(r, scan)).toBe(r);
      expect(run(state, chart(NODE_B)).milestones.frontierEdgesChartedCount).toBe(
        state.milestones.frontierEdgesChartedCount
      );
    });

    it('is a same-reference no-op when already scanned, unaffordable, or mid-hop', () => {
      const scanned = atA({ scannedSystemIds: ['sol', NODE_A], currentEnergy: 50 });
      expect(run(scanned, scan)).toBe(scanned);
      const poor = atA({ currentEnergy: 4 });
      expect(run(poor, scan)).toBe(poor);
      const mid = transit();
      expect(run(mid, scan)).toBe(mid);
    });

    it('is a same-reference no-op for a current location missing from the universe', () => {
      const ghost = atA({ currentLocationId: 'no-such-node', currentEnergy: 50 });
      expect(run(ghost, scan)).toBe(ghost);
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9. universeGenerator
// ═════════════════════════════════════════════════════════════════════════════

describe('universeGenerator invariants', () => {
  const universe = generateUniverseFromSeed(SEED);

  it('is deterministic per seed and diverges across seeds', () => {
    expect(generateUniverseFromSeed(SEED)).toEqual(universe);
    const other = generateUniverseFromSeed(`${SEED}-other`);
    const names = (u: typeof universe) => Object.values(u.universeNodes).map((n) => n.name);
    expect(names(other)).not.toEqual(names(universe));
  });

  it('builds 54 systems by default and clamps small counts to at least 12', () => {
    expect(Object.keys(universe.universeNodes)).toHaveLength(54);
    expect(Object.keys(generateUniverseFromSeed(SEED, 3).universeNodes)).toHaveLength(12);
    expect(Object.keys(generateUniverseFromSeed(SEED, 20).universeNodes)).toHaveLength(20);
  });

  it('normalises blank seeds to the default and trims whitespace', () => {
    expect(generateUniverseFromSeed('   ').originalSeed).toBe('sol-prime-001');
    expect(generateUniverseFromSeed('  abc  ').originalSeed).toBe('abc');
    expect(generateUniverseFromSeed('  abc  ')).toEqual(generateUniverseFromSeed('abc'));
  });

  it('Sol is the Safe, discovered, spaceport-equipped origin with Safe starter bodies', () => {
    const sol = universe.universeNodes.sol;
    expect(sol).toMatchObject({
      name: 'Sol',
      hasSpaceport: true,
      isDiscovered: true,
    });
    expect(universe.universeBodies.sol?.some((b) => b.minableElements.length > 0)).toBe(true);
  });

  it('system names are unique and every node id matches its key', () => {
    const nodes = Object.entries(universe.universeNodes);
    expect(new Set(nodes.map(([, n]) => n.name)).size).toBe(nodes.length);
    for (const [id, node] of nodes) expect(node.id).toBe(id);
  });

  it('edges are valid, unique, loop-free and form one connected component', () => {
    const ids = new Set(Object.keys(universe.universeNodes));
    const keys = new Set<string>();
    for (const e of universe.universeEdges) {
      expect(ids.has(e.sourceId)).toBe(true);
      expect(ids.has(e.targetId)).toBe(true);
      expect(e.sourceId).not.toBe(e.targetId);
      expect(e.distanceLY).toBeGreaterThan(0);
      keys.add([e.sourceId, e.targetId].sort().join('|'));
    }
    expect(keys.size).toBe(universe.universeEdges.length);
    const seen = new Set<string>(['sol']);
    const queue = ['sol'];
    for (const current of queue) {
      for (const n of getDirectNeighborIds(current, universe.universeEdges)) {
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    expect(seen.size).toBe(ids.size);
  });

  it('initial fog of war is exactly sol + its direct neighbours, deduped', () => {
    const expected = new Set(['sol', ...getDirectNeighborIds('sol', universe.universeEdges)]);
    expect(new Set(universe.revealedNodeIds)).toEqual(expected);
    expect(hasDuplicates(universe.revealedNodeIds)).toBe(false);
    expect(universe.revealedNodeIds.length).toBeLessThan(
      Object.keys(universe.universeNodes).length
    );
  });

  it('bodies: keyed by real systems, unique ids, consistent systemId, valid parents', () => {
    const allBodies = Object.entries(universe.universeBodies).flatMap(([systemId, bodies]) =>
      bodies.map((b) => ({ systemId, b }))
    );
    expect(Object.keys(universe.universeBodies).sort()).toEqual(
      Object.keys(universe.universeNodes).sort()
    );
    expect(hasDuplicates(allBodies.map(({ b }) => b.id))).toBe(false);
    for (const { systemId, b } of allBodies) {
      expect(b.systemId).toBe(systemId);
      if (b.kind === 'planet') expect(b.parentBodyId).toBeNull();
      else
        expect(universe.universeBodies[systemId]?.some((p) => p.id === b.parentBodyId)).toBe(true);
    }
    for (const [id, node] of Object.entries(universe.universeNodes)) {
      expect(node.bodyCount).toBe(universe.universeBodies[id]?.length);
    }
  });

  it('every one of the 118 elements is minable on at least one body', () => {
    const minable = new Set(
      Object.values(universe.universeBodies)
        .flat()
        .flatMap((b) => b.minableElements)
    );
    expect(FULL_PERIODIC_ELEMENTS).toHaveLength(118);
    expect(FULL_PERIODIC_ELEMENTS.map((e) => e.atomicNumber)).toEqual(range(1, 118));
    for (const el of FULL_PERIODIC_ELEMENTS) expect(minable.has(el.symbol), el.symbol).toBe(true);
  });

  describe('fog-of-war helpers', () => {
    const edges = deepFreeze(universe.universeEdges);

    it('getDirectNeighborIds is symmetric and deduped; unknown ids have no neighbours', () => {
      for (const n of getDirectNeighborIds(NODE_A, edges)) {
        expect(getDirectNeighborIds(n, edges)).toContain(NODE_A);
      }
      expect(hasDuplicates(getDirectNeighborIds('sol', edges))).toBe(false);
      expect(getDirectNeighborIds('no-such-node', edges)).toEqual([]);
    });

    it('revealArrivedSystemOnly is pure, idempotent, order-preserving and adds only the arrival', () => {
      const revealed = deepFreeze(['sol']);
      const once = revealArrivedSystemOnly(revealed, NODE_A);
      expect(revealed).toEqual(['sol']);
      expect(once).toEqual(['sol', NODE_A]);
      expect(revealArrivedSystemOnly(once, NODE_A)).toEqual(once);
    });

    it('revealAdjacentOnSystemScan reveals neighbours, ignores unknown ids, never mutates', () => {
      const nodes = deepFreeze(universe.universeNodes);
      const scan = revealAdjacentOnSystemScan(
        nodes,
        deepFreeze(['sol']),
        deepFreeze(['sol']),
        NODE_A,
        edges
      );
      expect(scan.scannedSystemIds).toEqual(['sol', NODE_A]);
      expect(hasDuplicates(scan.revealedNodeIds)).toBe(false);
      for (const n of getDirectNeighborIds(NODE_A, edges)) {
        expect(scan.revealedNodeIds).toContain(n);
      }
      const ghost = revealAdjacentOnSystemScan(nodes, ['sol'], ['sol'], 'no-such-node', edges);
      expect(ghost.revealedNodeIds).toEqual(['sol']);
      expect(ghost.scannedSystemIds).toEqual(['sol']);
      expect(ghost.newlyRevealedIds).toEqual([]);
    });

    it('known subgraph only exposes revealed nodes / fully revealed edges', () => {
      const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
        universe.universeNodes,
        edges,
        universe.revealedNodeIds,
        universe.scannedSystemIds
      );
      expect(Object.keys(knownNodes).sort()).toEqual([...universe.revealedNodeIds].sort());
      const revealed = new Set(universe.revealedNodeIds);
      for (const e of knownEdges) {
        expect(revealed.has(e.sourceId) && revealed.has(e.targetId)).toBe(true);
      }
      const empty = getKnownUniverseSubgraph(universe.universeNodes, edges, [], []);
      expect(empty.knownEdges).toEqual([]);
      expect(empty.knownNodes).toEqual({});
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9b. Regression tests for the four edge cases found by this suite
// ═════════════════════════════════════════════════════════════════════════════

describe('regression: TIME_SKIP_CLICK arrival parity with TICK', () => {
  const finishing = (to: string, o: Partial<GameState> = {}): GameState =>
    transit({
      currentLocationId: 'sol',
      activeHop: hop('sol', to, 1),
      activeRoute: [NODE_B],
      ambushTriggeredThisLeg: true,
      lastSpaceportSystemId: 'sol',
      ...o,
    });
  const skipTo = (destinationHasSpaceport?: boolean): GameAction => ({
    type: 'TIME_SKIP_CLICK',
    payload: { comboTier: 10, destinationHasSpaceport },
  });

  it('destinationHasSpaceport: true → SPACEPORT_WELCOME, records the port, completes the hop', () => {
    const state = finishing(PORT_NODE);
    const r = run(state, skipTo(true));
    expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(r.currentLocationId).toBe(PORT_NODE);
    expect(r.lastSpaceportSystemId).toBe(PORT_NODE);
    expect(r.activeRoute).toEqual([NODE_B]);
    expect(r.activeHop).toBeNull();
    expect(r.ambushTriggeredThisLeg).toBe(false);
    expect(r.revealedNodeIds).toEqual(revealArrivedSystemOnly(state.revealedNodeIds, PORT_NODE));
  });

  it.each([false, undefined])(
    'destinationHasSpaceport: %s → STAR_SYSTEM_HUB, last spaceport unchanged',
    (flag) => {
      const state = finishing(NO_PORT_NODE, { lastSpaceportSystemId: NODE_A });
      const r = run(state, skipTo(flag));
      expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
      expect(r.currentLocationId).toBe(NO_PORT_NODE);
      expect(r.lastSpaceportSystemId).toBe(NODE_A);
      expect(r.activeRoute).toEqual([NODE_B]);
      expect(r.activeHop).toBeNull();
      expect(r.ambushTriggeredThisLeg).toBe(false);
      expect(r.revealedNodeIds).toContain(NO_PORT_NODE);
    }
  );

  it('matches TICK arrival at a spaceport on every field except solar regen', () => {
    const state = finishing(PORT_NODE);
    const viaTick = run(state, tick(1));
    const viaSkip = run(state, skipTo(true));
    expect(viaSkip.gamePhase).toBe('SPACEPORT_WELCOME');
    const ignoreRegenAndClock = {
      hackBots: [],
      currentEnergy: 0,
      elapsedSeconds: 0,
      totalElapsedSeconds: 0,
      hourlyRemainderSeconds: 0,
      pendingMaintenanceCredits: 0,
    };
    expect({ ...viaSkip, ...ignoreRegenAndClock }).toEqual({ ...viaTick, ...ignoreRegenAndClock });
  });

  it('with no explicit flag, derives the spaceport from the universe like TICK does', () => {
    const r = run(finishing(PORT_NODE), skipTo(undefined));
    expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(r.lastSpaceportSystemId).toBe(PORT_NODE);
  });

  it('ignores a flag that disagrees with the universe, in both directions', () => {
    const atPort = run(finishing(PORT_NODE), skipTo(false));
    expect(atPort.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(atPort.lastSpaceportSystemId).toBe(PORT_NODE);
    const atNoPort = run(finishing(NO_PORT_NODE), skipTo(true));
    expect(atNoPort.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(atNoPort.lastSpaceportSystemId).toBe('sol');
  });

  it('a skip that does not finish the hop stays IN_TRANSIT even when the flag is true', () => {
    const state = transit({ activeHop: hop('sol', PORT_NODE, 100) });
    const r = run(state, {
      type: 'TIME_SKIP_CLICK',
      payload: { comboTier: 0, destinationHasSpaceport: true },
    });
    expect(r.gamePhase).toBe('IN_TRANSIT');
    expect(r.activeHop?.remainingSeconds).toBe(99);
    expect(r.lastSpaceportSystemId).toBe(state.lastSpaceportSystemId);
  });
});

describe('regression: TICK arrival records lastSpaceportSystemId', () => {
  const finishing = (to: string, o: Partial<GameState> = {}): GameState =>
    transit({
      currentLocationId: 'sol',
      activeHop: hop('sol', to, 1),
      activeRoute: [NODE_B],
      ambushTriggeredThisLeg: true,
      lastSpaceportSystemId: 'sol',
      ...o,
    });
  const tickTo = (destinationHasSpaceport?: boolean): GameAction => ({
    type: 'TICK',
    payload: { deltaMs: 1000, deltaSeconds: 1, destinationHasSpaceport },
  });

  it('arriving at a spaceport system → SPACEPORT_WELCOME and lastSpaceportSystemId = destination', () => {
    const r = run(finishing(PORT_NODE), tick(1));
    expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(r.currentLocationId).toBe(PORT_NODE);
    expect(r.lastSpaceportSystemId).toBe(PORT_NODE);
    expect(r.activeRoute).toEqual([NODE_B]);
    expect(r.activeHop).toBeNull();
    expect(r.ambushTriggeredThisLeg).toBe(false);
  });

  it('arriving at a system without a spaceport → HUB and lastSpaceportSystemId untouched', () => {
    const r = run(finishing(NO_PORT_NODE, { lastSpaceportSystemId: PORT_NODE }), tick(1));
    expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(r.lastSpaceportSystemId).toBe(PORT_NODE);
  });

  it('an unfinished hop leaves lastSpaceportSystemId alone', () => {
    const state = finishing(PORT_NODE, { activeHop: hop('sol', PORT_NODE, 100) });
    const r = run(state, tick(1));
    expect(r.gamePhase).toBe('IN_TRANSIT');
    expect(r.lastSpaceportSystemId).toBe('sol');
  });

  it('ignores an explicit boolean that disagrees with the universe, in both directions', () => {
    const noPort = run(finishing(NO_PORT_NODE), tickTo(true));
    expect(noPort.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(noPort.lastSpaceportSystemId).toBe('sol');
    const port = run(finishing(PORT_NODE), tickTo(false));
    expect(port.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(port.lastSpaceportSystemId).toBe(PORT_NODE);
  });

  it('an unknown destination id is treated as having no spaceport', () => {
    // Direct reducer call: a hop to a nonexistent node is unrealistic input, so the
    // global revealedNodeIds invariant (checked by `run`) intentionally does not apply.
    const r = gameReducer(deepFreeze(finishing('no-such-node')), tick(1));
    expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(r.lastSpaceportSystemId).toBe('sol');
  });
});

describe('regression: ACKNOWLEDGE_PIRATE_LOSS hop completion records lastSpaceportSystemId', () => {
  const ack = (destinationHasSpaceport?: boolean): GameAction => ({
    type: 'ACKNOWLEDGE_PIRATE_LOSS',
    payload: { destinationHasSpaceport },
  });
  const finished = (remainingSeconds: number, o: Partial<GameState> = {}): GameState => ({
    ...PHASE_STATES.PIRATE_LOSS,
    currentLocationId: NODE_A,
    lastSpaceportSystemId: 'sol',
    activeHop: hop(NODE_A, PORT_NODE, remainingSeconds),
    activeRoute: [NODE_B],
    ...o,
  });

  it.each([0, -1])(
    'remainingSeconds %s + destinationHasSpaceport: true → SPACEPORT_WELCOME, port recorded',
    (remaining) => {
      const state = finished(remaining);
      expect(state.gamePhase).toBe('PIRATE_LOSS');
      const r = run(state, ack(true));
      expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
      expect(r.currentLocationId).toBe(PORT_NODE);
      expect(r.lastSpaceportSystemId).toBe(PORT_NODE);
      expect(r.activeRoute).toEqual([NODE_B]);
      expect(r.activeHop).toBeNull();
      expect(r.ambushTriggeredThisLeg).toBe(false);
      expect(r.revealedNodeIds).toContain(PORT_NODE);
    }
  );

  it.each([true, false, undefined])(
    'a destination without a spaceport → STAR_SYSTEM_HUB, lastSpaceportSystemId preserved (flag %s ignored)',
    (flag) => {
      const state = finished(0, {
        lastSpaceportSystemId: NODE_A,
        activeHop: hop(NODE_A, NO_PORT_NODE, 0),
      });
      const r = run(state, ack(flag));
      expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
      expect(r.currentLocationId).toBe(NO_PORT_NODE);
      expect(r.lastSpaceportSystemId).toBe(NODE_A);
    }
  );

  it.each([false, undefined])(
    'a destination with a spaceport still docks when the payload flag is %s',
    (flag) => {
      const r = run(finished(0), ack(flag));
      expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
      expect(r.lastSpaceportSystemId).toBe(PORT_NODE);
    }
  );

  it('an unfinished hop (time remaining) resumes IN_TRANSIT and never records a spaceport', () => {
    const r = run(finished(10), ack(true));
    expect(r.gamePhase).toBe('IN_TRANSIT');
    expect(r.lastSpaceportSystemId).toBe('sol');
  });
});

describe('regression: CHART_FRONTIER_EDGE unknown node id', () => {
  it.each(['no-such-node', '', 'constructor', '__proto__', 'toString'])(
    'unknown id %j returns the same state and costs no energy',
    (frontierNodeId) => {
      const state = make({ currentEnergy: 50 });
      const r = run(state, { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId } });
      expect(r).toBe(state);
      expect(r.currentEnergy).toBe(50);
      for (const id of r.revealedNodeIds) expect(r.universeNodes[id]).toBeDefined();
    }
  );

  it('a revealed, unscanned id charts when the ship is in it', () => {
    const r = run(
      make({ gamePhase: 'STAR_SYSTEM_HUB', currentLocationId: NODE_A, currentEnergy: 50 }),
      { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: NODE_A } }
    );
    expect(r.currentEnergy).toBe(45);
    expect(r.revealedNodeIds).toContain(NODE_B);
  });
});

describe('regression: EXECUTE_TRADE price guard', () => {
  const market = (o: Partial<GameState> = {}) =>
    make({ gamePhase: 'SPACEPORT_MARKET', credits: 100, cargo: { Fe: 5 }, ...o });

  it.each([-1, -0.01, -1000])(
    'SELL at price %s returns the same state; credits never drop',
    (price) => {
      const state = market({ credits: 3 });
      const r = run(state, trade('SELL', 2, price));
      expect(r).toBe(state);
      expect(r.credits).toBe(3);
      expect(r.cargo).toEqual({ Fe: 5 });
    }
  );

  it('SELL at a negative price with 0 credits cannot go below 0', () => {
    const state = market({ credits: 0 });
    expect(run(state, trade('SELL', 1, -5))).toBe(state);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'BUY at price %s returns the same state (no minted credits)',
    (price) => {
      const state = market();
      expect(run(state, trade('BUY', 1, price))).toBe(state);
    }
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY])(
    'non-finite quantity %s is rejected',
    (quantity) => {
      const state = market();
      expect(run(state, trade('BUY', quantity, 1))).toBe(state);
      expect(run(state, trade('SELL', quantity, 1))).toBe(state);
    }
  );

  it('a price of 0 is rejected for BUY and SELL, so no goods leave or enter for free', () => {
    const state = market({ cargo: { Fe: 5 } });
    expect(run(state, trade('SELL', 2, 0))).toBe(state);
    expect(run(state, trade('BUY', 2, 0))).toBe(state);
  });
});

describe('regression: ACKNOWLEDGE_PIRATE_LOSS with no activeHop', () => {
  const ack = (destinationHasSpaceport?: boolean): GameAction => ({
    type: 'ACKNOWLEDGE_PIRATE_LOSS',
    payload: { destinationHasSpaceport },
  });
  const noHop = (o: Partial<GameState> = {}): GameState => ({
    ...PHASE_STATES.PIRATE_LOSS,
    currentLocationId: NODE_A,
    lastSpaceportSystemId: 'sol',
    activeHop: null,
    activeRoute: [],
    ...o,
  });

  it.each([true, false, undefined])(
    'at a spaceport system → SPACEPORT_WELCOME and records the current system (flag %s ignored)',
    (flag) => {
      const r = run(noHop({ currentLocationId: PORT_NODE }), ack(flag));
      expect(r.gamePhase).toBe('SPACEPORT_WELCOME');
      expect(r.lastSpaceportSystemId).toBe(PORT_NODE);
      expect(r.activeHop).toBeNull();
      expect(r.ambushTriggeredThisLeg).toBe(false);
      expect(r.currentLocationId).toBe(PORT_NODE);
    }
  );

  it.each([true, false, undefined])(
    'at a system without a spaceport → STAR_SYSTEM_HUB (flag %s ignored)',
    (flag) => {
      const r = run(noHop({ currentLocationId: NO_PORT_NODE }), ack(flag));
      expect(r.gamePhase).toBe('STAR_SYSTEM_HUB');
      expect(r.lastSpaceportSystemId).toBe('sol');
      expect(r.ambushTriggeredThisLeg).toBe(false);
    }
  );

  it('still applies the engine toll', () => {
    const cargo = { Fe: 4, Au: 2 };
    const r = run(noHop({ cargo }), ack());
    expect(Object.values(r.cargo).reduce((a, b) => a + b, 0)).toBeLessThan(6);
    expect(r.currentEnergy).toBe(noHop().currentEnergy);
  });

  it('still applies the empty-hold -5 EN penalty, clamped at 0', () => {
    expect(run(noHop({ cargo: {}, currentEnergy: 50 }), ack()).currentEnergy).toBe(45);
    expect(run(noHop({ cargo: {}, currentEnergy: 3 }), ack()).currentEnergy).toBe(0);
    expect(run(noHop({ cargo: {}, currentEnergy: 0 }), ack()).currentEnergy).toBe(0);
  });

  it.each([true, false, undefined])(
    'never yields IN_TRANSIT with a null hop (flag %s); every phase but PIRATE_LOSS refuses it',
    (flag) => {
      for (const phase of ALL_PHASES) {
        const start = { ...PHASE_STATES[phase], activeHop: null };
        const r = run(start, ack(flag));
        if (phase === 'PIRATE_LOSS') {
          expect(r.gamePhase === 'IN_TRANSIT' && r.activeHop === null, phase).toBe(false);
        } else {
          expect(r, phase).toBe(start);
        }
      }
    }
  );

  it('with an unfinished hop it still resumes IN_TRANSIT (unchanged)', () => {
    const r = run(PHASE_STATES.PIRATE_LOSS, ack(true));
    expect(r.gamePhase).toBe('IN_TRANSIT');
    expect(r.activeHop).toEqual(PHASE_STATES.PIRATE_LOSS.activeHop);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9b. Job Board contracts (ledger coverage; deep behavior lives in contracts.test.ts)
// ═════════════════════════════════════════════════════════════════════════════

describe('job board actions', () => {
  // Chart the whole sector: contracts only link Starports, and Sol's neighbors may not be ports.
  const charted = Object.keys(BASE.universeNodes);
  const board = (o: Partial<GameState> = {}): GameState =>
    make({
      gamePhase: 'SPACEPORT_JOB_BOARD',
      credits: 500,
      revealedNodeIds: charted,
      scannedSystemIds: charted,
      ...o,
    });
  const firstListing = (s: GameState) =>
    must(getAvailableContractsForPort(s, 'sol')[0], 'sol listing');

  it('ENTER_JOB_BOARD / LEAVE_JOB_BOARD only move between the port and the board', () => {
    const port = make({ gamePhase: 'SPACEPORT_WELCOME' });
    expect(run(port, { type: 'ENTER_JOB_BOARD' }).gamePhase).toBe('SPACEPORT_JOB_BOARD');
    expect(run(board(), { type: 'LEAVE_JOB_BOARD' }).gamePhase).toBe('SPACEPORT_WELCOME');
    expect(run(board(), { type: 'ENTER_JOB_BOARD' }).gamePhase).toBe('SPACEPORT_JOB_BOARD');
    expect(run(port, { type: 'LEAVE_JOB_BOARD' })).toBe(port);
  });

  it('ENTER_BANK / LEAVE_BANK only move between the port and the bank', () => {
    const port = make({ gamePhase: 'SPACEPORT_WELCOME', credits: 500 });
    expect(run(port, { type: 'ENTER_BANK' }).gamePhase).toBe('SPACEPORT_BANK');
    const bank = make({ gamePhase: 'SPACEPORT_BANK', credits: 500 });
    expect(run(bank, { type: 'LEAVE_BANK' }).gamePhase).toBe('SPACEPORT_WELCOME');
    expect(run(bank, { type: 'ENTER_BANK' })).toBe(bank);
    expect(run(port, { type: 'LEAVE_BANK' })).toBe(port);
  });

  it('TAKE_LOAN credits the principal and PAYOFF_LOAN settles it in full', () => {
    const bank = make({ gamePhase: 'SPACEPORT_BANK', credits: 500 });
    const taken = run(bank, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } });
    expect(taken.activeLoans).toHaveLength(1);
    expect(taken.credits).toBeGreaterThan(500);
    expect(taken.totalLoanBorrowedCredits).toBe(taken.activeLoans[0].principalCredits);
    const settled = run(taken, {
      type: 'PAYOFF_LOAN',
      payload: { loanId: taken.activeLoans[0].id },
    });
    expect(settled.activeLoans).toHaveLength(0);
    expect(settled.credits).toBe(500);
  });

  it('ACCEPT_CONTRACT → COMPLETE_CONTRACT round-trips the deposit and pays bid + deposit', () => {
    const start = board();
    const listing = firstListing(start);
    const accepted = run(start, { type: 'ACCEPT_CONTRACT', payload: { contract: listing } });
    expect(accepted.activeContracts).toHaveLength(1);
    expect(accepted.credits).toBe(500 - listing.depositCredits);
    const there = {
      ...accepted,
      currentLocationId: listing.destinationSystemId,
      cargo: { [listing.elementSymbol ?? 'Fe']: listing.elementQuantity ?? 0 },
    };
    const done = run(there, { type: 'COMPLETE_CONTRACT', payload: { contractId: listing.id } });
    expect(done.activeContracts).toHaveLength(0);
    expect(done.credits).toBe(500 + listing.bidCredits);
  });

  it('DISMISS_EXPIRED_CONTRACT_NOTICE removes one notice or all of them', () => {
    const notice = (id: string) => ({
      id,
      kind: 'passenger' as const,
      title: 'A B',
      originSystemId: 'sol',
      destinationSystemId: NODE_A,
      depositCredits: 10,
      bidCredits: 100,
      expiredAtTick: 5,
    });
    const s = make({ recentExpiredContracts: [notice('a'), notice('b')] });
    const one = run(s, { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE', payload: { contractId: 'a' } });
    expect(one.recentExpiredContracts.map((n) => n.id)).toEqual(['b']);
    expect(run(s, { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' }).recentExpiredContracts).toEqual([]);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9b. Unmanned probes
// ═════════════════════════════════════════════════════════════════════════════

describe('unmanned probes', () => {
  const docked = (credits: number): GameState =>
    make({
      gamePhase: 'SPACEPORT_WELCOME',
      credits,
      probes: { recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 },
    });

  it('BUY_PROBE spends whole credits and stocks the probe bay', () => {
    const bought = run(docked(200), { type: 'BUY_PROBE', payload: { tierId: 'recon_mk2' } });
    expect(bought.credits).toBe(90);
    expect(bought.probes).toEqual({ recon_mk1: 0, recon_mk2: 1, recon_mk3: 0 });
    const poor = docked(10);
    expect(run(poor, { type: 'BUY_PROBE', payload: { tierId: 'recon_mk1' } })).toBe(poor);
  });

  it('LAUNCH_PROBE flies, reveals and catalogs what it reaches, and DISMISS_PROBE_NOTICE clears the banner', () => {
    const ready = make({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
    });
    const direction = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).find(
      (d) =>
        run(ready, { type: 'LAUNCH_PROBE', payload: { tierId: 'recon_mk1', direction: d } }) !==
        ready
    );
    expect(direction).toBeDefined();
    const sent = run(ready, {
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon_mk1', direction: direction ?? 'N' },
    });
    expect(sent.activeProbes).toHaveLength(1);
    expect(sent.probes.recon_mk1).toBe(1);
    const probeId = sent.activeProbes[0].id;
    const edited = run(sent, {
      type: 'UPDATE_PROBE_SCRIPT',
      payload: { probeId, scriptName: 'Custom', source: 'def main():\n    return None\n' },
    });
    const stepped = run(edited, {
      type: 'PROBE_STEP',
      payload: {
        probeId,
        memory: {},
        rng: { words: [], index: 0 },
        fault: { kind: 'ValueError', message: 'test', line: 1, col: 1, stack: [], memoryKeys: [] },
      },
    });
    const clearedFault = run(stepped, { type: 'PROBE_CLEAR_FAULT', payload: { probeId } });
    const done = run(clearedFault, {
      type: 'TICK',
      payload: { deltaMs: 1_000_000, deltaSeconds: 1000 },
    });
    expect(done.activeProbes).toHaveLength(0);
    expect(done.latestRetiredProbeNotice).not.toBeNull();
    const cleared = run(done, { type: 'DISMISS_PROBE_NOTICE' });
    expect(cleared.latestRetiredProbeNotice).toBeNull();
  });
});

describe('discovery reveal', () => {
  it('ACK_DISCOVERY clears a pending reveal and keeps every invariant', () => {
    const mined = mine(1, 26)(mining({ discoveredElementIds: [] }));
    expect(mined.lastDiscovery).toMatchObject({ symbol: 'Fe', source: 'MINING' });
    const cleared = run(mined, { type: 'ACK_DISCOVERY' });
    expect(cleared.lastDiscovery).toBeNull();
    expect(cleared.discoveredElementIds).toEqual([26]);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9c. Debug actions
// ═════════════════════════════════════════════════════════════════════════════

describe('debug actions', () => {
  const base = make({ credits: 1000, currentEnergy: 50, maxEnergy: 100 });
  /** A rejected `DEBUG_*` action changes nothing but the debug-command flag. */
  const flagged = (state: GameState): GameState => ({
    ...state,
    debug: { ...state.debug, commandUsed: true },
  });

  it('DEBUG_SET_CREDITS clamps to non-negative integer', () => {
    const r1 = run(base, { type: 'DEBUG_SET_CREDITS', payload: { credits: 12345 } });
    expect(r1.credits).toBe(12345);
    const r2 = run(base, { type: 'DEBUG_SET_CREDITS', payload: { credits: -50 } });
    expect(r2.credits).toBe(0);
    const r3 = run(base, { type: 'DEBUG_SET_CREDITS', payload: { credits: 123.9 } });
    expect(r3.credits).toBe(123);
    const r4 = run(base, {
      type: 'DEBUG_SET_CREDITS',
      payload: { credits: 'abc' as unknown as number },
    });
    expect(r4.credits).toBe(0);
  });

  it('DEBUG_SET_ENERGY clamps to [0, maxEnergy] integer', () => {
    const r1 = run(base, { type: 'DEBUG_SET_ENERGY', payload: { energy: 75 } });
    expect(r1.currentEnergy).toBe(75);
    const r2 = run(base, { type: 'DEBUG_SET_ENERGY', payload: { energy: -10 } });
    expect(r2.currentEnergy).toBe(0);
    const r3 = run(base, { type: 'DEBUG_SET_ENERGY', payload: { energy: 150 } });
    expect(r3.currentEnergy).toBe(100); // clamped to maxEnergy
    const r4 = run(base, { type: 'DEBUG_SET_ENERGY', payload: { energy: 50.7 } });
    expect(r4.currentEnergy).toBe(50);
    const r5 = run(base, {
      type: 'DEBUG_SET_ENERGY',
      payload: { energy: 'xyz' as unknown as number },
    });
    expect(r5.currentEnergy).toBe(0);
  });

  it('DEBUG_MOVE_PLAYER lands on a known system and ignores anything else', () => {
    const hub: GameState = { ...base, gamePhase: 'STAR_SYSTEM_HUB' };
    const target = Object.keys(hub.universeNodes).find((id) => id !== hub.currentLocationId) ?? '';
    const moved = run(hub, { type: 'DEBUG_MOVE_PLAYER', payload: { placeId: target } });
    expect(moved.currentLocationId).toBe(target);
    expect(moved.gamePhase).toBe('STAR_SYSTEM_HUB');
    const refused = run(hub, { type: 'DEBUG_MOVE_PLAYER', payload: { placeId: 'nowhere' } });
    expect(refused.currentLocationId).toBe(hub.currentLocationId);
    const gated = run(base, { type: 'DEBUG_MOVE_PLAYER', payload: { placeId: target } });
    expect(gated.currentLocationId).toBe(base.currentLocationId);
  });

  it('DEBUG_SPAWN, DEBUG_REMOVE, DEBUG_REVEAL, DEBUG_NEW_RUN and DEBUG_SKIP_TIME change the state and flag the run', () => {
    const held = run(base, SAMPLE_ACTIONS.DEBUG_SPAWN);
    expect(held.probes.recon_mk1).toBe(base.probes.recon_mk1 + 2);
    expect(held.debug.commandUsed).toBe(true);
    expect(run(base, SAMPLE_ACTIONS.DEBUG_REMOVE)).toEqual(flagged(base));
    expect(run(base, SAMPLE_ACTIONS.DEBUG_REVEAL)).toEqual(flagged(base));
    expect(run(base, SAMPLE_ACTIONS.DEBUG_NEW_RUN).originalSeed).toBe('tester-seed');
    expect(run(base, SAMPLE_ACTIONS.DEBUG_SKIP_TIME).elapsedSeconds).toBe(
      base.elapsedSeconds + 3600
    );
  });

  it('DEBUG_SET_MINIGAME_PARAM and DEBUG_RESET_MINIGAME_PARAMS keep the overrides valid', () => {
    const tune = (value: number) =>
      run(base, {
        type: 'DEBUG_SET_MINIGAME_PARAM',
        payload: { kind: 'MINING_PROBE_LANDER', paramId: 'gravityPercent', value },
      });
    expect(tune(1e9).debug.minigameTuning.MINING_PROBE_LANDER).toEqual({ gravityPercent: 300 });
    expect(tune(Number.NaN)).toEqual(flagged(base));
    const cleared = run(tune(150), { type: 'DEBUG_RESET_MINIGAME_PARAMS', payload: {} });
    expect(cleared.debug.tuned).toBe(false);
  });

  it('DEBUG_START_MINIGAME enters a live run only where the game can start, a practice run anywhere', () => {
    const start = (state: GameState, practice: boolean) =>
      run(state, { type: 'DEBUG_START_MINIGAME', payload: { kind: 'SIGNAL_JAMMER', practice } });
    expect(start(base, false)).toEqual(flagged(base));
    expect(start(PHASE_STATES.IN_TRANSIT, false).gamePhase).toBe('MINIGAME');
    expect(start(base, true).gamePhase).toBe('MINIGAME');
  });

  it('START_MINIGAME enters a live run only where the game can start', () => {
    const start = (state: GameState) =>
      run(state, { type: 'START_MINIGAME', payload: { kind: 'CARGO_SNAG' } });
    const entered = start(PHASE_STATES.SPACEPORT_WELCOME);
    expect(entered.gamePhase).toBe('MINIGAME');
    expect(entered.minigames.active?.kind).toBe('CARGO_SNAG');
    expect(entered.minigames.active?.practice).toBeUndefined();
    expect(start(base)).toBe(base);
    expect(start(entered)).toBe(entered);
  });
});

describe('financial actions', () => {
  it('DEBUG_SET_BANKRUPTCY_LIMIT stores a negative limit and DISMISS_FINANCIAL_ALERT clears notices', () => {
    const limited = run(make({ gamePhase: 'STAR_SYSTEM_HUB' }), {
      type: 'DEBUG_SET_BANKRUPTCY_LIMIT',
      payload: { limitCredits: -250 },
    });
    expect(limited.bankruptcyCreditLimit).toBe(-250);
    const cleared = run(limited, { type: 'DISMISS_FINANCIAL_ALERT' });
    expect(cleared.financialAlerts).toEqual([]);
  });
});

describe('tutorial actions', () => {
  it('SET_TUTORIAL_ENABLED, SET_TUTORIAL_SCREEN_UNDERSTOOD and RESET_TUTORIAL manage the tutorial block', () => {
    const off = run(make({ gamePhase: 'STAR_SYSTEM_HUB' }), {
      type: 'SET_TUTORIAL_ENABLED',
      payload: { enabled: false },
    });
    expect(off.tutorial.enabled).toBe(false);
    const marked = run(off, {
      type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD',
      payload: { screenId: 'star-system-hub', understood: true },
    });
    expect(marked.tutorial.dismissedScreenIds).toEqual(['star-system-hub']);
    const reset = run(marked, { type: 'RESET_TUTORIAL' });
    expect(reset.tutorial).toEqual({ enabled: true, dismissedScreenIds: [] });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
describe('colony actions', () => {
  const cost = COLONY_CONSTANTS.ESTABLISH_COST_CR;
  const ready = orbiting({ scannedBodyIds: [SOL_BODY.body.id], credits: cost });

  it('ESTABLISH_COLONY deducts the upfront cost and begins counting up', () => {
    const r = run(ready, SAMPLE_ACTIONS.ESTABLISH_COLONY);
    expect(r.gamePhase).toBe('ORBITING_BODY');
    expect(r.credits).toBe(ready.credits - cost);
    expect(r.colonyEstablishments).toEqual([
      {
        bodyId: SOL_BODY.body.id,
        progressSeconds: 0,
        establishedAtElapsedSeconds: r.elapsedSeconds,
      },
    ]);
    expect(r.colonies).toEqual([]);
    expect(r.financialLedger.at(-1)?.kind).toBe('COLONY_ESTABLISH');
  });

  it('ESTABLISH_COLONY needs no scan, but is refused when short on funds', () => {
    const unscanned = run(orbiting({ credits: cost }), SAMPLE_ACTIONS.ESTABLISH_COLONY);
    expect(unscanned.colonyEstablishments.map((b) => b.bodyId)).toEqual([SOL_BODY.body.id]);
    const broke = run(
      orbiting({ scannedBodyIds: [SOL_BODY.body.id], credits: 0 }),
      SAMPLE_ACTIONS.ESTABLISH_COLONY
    );
    expect(broke.colonyEstablishments).toEqual([]);
    expect(broke.credits).toBe(0);
  });

  it('REMOVE_COLONY cancels a build and removes an active colony', () => {
    const building = run(ready, SAMPLE_ACTIONS.ESTABLISH_COLONY);
    const cancelled = run(building, SAMPLE_ACTIONS.REMOVE_COLONY);
    expect(cancelled.colonyEstablishments).toEqual([]);
    expect(cancelled.financialLedger.at(-1)?.kind).toBe('COLONY_REMOVE');
    const done = run(run(building, tick(COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS)), {
      type: 'FINISH_COLONY',
      payload: { bodyId: SOL_BODY.body.id },
    });
    expect(done.colonies).toHaveLength(1);
    expect(run(done, SAMPLE_ACTIONS.REMOVE_COLONY).colonies).toEqual([]);
  });

  it('FINISH_COLONY locks in the earned tier and activates the colony', () => {
    let state = run(ready, SAMPLE_ACTIONS.ESTABLISH_COLONY);
    state = run(state, tick(COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS));
    const finished = run(state, SAMPLE_ACTIONS.FINISH_COLONY);
    expect(finished.colonies).toHaveLength(1);
    expect(finished.colonies[0].profitSharePct).toBe(COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT);
    expect(finished.colonyEstablishments).toEqual([]);
    expect(finished.financialLedger.at(-1)?.kind).toBe('COLONY_ESTABLISH');
  });
});

describe('9b. PyBot lifecycle and atomic step actions', () => {
  it('exercises PYBOT_ACTIVATE, PYBOT_PAUSE, PYBOT_RESUME, PYBOT_STEP, PYBOT_RESET_MEMORY, and PYBOT_DEACTIVATE', () => {
    const active = run(make({ gamePhase: 'STAR_SYSTEM_HUB' }), SAMPLE_ACTIONS.PYBOT_ACTIVATE);
    expect(active.pybot.mode).toBe('ACTIVE');
    const stepped = run(active, {
      type: 'PYBOT_STEP',
      payload: {
        commit: { ...active.pybot, counters: { runs: 1, commandsSent: 0 } },
        actions: [],
      },
    });
    expect(stepped.pybot.counters.runs).toBe(1);
    const paused = run(stepped, SAMPLE_ACTIONS.PYBOT_PAUSE);
    expect(paused.pybot.mode).toBe('PAUSED');
    const resumed = run(paused, SAMPLE_ACTIONS.PYBOT_RESUME);
    expect(resumed.pybot.mode).toBe('ACTIVE');
    const patched = run(resumed, SAMPLE_ACTIONS.PYBOT_PATCH_MEMORY);
    expect(patched.pybot.mode).toBe('ACTIVE');
    const reset = run(patched, SAMPLE_ACTIONS.PYBOT_RESET_MEMORY);
    expect(reset.pybot.memory).toEqual({});
    const idle = run(reset, SAMPLE_ACTIONS.PYBOT_DEACTIVATE);
    expect(idle.pybot.mode).toBe('IDLE');
  });
});

// 10. Coverage ledger — runs last (vitest executes a file's tests in order)
// ═════════════════════════════════════════════════════════════════════════════

describe('Comms notes actions', () => {
  it('exercises the notes and hacked-bot actions and keeps every invariant', () => {
    const actions: readonly GameAction[] = [
      { type: 'NOTE_CREATE', payload: { title: 'a', body: 'b' } },
      { type: 'NOTE_UPDATE', payload: { id: 'note-1', patch: { body: 'x' } } },
      { type: 'HACK_BOT_ARM', payload: { botId: 'bot-1', source: '', isRestoredDefault: true } },
      {
        type: 'HACK_BOT_COPY_TO_NOTE',
        payload: { botId: 'bot-1', currentEditorSource: 'x' },
      },
      { type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } },
      { type: 'HACK_BOT_SET_SETTLEMENT', payload: { botId: 'bot-1', settlement: 'skim' } },
      { type: 'HACK_BOT_PAUSE', payload: { botId: 'bot-1' } },
      { type: 'HACK_BOT_RESUME', payload: { botId: 'bot-1' } },
      { type: 'NOTE_DELETE', payload: { id: 'note-1' } },
    ];
    const state = runAll(createInitialGameState('notes-invariants'), actions);
    expect(state.notesDocs).toEqual([]);
  });
});

describe('coverage ledger', () => {
  const missing = (): ActionType[] => ALL_ACTION_TYPES.filter((t) => !exercised.has(t));

  afterAll(() => {
    expect(missing()).toEqual([]);
  });

  it('every GameAction type was exercised by a targeted test above', () => {
    expect(missing()).toEqual([]);
  });
});
