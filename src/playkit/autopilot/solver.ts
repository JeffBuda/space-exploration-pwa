import { lookup } from '@/lib/records';

import type { GameAction, GamePhase } from '@/engine/gameStateMachine';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { getPortLoanOffers } from '@/engine/loans';
import { miningCycleSeconds } from '@/engine/mining';
import { DISCOVERY_CONSTANTS } from '@/engine/starMapDiscovery';
import { bestHintTarget, bestLocalBody, nearestUnscanned } from './advisor';
import { shouldBorrow } from './loanAdvice';
import { contractGoal } from './contractRules';
import { decide, wait, waitForEnergy } from './decisions';
import { pathTo } from './graph';
import {
  knownSubgraph,
  legMetrics,
  pathTable,
  rememberContract,
  type AutopilotMemory,
} from './memory';
import { completeHere, pickContract } from './contracts';
import { financePortGoal } from './finance';
import { elementOf, missingElements, undiscoveredSymbols } from './scoring';
import {
  canTradeHere,
  cargoUnits,
  HOLD_LIMIT_UNITS,
  planTrades,
  SURPLUS_SWEEP_UNITS,
  sweepWanted,
} from './trading';
import type { Decision, KnownMap, MinigameOracles } from './types';

export interface AutopilotStep {
  readonly decision: Decision;
  readonly memory: AutopilotMemory;
}

type Decider = (state: GameState, memory: AutopilotMemory, oracles: MinigameOracles) => Decision;

function bodiesHere(state: GameState): readonly CelestialBody[] {
  return state.universeBodies[state.currentLocationId] ?? [];
}

function selectedBody(state: GameState): CelestialBody | undefined {
  return bodiesHere(state).find((b) => b.id === state.selectedBodyId);
}

function isScannedHere(state: GameState): boolean {
  return state.scannedSystemIds.includes(state.currentLocationId);
}

function knownMap(state: GameState, memory: AutopilotMemory): KnownMap {
  const { knownNodes, knownEdges } = knownSubgraph(state, memory);
  return { nodes: knownNodes, table: pathTable(knownEdges, state.currentLocationId, memory) };
}

/**
 * Where to go next, as a stop list from the current system. Priority:
 * (0) the nearest system with a deliverable active contract,
 * (1) when credits run short, the nearest revealed port whose market buys the hold,
 * (2) the revealed system with the best undiscovered-element payoff,
 * (3) once the current system is scanned, the nearest unscanned frontier,
 * (4) otherwise null: the caller scans in place.
 */
function chooseDestination(state: GameState, memory: AutopilotMemory): string[] | null {
  const map = knownMap(state, memory);
  const target =
    contractGoal(state, map.table) ??
    financePortGoal(state, map.table.dist) ??
    bestHintTarget(state, map) ??
    (isScannedHere(state) ? nearestUnscanned(state, map) : null);
  return target === null ? null : pathTo(map.table, state.currentLocationId, target);
}

function engageOrWait(state: GameState, memory: AutopilotMemory): Decision {
  const next = state.activeRoute[0];
  const leg = legMetrics(state, state.currentLocationId, next, memory);
  if (state.currentEnergy < leg.energyCost) {
    return waitForEnergy(state, leg.energyCost, `energy for leg → ${next}`);
  }
  const payload = { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds };
  return decide({ type: 'ENGAGE_WARP', payload }, `warp → ${next}`);
}

function continueRoute(state: GameState, memory: AutopilotMemory): Decision {
  const route = state.activeRoute;
  const path = chooseDestination(state, memory);
  if (path && path.length > route.length && route.every((id, i) => id === path[i])) {
    const nodeId = path[route.length];
    return decide({ type: 'PLOT_ROUTE_NODE', payload: { nodeId } }, `plot ${nodeId}`);
  }
  return engageOrWait(state, memory);
}

function scanOrWait(state: GameState): Decision {
  const cost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
  if (state.currentEnergy < cost) return waitForEnergy(state, cost, 'energy for system scan');
  return decide({ type: 'SCAN_CURRENT_SYSTEM' }, 'no hinted targets: reveal neighbours');
}

/** STAR_MAP behaviour: plot toward unvisited sectors likely to hold undiscovered elements. */
function decideNavigation(state: GameState, memory: AutopilotMemory): Decision {
  if (state.activeRoute.length > 0) return continueRoute(state, memory);
  const path = chooseDestination(state, memory);
  if (path && path.length > 0) {
    return decide({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: path[0] } }, `plot ${path[0]}`);
  }
  if (!isScannedHere(state)) return scanOrWait(state);
  throw new Error(
    `SOLVER_STUCK: nothing to explore at ${state.currentLocationId}; ` +
      `${missingElements(state).length} elements missing`
  );
}

