/**
 * Property-based fuzzing (fast-check) for the pure engine.
 *
 * Generates randomized sequences of valid AND invalid `GameAction` dispatches
 * (unknown ids, zero/negative quantities, negative tick deltas, multi-hour
 * offline jumps) against `gameReducer` and `resolveOfflineProgression`, from
 * arbitrary seeds and from edge-case starting states (0 EN, empty hold, 0
 * credits). After every step it asserts the global invariants:
 *
 *  - credits are integers >= 0
 *  - 0 <= currentEnergy <= maxEnergy
 *  - activeRoute is a contiguous lane chain anchored at routeAnchorId (the
 *    destination while underway, else currentLocationId) and never contains its anchor
 *  - a scan stays relative to the ship: no system or body outside its location is scanned
 *    (`assertScansStayLocal`; debug cheats and probes in flight are exempt)
 *  - nothing throws, and every input state is `deepFreeze`d so any mutation
 *    throws (this file runs in strict-mode ESM).
 *
 * Runs are seeded (`FUZZ_SEED` overrides) so CI is reproducible; a failure
 * prints the counterexample and the fast-check seed/path to replay it.
 */
import { assertValidDebugState } from '@/test/debugInvariants';
import { afterAll, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  createInitialGameState,
  type ContractListing,
  type GameAction,
  type GamePhase,
  type GameState,
} from './gameStateMachine';
import { resolveOfflineProgression } from './offlineProgression';
import { generatePortContractCatalog } from './contractEngine';
import { getPortLoanOffers } from './loans';
import { getDirectNeighborIds } from './starMapDiscovery';
import { PROBE_DIRECTIONS, PROBE_TIER_IDS } from './probeEngine';
import { routeAnchorId } from './routeEngine';
import { INITIAL_PYBOT_SLICE } from './gameStateMachine.pybot';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { quickFleetReducer } from '@/test/quickFleetReducer';
import { assertScansStayLocal } from '@/test/scanLocality';
import { fuzzRuns, fuzzSeed, fuzzTimeout } from '@/test/fuzzBudget';

// ── Tunables ─────────────────────────────────────────────────────────────────

const NUM_RUNS = fuzzRuns(500);
const MAX_STEPS = 40;
const FUZZ_SEED = fuzzSeed(20260101);

// ── Universe cache (generation is the expensive part) ───────────────────────

const universeCache = new Map<string, GameState>();
function baseState(seed: string): GameState {
  const cached = universeCache.get(seed);
  if (cached) return cached;
  const created = deepFreeze(createInitialGameState(seed));
  universeCache.set(seed, created);
  return created;
}

// ── Invariants ───────────────────────────────────────────────────────────────

function hasLane(state: GameState, a: string, b: string): boolean {
  return getDirectNeighborIds(a, state.universeEdges).includes(b);
}

function assertRouteContiguous(state: GameState): void {
  const anchor = routeAnchorId(state);
  expect(state.activeRoute, 'planned stops must not contain their anchor').not.toContain(anchor);
  const chain = [anchor, ...state.activeRoute];
  chain.forEach((id, i) => {
    if (i === 0) return;
    expect(hasLane(state, chain[i - 1], id), `no lane ${chain[i - 1]} -> ${id} in route`).toBe(
      true
    );
  });
}

function assertInvariants(state: GameState): void {
  assertValidDebugState(state.debug);
  expect(Number.isInteger(state.credits), `credits integer (${state.credits})`).toBe(true);
  // Credits may go negative (maintenance bills), but only a bankrupt END_GAME may sit below the limit.
  const bankrupt = state.gamePhase === 'END_GAME' && state.endGameOutcome?.outcome === 'BANKRUPTCY';
  if (!bankrupt) {
    expect(state.credits, 'credits >= bankruptcy limit unless bankrupt').toBeGreaterThanOrEqual(
      state.bankruptcyCreditLimit
    );
  }
  expect(Number.isFinite(state.currentEnergy), 'energy finite').toBe(true);
  expect(state.currentEnergy, 'energy >= 0').toBeGreaterThanOrEqual(0);
  expect(state.currentEnergy, 'energy <= max').toBeLessThanOrEqual(state.maxEnergy);
  for (const [symbol, qty] of Object.entries(state.cargo)) {
    expect(Number.isFinite(qty) && qty >= 0, `cargo ${symbol} finite and >= 0`).toBe(true);
  }
  expect(state.universeNodes[state.currentLocationId], 'currentLocationId exists').toBeDefined();
  const { pendingResult, active } = state.minigames;
  if (pendingResult) {
    // A held result keeps its run retained and has written no lastResult yet. (Its phase is
    // the binding's at park time; unrelated junk actions may still move the phase, as before.)
    expect(active?.kind, 'held result retains its active run').toBe(pendingResult.result.kind);
    expect(state.minigames.lastResult, 'held result writes no lastResult').not.toEqual(
      pendingResult.result
    );
  }
  assertRouteContiguous(state);
}

