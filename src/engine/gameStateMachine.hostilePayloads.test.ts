/**
 * Hostile-payload suite (PyBot S0a-4): every GameAction type is sent with hostile payloads in
 * every GamePhase. The reducer must never throw, must keep the global invariants, must never
 * credit credits, cargo or game time outside the rules, and must refuse, by returning the same
 * state object, every action its phase does not allow. DEBUG_* actions are legal cheats
 * (PB-150), so the economy rules skip them; their structure is still checked.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { quickFleetReducer } from '@/test/quickFleetReducer';
import { marketAt } from '@/engine/portMarkets';
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { MAX_TICK_SECONDS, TIME_SKIP_CONFIG } from '@/engine/constants';
import { skipSecondsForTier } from '@/engine/tapCombo';
import { FULL_PERIODIC_ELEMENTS } from '@/engine/universeElements';
import { MINIGAME_DEFS } from '@/minigames';
import { deepFreeze } from '@/test/deepFreeze';
import { CONTRACT_CATALOG } from '@/test/gameFixtures';
import { ALL_PHASES, assertGameInvariants } from '@/test/stateInvariants';
import { BASE, LANDER_STATE, NODE_IDS, PHASE_STATES } from '@/test/phaseStates';
import { fuzzRuns } from '@/test/fuzzBudget';

type ActionType = GameAction['type'];

const RUNS_PER_CASE = fuzzRuns(40);
const LEGAL_CHECK_RUNS = fuzzRuns(10);

// ── Hostile values ───────────────────────────────────────────────────────────

const HOSTILE_NUMBERS: readonly number[] = [
  0,
  -0,
  -1,
  -1e12,
  1e-300,
  0.5,
  1.5,
  NaN,
  Infinity,
  -Infinity,
  1e308,
  Number.MAX_SAFE_INTEGER,
];
const HOSTILE_TEXT: readonly string[] = ['', ' ', 'nope', 'constructor', '__proto__', 'toString'];

const SYMBOLS: readonly string[] = FULL_PERIODIC_ELEMENTS.map((element) => element.symbol);
const BODY_IDS: readonly string[] = Object.values(BASE.universeBodies)
  .flat()
  .map((body) => body.id);
const TIER_IDS: readonly string[] = ['recon_mk1', 'recon_mk2', 'recon_mk3'];
const PROBE_DIRECTIONS: readonly string[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const MINIGAME_KINDS: readonly string[] = Object.keys(MINIGAME_DEFS);

const hostileNumber: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(...HOSTILE_NUMBERS),
  fc.double(),
  fc.integer()
);
const hostileText: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...HOSTILE_TEXT),
  fc.string({ maxLength: 8 })
);
const hostileAny: fc.Arbitrary<unknown> = fc.oneof(
  hostileNumber,
  hostileText,
  fc.boolean(),
  fc.constantFrom<unknown>(null, undefined, {}, []),
  fc.anything()
);

/** A real id from the seeded universe, or a hostile string that is not one. */
const knownOr = (known: readonly string[]): fc.Arbitrary<string> =>
  fc.oneof(fc.constantFrom(...known), hostileText);

const noPayload: fc.Arbitrary<undefined> = fc.constant(undefined);

// ── Payload recipes: one hostile arbitrary per action type (exhaustive) ────