/** Dock behaviour for contracts: turn in deliverables, board the job board, or set off to deliver. */
function decideContractsAtDock(state: GameState, memory: AutopilotMemory): Decision | null {
  const delivery = completeHere(state);
  if (delivery) return delivery;
  const pick = pickContract(state, memory);
  if (pick) {
    if (state.activeContracts.length === 0 && state.currentEnergy < state.maxEnergy) {
      return waitForEnergy(state, state.maxEnergy, 'recharge before taking contracts');
    }
    return state.gamePhase === 'SPACEPORT_WELCOME'
      ? decide({ type: 'ENTER_JOB_BOARD' }, `job board: ${pick.listing.id}`)
      : decide({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }, 'job board');
  }
  const goal = contractGoal(state, knownMap(state, memory).table);
  return goal ? decideNavigation(state, memory) : null;
}

/** At the bank: take the loan the borrowing rule calls for, or leave when it does not. */
function decideBank(state: GameState, memory: AutopilotMemory): Decision {
  const loan = loanDecision(state);
  if (loan) return loan;
  return state.gamePhase === 'SPACEPORT_BANK'
    ? decide({ type: 'LEAVE_BANK' }, 'leave bank')
    : decideDock(state, memory);
}

function decideJobBoard(state: GameState, memory: AutopilotMemory): Decision {
  const delivery = completeHere(state);
  if (delivery) return delivery;
  const pick = pickContract(state, memory);
  if (!pick || pick.energy > state.currentEnergy) {
    return decide({ type: 'LEAVE_JOB_BOARD' }, 'no feasible contracts left');
  }
  const { listing } = pick;
  return decide(
    { type: 'ACCEPT_CONTRACT', payload: { contract: listing } },
    `accept ${listing.id} (${listing.distanceTier}, ${listing.deadlineBucket}) +${listing.bidCredits}`
  );
}

/**
 * The Oracle borrows exactly when the Hint would say to (`shouldBorrow`), taking the offer
 * with the lightest hourly payment; cash on hand beats borrowed credits, so it never borrows
 * while it holds two hourly bills.
 */
function loanDecision(state: GameState): Decision | null {
  if (!shouldBorrow(state)) return null;
  const offers = getPortLoanOffers(state, state.currentLocationId);
  if (offers.length === 0) return null;
  if (state.gamePhase === 'SPACEPORT_WELCOME') {
    return decide({ type: 'ENTER_BANK' }, `bank: borrow at ${state.currentLocationId}`);
  }
  if (state.gamePhase === 'SPACEPORT_BANK') {
    const cheapest = offers.reduce((best, offer) =>
      offer.totalOwedCredits / offer.termHours < best.totalOwedCredits / best.termHours
        ? offer
        : best
    );
    return decide(
      { type: 'TAKE_LOAN', payload: { offerId: cheapest.id } },
      `take loan ${cheapest.id} (${cheapest.principalCredits} CR)`
    );
  }
  return null;
}

function decideDock(state: GameState, memory: AutopilotMemory): Decision {
  // A ready delivery pays out before the bot would consider borrowing.
  const delivery = completeHere(state);
  if (delivery) return delivery;
  const loan = loanDecision(state);
  if (loan) return loan;
  const contract = decideContractsAtDock(state, memory);
  if (contract) return contract;
  const docked = state.gamePhase === 'SPACEPORT_WELCOME';
  if (canTradeHere(state, memory)) {
    return docked
      ? decide({ type: 'ENTER_MARKET' }, 'arbitrage plan available')
      : decide({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }, 'arbitrage plan');
  }
  const body = bestLocalBody(state);
  if (body) {
    return docked
      ? decide({ type: 'UNDOCK_TO_ORBIT' }, `undock for ${body.id}`)
      : decide({ type: 'SELECT_BODY', payload: { bodyId: body.id } }, `scan ${body.id}`);
  }
  return decideNavigation(state, memory);
}

function landingWorthwhile(state: GameState, body: CelestialBody): boolean {
  if (body.safety !== 'Safe') return false;
  return undiscoveredSymbols(state, body.minableElements).length > 0 || sweepWanted(state, body);
}

function decideOrbit(state: GameState): Decision {
  const body = selectedBody(state);
  if (!body) return decide({ type: 'BACK_TO_SYSTEM' }, 'no selected body');
  if (!state.scannedBodyIds.includes(body.id)) {
    return decide(
      { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } },
      `scan ${body.id}`
    );
  }
  if (landingWorthwhile(state, body)) {
    return decide({ type: 'APPROACH_LANDING' }, `land on safe ${body.id}`);
  }
  return decide({ type: 'BACK_TO_SYSTEM' }, `${body.id} exhausted or unsafe`);
}

/** Select the element, then tick the clock through `cycles` extraction cycles. */
function mineAction(state: GameState, symbol: string, cycles: number, reason: string): Decision {
  if (state.miningElement !== symbol) {
    return decide({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } }, reason);
  }
  const seconds = cycles * miningCycleSeconds(symbol) - state.miningProgressSeconds;
  return wait(seconds, `${reason}: ${cycles} cycle(s) of ${symbol}`);
}