// ── Starting states ──────────────────────────────────────────────────────────

type StartVariant = 'fresh' | 'zeroEnergy' | 'emptyHold' | 'rich' | 'transit' | 'mining';
const START_VARIANTS: readonly StartVariant[] = [
  'fresh',
  'zeroEnergy',
  'emptyHold',
  'rich',
  'transit',
  'mining',
];

function hubState(seed: string): GameState {
  return quickFleetReducer(baseState(seed), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function miningFixture(hub: GameState): GameState {
  const body = (hub.universeBodies[hub.currentLocationId] ?? []).at(0);
  if (!body) return hub;
  return {
    ...hub,
    gamePhase: 'LANDED_MINING',
    selectedBodyId: body.id,
    scannedBodyIds: [body.id],
    miningElement: body.minableElements[0] ?? null,
  };
}

function transitFixture(hub: GameState): GameState {
  const next = getDirectNeighborIds(hub.currentLocationId, hub.universeEdges)[0];
  if (!next) return hub;
  return {
    ...hub,
    gamePhase: 'IN_TRANSIT',
    activeRoute: [],
    activeHop: {
      fromNodeId: hub.currentLocationId,
      toNodeId: next,
      remainingSeconds: 60,
      energyCost: 5,
    },
  };
}

function startState(seed: string, variant: StartVariant): GameState {
  const hub = hubState(seed);
  switch (variant) {
    case 'fresh':
      return hub;
    case 'zeroEnergy':
      return { ...hub, currentEnergy: 0 };
    case 'emptyHold':
      return { ...hub, cargo: {}, credits: 0 };
    case 'rich':
      return { ...hub, currentEnergy: hub.maxEnergy, credits: 1_000_000, cargo: { Fe: 40, Au: 3 } };
    case 'transit':
      return transitFixture(hub);
    case 'mining':
      return miningFixture(hub);
  }
}

// ── Step model: action "intents" are resolved against the live state ────────

type ActionType = GameAction['type'];
interface Intent {
  readonly kind: ActionType;
  readonly a: number;
  readonly b: number;
  readonly ms: number;
  readonly flag: boolean;
  readonly junk: boolean;
}
interface OfflineJump {
  readonly kind: 'OFFLINE';
  readonly nowMs: number;
  readonly lastSavedMs: number;
  readonly flag: boolean;
}
type Step = Intent | OfflineJump;

interface Ctx {
  readonly s: GameState;
  readonly i: Intent;
}

const pick = <T>(list: readonly T[], n: number, fallback: T): T =>
  list.length === 0 ? fallback : list[n % list.length];
const nodeIdOf = ({ s, i }: Ctx): string =>
  i.junk ? 'no-such-node' : pick(Object.keys(s.universeNodes), i.a, 'sol');
const neighborOf = ({ s, i }: Ctx): string =>
  i.junk
    ? 'no-such-node'
    : pick(getDirectNeighborIds(s.currentLocationId, s.universeEdges), i.a, 'sol');
const bodyIdOf = ({ s, i }: Ctx): string =>
  i.junk
    ? 'no-such-body'
    : pick(
        (s.universeBodies[s.currentLocationId] ?? []).map((b) => b.id),
        i.a,
        'no-body'
      );
/** A body of the ship's system, or (when `flag` is set) of any system, to try scanning away from the ship. */
const scanTargetOf = (c: Ctx): string =>
  c.i.flag && !c.i.junk
    ? pick(
        Object.values(c.s.universeBodies)
          .flat()
          .map((b) => b.id),
        c.i.a,
        'no-body'
      )
    : bodyIdOf(c);
const elementOf = ({ i }: Ctx): (typeof ELEMENTS)[number] => pick(ELEMENTS, i.a, ELEMENTS[0]);
const symbolOf = (c: Ctx): string => (c.i.junk ? 'Zz' : elementOf(c).symbol);
const FALLBACK_CONTRACT: ContractListing = {
  id: 'job-none-0',
  kind: 'passenger',
  distanceTier: 'local',
  deadlineBucket: 'session',
  passengerName: 'Nobody Atall',
  originSystemId: 'sol',
  destinationSystemId: 'no-such-node',
  hopCount: 1,
  timeLimitSeconds: 60,
  bidCredits: 100,
  depositCredits: 10,
};
const TUNABLE_PARAMS = ['tolerancePercent', 'gravityPercent', 'safeSpeedPercent'];
const bare =
  <K extends ActionType>(type: K) =>
  () =>
    ({ type }) as Extract<GameAction, { type: K }>;

/** Exhaustive over `GameAction['type']`: a new action must be added here to compile. */
const BUILDERS: { [K in ActionType]: (c: Ctx) => Extract<GameAction, { type: K }> } = {
  COMPLETE_INSTALL: ({ i }) => ({
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: i.flag, existingRun: i.junk },
  }),
  SELECT_BODY: (c) => ({ type: 'SELECT_BODY', payload: { bodyId: bodyIdOf(c) } }),
  ENTER_SPACEPORT: ({ i }) => ({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: i.flag } }),
  ESTABLISH_COLONY: (c) => ({ type: 'ESTABLISH_COLONY', payload: { bodyId: bodyIdOf(c) } }),
  ENGAGE_WARP: ({ i }) => ({
    type: 'ENGAGE_WARP',
    payload: { firstLegEnergyCost: i.junk ? -i.b : i.b % 120, firstLegSeconds: i.ms / 1000 },
  }),
  ENTER_MARKET: bare('ENTER_MARKET'),
  UNDOCK_TO_ORBIT: bare('UNDOCK_TO_ORBIT'),
  LEAVE_MARKET: bare('LEAVE_MARKET'),
  ACK_DISCOVERY: bare('ACK_DISCOVERY'),
  NOTE_CREATE: bare('NOTE_CREATE'),
  NOTE_UPDATE: bare('NOTE_UPDATE'),
  NOTE_DELETE: bare('NOTE_DELETE'),
  HACK_BOT_ARM: bare('HACK_BOT_ARM'),
  HACK_BOT_COPY_TO_NOTE: bare('HACK_BOT_COPY_TO_NOTE'),
  HACK_BOT_BREACH: bare('HACK_BOT_BREACH'),
  HACK_BOT_SET_SETTLEMENT: bare('HACK_BOT_SET_SETTLEMENT'),
  HACK_BOT_PAUSE: bare('HACK_BOT_PAUSE'),
  HACK_BOT_RESUME: bare('HACK_BOT_RESUME'),
  DISMISS_FINANCIAL_ALERT: bare('DISMISS_FINANCIAL_ALERT'),
  DEBUG_SET_BANKRUPTCY_LIMIT: ({ i }) => ({
    type: 'DEBUG_SET_BANKRUPTCY_LIMIT' as const,
    payload: { limitCredits: i.junk ? -i.b : -(i.b % 1000) - 1 },
  }),
  ENTER_JOB_BOARD: bare('ENTER_JOB_BOARD'),
  LEAVE_JOB_BOARD: bare('LEAVE_JOB_BOARD'),
  ENTER_BANK: bare('ENTER_BANK'),
  LEAVE_BANK: bare('LEAVE_BANK'),
  TAKE_LOAN: ({ s, i }) => ({
    type: 'TAKE_LOAN',
    payload: {
      offerId: i.junk
        ? 'bogus-offer'
        : (getPortLoanOffers(s, s.currentLocationId)[i.a % 3]?.id ?? 'bogus-offer'),
    },
  }),
  PAYOFF_LOAN: ({ s }) => ({
    type: 'PAYOFF_LOAN',
    payload: { loanId: s.activeLoans[0]?.id ?? 'no-such-loan' },
  }),
  ACCEPT_CONTRACT: ({ s, i }) => ({
    type: 'ACCEPT_CONTRACT',
    payload: {
      contract: pick(generatePortContractCatalog(s, s.currentLocationId), i.a, {
        ...FALLBACK_CONTRACT,
        bidCredits: i.junk ? -i.b : i.b,
      }),
    },
  }),
  COMPLETE_CONTRACT: ({ s, i }) => ({
    type: 'COMPLETE_CONTRACT',
    payload: {
      contractId: i.junk
        ? 'no-such-contract'
        : pick(
            s.activeContracts.map((c) => c.id),
            i.a,
            'none'
          ),
    },
  }),
  DISMISS_EXPIRED_CONTRACT_NOTICE: ({ i }) => ({
    type: 'DISMISS_EXPIRED_CONTRACT_NOTICE',
    payload: i.flag ? {} : { contractId: i.junk ? 'no-such-contract' : 'job-sol-0' },
  }),
  EXECUTE_TRADE: (c) => ({
    type: 'EXECUTE_TRADE',
    payload: {
      direction: c.i.flag ? 'BUY' : 'SELL',
      symbol: symbolOf(c),
      quantity: c.i.junk ? -(c.i.a % 5) : (c.i.a % 6) + 1,
      price: c.i.junk ? -(c.i.b % 50) : c.i.b % 500,
      atomicNumber: elementOf(c).atomicNumber,
    },
  }),
  FINISH_COLONY: (c) => ({ type: 'FINISH_COLONY', payload: { bodyId: bodyIdOf(c) } }),
  REMOVE_COLONY: (c) => ({ type: 'REMOVE_COLONY', payload: { bodyId: bodyIdOf(c) } }),
  TICK: ({ i }) => ({
    type: 'TICK',
    payload: {
      deltaMs: i.ms,
      deltaSeconds: i.junk ? i.b % 30 : i.ms / 1000,
      destinationHasSpaceport: i.flag,
    },
  }),
  TIME_SKIP_CLICK: ({ i }) => ({
    type: 'TIME_SKIP_CLICK',
    payload: { comboTier: i.junk ? -i.b : i.b % 10, destinationHasSpaceport: i.flag },
  }),
  TRIGGER_PIRATE_AMBUSH: bare('TRIGGER_PIRATE_AMBUSH'),
  MINIGAME_SUBMIT: ({ i }) => ({
    type: 'MINIGAME_SUBMIT',
    payload: {
      log: {
        steps: i.junk ? -i.a : i.a % 700,
        events: [{ step: i.junk ? -i.b : 0, input: [i.a % 80, i.b % 1400] }],
      },
    },
  }),
  MINIGAME_ACKNOWLEDGE_RESULT: bare('MINIGAME_ACKNOWLEDGE_RESULT'),
  MINIGAME_ASSIST: bare('MINIGAME_ASSIST'),
  MINIGAME_ABORT: bare('MINIGAME_ABORT'),
  PIRATE_BREACH: bare('PIRATE_BREACH'),
  ACKNOWLEDGE_PIRATE_LOSS: (c) => ({
    type: 'ACKNOWLEDGE_PIRATE_LOSS',
    payload: {
      destinationHasSpaceport: c.i.flag,
    },
  }),
  START_OR_ADVANCE_SCAN: (c) => ({
    type: 'START_OR_ADVANCE_SCAN',
    payload: { bodyId: scanTargetOf(c) },
  }),
  APPROACH_LANDING: bare('APPROACH_LANDING'),
  BACK_TO_SYSTEM: bare('BACK_TO_SYSTEM'),
  ABORT_LANDING: bare('ABORT_LANDING'),
  SELECT_MINING_ELEMENT: (c) => ({
    type: 'SELECT_MINING_ELEMENT',
    payload: { elementSymbol: symbolOf(c) },
  }),
  TAKE_OFF: bare('TAKE_OFF'),
  CONTINUE_ENDLESS_MODE: bare('CONTINUE_ENDLESS_MODE'),
  RESET_NEW_RUN: bare('RESET_NEW_RUN'),
  TOGGLE_SYSTEM_MENU: bare('TOGGLE_SYSTEM_MENU'),
  TOGGLE_DEBUG_CONSOLE: bare('TOGGLE_DEBUG_CONSOLE'),
  RESET_TUTORIAL: bare('RESET_TUTORIAL'),
  SET_TUTORIAL_ENABLED: ({ i }) => ({
    type: 'SET_TUTORIAL_ENABLED',
    payload: { enabled: i.a % 2 === 0 },
  }),
  SET_TUTORIAL_SCREEN_UNDERSTOOD: ({ i }) => ({
    type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD',
    payload: { screenId: 'star-system-hub', understood: i.a % 2 === 0 },
  }),
  PLOT_ROUTE_NODE: (c) => ({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: neighborOf(c) } }),
  TAP_ROUTE_NODE: (c) => ({ type: 'TAP_ROUTE_NODE', payload: { nodeId: nodeIdOf(c) } }),
  CLEAR_ROUTE: bare('CLEAR_ROUTE'),
  SAVE_ROUTE_SLOT: bare('SAVE_ROUTE_SLOT'),
  LOAD_ROUTE_SLOT: bare('LOAD_ROUTE_SLOT'),
  SCAN_CURRENT_SYSTEM: bare('SCAN_CURRENT_SYSTEM'),
  CHART_FRONTIER_EDGE: (c) => ({
    type: 'CHART_FRONTIER_EDGE',
    payload: { frontierNodeId: nodeIdOf(c) },
  }),
  BUY_PROBE: ({ i }) => ({
    type: 'BUY_PROBE',
    payload: { tierId: pick(PROBE_TIER_IDS, i.a, 'recon_mk1') },
  }),
  LAUNCH_PROBE: ({ i }) => ({
    type: 'LAUNCH_PROBE',
    payload: {
      tierId: pick(PROBE_TIER_IDS, i.a, 'recon_mk1'),
      direction: pick(PROBE_DIRECTIONS, i.b, 'N'),
    },
  }),
  UPDATE_PROBE_SCRIPT: ({ s, i }) => ({
    type: 'UPDATE_PROBE_SCRIPT',
    payload: {
      probeId: s.activeProbes[0]?.id ?? 'no-probe',
      scriptName: i.junk ? '' : 'Scout',
      source: 'def main():\n    return None\n',
    },
  }),
  PROBE_STEP: ({ s, i }) => ({
    type: 'PROBE_STEP',
    payload: {
      probeId: s.activeProbes[0]?.id ?? 'no-probe',
      memory: {},
      rng: { words: [], index: 0 },
      fault: i.flag
        ? { kind: 'ValueError', message: 'fuzz', line: 1, col: 1, stack: [], memoryKeys: [] }
        : null,
    },
  }),
  PROBE_CLEAR_FAULT: ({ s }) => ({
    type: 'PROBE_CLEAR_FAULT',
    payload: { probeId: s.activeProbes[0]?.id ?? 'no-probe' },
  }),
  DISMISS_PROBE_NOTICE: bare('DISMISS_PROBE_NOTICE'),
  DEBUG_SET_CREDITS: ({ i }) => ({
    type: 'DEBUG_SET_CREDITS',
    payload: { credits: i.junk ? -i.b : i.b % 1000000 },
  }),
  DEBUG_SET_ENERGY: ({ i, s }) => ({
    type: 'DEBUG_SET_ENERGY',
    payload: { energy: i.junk ? -i.b : i.b % (s.maxEnergy + 1) },
  }),
  DEBUG_MOVE_PLAYER: ({ i, s }) => ({
    type: 'DEBUG_MOVE_PLAYER',
    payload: {
      placeId: i.junk ? 'no-such-place' : pick(Object.keys(s.universeNodes), i.a, 'sol'),
    },
  }),
  DEBUG_SPAWN: ({ i, s }) => ({
    type: 'DEBUG_SPAWN',
    payload: i.flag
      ? { kind: 'colony', bodyId: i.junk ? 'no-such-body' : (s.selectedBodyId ?? 'sol-planet-1') }
      : { kind: 'pirate', edgeId: i.junk ? 'no-such-lane' : (s.universeEdges[0]?.id ?? 'none') },
  }),
  DEBUG_REMOVE: ({ i, s }) => ({
    type: 'DEBUG_REMOVE',
    payload: i.flag
      ? { kind: 'probe', id: s.activeProbes[0]?.id ?? 'no-probe' }
      : { kind: 'pirate', edgeId: i.junk ? 'no-such-lane' : (s.universeEdges[0]?.id ?? 'none') },
  }),
  DEBUG_NEW_RUN: ({ i }) => ({
    type: 'DEBUG_NEW_RUN',
    payload: { seed: i.junk ? 'two words' : `fuzz-${String(i.b % 7)}` },
  }),
  DEBUG_REVEAL: ({ i, s }) => ({
    type: 'DEBUG_REVEAL',
    payload: {
      systemIds: s.universeEdges
        .slice(0, 2)
        .map((edge) => (i.junk ? 'no-such-system' : edge.targetId)),
      scan: i.flag,
    },
  }),
  DEBUG_SKIP_TIME: ({ i }) => ({
    type: 'DEBUG_SKIP_TIME',
    payload: { seconds: i.junk ? -i.b : i.b % 100000 },
  }),
  DEBUG_SET_MINIGAME_PARAM: ({ i }) => ({
    type: 'DEBUG_SET_MINIGAME_PARAM',
    payload: {
      kind: i.flag ? 'SIGNAL_JAMMER' : 'MINING_PROBE_LANDER',
      paramId: i.junk ? 'no-such-param' : pick(TUNABLE_PARAMS, i.a, 'tolerancePercent'),
      value: i.junk ? i.b / 7 - 100 : i.b - 500,
    },
  }),
  DEBUG_RESET_MINIGAME_PARAMS: ({ i }) => ({
    type: 'DEBUG_RESET_MINIGAME_PARAMS',
    payload: i.junk
      ? {}
      : {
          kind: i.flag ? 'SIGNAL_JAMMER' : 'MINING_PROBE_LANDER',
          paramId: pick(TUNABLE_PARAMS, i.a, 'tolerancePercent'),
        },
  }),
  DEBUG_START_MINIGAME: ({ i }) => ({
    type: 'DEBUG_START_MINIGAME',
    payload: { kind: i.flag ? 'SIGNAL_JAMMER' : 'MINING_PROBE_LANDER' },
  }),
  START_MINIGAME: ({ i }) => ({
    type: 'START_MINIGAME',
    payload: { kind: i.flag ? 'CARGO_SNAG' : 'SIGNAL_JAMMER' },
  }),
  PYBOT_ACTIVATE: ({ i }) => ({
    type: 'PYBOT_ACTIVATE',
    payload: {
      scriptId: i.junk ? '' : 'fuzz-script',
      scriptName: 'Fuzz',
      source: 'def main():\n    return None\n',
      languageVersion: i.junk ? 0 : 1,
    },
  }),
  PYBOT_PAUSE: bare('PYBOT_PAUSE'),
  PYBOT_RESUME: bare('PYBOT_RESUME'),
  PYBOT_DEACTIVATE: bare('PYBOT_DEACTIVATE'),
  PYBOT_RESET_MEMORY: bare('PYBOT_RESET_MEMORY'),
  PYBOT_PATCH_MEMORY: () => ({ type: 'PYBOT_PATCH_MEMORY', payload: { patch: {} } }),
  PYBOT_STEP: ({ s }) => ({
    type: 'PYBOT_STEP',
    payload: { commit: s.pybot ?? INITIAL_PYBOT_SLICE, actions: [] },
  }),
};