const PAYLOAD_ARBS: Readonly<Record<ActionType, fc.Arbitrary<unknown>>> = {
  COMPLETE_INSTALL: fc.record({ isStandalone: hostileAny, existingRun: hostileAny }),
  SELECT_BODY: fc.record({ bodyId: knownOr(BODY_IDS) }),
  ENTER_SPACEPORT: fc.record({ hasSpaceport: hostileAny }),
  ESTABLISH_COLONY: fc.record({ bodyId: knownOr(BODY_IDS) }),
  ENGAGE_WARP: fc.record({ firstLegEnergyCost: hostileNumber, firstLegSeconds: hostileNumber }),
  ENTER_MARKET: noPayload,
  UNDOCK_TO_ORBIT: noPayload,
  LEAVE_MARKET: noPayload,
  ENTER_JOB_BOARD: noPayload,
  LEAVE_JOB_BOARD: noPayload,
  ENTER_BANK: noPayload,
  LEAVE_BANK: noPayload,
  TAKE_LOAN: fc.record({ offerId: hostileText }),
  PAYOFF_LOAN: fc.record({ loanId: hostileText }),
  ACCEPT_CONTRACT: fc.record({
    contract: fc.oneof(fc.constantFrom(...CONTRACT_CATALOG), hostileAny),
  }),
  COMPLETE_CONTRACT: fc.record({ contractId: hostileText }),
  DISMISS_EXPIRED_CONTRACT_NOTICE: fc.oneof(noPayload, fc.record({ contractId: hostileText })),
  EXECUTE_TRADE: fc.record({
    direction: fc.oneof(fc.constantFrom('BUY', 'SELL'), hostileAny),
    symbol: knownOr(SYMBOLS),
    quantity: hostileNumber,
    price: hostileNumber,
    atomicNumber: fc.oneof(fc.integer({ min: 1, max: 118 }), hostileNumber),
  }),
  FINISH_COLONY: fc.record({ bodyId: knownOr(BODY_IDS) }),
  REMOVE_COLONY: fc.record({ bodyId: knownOr(BODY_IDS) }),
  TICK: fc.record({
    deltaMs: hostileNumber,
    deltaSeconds: hostileNumber,
    destinationHasSpaceport: hostileAny,
  }),
  TIME_SKIP_CLICK: fc.record({ comboTier: hostileNumber, destinationHasSpaceport: hostileAny }),
  TRIGGER_PIRATE_AMBUSH: noPayload,
  MINIGAME_SUBMIT: fc.record({ log: hostileAny }),
  MINIGAME_ACKNOWLEDGE_RESULT: noPayload,
  MINIGAME_ASSIST: noPayload,
  MINIGAME_ABORT: noPayload,
  PIRATE_BREACH: noPayload,
  ACKNOWLEDGE_PIRATE_LOSS: fc.oneof(noPayload, fc.record({ destinationHasSpaceport: hostileAny })),
  START_OR_ADVANCE_SCAN: fc.record({ bodyId: knownOr(BODY_IDS) }),
  APPROACH_LANDING: noPayload,
  BACK_TO_SYSTEM: noPayload,
  ABORT_LANDING: noPayload,
  SELECT_MINING_ELEMENT: fc.record({ elementSymbol: knownOr(SYMBOLS) }),
  TAKE_OFF: noPayload,
  CONTINUE_ENDLESS_MODE: noPayload,
  RESET_NEW_RUN: noPayload,
  TOGGLE_SYSTEM_MENU: noPayload,
  TOGGLE_DEBUG_CONSOLE: noPayload,
  PLOT_ROUTE_NODE: fc.record({ nodeId: knownOr(NODE_IDS) }),
  TAP_ROUTE_NODE: fc.record({ nodeId: knownOr(NODE_IDS) }),
  CLEAR_ROUTE: noPayload,
  SAVE_ROUTE_SLOT: noPayload,
  LOAD_ROUTE_SLOT: noPayload,
  SCAN_CURRENT_SYSTEM: noPayload,
  CHART_FRONTIER_EDGE: fc.record({ frontierNodeId: knownOr(NODE_IDS) }),
  BUY_PROBE: fc.record({ tierId: knownOr(TIER_IDS) }),
  LAUNCH_PROBE: fc.record({ tierId: knownOr(TIER_IDS), direction: knownOr(PROBE_DIRECTIONS) }),
  UPDATE_PROBE_SCRIPT: hostileAny,
  PROBE_STEP: hostileAny,
  PROBE_CLEAR_FAULT: fc.record({ probeId: hostileText }),
  DISMISS_PROBE_NOTICE: noPayload,
  ACK_DISCOVERY: noPayload,
  DISMISS_FINANCIAL_ALERT: fc.oneof(noPayload, fc.record({ alertId: hostileText })),
  DEBUG_SET_BANKRUPTCY_LIMIT: fc.record({ limitCredits: hostileNumber }),
  DEBUG_SET_CREDITS: fc.record({ credits: hostileNumber }),
  DEBUG_SET_ENERGY: fc.record({ energy: hostileNumber }),
  DEBUG_MOVE_PLAYER: fc.record({ placeId: hostileText }),
  DEBUG_SPAWN: hostileAny,
  DEBUG_REMOVE: hostileAny,
  DEBUG_NEW_RUN: hostileAny,
  DEBUG_REVEAL: hostileAny,
  DEBUG_SKIP_TIME: fc.record({ seconds: hostileNumber }),
  DEBUG_SET_MINIGAME_PARAM: hostileAny,
  DEBUG_RESET_MINIGAME_PARAMS: fc.oneof(noPayload, fc.record({ kind: knownOr(MINIGAME_KINDS) })),
  START_MINIGAME: fc.record({ kind: knownOr(MINIGAME_KINDS) }),
  DEBUG_START_MINIGAME: fc.record({ kind: knownOr(MINIGAME_KINDS), practice: hostileAny }),
  SET_TUTORIAL_ENABLED: fc.record({ enabled: hostileAny }),
  RESET_TUTORIAL: noPayload,
  SET_TUTORIAL_SCREEN_UNDERSTOOD: fc.record({ screenId: hostileText, understood: hostileAny }),
  PYBOT_ACTIVATE: hostileAny,
  PYBOT_PAUSE: fc.oneof(noPayload, hostileAny),
  PYBOT_RESUME: noPayload,
  PYBOT_DEACTIVATE: noPayload,
  PYBOT_RESET_MEMORY: noPayload,
  PYBOT_PATCH_MEMORY: hostileAny,
  PYBOT_STEP: hostileAny,
  NOTE_CREATE: hostileAny,
  NOTE_UPDATE: hostileAny,
  NOTE_DELETE: hostileAny,
  HACK_BOT_ARM: hostileAny,
  HACK_BOT_COPY_TO_NOTE: hostileAny,
  HACK_BOT_BREACH: hostileAny,
  HACK_BOT_SET_SETTLEMENT: hostileAny,
  HACK_BOT_PAUSE: hostileAny,
  HACK_BOT_RESUME: hostileAny,
};

