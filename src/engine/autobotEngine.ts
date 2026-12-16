/**
 * AutoBot Phase 1: the pure planner. Given the game state it names the one next step of the
 * active survey charter: a game action to dispatch, a hold, a pause, or completion. It never
 * mutates the state, reads only what the player could see (the known map, bodies of the system
 * the ship is in), and never lands, mines, trades, takes contracts or buys probes.
 */
import { lookup } from '@/lib/records';
import {
  dutiesApplyAt,
  dutiesDoneHere,
  dutiesOf,
  pendingBodies,
  surveyedSoFar,
} from './autobotDuties';
import type {
  AutoBotDecision,
  CelestialBody,
  GameAction,
  GameState,
} from './gameStateMachine.types';
import { traitsOf } from './phaseTraits';
import { computeRouteSummary } from './routeEngine';
import { DISCOVERY_CONSTANTS } from './starMapDiscovery';
import { knownGraphOf, routeTo, type KnownGraph, type RouteOption } from './autobotRouting';
import { calculateTransitExpenseCredits } from './transitConfirmation';

export const MANUAL_HELM_REASON = 'Manual helm required in current phase';
export const TRANSIT_HOLD_REASON = 'In warp transit — awaiting arrival tick';
export const SCAN_ENERGY_HOLD_REASON = 'Holding for energy reserve before system scan';
export const WARP_ENERGY_HOLD_REASON = 'Charging solar energy to maintain reserve';
export const SURVEY_DONE_REASON = 'All reachable known systems surveyed';
export const STOP_RULE_REASON = 'Stop rule triggered on scanned body';

const hold = (reason: string): AutoBotDecision => ({ kind: 'HOLD', reason });
const pause = (reason: string): AutoBotDecision => ({ kind: 'PAUSE', reason });
const complete = (reason: string): AutoBotDecision => ({ kind: 'COMPLETE', reason });
const dispatch = (action: GameAction, reason: string): AutoBotDecision => ({
  kind: 'DISPATCH',
  action,
  reason,
});

function nameOf(state: Readonly<GameState>, systemId: string): string {
  return lookup(state.universeNodes, systemId)?.name ?? systemId;
}

// ── Phase gate ───────────────────────────────────────────────────────────────

const RESULT_HELD_REASON = 'Waiting for you to acknowledge the minigame result';
const D100_ROLL_REASON = 'Rolling the d100 assist for the minigame at the helm';
const MINIGAME_WAIT_REASON = 'Waiting for the minigame at the helm to finish';

/** The held result, with the d100 roll it came from when AutoBot took the assist. */
function heldResultReason(state: Readonly<GameState>): string {
  const roll = state.minigames.pendingResult?.outcome.assisted ? state.minigames.lastAssist : null;
  if (roll === null) return RESULT_HELD_REASON;
  const verdict = roll.succeeded ? 'passed' : 'failed';
  return `d100 ${String(roll.roll)} against ${String(roll.threshold)}+: ${verdict}. ${RESULT_HELD_REASON}`;
}

/**
 * A minigame AutoBot started (a scan or an undock check) waits for the player's result, and needs
 * the helm for anything else. The d100 assist is taken only when the standing order allows it.
 */
function minigameGate(state: Readonly<GameState>): AutoBotDecision {
  if (state.minigames.active === null) return pause(MANUAL_HELM_REASON);
  const traits = traitsOf(state);
  if (traits.inTransitFamily || traits.onBody) return pause(MANUAL_HELM_REASON);
  if (state.minigames.pendingResult) return hold(heldResultReason(state));
  if (state.autobot.orders.allowMinigameD100) {
    return dispatch({ type: 'MINIGAME_ASSIST' }, D100_ROLL_REASON);
  }
  return hold(MINIGAME_WAIT_REASON);
}

/** The phases AutoBot never works in: a decision for those, or null when the planner may go on. */
function phaseGate(state: Readonly<GameState>): AutoBotDecision | null {
  switch (state.gamePhase) {
    case 'INSTALL_GATE':
    case 'PIRATE_LOSS':
    case 'LANDED_MINING':
    case 'END_GAME':
      return pause(MANUAL_HELM_REASON);
    case 'SPACEPORT_MARKET':
      return hold('Waiting for you to leave the market');
    case 'SPACEPORT_JOB_BOARD':
      return hold('Waiting for you to leave the job board');
    case 'SPACEPORT_BANK':
      return hold('Waiting for you to leave the bank');
    case 'MINIGAME':
      return minigameGate(state);
    case 'IN_TRANSIT':
    case 'STAR_SYSTEM_HUB':
    case 'SPACEPORT_WELCOME':
    case 'ORBITING_BODY':
      return null;
  }
}