function materialize(state: GameState, intent: Intent): GameAction {
  const build = BUILDERS[intent.kind] as (c: Ctx) => GameAction;
  return build({ s: state, i: intent });
}

// ── Arbitraries ──────────────────────────────────────────────────────────────

const ACTION_TYPES = Object.keys(BUILDERS) as ActionType[];
/** Time-advancing / progress actions are repeated so long chains reach deep phases. */
const WEIGHTED_KINDS: readonly ActionType[] = [
  ...ACTION_TYPES,
  ...Array<ActionType>(6).fill('TICK'),
  ...Array<ActionType>(3).fill('TIME_SKIP_CLICK'),
  ...Array<ActionType>(2).fill('PLOT_ROUTE_NODE'),
  'ENGAGE_WARP',
  'ENGAGE_WARP',
  'SELECT_BODY',
  'START_OR_ADVANCE_SCAN',
  'APPROACH_LANDING',
  'SELECT_MINING_ELEMENT',
];

const MS_EDGE_CASES = [
  0,
  1,
  999,
  1_000,
  60_000,
  3_600_000,
  8 * 3_600_000,
  7 * 86_400_000,
  -1,
  -1_000,
];
const msArb = fc.oneof(
  fc.constantFrom(...MS_EDGE_CASES),
  fc.integer({ min: -3_600_000, max: 7 * 86_400_000 })
);
const intentArb: fc.Arbitrary<Intent> = fc.record({
  kind: fc.constantFrom(...WEIGHTED_KINDS),
  a: fc.nat(1_000_000),
  b: fc.nat(1_000_000),
  ms: msArb,
  flag: fc.boolean(),
  junk: fc.integer({ min: 0, max: 5 }).map((n) => n === 0),
});
const offlineArb: fc.Arbitrary<OfflineJump> = fc.record({
  kind: fc.constant('OFFLINE' as const),
  nowMs: fc.oneof(fc.constantFrom(0, 1_000, 3_600_000), fc.nat(30 * 86_400_000)),
  lastSavedMs: fc.oneof(fc.constantFrom(0, -5_000, 1_000), fc.nat(30 * 86_400_000)),
  flag: fc.boolean(),
});