const ACTION_TYPES = Object.keys(PAYLOAD_ARBS) as ActionType[];

function hostileActionArb(type: ActionType): fc.Arbitrary<GameAction> {
  return PAYLOAD_ARBS[type].map((payload) => ({ type, payload }) as unknown as GameAction);
}

// ── Economy rules ────────────────────────────────────────────────────────────

/**
 * Actions that may raise credits: a quoted trade, a contract, a loan, a minigame reward, and a run
 * start, which restores the starting endowment (RESET_NEW_RUN is the menu's New run, from any phase).
 */
const CREDIT_SOURCES: ReadonlySet<ActionType> = new Set<ActionType>([
  'EXECUTE_TRADE',
  'COMPLETE_CONTRACT',
  'TAKE_LOAN',
  'MINIGAME_ACKNOWLEDGE_RESULT',
  'MINIGAME_SUBMIT',
  'COMPLETE_INSTALL',
  'RESET_NEW_RUN',
]);

/** Actions that may add cargo: a finished mining cycle (timer driven) or a quoted buy. */
const CARGO_SOURCES: ReadonlySet<ActionType> = new Set<ActionType>([
  'TICK',
  'TIME_SKIP_CLICK',
  'EXECUTE_TRADE',
  'MINIGAME_ACKNOWLEDGE_RESULT',
  'MINIGAME_SUBMIT',
]);

/** The only actions that move the game clock. */
const TIME_ACTIONS: ReadonlySet<ActionType> = new Set<ActionType>(['TICK', 'TIME_SKIP_CLICK']);

/** Longest clock advance one action may make: a tick is capped, a skip is capped by its top tier. */
const MAX_CLOCK_ADVANCE_SECONDS = Math.max(
  MAX_TICK_SECONDS,
  skipSecondsForTier(TIME_SKIP_CONFIG.maxTier)
);

const DEBUG_ACTIONS: ReadonlySet<ActionType> = new Set<ActionType>(
  ACTION_TYPES.filter((type) => type.startsWith('DEBUG_'))
);

