/**
 * QA-003 — Deterministic Headless Endgame Playthrough Bot.
 *
 * Drives the pure `gameReducer` from `INSTALL_GATE` → Sol → … → `END_GAME`
 * (all 118 Periodic Table elements discovered) across a basket of procedural
 * seeds, entirely in memory: no browser, no DOM, no React, no wall-clock reads
 * inside the game logic. Everything is deterministic: the same seed + adversity
 * profile always produces the same action trail.
 *
 * Playthrough: runs only with RUN_PLAYTHROUGHS=1, which the nightly Playthroughs workflow sets
 * (see vite.config.ts).
 *
 * Layout of this file:
 *   1. Solver      — `playkit/autopilot`; a pure heuristic agent with explicit memory.
 *   2. World       — a seeded adversity injector (pirate ambushes, breaches,
 *                    lander crashes) that exercises the hazard branches.
 *   3. Harness     — `runSimulation`: loop, logging, stop-loss (step cap).
 *   4. Black box   — `formatFailureDump`: the full decision trail + state deltas.
 *   5. Suite       — the seed basket, step-budget assertions, and self-tests of
 *                    the failure-reporting machinery.
 *
 * Modelling notes (the reducer is deliberately thin, so the "world" supplies
 * what the UI normally supplies):
 *  - Timers are advanced with a single `TICK` of the remaining duration.
 *  - Mining time is engine-owned: the bot pays every extraction cycle by
 *    ticking the clock (`TICK`), so simulated game time is tracked and reported.
 *  - Pirates are a seeded property of hyperlanes (`RouteEdge.hasPirates`); the
 *    engine ambushes the first hop through one. The optimal response is
 *    `EVASIVE_MANEUVERS` (tap until the evasion meter fills); the engine decides the toll if
 *    the pirates drain the meter first.
 *  - Contracts: at every Spaceport the bot recharges, boards the Job Board and takes
 *    every contract whose whole delivery tour fits its energy and deadlines (up to the
 *    4-slot cap, any tier, passenger or supply), then flies the tour and turns each
 *    order in. Cargo for supply orders is reserved from arbitrage sales. Every step is
 *    audited against the engine's contract rules (deposit, payout, slot cap, clocks,
 *    expiry notices), so the full playthrough doubles as a contract-mechanic soak test.
 *  - The world can crash a landing run (a free-fall `MINIGAME_SUBMIT`) and can breach an
 *    ambush (`PIRATE_BREACH`) to exercise the crash and pirate-loss branches.
 *  - Colonies: when orbiting any body without a colony the bot occasionally
 *    (8% per eligible stop, seeded by the run seed) pays 500 CR to establish a
 *    mining colony, builds it up to the target tier and finishes it.
 *    Active colonies pay hourly profit-share income, which the per-tick ledger
 *    audit accounts for. A quarter of the colonies it founds it later removes
 *    again while orbiting them (REMOVE_COLONY), which frees the body and the single
 *    build slot for a later colony.
 */
import { describe, expect, test } from 'vitest';
import {
  createInitialGameState,
  type GameAction,
  type GamePhase,
  type GameState,
} from '@/engine/gameStateMachine';
import type { ActiveContract } from '@/engine/gameStateMachine.types';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { createScopedRng } from '@/engine/codexNaming';
import {
  GAME_CONSTANTS,
  COLONY_CONSTANTS,
  HOURLY_MAINTENANCE_COST_CR,
  MAINTENANCE_INTERVAL_SECONDS,
  MAX_ACTIVE_CONTRACTS,
  TOTAL_CODEX_ELEMENTS,
} from '@/engine/constants';
import {
  colonyOnBody,
  colonyPayoutCreditsPerHour,
  cumulativeTimeSeconds,
  earnedProfitSharePct,
  establishBlocker,
} from '@/engine/colony';
import { lookup } from '@/lib/records';
import { withStateTransitionLogging, type StateTransitionLogEntry } from '@/engine/stateLogger';
import { createAutopilotMemory } from '@/playkit/autopilot/memory';
import { missingElements } from '@/playkit/autopilot/scoring';
import { solveNextAction } from '@/playkit/autopilot/solver';
import { ORACLES } from '@/test/oracles';
import { scanLocalityProblem } from '@/test/scanLocality';
import { decide, wait } from '@/playkit/autopilot/decisions';
import type { Decision } from '@/playkit/autopilot/types';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { FREE_FALL_LOG } from '@/test/lander';
import { gameReducer } from '@/game/gameReducer';
import { PERF_TESTS } from '@/test/perfBudget';

// ── Budgets & tunables ───────────────────────────────────────────────────────

const MAX_ACTIONS = 10_000;
/** Ceiling on the basket's total actions. A step count, so it does not move with machine load. */
const BASKET_STEP_BUDGET = 32_000;
const STALL_LIMIT = 3;

/** Share of eligible orbit stops at which the bot starts a colony instead of moving on. */
const COLONY_ESTABLISH_CHANCE = 0.08;
/** A colony this old (a game day) must have repaid its upfront cost. */
const COLONY_REPAID_AFTER_SECONDS = 24 * 3600;
/** Share of colonies the bot shuts down once it is back in orbit around them. */
const COLONY_REMOVE_CHANCE = 0.25;
/** Profit-share tier (percent) the bot builds a colony up to before it finishes it. */
const COLONY_TARGET_PROFIT_SHARE_PCT = 3;
// Colonies cost credits upfront; only found one when the ship can still keep a cushion, so
// founding never leaves it unable to depart (warp is refused near the bankruptcy limit).
const COLONY_FOUNDING_CUSHION_CR = 1000;

interface ColonyRolls {
  readonly establish: () => number;
  /** One roll per body, so a colony's fate does not change between decisions. */
  readonly remove: (bodyId: string) => number;
}

/**
 * Occasionally establishes a mining colony when orbiting a body, builds it up to the target
 * tier and finishes it; sometimes removes a colony again when back in orbit around it. Takes
 * priority over the autopilot's ordinary orbit behaviour so a started establishment is
 * finished instead of abandoned by a landing. Returns `null` to let the autopilot decide.
 */