const seedArb = fc.oneof(
  fc.constantFrom('fuzz-a', 'fuzz-b', 'fuzz-c', 'fuzz-d', ''),
  fc.string({ maxLength: 12 })
);
const startArb = fc.constantFrom(...START_VARIANTS);

// ── Runner ───────────────────────────────────────────────────────────────────

const visitedPhases = new Set<GamePhase>();
let playCount = 0;

function applyStep(state: GameState, step: Step): GameState {
  const frozen = deepFreeze(state);
  if (step.kind === 'OFFLINE') {
    const resolved = resolveOfflineProgression(frozen, step.nowMs, step.lastSavedMs, step.flag);
    expect(resolved.elapsedMs, 'elapsedMs never negative').toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(resolved.elapsedSeconds), 'elapsedSeconds finite').toBe(true);
    return resolved.state;
  }
  const action = deepFreeze(materialize(frozen, step));
  const next = quickFleetReducer(frozen, action);
  assertScansStayLocal(frozen, action, next);
  return next;
}

function play(seed: string, variant: StartVariant, steps: readonly Step[]): void {
  playCount += 1;
  let state = startState(seed, variant);
  assertInvariants(state);
  steps.forEach((step, index) => {
    try {
      state = applyStep(state, step);
      assertInvariants(state);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `step ${index} ${JSON.stringify(step)} (phase ${state.gamePhase}): ${detail}`
      );
    }
    visitedPhases.add(state.gamePhase);
  });
}