function totalCargo(state: GameState): number {
  return Object.values(state.cargo).reduce((sum, units) => sum + units, 0);
}

/** Asserts the rules one hostile step must keep, against the state it started from. */
function assertEconomyRules(before: GameState, after: GameState, type: ActionType): void {
  if (DEBUG_ACTIONS.has(type)) return;
  if (after.credits > before.credits) {
    expect(CREDIT_SOURCES.has(type), `${type} raised credits`).toBe(true);
  }
  for (const [symbol, units] of Object.entries(after.cargo)) {
    if (units > (before.cargo[symbol] ?? 0)) {
      expect(CARGO_SOURCES.has(type), `${type} raised cargo ${symbol}`).toBe(true);
    }
  }
  const advanced = after.elapsedSeconds - before.elapsedSeconds;
  if (advanced !== 0) {
    expect(TIME_ACTIONS.has(type), `${type} moved the clock`).toBe(advanced > 0);
  }
  expect(advanced, `${type} advanced the clock too far`).toBeLessThanOrEqual(
    MAX_CLOCK_ADVANCE_SECONDS
  );
}

/**
 * The lowest balance a step may leave: a run may borrow down to its bankruptcy limit, and the
 * limit is enforced by ending the run. Debug actions are cheats and set any balance.
 */
function creditFloorAfter(after: GameState, type: ActionType): number {
  if (DEBUG_ACTIONS.has(type) || after.endGameOutcome?.outcome === 'BANKRUPTCY') return -Infinity;
  return after.bankruptcyCreditLimit;
}

/** Runs one hostile step and asserts every rule that applies to any action. */
function assertHostileStep(before: GameState, action: GameAction): void {
  const after = quickFleetReducer(deepFreeze(before), action);
  assertGameInvariants(after, action.type, creditFloorAfter(after, action.type));
  assertEconomyRules(before, after, action.type);
  expect(totalCargo(after) >= 0).toBe(true);
}

// ── Scenarios: every phase, plus the landing run ───────────────────────────

const SCENARIOS: readonly (readonly [string, GameState])[] = [
  ...ALL_PHASES.map((phase): readonly [string, GameState] => [phase, PHASE_STATES[phase]]),
  ['LANDER_RUN', LANDER_STATE],
];

const SCENARIO_ROWS = ACTION_TYPES.flatMap((type) =>
  SCENARIOS.map(([scenario, state]) => ({ type, scenario, state }))
);

describe('hostile payloads never break the reducer contract (every action, every phase)', () => {
  it.each(SCENARIO_ROWS)(
    '$type in $scenario: never throws, keeps invariants and the economy rules',
    ({ type, state }) => {
      fc.assert(
        fc.property(hostileActionArb(type), (action) => assertHostileStep(state, action)),
        { numRuns: RUNS_PER_CASE }
      );
    }
  );
});

// ── Phase legality: an action its phase does not allow returns the same object ─

const SPACEPORT_PHASES: readonly GamePhase[] = [
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
];

/**
 * START_MINIGAME is left out on purpose: each game's own `startable` rule decides where it may start.
 * Where each phase-gated action may run. Each entry is the screen that dispatches it
 * (src/app/renderScreens.tsx, src/app/renderPhases.tsx) and matches the handler's own guard.
 * Actions that are global overlays, route editing, time or debug are not listed here.
 */