// ── Completion ───────────────────────────────────────────────────────────────

function surveyCompletion(state: Readonly<GameState>): AutoBotDecision | null {
  const { targetSystemCount, hopsTakenCount, orders } = state.autobot;
  const surveyed = surveyedSoFar(state);
  if (surveyed >= targetSystemCount) {
    return complete(`Surveyed ${String(surveyed)} of ${String(targetSystemCount)} systems`);
  }
  if (hopsTakenCount >= orders.maxHops) {
    return complete(
      `Hop limit of ${String(orders.maxHops)} reached after surveying ${String(surveyed)} systems`
    );
  }
  return null;
}

/** The objective's own finish line; null while there is more to do. */
function completionDecision(state: Readonly<GameState>): AutoBotDecision | null {
  const charter = state.autobot;
  const here = state.currentLocationId;
  const parked = state.activeHop === null;
  switch (charter.objective) {
    case 'SCAN_CURRENT_SYSTEM':
      return parked && state.scannedSystemIds.includes(here)
        ? complete(`${nameOf(state, here)} scanned`)
        : null;
    case 'SCAN_LOCAL_BODIES':
      return parked && pendingBodies(state, here).length === 0
        ? complete(`Every eligible body in ${nameOf(state, here)} scanned`)
        : null;
    case 'SURVEY_SYSTEMS':
      return surveyCompletion(state);
    case 'ROUTE_AND_SCAN':
      return parked && charter.targetSystemId === here && dutiesDoneHere(state)
        ? complete(`Reached ${nameOf(state, here)} and finished scanning`)
        : null;
  }
}

// ── Orbit ────────────────────────────────────────────────────────────────────

function selectedBodyOf(state: Readonly<GameState>): CelestialBody | undefined {
  const bodyId = state.selectedBodyId;
  if (bodyId === null) return undefined;
  const bodies = lookup(state.universeBodies, state.currentLocationId) ?? [];
  return bodies.find((body) => body.id === bodyId);
}

function stopRuleHit(state: Readonly<GameState>, body: CelestialBody): boolean {
  const { stopOnSafeBody, stopOnUnsafeBody } = state.autobot.orders;
  return body.safety === 'Safe' ? stopOnSafeBody : stopOnUnsafeBody;
}

/** A scanned (or missing) body: stop on a matching rule, otherwise return to the system. */
function leaveOrbit(state: Readonly<GameState>, body: CelestialBody | undefined): AutoBotDecision {
  if (body === undefined) {
    return dispatch({ type: 'BACK_TO_SYSTEM' }, 'Leaving orbit: no valid body is selected');
  }
  if (stopRuleHit(state, body) && state.autobot.stopAcknowledgedBodyId !== body.id) {
    return pause(STOP_RULE_REASON);
  }
  return dispatch({ type: 'BACK_TO_SYSTEM' }, `Leaving orbit of ${body.name}`);
}

/**
 * The last game action that tried a minigame, so a failed try is the player's call to retry. The
 * d100 assist counts too: a rolled miss must not roll again on its own.
 */
const SCAN_ATTEMPTS: ReadonlySet<GameAction['type'] | undefined> = new Set([
  'START_OR_ADVANCE_SCAN',
  'MINIGAME_ASSIST',
]);
const UNDOCK_ATTEMPTS: ReadonlySet<GameAction['type'] | undefined> = new Set([
  'UNDOCK_TO_ORBIT',
  'MINIGAME_ASSIST',
]);

/** The scan minigame ended without scanning the body, so a retry is the player's call. */
function scanBody(state: Readonly<GameState>, body: CelestialBody): AutoBotDecision {
  if (!dutiesOf(state.autobot).bodies) {
    return dispatch({ type: 'BACK_TO_SYSTEM' }, 'Body scans are switched off: leaving orbit');
  }
  if (SCAN_ATTEMPTS.has(state.autobot.lastEmittedActionType)) {
    return pause('The body scan did not finish: resume to try again');
  }
  return dispatch(
    { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } },
    `Scanning ${body.name}`
  );
}