const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;
/** Each property runs hundreds of sequences; well above vitest's 5s default. */
const FUZZ_TIMEOUT_MS = fuzzTimeout(120_000);

// ── Properties ───────────────────────────────────────────────────────────────

describe('gameReducer fuzz', { timeout: FUZZ_TIMEOUT_MS }, () => {
  afterAll(() => {
    expect(
      visitedPhases.size,
      'fuzzing reached a meaningful spread of phases'
    ).toBeGreaterThanOrEqual(6);
  });

  it(`keeps every invariant across ${NUM_RUNS} random action sequences`, () => {
    const before = playCount;
    fc.assert(
      fc.property(seedArb, startArb, fc.array(intentArb, { maxLength: MAX_STEPS }), play),
      fcOptions
    );
    expect(playCount - before, 'every generated sequence actually played').toBe(NUM_RUNS);
  });

  it(`keeps every invariant when sequences interleave offline jumps (${NUM_RUNS} runs)`, () => {
    const stepArb = fc.oneof(
      { weight: 4, arbitrary: intentArb },
      { weight: 1, arbitrary: offlineArb }
    );
    const before = playCount;
    fc.assert(
      fc.property(seedArb, startArb, fc.array(stepArb, { maxLength: MAX_STEPS }), play),
      fcOptions
    );
    expect(playCount - before, 'every generated sequence actually played').toBe(NUM_RUNS);
  });
});

describe('resolveOfflineProgression fuzz', { timeout: FUZZ_TIMEOUT_MS }, () => {
  it('never mutates its input or breaks invariants for any phase and timestamp pair', () => {
    fc.assert(
      fc.property(
        seedArb,
        startArb,
        fc.array(intentArb, { maxLength: 15 }),
        offlineArb,
        (seed, variant, prefix, jump) => play(seed, variant, [...prefix, jump])
      ),
      fcOptions
    );
  });

  it('treats a missing or backwards clock as zero elapsed time', () => {
    const state = startState('fuzz-a', 'mining');
    for (const [now, saved] of [
      [0, 0],
      [5_000, 0],
      [1_000, 5_000],
      [0, -1],
    ] as const) {
      const resolved = resolveOfflineProgression(deepFreeze(state), now, saved);
      expect(resolved.elapsedMs).toBe(0);
      assertInvariants(resolved.state);
    }
  });
});