const LEGAL_PHASES: Partial<Record<ActionType, readonly GamePhase[]>> = {
  COMPLETE_INSTALL: ['INSTALL_GATE'],
  SELECT_BODY: ['STAR_SYSTEM_HUB'],
  ENTER_SPACEPORT: ['STAR_SYSTEM_HUB'],
  ENGAGE_WARP: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'],
  ENTER_MARKET: ['SPACEPORT_WELCOME'],
  LEAVE_MARKET: ['SPACEPORT_MARKET'],
  ENTER_JOB_BOARD: ['SPACEPORT_WELCOME'],
  LEAVE_JOB_BOARD: ['SPACEPORT_JOB_BOARD'],
  ENTER_BANK: ['SPACEPORT_WELCOME'],
  LEAVE_BANK: ['SPACEPORT_BANK'],
  UNDOCK_TO_ORBIT: SPACEPORT_PHASES,
  TAKE_LOAN: ['SPACEPORT_WELCOME', 'SPACEPORT_BANK'],
  ACCEPT_CONTRACT: ['SPACEPORT_JOB_BOARD'],
  EXECUTE_TRADE: ['SPACEPORT_MARKET'],
  BUY_PROBE: ['SPACEPORT_WELCOME', 'SPACEPORT_MARKET'],
  TIME_SKIP_CLICK: ['IN_TRANSIT', 'LANDED_MINING'],
  TRIGGER_PIRATE_AMBUSH: ['IN_TRANSIT'],
  MINIGAME_SUBMIT: ['MINIGAME'],
  MINIGAME_ACKNOWLEDGE_RESULT: ['MINIGAME'],
  MINIGAME_ASSIST: ['MINIGAME'],
  MINIGAME_ABORT: ['MINIGAME'],
  ABORT_LANDING: ['MINIGAME'],
  PIRATE_BREACH: ['MINIGAME'],
  ACKNOWLEDGE_PIRATE_LOSS: ['PIRATE_LOSS'],
  START_OR_ADVANCE_SCAN: ['STAR_SYSTEM_HUB', 'ORBITING_BODY'],
  APPROACH_LANDING: ['ORBITING_BODY'],
  BACK_TO_SYSTEM: ['ORBITING_BODY'],
  SELECT_MINING_ELEMENT: ['LANDED_MINING'],
  TAKE_OFF: ['LANDED_MINING'],
  CONTINUE_ENDLESS_MODE: ['END_GAME'],
};

const REFUSED_ROWS = ACTION_TYPES.flatMap((type) => {
  const legal = LEGAL_PHASES[type];
  if (!legal) return [];
  return ALL_PHASES.filter((phase) => !legal.includes(phase)).map((phase) => ({ type, phase }));
});

describe('phase legality: an action its phase does not allow changes nothing', () => {
  it.each(REFUSED_ROWS)('$type is refused in $phase, whatever the payload', ({ type, phase }) => {
    const state = PHASE_STATES[phase];
    fc.assert(
      fc.property(hostileActionArb(type), (action) => {
        expect(quickFleetReducer(deepFreeze(state), action)).toBe(state);
      }),
      { numRuns: LEGAL_CHECK_RUNS }
    );
  });
});

// ── Refused payloads: the reducer returns the same state object ─────────────

const reduceAs = (state: GameState, action: GameAction): GameState =>
  quickFleetReducer(deepFreeze(state), action);

const market = PHASE_STATES.SPACEPORT_MARKET;
const [LISTED_SYMBOL, LISTED_QUOTE] = Object.entries(
  marketAt(market.portMarkets, market.currentLocationId).prices
)[0] ?? ['', { ask: 0, bid: 0, atomicNumber: 0 }];
const trade = (overrides: Partial<Record<string, unknown>>): GameAction =>
  ({
    type: 'EXECUTE_TRADE',
    payload: {
      direction: 'BUY',
      symbol: LISTED_SYMBOL,
      quantity: 1,
      price: LISTED_QUOTE.ask,
      atomicNumber: LISTED_QUOTE.atomicNumber,
      ...overrides,
    },
  }) as unknown as GameAction;