// ── Energy ───────────────────────────────────────────────────────────────────

/** Null when `cost` EN leaves the reserve intact; a hold while energy regenerates; a pause when it never can. */
function energyGate(
  state: Readonly<GameState>,
  cost: number,
  holdReason: string
): AutoBotDecision | null {
  const reserve = state.autobot.orders.minEnergyReserve;
  if (state.currentEnergy - cost >= reserve) return null;
  if (cost + reserve > state.maxEnergy) {
    return pause(
      `A ${String(reserve)} EN reserve leaves too little of the ${String(state.maxEnergy)} EN tank for a ${String(cost)} EN step`
    );
  }
  return hold(holdReason);
}

// ── Duties at the current system ─────────────────────────────────────────────

function decideSystemScan(state: Readonly<GameState>): AutoBotDecision {
  const gate = energyGate(
    state,
    DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST,
    SCAN_ENERGY_HOLD_REASON
  );
  if (gate) return gate;
  return dispatch(
    { type: 'SCAN_CURRENT_SYSTEM' },
    `Scanning ${nameOf(state, state.currentLocationId)}`
  );
}

/** A port keeps its bodies out of reach: AutoBot undocks first, and leaves a failed undock check to the player. */
function decideBodyApproach(state: Readonly<GameState>, body: CelestialBody): AutoBotDecision {
  if (state.gamePhase === 'SPACEPORT_WELCOME') {
    if (UNDOCK_ATTEMPTS.has(state.autobot.lastEmittedActionType)) {
      return pause('The undock check did not finish: resume to try again');
    }
    return dispatch({ type: 'UNDOCK_TO_ORBIT' }, `Undocking to scan ${body.name}`);
  }
  return dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } }, `Orbiting ${body.name}`);
}

function nextDuty(state: Readonly<GameState>): AutoBotDecision | null {
  const duties = dutiesOf(state.autobot);
  const here = state.currentLocationId;
  if (duties.system && !state.scannedSystemIds.includes(here)) return decideSystemScan(state);
  const body = duties.bodies ? pendingBodies(state, here).at(0) : undefined;
  return body === undefined ? null : decideBodyApproach(state, body);
}

// ── Travel ───────────────────────────────────────────────────────────────────

type StopsChoice =
  | { readonly kind: 'STOPS'; readonly stops: readonly string[] }
  | { readonly kind: 'NONE'; readonly decision: AutoBotDecision };

const none = (decision: AutoBotDecision): StopsChoice => ({ kind: 'NONE', decision });

/** A system worth flying to: unscanned, or one the player visited that still has bodies to scan. */
function isSurveyCandidate(state: Readonly<GameState>, systemId: string): boolean {
  const charter = state.autobot;
  if (systemId === state.currentLocationId) return false;
  if (charter.visitedCharterSystemIds.includes(systemId)) return false;
  if (!state.scannedSystemIds.includes(systemId)) return true;
  return (
    dutiesOf(charter).bodies &&
    state.visitedSystemIds.includes(systemId) &&
    pendingBodies(state, systemId).length > 0
  );
}

function nearest(options: readonly RouteOption[]): RouteOption | undefined {
  return options
    .filter((option): option is Extract<RouteOption, { kind: 'OK' }> => option.kind === 'OK')
    .reduce<Extract<RouteOption, { kind: 'OK' }> | undefined>((best, option) => {
      if (best === undefined) return option;
      if (option.energy !== best.energy) return option.energy < best.energy ? option : best;
      return option.target < best.target ? option : best;
    }, undefined);
}

function chooseSurveyStops(state: Readonly<GameState>, graph: KnownGraph): StopsChoice {
  const duties = dutiesOf(state.autobot);
  if (!duties.system && !duties.bodies) {
    return none(pause('No scans are switched on in the standing orders'));
  }
  const candidates = Object.keys(graph.nodes).filter((id) => isSurveyCandidate(state, id));
  const options = candidates.map((id) => routeTo(state, graph, id));
  const best = nearest(options);
  if (best?.kind === 'OK') return { kind: 'STOPS', stops: best.stops };
  if (options.some((option) => option.kind === 'BLOCKED')) {
    return none(pause('The remaining systems are out of range or only behind a pirated lane'));
  }
  return none(complete(SURVEY_DONE_REASON));
}