/** Highest credits-per-second element on the body (cycle time from the rarity tier). */
function bestSweepSymbol(body: CelestialBody): string {
  const rate = (symbol: string): number =>
    elementOf(symbol).baselineValue / miningCycleSeconds(symbol);
  return body.minableElements.reduce((best, symbol) => {
    const delta = rate(symbol) - rate(best) || (symbol < best ? 1 : -1);
    return delta > 0 ? symbol : best;
  });
}

function decideMining(state: GameState): Decision {
  const body = selectedBody(state);
  if (!body) return decide({ type: 'TAKE_OFF' }, 'no selected body');
  const [next] = undiscoveredSymbols(state, body.minableElements);
  if (next) return mineAction(state, next, 1, `discover ${next}`);
  if (sweepWanted(state, body)) {
    const units = Math.min(SURPLUS_SWEEP_UNITS, HOLD_LIMIT_UNITS - cargoUnits(state));
    return mineAction(state, bestSweepSymbol(body), units, 'surplus mining for arbitrage');
  }
  return decide({ type: 'TAKE_OFF' }, 'hold full or body exhausted');
}

function decideMarket(state: GameState, memory: AutopilotMemory): Decision {
  const trades = planTrades(state, state.currentLocationId, memory);
  if (trades.length === 0) return decide({ type: 'LEAVE_MARKET' }, 'no profitable trades left');
  const trade = trades[0];
  const { direction, symbol, quantity, price } = trade.payload;
  return decide(trade, `${direction} ${quantity} ${symbol} @ ${price}`);
}

function decideTransit(state: GameState): Decision {
  const hop = state.activeHop;
  if (!hop) throw new Error('SOLVER_STUCK: IN_TRANSIT without an activeHop');
  return wait(hop.remainingSeconds, `transit ${hop.fromNodeId} → ${hop.toNodeId}`);
}

function decidePirateLoss(state: GameState): Decision {
  const destinationHasSpaceport =
    lookup(state.universeNodes, state.currentLocationId)?.hasSpaceport ?? false;
  const payload = { destinationHasSpaceport };
  return decide(
    { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload },
    'accept the engine-applied toll, resume transit'
  );
}

/** Submit the oracle's winning log for the active run: it keeps the cargo and costs nothing. */
function submitOracleLog(
  state: GameState,
  oracles: MinigameOracles,
  noRun: Decision,
  reason: string
): Decision {
  const { active } = state.minigames;
  if (!active) return noRun;
  const log = oracles.solve(active.kind, active.key, active);
  if (!log) return decide({ type: 'MINIGAME_ABORT' }, 'no oracle for this game: yield');
  return decide({ type: 'MINIGAME_SUBMIT', payload: { log } }, reason);
}

/**
 * A minigame screen: play the active run with its oracle. A held result is acknowledged
 * only after this solver has read it — the headless equivalent of pressing OK — so the
 * bot never parks forever on a pending result; no other path acknowledges for the player.
 */
function decideMinigame(
  state: GameState,
  _memory: AutopilotMemory,
  oracles: MinigameOracles
): Decision {
  const pending = state.minigames.pendingResult;
  if (pending) {
    const verdict = pending.result.won ? 'won' : 'lost';
    return decide(
      { type: 'MINIGAME_ACKNOWLEDGE_RESULT' },
      `read the held ${pending.result.kind} result (${verdict}, ${pending.result.finalMode}): acknowledge it`
    );
  }
  const noRun = decide({ type: 'MINIGAME_ABORT' }, 'no minigame is active: yield');
  return submitOracleLog(state, oracles, noRun, 'play the minigame with its oracle');
}

function victory(): never {
  throw new Error('SOLVER_ERROR: asked for an action after END_GAME');
}

const PHASE_DECIDERS: Readonly<Record<GamePhase, Decider>> = {
  INSTALL_GATE: () =>
    decide(
      { type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } },
      'install, start new run at Sol'
    ),
  SPACEPORT_WELCOME: decideDock,
  STAR_SYSTEM_HUB: decideDock,
  SPACEPORT_MARKET: decideMarket,
  SPACEPORT_JOB_BOARD: decideJobBoard,
  SPACEPORT_BANK: decideBank,
  IN_TRANSIT: decideTransit,
  PIRATE_LOSS: decidePirateLoss,
  ORBITING_BODY: decideOrbit,
  MINIGAME: decideMinigame,
  LANDED_MINING: decideMining,
  END_GAME: victory,
};

function memoryAfter(memory: AutopilotMemory, action: GameAction): AutopilotMemory {
  return action.type === 'ACCEPT_CONTRACT'
    ? rememberContract(memory, action.payload.contract.id)
    : memory;
}

/** The next action for `state`, and the memory to pass to the following call. */
export function solveNextAction(
  state: GameState,
  memory: AutopilotMemory,
  oracles: MinigameOracles
): AutopilotStep {
  const decision = PHASE_DECIDERS[state.gamePhase](state, memory, oracles);
  return { decision, memory: memoryAfter(memory, decision.action) };
}