describe('refused payloads change nothing', () => {
  it('TICK: a NaN, zero or negative delta changes nothing', () => {
    for (const deltaSeconds of [NaN, 0, -5]) {
      const action = { type: 'TICK', payload: { deltaMs: 0, deltaSeconds } } as GameAction;
      expect(reduceAs(PHASE_STATES.IN_TRANSIT, action)).toBe(PHASE_STATES.IN_TRANSIT);
    }
  });

  it('TIME_SKIP_CLICK: a NaN tier skips the base tier, never more', () => {
    const state = PHASE_STATES.IN_TRANSIT;
    const next = reduceAs(state, { type: 'TIME_SKIP_CLICK', payload: { comboTier: NaN } });
    expect(next.elapsedSeconds - state.elapsedSeconds).toBeLessThanOrEqual(skipSecondsForTier(0));
  });

  it.each([0, -1, 1.5, NaN])('EXECUTE_TRADE: a quantity of %s changes nothing', (quantity) => {
    expect(reduceAs(market, trade({ quantity }))).toBe(market);
  });

  it('EXECUTE_TRADE: a price that differs from the port quote changes nothing', () => {
    expect(reduceAs(market, trade({ price: LISTED_QUOTE.ask + 1 }))).toBe(market);
  });

  it('EXECUTE_TRADE: a sale the hold cannot cover changes nothing', () => {
    const sale = trade({ direction: 'SELL', quantity: 999_999 });
    expect(reduceAs(market, sale)).toBe(market);
  });

  it('EXECUTE_TRADE: a correct quote is refused outside the spaceport market', () => {
    const hub = PHASE_STATES.STAR_SYSTEM_HUB;
    expect(reduceAs(hub, trade({ quantity: 1 }))).toBe(hub);
  });

  it('EXECUTE_TRADE: a buy the credits cannot cover changes nothing', () => {
    expect(reduceAs(market, trade({ quantity: 1e9 }))).toBe(market);
  });

  it.each(['nope', 'constructor', '__proto__', 'toString'])(
    'PLOT_ROUTE_NODE and TAP_ROUTE_NODE: the node %s changes nothing',
    (nodeId) => {
      const hub = PHASE_STATES.STAR_SYSTEM_HUB;
      expect(reduceAs(hub, { type: 'PLOT_ROUTE_NODE', payload: { nodeId } })).toBe(hub);
      expect(reduceAs(hub, { type: 'TAP_ROUTE_NODE', payload: { nodeId } })).toBe(hub);
    }
  );

  it.each(['Zz', '', 'constructor', '__proto__'])(
    'SELECT_MINING_ELEMENT: the symbol %j is not an element and changes nothing',
    (elementSymbol) => {
      const landed = PHASE_STATES.LANDED_MINING;
      const action = { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol } } as GameAction;
      expect(reduceAs(landed, action)).toBe(landed);
    }
  );

  it('TAKE_LOAN and PAYOFF_LOAN: an unknown offer or loan changes nothing', () => {
    const bank = PHASE_STATES.SPACEPORT_BANK;
    expect(reduceAs(bank, { type: 'TAKE_LOAN', payload: { offerId: 'nope' } })).toBe(bank);
    expect(reduceAs(bank, { type: 'PAYOFF_LOAN', payload: { loanId: 'nope' } })).toBe(bank);
  });

  it('COMPLETE_CONTRACT: an unknown contract changes nothing', () => {
    const board = PHASE_STATES.SPACEPORT_JOB_BOARD;
    const action = { type: 'COMPLETE_CONTRACT', payload: { contractId: 'nope' } } as GameAction;
    expect(reduceAs(board, action)).toBe(board);
  });

  it('ACCEPT_CONTRACT: a forged listing, however generous, changes nothing', () => {
    const board = PHASE_STATES.SPACEPORT_JOB_BOARD;
    const forged = { ...CONTRACT_CATALOG[0], id: 'forged', bidCredits: 1e9 };
    const action = { type: 'ACCEPT_CONTRACT', payload: { contract: forged } } as GameAction;
    expect(reduceAs(board, action)).toBe(board);
  });

  it('START_MINIGAME: an unknown game kind changes nothing', () => {
    const welcome = PHASE_STATES.SPACEPORT_WELCOME;
    const action = { type: 'START_MINIGAME', payload: { kind: 'nope' } } as unknown as GameAction;
    expect(reduceAs(welcome, action)).toBe(welcome);
  });

  it('CHART_FRONTIER_EDGE: a node the map does not know changes nothing', () => {
    const hub = PHASE_STATES.STAR_SYSTEM_HUB;
    const action = { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: 'nope' } };
    expect(reduceAs(hub, action as GameAction)).toBe(hub);
  });

  it('SCAN_CURRENT_SYSTEM: a scan in the middle of a hop changes nothing', () => {
    const transit = PHASE_STATES.IN_TRANSIT;
    expect(reduceAs(transit, { type: 'SCAN_CURRENT_SYSTEM' })).toBe(transit);
  });
});