function chooseRouteStops(state: Readonly<GameState>, graph: KnownGraph): StopsChoice {
  const target = state.autobot.targetSystemId;
  if (target === undefined || lookup(graph.nodes, target) === undefined) {
    return none(pause('The target system is not on the known map'));
  }
  const name = nameOf(state, target);
  const option = routeTo(state, graph, target);
  if (option.kind === 'OK') return { kind: 'STOPS', stops: option.stops };
  return none(
    pause(
      option.kind === 'BLOCKED'
        ? `The way to ${name} needs a pirated lane or more energy than the tank holds`
        : `No charted route to ${name} yet`
    )
  );
}

function chooseStops(state: Readonly<GameState>, graph: KnownGraph): StopsChoice {
  switch (state.autobot.objective) {
    case 'SURVEY_SYSTEMS':
      return chooseSurveyStops(state, graph);
    case 'ROUTE_AND_SCAN':
      return chooseRouteStops(state, graph);
    case 'SCAN_CURRENT_SYSTEM':
    case 'SCAN_LOCAL_BODIES':
      return none(complete('Nothing left to scan in this system'));
  }
}

/** The leg about to be flown, kept inside the energy reserve and never into debt. */
function decideWarp(state: Readonly<GameState>, graph: KnownGraph): AutoBotDecision {
  const summary = computeRouteSummary(
    graph.nodes,
    graph.edges,
    state.currentLocationId,
    state.activeRoute,
    state.currentEnergy
  );
  const leg = summary.legs.at(0);
  if (leg === undefined) return pause('The plotted route has no leg to fly');
  const gate = energyGate(state, leg.energyCost, WARP_ENERGY_HOLD_REASON);
  if (gate) return gate;
  if (state.credits - calculateTransitExpenseCredits(leg.durationSeconds) < 0) {
    return pause('Credits are too low to cover the next transit expense');
  }
  return dispatch(
    {
      type: 'ENGAGE_WARP',
      payload: { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds },
    },
    `Warping to ${leg.toNodeName}`
  );
}

/** One route action per step: clear a stale route, plot the next stop, or warp once the route matches the plan. */
function followStops(
  state: Readonly<GameState>,
  graph: KnownGraph,
  stops: readonly string[]
): AutoBotDecision {
  const route = state.activeRoute;
  const onPlan = route.length <= stops.length && route.every((id, index) => id === stops[index]);
  if (!onPlan) {
    return dispatch({ type: 'CLEAR_ROUTE' }, 'Clearing a route that no longer matches the plan');
  }
  if (route.length < stops.length) {
    const nodeId = stops[route.length];
    return dispatch(
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId } },
      `Plotting ${nameOf(state, nodeId)}`
    );
  }
  return decideWarp(state, graph);
}

function decideTravel(state: Readonly<GameState>): AutoBotDecision {
  const graph = knownGraphOf(state);
  const choice = chooseStops(state, graph);
  return choice.kind === 'NONE' ? choice.decision : followStops(state, graph, choice.stops);
}

function decideAtSystem(state: Readonly<GameState>): AutoBotDecision {
  const duty = dutiesApplyAt(state.autobot, state.currentLocationId) ? nextDuty(state) : null;
  return duty ?? decideTravel(state);
}

function decideInOrbit(state: Readonly<GameState>): AutoBotDecision {
  const body = selectedBodyOf(state);
  if (body === undefined || state.scannedBodyIds.includes(body.id)) return leaveOrbit(state, body);
  return completionDecision(state) ?? scanBody(state, body);
}

/**
 * The next step of the active charter. A charter that is not `ACTIVE` only reports why it is
 * not acting. Pure: the same state always gives the same decision.
 */
export function planNextAutoBotDecision(state: Readonly<GameState>): AutoBotDecision {
  if (state.autobot.mode !== 'ACTIVE') return hold(state.autobot.statusReason);
  const gate = phaseGate(state);
  if (gate !== null) return gate;
  if (state.gamePhase === 'ORBITING_BODY') return decideInOrbit(state);
  const done = completionDecision(state);
  if (done !== null) return done;
  return state.gamePhase === 'IN_TRANSIT' ? hold(TRANSIT_HOLD_REASON) : decideAtSystem(state);
}