function decideColony(state: GameState, rolls: ColonyRolls): Decision | null {
  if (state.gamePhase !== 'ORBITING_BODY') return null;
  const bodyId = state.selectedBodyId;
  if (!bodyId) return null;
  const body = lookup(state.universeBodies, state.currentLocationId)?.find((b) => b.id === bodyId);
  if (!body) return null;
  const establishment = state.colonyEstablishments.find((build) => build.bodyId === bodyId);

  // Finish an establishment in progress on this body once it reaches the target tier.
  if (establishment?.bodyId === bodyId) {
    const tier = earnedProfitSharePct(establishment.progressSeconds);
    if (tier >= COLONY_TARGET_PROFIT_SHARE_PCT) {
      return decide(
        { type: 'FINISH_COLONY', payload: { bodyId } },
        `finish colony on ${body.name}: ${tier}% profit share`
      );
    }
    // Keep building toward the target tier: tick the clock forward.
    const seconds =
      cumulativeTimeSeconds(COLONY_TARGET_PROFIT_SHARE_PCT) - establishment.progressSeconds;
    return wait(seconds, `build colony on ${body.name}: ${tier}% earned`);
  }

  // A finished colony is sometimes shut down, which frees the body again.
  const existing = colonyOnBody(state, bodyId);
  if (existing) {
    return rolls.remove(bodyId) < COLONY_REMOVE_CHANCE
      ? decide(
          { type: 'REMOVE_COLONY', payload: { bodyId } },
          `remove the ${existing.profitSharePct}% colony on ${body.name}`
        )
      : null;
  }

  // No establishment under way: optionally start one on this body.
  if (state.colonyEstablishments.length > 0) return null; // the bot builds one colony at a time
  if (state.credits < COLONY_CONSTANTS.ESTABLISH_COST_CR + COLONY_FOUNDING_CUSHION_CR) return null; // founding must not strand the ship
  if (establishBlocker(state, bodyId) !== null) return null; // unscanned, barren, or too costly
  if (rolls.establish() >= COLONY_ESTABLISH_CHANCE) return null; // skip this time
  return decide(
    { type: 'ESTABLISH_COLONY', payload: { bodyId } },
    `establish mining colony on ${body.name}`
  );
}

/** A solver that owns its memory, so each run starts with a fresh one. */
function createBot(seed?: string): (state: GameState) => Decision {
  let memory = createAutopilotMemory();
  // Deterministic per-run rolls: the same seed produces the same colony decisions.
  const rolls: ColonyRolls =
    seed === undefined
      ? { establish: () => 0, remove: () => 0 }
      : {
          establish: createScopedRng(`${seed}::sim-colony`),
          remove: (bodyId) => createScopedRng(`${seed}::sim-colony-remove::${bodyId}`)(),
        };
  return (state) => {
    const colony = decideColony(state, rolls);
    if (colony !== null) return colony;
    const step = solveNextAction(state, memory, ORACLES);
    memory = step.memory;
    return step.decision;
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. WORLD (seeded adversity)
// ═════════════════════════════════════════════════════════════════════════════

export interface AdversityProfile {
  /** Chance an ambush (seeded onto the lane by the universe) breaches before the pulse lands. */
  readonly breachRate: number;
  /** Chance a landing run ends in a crash (→ back to orbit at an energy cost). */
  readonly landerCrashRate: number;
}

interface WorldEvent {
  readonly action: GameAction;
  readonly note: string;
}

interface World {
  next(state: GameState): WorldEvent | null;
}

/**
 * Creates a world that rolls at most once per phase "episode" (a fresh entry
 * into a phase), so every hazard is a single deterministic draw from the seed.
 */
function createWorld(seed: string, profile: AdversityProfile): World {
  const rng = createScopedRng(`${seed}::sim-adversity`);
  let lastPhase: GamePhase | null = null;
  const roll = (chance: number): { hit: boolean; draw: number } => {
    const draw = rng();
    return { hit: draw < chance, draw };
  };
  const event = (action: GameAction, draw: number, note: string): WorldEvent => ({
    action,
    note: `${note} (draw ${draw.toFixed(4)})`,
  });
  return {
    next(state) {
      const entered = state.gamePhase !== lastPhase;
      lastPhase = state.gamePhase;
      if (!entered) return null;
      if (state.gamePhase !== 'MINIGAME') return null;
      if (state.minigames.active?.kind === 'MINING_PROBE_LANDER') {
        const { hit, draw } = roll(profile.landerCrashRate);
        const crash: GameAction = { type: 'MINIGAME_SUBMIT', payload: { log: FREE_FALL_LOG } };
        return hit ? event(crash, draw, 'probe crashes on landing') : null;
      }
      // Only the ambush run can be breached; other games (the orbital scan) play out.
      if (state.minigames.active?.kind !== 'SIGNAL_JAMMER') return null;
      const { hit, draw } = roll(profile.breachRate);
      return hit ? event({ type: 'PIRATE_BREACH' }, draw, 'pirates breach shields') : null;
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. HARNESS
// ═════════════════════════════════════════════════════════════════════════════

type FailureKind =
  | 'STEP_CAP'
  | 'RUNTIME_ERROR'
  | 'SOLVER_ERROR'
  | 'STALLED'
  | 'INVARIANT'
  | 'INCOMPLETE_CODEX'
  | 'WRONG_OUTCOME';

interface TrailRecord {
  readonly step: number;
  readonly actor: 'bot' | 'world';
  readonly action: GameAction;
  readonly fromPhase: GamePhase;
  readonly toPhase: GamePhase;
  readonly locationId: string;
  readonly note: string;
}

interface SimStats {
  readonly pirateEncounters: number;
  readonly pirateLosses: number;
  readonly landerCrashes: number;
  readonly trades: number;
  readonly warps: number;
  /** Simulated game time (sum of clock ticks that actually elapsed). */
  readonly gameSeconds: number;
  readonly contracts: ContractStats;
  /** Colonies taken from establishment to an active, income-paying colony. */
  readonly coloniesEstablished: number;
  /** Credits credited to the ship as colony profit-share income. */
  readonly colonyIncomeCr: number;
  /** Active colonies the bot shut down again. */
  readonly coloniesRemoved: number;
}

interface SimOutcome {
  readonly seed: string;
  readonly ok: boolean;
  readonly failure: { readonly kind: FailureKind; readonly detail: string } | null;
  readonly steps: number;
  readonly elapsedMs: number;
  readonly finalState: GameState;
  readonly trail: readonly TrailRecord[];
  readonly transitions: readonly StateTransitionLogEntry[];
  readonly stats: SimStats;
}

type ExpectedOutcome = 'CODEX_VICTORY' | 'BANKRUPTCY';

interface SimOptions {
  readonly seed: string;
  readonly adversity: AdversityProfile;
  readonly maxActions?: number;
  readonly solver?: (state: GameState) => Decision;
  /** The terminal outcome a "successful" run must reach. Defaults to the codex win. */
  readonly expectedOutcome?: ExpectedOutcome;
}

// ── Contract ledger (engine verification) ────────────────────────────────────

interface ContractStats {
  readonly accepted: number;
  readonly completed: number;
  readonly expired: number;
  readonly passengersDelivered: number;
  readonly suppliesDelivered: number;
  /** Credits earned minus deposits paid across every contract event. */
  readonly netCredits: number;
  /** Deepest tier ladder reached (distinct distance tiers accepted). */
  readonly tiers: readonly string[];
}

const NO_CONTRACT_STATS: ContractStats = {
  accepted: 0,
  completed: 0,
  expired: 0,
  passengersDelivered: 0,
  suppliesDelivered: 0,
  netCredits: 0,
  tiers: [],
};

function contractIds(state: GameState): ReadonlySet<string> {
  return new Set(state.activeContracts.map((c) => c.id));
}

function addedContracts(before: GameState, after: GameState): ActiveContract[] {
  const had = contractIds(before);
  return after.activeContracts.filter((c) => !had.has(c.id));
}

function removedContracts(before: GameState, after: GameState): ActiveContract[] {
  const has = contractIds(after);
  return before.activeContracts.filter((c) => !has.has(c.id));
}

function structuralContractProblem(state: GameState): string | null {
  const ids = contractIds(state);
  if (state.activeContracts.length > MAX_ACTIVE_CONTRACTS) return 'more than 4 active contracts';
  if (ids.size !== state.activeContracts.length) return 'duplicate active contract ids';
  if (state.activeContracts.some((c) => c.remainingSeconds !== null && !(c.remainingSeconds > 0))) {
    return 'active contract with no time left';
  }
  const stray = Object.keys(state.cargo).find(
    (symbol) => !ELEMENTS.some((e) => e.symbol === symbol)
  );
  return stray ? `non-element cargo "${stray}" (passengers must stay in activeContracts)` : null;
}

function acceptProblem(before: GameState, after: GameState): string | null {
  const [taken] = addedContracts(before, after);
  if (!taken || after.activeContracts.length !== before.activeContracts.length + 1) {
    return 'ACCEPT_CONTRACT must add exactly one contract';
  }
  if (before.credits - after.credits !== taken.depositCredits) {
    return `deposit mismatch: paid ${before.credits - after.credits}, owed ${taken.depositCredits}`;
  }
  const onBoard = before.currentLocationId === taken.originSystemId;
  return onBoard && taken.remainingSeconds === taken.timeLimitSeconds
    ? null
    : 'accepted contract has the wrong origin or a started clock';
}

function completeProblem(before: GameState, after: GameState): string | null {
  const [done] = removedContracts(before, after);
  if (!done || after.activeContracts.length !== before.activeContracts.length - 1) {
    return 'COMPLETE_CONTRACT must remove exactly one contract';
  }
  const payout = done.bidCredits + done.depositCredits;
  if (after.credits - before.credits !== payout) {
    return `payout mismatch: got ${after.credits - before.credits}, expected ${payout}`;
  }
  if (done.destinationSystemId !== before.currentLocationId) return 'delivered off-destination';
  if (done.kind !== 'element_supply') return null;
  const symbol = done.elementSymbol ?? '';
  const spent = (before.cargo[symbol] ?? 0) - (after.cargo[symbol] ?? 0);
  return spent === done.elementQuantity ? null : `supply order took ${spent} ${symbol}`;
}

function clockProblem(before: GameState, after: GameState, deltaSeconds: number): string | null {
  // The tick that completes the Codex ends the run, and an ended run bills nothing.
  if (after.gamePhase === 'END_GAME') return null;
  const gone = removedContracts(before, after);
  const expiredIds = new Set(after.recentExpiredContracts.map((n) => n.id));
  const late = gone.find(
    (c) => c.remainingSeconds === null || c.remainingSeconds > deltaSeconds || !expiredIds.has(c.id)
  );
  if (late) return `contract ${late.id} left the board without expiring`;
  const kept = after.activeContracts.find((c) => {
    const old = before.activeContracts.find((b) => b.id === c.id);
    if (!old) return true;
    if (old.remainingSeconds === null || c.remainingSeconds === null) {
      return old.remainingSeconds !== c.remainingSeconds; // untimed contracts never age
    }
    return Math.abs(old.remainingSeconds - deltaSeconds - c.remainingSeconds) > 1e-6;
  });
  if (kept) return `contract ${kept.id} clock drifted`;
  // A tick may bill hourly maintenance, charge the docking fee when it arrives at a port,
  // and credit colony profit-share income on every settled hour.
  const hoursBilled = Math.floor(
    (before.hourlyRemainderSeconds + deltaSeconds) / MAINTENANCE_INTERVAL_SECONDS
  );
  const colonyIncome =
    hoursBilled *
    before.colonies.reduce((sum, colony) => sum + colonyPayoutCreditsPerHour(colony, before), 0);
  const arrivedAtPort =
    before.gamePhase === 'IN_TRANSIT' &&
    after.gamePhase === 'SPACEPORT_WELCOME' &&
    after.currentLocationId === before.activeHop?.toNodeId;
  const dockingFee = arrivedAtPort
    ? (lookup(after.universeNodes, after.currentLocationId)?.dockingFeeCredits ?? 0)
    : 0;
  // A tick may also deduct scheduled loan payments (ledger entries the tick added).
  const beforeEntryIds = new Set(before.financialLedger.map((entry) => entry.id));
  const loanPaid = -after.financialLedger
    .filter((entry) => !beforeEntryIds.has(entry.id))
    .filter((entry) => entry.kind === 'LOAN_HOURLY_PAYMENT' || entry.kind === 'LOAN_PAID_OFF')
    .reduce((sum, entry) => sum + entry.deltaCredits, 0);
  const expectedDelta =
    colonyIncome - (hoursBilled * HOURLY_MAINTENANCE_COST_CR + dockingFee) - loanPaid;
  return after.credits - before.credits === expectedDelta
    ? null
    : `a clock tick changed credits by ${after.credits - before.credits}, expected ${expectedDelta}`;
}

/** Per-step audit of every contract mutation; returns the first violated rule, if any. */
function contractLedgerFailure(
  before: GameState,
  after: GameState,
  action: GameAction
): Failure | null {
  const rejected = after === before;
  let problem: string | null = null;
  if (action.type === 'ACCEPT_CONTRACT') {
    problem = rejected
      ? 'engine rejected a contract the solver judged acceptable'
      : acceptProblem(before, after);
  } else if (action.type === 'COMPLETE_CONTRACT') {
    problem = rejected
      ? 'engine rejected a delivery the solver judged complete'
      : completeProblem(before, after);
  } else if (action.type === 'TICK' && !rejected) {
    problem = clockProblem(before, after, action.payload.deltaSeconds);
  }
  problem ??= structuralContractProblem(after);
  return problem ? { kind: 'INVARIANT', detail: `contracts: ${problem}` } : null;
}

/** The bot scans only where the ship is: its system, and bodies of that system. */
function scanLocalityFailure(
  before: GameState,
  after: GameState,
  action: GameAction
): Failure | null {
  const problem = scanLocalityProblem(before, action, after);
  return problem ? { kind: 'INVARIANT', detail: `scans: ${problem}` } : null;
}

function tallyContracts(
  stats: ContractStats,
  before: GameState,
  after: GameState,
  action: GameAction
): ContractStats {
  if (after === before) return stats;
  if (action.type === 'ACCEPT_CONTRACT') {
    const [taken] = addedContracts(before, after);
    return {
      ...stats,
      accepted: stats.accepted + 1,
      netCredits: stats.netCredits + after.credits - before.credits,
      tiers: stats.tiers.includes(taken.distanceTier)
        ? stats.tiers
        : [...stats.tiers, taken.distanceTier],
    };
  }
  if (action.type === 'COMPLETE_CONTRACT') {
    const [done] = removedContracts(before, after);
    const supply = done.kind === 'element_supply';
    return {
      ...stats,
      completed: stats.completed + 1,
      passengersDelivered: stats.passengersDelivered + (supply ? 0 : 1),
      suppliesDelivered: stats.suppliesDelivered + (supply ? 1 : 0),
      netCredits: stats.netCredits + after.credits - before.credits,
    };
  }
  const lapsed = removedContracts(before, after).length;
  return lapsed === 0 ? stats : { ...stats, expired: stats.expired + lapsed };
}

function checkInvariants(state: GameState): string | null {
  const { currentEnergy, maxEnergy, credits } = state;
  if (!Number.isFinite(currentEnergy) || currentEnergy < 0 || currentEnergy > maxEnergy + 1e-9) {
    return `energy out of range: ${currentEnergy}/${maxEnergy}`;
  }
  if (!Number.isInteger(credits)) return `credits invalid: ${credits}`;
  const bankrupt = state.gamePhase === 'END_GAME' && state.endGameOutcome?.outcome === 'BANKRUPTCY';
  if (!bankrupt && credits < state.bankruptcyCreditLimit)
    return `credits below bankruptcy limit: ${credits}`;
  if (state.gamePhase === 'IN_TRANSIT' && state.activeHop === null) return 'IN_TRANSIT without hop';
  const badStack = Object.entries(state.cargo).find(([, qty]) => !(qty > 0));
  return badStack ? `non-positive cargo stack ${badStack[0]}=${badStack[1]}` : null;
}

function isCompleteCodex(state: GameState): boolean {
  const ids = new Set(state.discoveredElementIds);
  const covered = ELEMENTS.every((e) => ids.has(e.atomicNumber));
  return (
    state.gamePhase === 'END_GAME' &&
    state.endGameOutcome?.outcome === 'CODEX_VICTORY' &&
    covered &&
    ids.size === TOTAL_CODEX_ELEMENTS
  );
}

function isBankruptEndGame(state: GameState): boolean {
  return state.gamePhase === 'END_GAME' && state.endGameOutcome?.outcome === 'BANKRUPTCY';
}

const isAmbushEntry = (r: TrailRecord): boolean =>
  r.fromPhase === 'IN_TRANSIT' && r.toPhase === 'MINIGAME';

/** Clock time a record consumed: TICK deltas, except the tick that merely springs an ambush. */
function elapsedGameSeconds(r: TrailRecord): number {
  if (r.action.type !== 'TICK' || isAmbushEntry(r)) return 0;
  return r.action.payload.deltaSeconds;
}

function summarize(
  trail: readonly TrailRecord[],
  contracts: ContractStats,
  coloniesEstablished: number,
  colonyIncomeCr: number,
  coloniesRemoved: number
): SimStats {
  const count = (pred: (r: TrailRecord) => boolean): number => trail.filter(pred).length;
  return {
    pirateEncounters: count(isAmbushEntry),
    pirateLosses: count((r) => r.toPhase === 'PIRATE_LOSS'),
    // A crash is the world's free-fall submission; a scan win also lands back in
    // orbit from MINIGAME, so the phase pair alone no longer identifies one.
    landerCrashes: count(
      (r) => r.action.type === 'MINIGAME_SUBMIT' && r.action.payload.log === FREE_FALL_LOG
    ),
    trades: count((r) => r.action.type === 'EXECUTE_TRADE'),
    warps: count((r) => r.action.type === 'ENGAGE_WARP'),
    gameSeconds: trail.reduce((sum, r) => sum + elapsedGameSeconds(r), 0),
    contracts,
    coloniesEstablished,
    colonyIncomeCr,
    coloniesRemoved,
  };
}

interface Failure {
  readonly kind: FailureKind;
  readonly detail: string;
}

function describeError(error: unknown): string {
  return error instanceof Error ? (error.stack ?? error.message) : String(error);
}

/** Runs one seed to completion (or failure). Never throws: failures are returned. */
export function runSimulation(options: SimOptions): SimOutcome {
  const { seed, adversity, maxActions = MAX_ACTIONS } = options;
  const solver = options.solver ?? createBot(options.seed);
  const label = `endgame-sim:${seed}`;
  const transitions: StateTransitionLogEntry[] = [];
  const trail: TrailRecord[] = [];
  let steps = 0;
  const logged = withStateTransitionLogging(gameReducer, {
    clock: () => steps,
    onEntry: (entry) => transitions.push(entry),
  });

  console.time(label);
  const startedAt = performance.now();
  let state = deepFreeze(createInitialGameState(seed));
  const world = createWorld(seed, adversity);
  let failure: Failure | null = null;
  let stalls = 0;
  let contracts = NO_CONTRACT_STATS;
  let coloniesEstablished = 0;
  let colonyIncomeCr = 0;
  let coloniesRemoved = 0;

  while (state.gamePhase !== 'END_GAME' && failure === null) {
    if (steps >= maxActions) {
      failure = { kind: 'STEP_CAP', detail: `exceeded ${maxActions} actions without victory` };
      break;
    }
    const event = world.next(state);
    let step: Decision;
    try {
      step = event ? { action: event.action, reason: event.note } : solver(state);
    } catch (error) {
      failure = { kind: 'SOLVER_ERROR', detail: describeError(error) };
      break;
    }
    const before = state;
    steps += 1;
    try {
      state = logged(before, step.action);
    } catch (error) {
      trail.push(record(steps, event ? 'world' : 'bot', step, before, before));
      failure = { kind: 'RUNTIME_ERROR', detail: describeError(error) };
      break;
    }
    trail.push(record(steps, event ? 'world' : 'bot', step, before, state));
    stalls = event || state !== before ? 0 : stalls + 1;
    contracts = tallyContracts(contracts, before, state, step.action);
    // Colony income credits on settled hours; new colonies appear when a finish succeeds.
    const newLedger = state.financialLedger.slice(before.financialLedger.length);
    colonyIncomeCr += newLedger
      .filter((entry) => entry.kind === 'COLONY_PAYOUT')
      .reduce((sum, entry) => sum + entry.deltaCredits, 0);
    if (state.colonies.length > before.colonies.length) coloniesEstablished += 1;
    if (state.colonies.length < before.colonies.length) coloniesRemoved += 1;
    failure =
      (stalls >= STALL_LIMIT ? stallFailure(step, stalls) : invariantFailure(state)) ??
      contractLedgerFailure(before, state, step.action) ??
      scanLocalityFailure(before, state, step.action);
  }

  const elapsedMs = performance.now() - startedAt;
  console.timeEnd(label);
  failure ??= finalVerdict(state, options.expectedOutcome);
  return {
    seed,
    ok: failure === null,
    failure,
    steps,
    elapsedMs,
    finalState: state,
    trail,
    transitions,
    stats: summarize(trail, contracts, coloniesEstablished, colonyIncomeCr, coloniesRemoved),
  };
}

function record(
  step: number,
  actor: 'bot' | 'world',
  decision: Decision,
  before: GameState,
  after: GameState
): TrailRecord {
  return {
    step,
    actor,
    action: decision.action,
    fromPhase: before.gamePhase,
    toPhase: after.gamePhase,
    locationId: before.currentLocationId,
    note: decision.reason,
  };
}

function stallFailure(step: Decision, stalls: number): Failure {
  return {
    kind: 'STALLED',
    detail: `${stalls} consecutive no-op actions; last: ${step.action.type} (${step.reason})`,
  };
}

function invariantFailure(state: GameState): Failure | null {
  const problem = checkInvariants(state);
  return problem ? { kind: 'INVARIANT', detail: problem } : null;
}

function finalVerdict(
  state: GameState,
  expectedOutcome: ExpectedOutcome = 'CODEX_VICTORY'
): Failure | null {
  const met = expectedOutcome === 'BANKRUPTCY' ? isBankruptEndGame(state) : isCompleteCodex(state);
  if (!met) {
    if (state.gamePhase === 'END_GAME' || expectedOutcome === 'BANKRUPTCY') {
      return {
        kind: 'WRONG_OUTCOME',
        detail:
          `expected ${expectedOutcome}, got ${state.endGameOutcome?.outcome ?? 'none'} ` +
          `at phase ${state.gamePhase} with ${state.discoveredElementIds.length} elements`,
      };
    }
    const missing = missingElements(state).map((e) => e.symbol);
    return {
      kind: 'INCOMPLETE_CODEX',
      detail: `phase ${state.gamePhase}, ${missing.length} missing: ${missing.join(' ')}`,
    };
  }
  return null;
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. BLACK-BOX FAILURE DUMP
// ═════════════════════════════════════════════════════════════════════════════

const TAIL_TRANSITIONS = 25;

function formatTrailLine(r: TrailRecord): string {
  const phases = r.fromPhase === r.toPhase ? r.fromPhase : `${r.fromPhase} → ${r.toPhase}`;
  const action = JSON.stringify(r.action);
  return `#${r.step} [${r.actor}] @${r.locationId} ${phases} | ${action} // ${r.note}`;
}

function formatTransition(entry: StateTransitionLogEntry): string {
  const diff = JSON.stringify(entry.stateDiff);
  return `seq ${entry.seq} (step ${entry.timestampMs}) ${entry.action.type}: ${diff}`;
}

/**
 * Complete black-box report for a failed run: header, state deltas of the last
 * transitions, the full action trail (bot + world, with reasons), and a
 * paste-ready replay script. The run is deterministic, so replaying the action
 * list from `createInitialGameState(seed)` reproduces the failure exactly.
 */
export function formatFailureDump(outcome: SimOutcome): string {
  const { seed, failure, finalState, trail, transitions, steps, elapsedMs } = outcome;
  const discovered = finalState.discoveredElementIds.length;
  const actions = JSON.stringify(trail.map((r) => r.action));
  return [
    `=== ENDGAME SIM FAILURE: ${failure?.kind ?? 'UNKNOWN'} (seed ${seed}) ===`,
    failure?.detail ?? '',
    `steps=${steps} elapsed=${elapsedMs.toFixed(1)}ms phase=${finalState.gamePhase}`,
    `location=${finalState.currentLocationId} credits=${finalState.credits} ` +
      `energy=${finalState.currentEnergy.toFixed(2)} codex=${discovered}/${TOTAL_CODEX_ELEMENTS}`,
    '',
    `--- State deltas of the last ${TAIL_TRANSITIONS} logged transitions ---`,
    ...transitions.slice(-TAIL_TRANSITIONS).map(formatTransition),
    '',
    `--- Full action history (${trail.length} actions) ---`,
    ...trail.map(formatTrailLine),
    '',
    '--- Replay (paste into a Vitest case) ---',
    `const actions = ${actions} as GameAction[];`,
    `const final = actions.reduce(gameReducer, createInitialGameState(${JSON.stringify(seed)}));`,
  ].join('\n');
}

function assertOk(outcome: SimOutcome): void {
  if (!outcome.ok) throw new Error(formatFailureDump(outcome));
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. SUITE
// ═════════════════════════════════════════════════════════════════════════════

const CALM: AdversityProfile = { breachRate: 0, landerCrashRate: 0 };

interface BasketEntry {
  readonly seed: string;
  readonly label: string;
  readonly adversity: AdversityProfile;
}

/**
 * The app default plus a spread of seeds, each paired with an adversity profile from none to
 * heavy breaches and lander crashes.
 */
const BASKET: readonly BasketEntry[] = [
  { seed: 'sol-prime-001', label: 'app default start, no hazards', adversity: CALM },
  {
    seed: '53',
    label: 'heavy hazard: half the ambushes breach, 10% of landings crash',
    adversity: { breachRate: 0.5, landerCrashRate: 0.1 },
  },
  {
    seed: '136',
    label: 'breaches 30%, landings crash 15%',
    adversity: { breachRate: 0.3, landerCrashRate: 0.15 },
  },
  {
    seed: '259',
    label: 'heavy hazard: half the ambushes breach, 20% of landings crash',
    adversity: { breachRate: 0.5, landerCrashRate: 0.2 },
  },
  {
    seed: '272',
    label: 'breaches 40%, landings crash 5%',
    adversity: { breachRate: 0.4, landerCrashRate: 0.05 },
  },
  { seed: '2', label: 'no hazards', adversity: CALM },
  {
    seed: '89',
    label: 'pirates always breach, landings never crash',
    adversity: { breachRate: 1, landerCrashRate: 0 },
  },
  {
    seed: '361',
    label: 'heavy hazard: half the ambushes breach, 15% of landings crash',
    adversity: { breachRate: 0.5, landerCrashRate: 0.15 },
  },
  {
    seed: '301',
    label: 'heavy hazard: half the ambushes breach, 20% of landings crash',
    adversity: { breachRate: 0.5, landerCrashRate: 0.2 },
  },
  {
    seed: '187',
    label: 'heaviest hazard: half the ambushes breach, 25% of landings crash',
    adversity: { breachRate: 0.5, landerCrashRate: 0.25 },
  },
];

const completed: SimOutcome[] = [];

describe('QA-003 endgame playthrough bot', () => {
  test('basket is large enough and has unique seeds', () => {
    expect(BASKET.length).toBeGreaterThanOrEqual(8);
    expect(new Set(BASKET.map((b) => b.seed)).size).toBe(BASKET.length);
  });

  test.each(BASKET)('seed $seed — $label — reaches END_GAME', (entry) => {
    const outcome = runSimulation({ seed: entry.seed, adversity: entry.adversity });
    completed.push(outcome);
    assertOk(outcome);

    expect(outcome.finalState.gamePhase).toBe('END_GAME');
    expect(outcome.finalState.endGameOutcome?.outcome).toBe('CODEX_VICTORY');
    expect(outcome.finalState.discoveredElementIds).toHaveLength(TOTAL_CODEX_ELEMENTS);
    expect(outcome.steps).toBeLessThanOrEqual(MAX_ACTIONS);

    // Core loops (warp + arbitrage) and the hazard branches the profile enables must have run.
    const { pirateEncounters, pirateLosses, landerCrashes, trades, warps } = outcome.stats;
    expect(warps).toBeGreaterThan(0);
    expect(trades).toBeGreaterThan(0);
    // Pirates are seeded onto lanes by the universe; every basket route meets some.
    expect(pirateEncounters).toBeGreaterThan(0);
    // The bot always evades, so a pirate loss only happens when the world breaches.
    expect(pirateLosses > 0).toBe(entry.adversity.breachRate > 0);
    expect(outcome.stats.gameSeconds).toBeGreaterThan(0);
    expect(landerCrashes > 0).toBe(entry.adversity.landerCrashRate > 0);

    // Contracts were used and fully accounted for: every accepted order was delivered,
    // expired, or is still held at victory.
    const { accepted, completed: delivered, expired } = outcome.stats.contracts;
    // Contracts link two Starports, so a sector whose only Starport is Sol has none to take.
    const starports = Object.values(outcome.finalState.universeNodes).filter((n) => n.hasSpaceport);
    if (starports.length <= 1) expect(delivered).toBe(0);
    expect(accepted - delivered - expired).toBe(outcome.finalState.activeContracts.length);
  });

  test('across the basket the bot exercises every contract path', () => {
    if (completed.length < BASKET.length) return;
    const sum = (pick: (c: ContractStats) => number): number =>
      completed.reduce((total, o) => total + pick(o.stats.contracts), 0);
    const tiers = new Set(completed.flatMap((o) => o.stats.contracts.tiers));
    expect(sum((c) => c.completed)).toBeGreaterThanOrEqual(40);
    expect(sum((c) => c.passengersDelivered)).toBeGreaterThan(0);
    expect(sum((c) => c.suppliesDelivered)).toBeGreaterThan(0);
    expect(sum((c) => c.expired)).toBeGreaterThan(0);
    expect([...tiers].sort()).toEqual(['epic', 'local', 'mid_range']);
    // Contracts pay: the bot nets positive credits across the basket.
    expect(sum((c) => c.netCredits)).toBeGreaterThan(0);
  });

  test('across the basket the bot establishes and removes mining colonies and still wins', () => {
    if (completed.length < BASKET.length) return;
    const totalColonies = completed.reduce((sum, o) => sum + o.stats.coloniesEstablished, 0);
    const totalRemoved = completed.reduce((sum, o) => sum + o.stats.coloniesRemoved, 0);
    const totalIncome = completed.reduce((sum, o) => sum + o.stats.colonyIncomeCr, 0);
    expect(totalColonies).toBeGreaterThan(0);
    expect(totalRemoved).toBeGreaterThan(0);
    expect(totalRemoved).toBeLessThanOrEqual(totalColonies);
    expect(totalIncome).toBeGreaterThan(0);
    // Colonies pay for themselves: any colony that ran for a day has earned back its upfront cost.
    const veteran = completed
      .flatMap((o) =>
        o.finalState.colonies.map((colony) => ({ colony, now: o.finalState.elapsedSeconds }))
      )
      .filter(
        ({ colony, now }) => now - colony.establishedAtElapsedSeconds >= COLONY_REPAID_AFTER_SECONDS
      );
    expect(veteran.length).toBeGreaterThan(0);
    for (const { colony } of veteran) {
      expect(colony.totalProfitCr).toBeGreaterThan(COLONY_CONSTANTS.ESTABLISH_COST_CR);
    }
    // Runs that founded colonies reach the codex victory, and the ones that removed a colony
    // left no trace of it in the engine's colony list.
    const founders = completed.filter((o) => o.stats.coloniesEstablished > 0);
    for (const outcome of founders) {
      expect(outcome.finalState.endGameOutcome?.outcome).toBe('CODEX_VICTORY');
      expect(outcome.finalState.colonies).toHaveLength(
        outcome.stats.coloniesEstablished - outcome.stats.coloniesRemoved
      );
    }
  });

  test('entire basket fits the action budget', () => {
    // Runs after the per-seed cases (declaration order); skipped if they were filtered out.
    if (completed.length < BASKET.length) return;
    const totalSteps = completed.reduce((sum, o) => sum + o.steps, 0);
    const hours = completed.reduce((sum, o) => sum + o.stats.gameSeconds, 0) / 3600;
    console.info(
      `endgame-sim basket: ${totalSteps} actions, ${hours.toFixed(0)} simulated game-hours`
    );
    expect(totalSteps).toBeLessThanOrEqual(BASKET_STEP_BUDGET);
  });

  test('simulation is deterministic: same seed → identical action trail', () => {
    const entry = BASKET[1];
    const a = runSimulation({ seed: entry.seed, adversity: entry.adversity });
    const b = runSimulation({ seed: entry.seed, adversity: entry.adversity });
    assertOk(a);
    expect(b.trail.map((r) => r.action)).toEqual(a.trail.map((r) => r.action));
  });
});

describe('QA-003 contract mechanics through the harness', () => {
  // Sol must have a timed contract on its job board at the start, or there is
  // nothing to abandon; pick the first candidate seed that offers one.
  const entrySeed =
    [...BASKET.map((b) => b.seed), 'cluster-seed-a', 'cluster-seed-b', 'cluster-seed-c'].find(
      (seed) => {
        const s = createInitialGameState(seed);
        return getAvailableContractsForPort(s, 'sol').some(
          (offer) => offer.timeLimitSeconds !== null && offer.depositCredits <= s.credits
        );
      }
    ) ?? 'cluster-seed-a';

  test('an abandoned contract expires: deposit forfeited, slot freed, notice recorded', () => {
    const bot = createBot();
    const idle = (s: GameState): Decision => {
      const held = s.activeContracts[0];
      if (s.gamePhase === 'INSTALL_GATE') return bot(s);
      if (held && s.gamePhase === 'SPACEPORT_JOB_BOARD') {
        return decide({ type: 'LEAVE_JOB_BOARD' }, 'leave with the order unfilled');
      }
      if (held) return wait((held.remainingSeconds ?? 0) + 5, 'let the contract lapse');
      if (s.gamePhase === 'SPACEPORT_WELCOME') return decide({ type: 'ENTER_JOB_BOARD' }, 'board');
      const affordable = getAvailableContractsForPort(s, s.currentLocationId).filter(
        (offer) => offer.depositCredits <= s.credits && offer.timeLimitSeconds !== null
      );
      const contract = affordable.sort((a, b) => a.depositCredits - b.depositCredits)[0];
      return decide({ type: 'ACCEPT_CONTRACT', payload: { contract } }, 'take the cheapest order');
    };
    const outcome = runSimulation({
      seed: entrySeed,
      adversity: CALM,
      maxActions: 5,
      solver: idle,
    });
    // The ledger audit ran on every step; only the deliberate step cap ends the run.
    expect(outcome.failure?.kind).toBe('STEP_CAP');
    const { accepted, completed: done, expired } = outcome.stats.contracts;
    expect([accepted, done, expired]).toEqual([1, 0, 1]);
    const { finalState } = outcome;
    const notice = finalState.recentExpiredContracts[0];
    expect(finalState.activeContracts).toEqual([]);
    const maintenanceBilled = -finalState.financialLedger
      .filter((e) => e.kind === 'MAINTENANCE_BILL')
      .reduce((sum, e) => sum + e.deltaCredits, 0);
    expect(finalState.credits).toBe(
      GAME_CONSTANTS.INITIAL_CREDITS - notice.depositCredits - maintenanceBilled
    );
    expect(outcome.stats.contracts.netCredits).toBe(-notice.depositCredits);
  });

  test('the ledger audit flags an engine that mis-pays a delivery', () => {
    const state = createInitialGameState(entrySeed);
    const held: ActiveContract = {
      ...getAvailableContractsForPort(state, 'sol')[0],
      acceptedAtElapsedSeconds: 0,
      remainingSeconds: 600,
    };
    const before = { ...state, activeContracts: [held], gamePhase: 'SPACEPORT_WELCOME' as const };
    const delivered = { ...before, activeContracts: [], credits: before.credits + 1 };
    const action: GameAction = { type: 'COMPLETE_CONTRACT', payload: { contractId: held.id } };
    expect(contractLedgerFailure(before, delivered, action)?.detail).toMatch(/payout mismatch/);
    expect(contractLedgerFailure(before, before, action)?.detail).toMatch(/rejected a delivery/);
  });
});

describe('QA-003 financial endgame', () => {
  test('an idle bot is billed into bankruptcy and the ledger reconciles to the cent', () => {
    const bot = createBot();
    const idle = (s: GameState): Decision =>
      s.gamePhase === 'INSTALL_GATE'
        ? bot(s)
        : wait(MAINTENANCE_INTERVAL_SECONDS, 'idle: let the hourly maintenance bills accrue');
    const outcome = runSimulation({
      seed: '53',
      adversity: CALM,
      expectedOutcome: 'BANKRUPTCY',
      solver: idle,
    });
    assertOk(outcome);

    const { finalState } = outcome;
    expect(finalState.gamePhase).toBe('END_GAME');
    expect(finalState.endGameOutcome?.outcome).toBe('BANKRUPTCY');
    expect(finalState.credits).toBeLessThan(finalState.bankruptcyCreditLimit);
    expect(finalState.discoveredElementIds).toEqual([]);

    // Every hour billed one maintenance entry, and the entries alone explain the balance.
    const bills = finalState.financialLedger.filter((e) => e.kind === 'MAINTENANCE_BILL');
    expect(bills.length).toBeGreaterThan(0);
    expect(finalState.financialLedger).toHaveLength(bills.length);
    // The ledger keeps only its newest entries, so reconcile from the oldest kept entry's opening balance.
    const [oldestKept] = finalState.financialLedger;
    const openingBalance = (oldestKept?.balanceAfter ?? 0) - (oldestKept?.deltaCredits ?? 0);
    const ledgerSum = finalState.financialLedger.reduce((sum, e) => sum + e.deltaCredits, 0);
    expect(openingBalance + ledgerSum).toBe(finalState.credits);
    expect(bills.every((e) => e.deltaCredits === -HOURLY_MAINTENANCE_COST_CR)).toBe(true);
    expect(bills.at(-1)?.balanceAfter).toBe(finalState.credits);

    // The risk alerts fired on the way down.
    const alertKinds = finalState.financialAlerts.map((a) => a.kind);
    expect(alertKinds).toContain('FINAL_BILL_WARNING');
  });

  test('expecting bankruptcy rejects a codex victory as WRONG_OUTCOME', () => {
    const won: GameState = {
      ...createInitialGameState('53'),
      gamePhase: 'END_GAME',
      discoveredElementIds: ELEMENTS.map((e) => e.atomicNumber),
      endGameOutcome: {
        outcome: 'CODEX_VICTORY',
        reason: 'CODEX_VICTORY',
        headline: 'Codex Complete',
        narrative: 'won',
      },
    };
    expect(finalVerdict(won, 'BANKRUPTCY')?.kind).toBe('WRONG_OUTCOME');
    expect(finalVerdict(won)).toBeNull();
  });
});

describe('QA-003 stop-loss and black-box reporting', () => {
  const entry = BASKET[1];

  test('step cap fails immediately and dumps the full trail + state deltas', () => {
    const outcome = runSimulation({ seed: entry.seed, adversity: entry.adversity, maxActions: 40 });
    expect(outcome.ok).toBe(false);
    expect(outcome.failure?.kind).toBe('STEP_CAP');
    expect(outcome.steps).toBe(40);
    const dump = formatFailureDump(outcome);
    expect(dump).toContain('ENDGAME SIM FAILURE: STEP_CAP (seed 53)');
    expect(dump).toContain('Full action history (40 actions)');
    expect(dump).toContain('"type":"COMPLETE_INSTALL"');
    expect(dump).toContain('State deltas of the last');
    expect(dump).toContain('createInitialGameState("53")');
    expect(() => assertOk(outcome)).toThrow(/ENDGAME SIM FAILURE: STEP_CAP/);
  });

  test('a solver that only submits rejected actions is caught as STALLED', () => {
    const bot = createBot();
    const outcome = runSimulation({
      seed: entry.seed,
      adversity: CALM,
      // A time-skip outside a timed phase returns the same state reference: a no-op.
      solver: (s) =>
        s.gamePhase === 'INSTALL_GATE'
          ? bot(s)
          : decide({ type: 'TIME_SKIP_CLICK', payload: { comboTier: 0 } }, 'rejected: no timer'),
    });
    expect(outcome.failure?.kind).toBe('STALLED');
    expect(outcome.steps).toBeLessThan(10);
    expect(formatFailureDump(outcome)).toContain('consecutive no-op actions');
  });

  test('solver exceptions surface as SOLVER_ERROR with context', () => {
    const outcome = runSimulation({
      seed: entry.seed,
      adversity: CALM,
      solver: () => {
        throw new Error('boom');
      },
    });
    expect(outcome.failure?.kind).toBe('SOLVER_ERROR');
    expect(formatFailureDump(outcome)).toContain('boom');
  });
});

describe('endgame wall clock', () => {
  const PERF_BASKET_BUDGET_MS = 120_000;

  test.runIf(PERF_TESTS)('[perf] the basket finishes inside its wall-clock budget', () => {
    const elapsedMs = BASKET.reduce(
      (sum, entry) =>
        sum + runSimulation({ seed: entry.seed, adversity: entry.adversity }).elapsedMs,
      0
    );
    expect(elapsedMs).toBeLessThan(PERF_BASKET_BUDGET_MS);
  });
});
