import { describe, expect, it } from 'vitest';
import { autobotState, moonOf, neighboursOf, planetOf, withScanned } from '@/test/autobotFixtures';
import { deepFreeze } from '@/test/deepFreeze';
import {
  MANUAL_HELM_REASON,
  SCAN_ENERGY_HOLD_REASON,
  STOP_RULE_REASON,
  SURVEY_DONE_REASON,
  TRANSIT_HOLD_REASON,
  WARP_ENERGY_HOLD_REASON,
  planNextAutoBotDecision,
} from './autobotEngine';
import { DEFAULT_AUTOBOT_ORDERS } from './autobotCharter';
import { INITIAL_MINIGAMES } from './gameStateMachine.minigames';
import type {
  AutoBotDecision,
  AutoBotStandingOrders,
  GameAction,
  GameState,
} from './gameStateMachine.types';
import {
  AMBUSH_MINIGAME,
  LANDING_MINIGAME,
  SCAN_MINIGAME,
  type MinigameKind,
  type PhaseTraits,
} from './minigames/minigame.types';
import { computeRouteSummary } from './routeEngine';
import { getEdgeTravelMetrics } from './starMapDiscovery';

const decide = (state: GameState): AutoBotDecision => planNextAutoBotDecision(deepFreeze(state));

const dispatches = (action: GameAction): unknown =>
  expect.objectContaining({ kind: 'DISPATCH', action });

/** Sol scanned, every Sol body scanned: nothing left to do here but travel. */
const solDone = (...args: Parameters<typeof autobotState>): GameState => {
  const [overrides = {}, charter = {}, orders = {}] = args;
  return withScanned(autobotState(overrides, charter, orders), 'sol');
};

const SOL_LANES = neighboursOf(autobotState(), 'sol');
const [NEAREST, SECOND] = SOL_LANES;

function runningMinigame(kind: MinigameKind, traits: PhaseTraits): Partial<GameState> {
  return {
    gamePhase: 'MINIGAME',
    minigames: {
      ...INITIAL_MINIGAMES,
      active: { kind, key: 'k', attempt: 1, traits },
    },
  };
}

const ROOM_TRAITS: PhaseTraits = {
  cadence: 'IDLE',
  onBody: false,
  routeLocked: true,
  inTransitFamily: false,
};

describe('planNextAutoBotDecision: mode and phase gates', () => {
  it.each(['IDLE', 'HOLDING', 'PAUSED', 'COMPLETED'] as const)(
    'holds with the status reason while %s',
    (mode) => {
      const state = autobotState({}, { mode, statusReason: 'waiting on you' });
      expect(decide(state)).toEqual({ kind: 'HOLD', reason: 'waiting on you' });
    }
  );

  it.each(['INSTALL_GATE', 'PIRATE_LOSS', 'LANDED_MINING', 'END_GAME'] as const)(
    'pauses for the helm in %s',
    (gamePhase) => {
      expect(decide(autobotState({ gamePhase }))).toEqual({
        kind: 'PAUSE',
        reason: MANUAL_HELM_REASON,
      });
    }
  );

  it('pauses for an ambush or a landing minigame and for a minigame with no run', () => {
    const ambush = runningMinigame(AMBUSH_MINIGAME, { ...ROOM_TRAITS, inTransitFamily: true });
    const landing = runningMinigame(LANDING_MINIGAME, { ...ROOM_TRAITS, onBody: true });
    for (const overrides of [ambush, landing, { gamePhase: 'MINIGAME' as const }]) {
      expect(decide(autobotState(overrides))).toEqual({
        kind: 'PAUSE',
        reason: MANUAL_HELM_REASON,
      });
    }
  });

  it('waits out a scan or undock minigame without touching it', () => {
    const scan = runningMinigame(SCAN_MINIGAME, ROOM_TRAITS);
    expect(decide(autobotState(scan)).kind).toBe('HOLD');
  });

  it('holds while the player is in the market or at the job board', () => {
    expect(decide(autobotState({ gamePhase: 'SPACEPORT_MARKET' })).kind).toBe('HOLD');
    expect(decide(autobotState({ gamePhase: 'SPACEPORT_JOB_BOARD' })).kind).toBe('HOLD');
  });

  it('holds in warp transit until the arrival tick', () => {
    const state = autobotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: NEAREST, remainingSeconds: 100, energyCost: 8 },
    });
    expect(decide(state)).toEqual({ kind: 'HOLD', reason: TRANSIT_HOLD_REASON });
  });

  it('is deterministic and leaves a deep-frozen state untouched', () => {
    const state = autobotState();
    expect(decide(state)).toEqual(decide(state));
  });
});

describe('planNextAutoBotDecision: duties at the current system', () => {
  const unscannedSol = (energy: number, reserve = 20): GameState =>
    autobotState(
      { scannedSystemIds: [], currentEnergy: energy },
      {},
      { minEnergyReserve: reserve }
    );

  it('scans the current system first', () => {
    expect(decide(unscannedSol(100))).toEqual(dispatches({ type: 'SCAN_CURRENT_SYSTEM' }));
  });

  it('keeps the energy reserve exactly: the scan costs 5 EN and 25 EN leaves 20', () => {
    expect(decide(unscannedSol(25)).kind).toBe('DISPATCH');
    expect(decide(unscannedSol(24.9))).toEqual({ kind: 'HOLD', reason: SCAN_ENERGY_HOLD_REASON });
  });

  it('pauses instead of waiting forever for a reserve the tank can never hold', () => {
    const decision = decide(unscannedSol(100, 98));
    expect(decision.kind).toBe('PAUSE');
  });

  it('skips the system scan when the orders say so', () => {
    const state = autobotState({ scannedSystemIds: [] }, {}, { scanSystems: false });
    expect(decide(state)).toEqual(
      dispatches({ type: 'SELECT_BODY', payload: { bodyId: 'sol:p0' } })
    );
  });

  it('selects the first unscanned body once the system is scanned', () => {
    expect(decide(autobotState())).toEqual(
      dispatches({ type: 'SELECT_BODY', payload: { bodyId: 'sol:p0' } })
    );
  });

  it('honours the planets-only filter and moves past a scanned planet', () => {
    const bodies = { sol: [moonOf('sol'), planetOf('sol', 1)] };
    const all = autobotState({ universeBodies: bodies });
    const planets = autobotState({ universeBodies: bodies }, {}, { bodyFilter: 'PLANETS_ONLY' });
    expect(decide(all)).toEqual(
      dispatches({ type: 'SELECT_BODY', payload: { bodyId: 'sol:p0:m0' } })
    );
    expect(decide(planets)).toEqual(
      dispatches({ type: 'SELECT_BODY', payload: { bodyId: 'sol:p1' } })
    );
  });

  it('undocks before approaching a body from a port, and leaves a failed undock to the player', () => {
    const docked = autobotState({ gamePhase: 'SPACEPORT_WELCOME' });
    expect(decide(docked)).toEqual(dispatches({ type: 'UNDOCK_TO_ORBIT' }));
    const failed = autobotState(
      { gamePhase: 'SPACEPORT_WELCOME' },
      { lastEmittedActionType: 'UNDOCK_TO_ORBIT' }
    );
    expect(decide(failed).kind).toBe('PAUSE');
  });

  it('warps straight from a port when no body needs scanning', () => {
    const docked = solDone({ gamePhase: 'SPACEPORT_WELCOME' });
    expect(decide(docked)).toEqual(
      dispatches({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: NEAREST } })
    );
  });
});

describe('planNextAutoBotDecision: orbit', () => {
  const orbiting = (
    scanned: boolean,
    safety: 'Safe' | 'Unsafe' = 'Safe',
    charter: Parameters<typeof autobotState>[1] = {},
    orders: Parameters<typeof autobotState>[2] = {}
  ): GameState =>
    autobotState(
      {
        gamePhase: 'ORBITING_BODY',
        selectedBodyId: 'sol:p0',
        universeBodies: { sol: [planetOf('sol', 0, safety)] },
        scannedBodyIds: scanned ? ['sol:p0'] : [],
      },
      charter,
      orders
    );

  it('starts the scan of an unscanned body', () => {
    expect(decide(orbiting(false))).toEqual(
      dispatches({ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: 'sol:p0' } })
    );
  });

  it('leaves a body whose scan did not finish to the player instead of retrying', () => {
    const state = orbiting(false, 'Safe', { lastEmittedActionType: 'START_OR_ADVANCE_SCAN' });
    expect(decide(state).kind).toBe('PAUSE');
  });

  it('returns to the system from a scanned body', () => {
    expect(decide(orbiting(true))).toEqual(dispatches({ type: 'BACK_TO_SYSTEM' }));
  });

  it('pauses on a scanned body that matches a stop rule, once', () => {
    const rule = { stopOnSafeBody: true };
    expect(decide(orbiting(true, 'Safe', {}, rule))).toEqual({
      kind: 'PAUSE',
      reason: STOP_RULE_REASON,
    });
    const reviewed = orbiting(true, 'Safe', { stopAcknowledgedBodyId: 'sol:p0' }, rule);
    expect(decide(reviewed)).toEqual(dispatches({ type: 'BACK_TO_SYSTEM' }));
  });

  it('applies the unsafe rule only to unsafe bodies', () => {
    const rule = { stopOnUnsafeBody: true };
    expect(decide(orbiting(true, 'Unsafe', {}, rule))).toEqual({
      kind: 'PAUSE',
      reason: STOP_RULE_REASON,
    });
    expect(decide(orbiting(true, 'Safe', {}, rule))).toEqual(
      dispatches({ type: 'BACK_TO_SYSTEM' })
    );
  });

  it('leaves orbit when no valid body is selected', () => {
    const state = autobotState({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'ghost' });
    expect(decide(state)).toEqual(dispatches({ type: 'BACK_TO_SYSTEM' }));
  });

  it('leaves orbit when body scans are switched off', () => {
    expect(decide(orbiting(false, 'Safe', {}, { scanBodies: false }))).toEqual(
      dispatches({ type: 'BACK_TO_SYSTEM' })
    );
  });
});

describe('planNextAutoBotDecision: travel', () => {
  it('plots the cheapest unscanned neighbour one node at a time', () => {
    expect(decide(solDone())).toEqual(
      dispatches({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: NEAREST } })
    );
  });

  it('engages warp with the first leg of the plotted route', () => {
    const state = solDone({ activeRoute: [NEAREST] });
    const { knownEdges } = knownOf(state);
    const leg = computeRouteSummary(state.universeNodes, knownEdges, 'sol', [NEAREST], 100).legs[0];
    const metrics = getEdgeTravelMetrics(leg.distanceLY);
    expect(decide(state)).toEqual(
      dispatches({
        type: 'ENGAGE_WARP',
        payload: {
          firstLegEnergyCost: metrics.energyCost,
          firstLegSeconds: metrics.durationSeconds,
        },
      })
    );
  });

  it('holds the warp until the reserve survives it, to the exact point', () => {
    const cost = getEdgeTravelMetrics(distanceOf(NEAREST)).energyCost;
    const route = { activeRoute: [NEAREST] };
    expect(decide(solDone({ ...route, currentEnergy: cost + 20 })).kind).toBe('DISPATCH');
    expect(decide(solDone({ ...route, currentEnergy: cost + 19.9 }))).toEqual({
      kind: 'HOLD',
      reason: WARP_ENERGY_HOLD_REASON,
    });
  });

  it('clears a route that no longer matches the plan', () => {
    expect(decide(solDone({ activeRoute: [SECOND] }))).toEqual(dispatches({ type: 'CLEAR_ROUTE' }));
  });

  it('never spends into debt', () => {
    const decision = decide(solDone({ activeRoute: [NEAREST], credits: 0 }));
    expect(decision.kind).toBe('PAUSE');
  });

  it('routes through a scanned system to a revealed one beyond it, a node per step', () => {
    const through = laneBeyond(NEAREST);
    const base = solDone(
      {
        scannedSystemIds: ['sol', NEAREST],
        revealedNodeIds: [...autobotState().revealedNodeIds, through],
      },
      { visitedCharterSystemIds: SOL_LANES }
    );
    expect(decide(base)).toEqual(
      dispatches({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: NEAREST } })
    );
    expect(decide({ ...base, activeRoute: [NEAREST] })).toEqual(
      dispatches({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: through } })
    );
    expect(decide({ ...base, activeRoute: [NEAREST, through] }).kind).toBe('DISPATCH');
  });

  it('avoids lanes known to be pirated and pauses when only those remain', () => {
    const lanes = SOL_LANES.map((id) => `sol--${id}`);
    const detour = solDone({ knownPirateEdgeIds: lanes.slice(0, 1) });
    expect(decide(detour)).toEqual(
      dispatches({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: SECOND } })
    );
    expect(decide(solDone({ knownPirateEdgeIds: lanes })).kind).toBe('PAUSE');
  });

  it('pauses when no leg fits the tank above the reserve', () => {
    expect(decide(solDone({}, {}, { minEnergyReserve: 96 })).kind).toBe('PAUSE');
  });

  it('completes when every reachable known system is surveyed', () => {
    const state = solDone({}, { visitedCharterSystemIds: SOL_LANES });
    expect(decide(state)).toEqual({ kind: 'COMPLETE', reason: SURVEY_DONE_REASON });
  });
});

describe('planNextAutoBotDecision: completion boundaries', () => {
  it('completes a survey at the target count, counting the finished current system', () => {
    const finished = solDone({}, { systemsSurveyedCount: 3, targetSystemCount: 3 });
    expect(decide(finished).kind).toBe('COMPLETE');
    const folded = solDone({}, { systemsSurveyedCount: 2, targetSystemCount: 3 });
    expect(decide(folded).kind).toBe('COMPLETE');
    const short = solDone({}, { systemsSurveyedCount: 1, targetSystemCount: 3 });
    expect(decide(short).kind).toBe('DISPATCH');
  });

  it('does not count a system the charter already counted twice', () => {
    const counted = solDone(
      {},
      { systemsSurveyedCount: 2, targetSystemCount: 3, visitedCharterSystemIds: ['sol'] }
    );
    expect(decide(counted).kind).toBe('DISPATCH');
  });

  it('completes at the hop limit even with duties pending, and not one hop earlier', () => {
    const limit = { maxHops: 10 };
    const atLimit = autobotState({ scannedSystemIds: [] }, { hopsTakenCount: 10 }, limit);
    expect(decide(atLimit).kind).toBe('COMPLETE');
    const below = autobotState({ scannedSystemIds: [] }, { hopsTakenCount: 9 }, limit);
    expect(decide(below).kind).toBe('DISPATCH');
  });

  it('completes a single-system scan once the system is scanned', () => {
    const objective = { objective: 'SCAN_CURRENT_SYSTEM' as const };
    expect(decide(autobotState({}, objective)).kind).toBe('COMPLETE');
    expect(decide(autobotState({ scannedSystemIds: [] }, objective))).toEqual(
      dispatches({ type: 'SCAN_CURRENT_SYSTEM' })
    );
  });

  it('completes a local body scan when every eligible body is scanned, planets only if asked', () => {
    const objective = { objective: 'SCAN_LOCAL_BODIES' as const };
    const bodies = { sol: [planetOf('sol'), moonOf('sol')] };
    const planetScanned = { universeBodies: bodies, scannedBodyIds: ['sol:p0'] };
    expect(decide(autobotState(planetScanned, objective)).kind).toBe('DISPATCH');
    expect(
      decide(autobotState(planetScanned, objective, { bodyFilter: 'PLANETS_ONLY' })).kind
    ).toBe('COMPLETE');
  });

  it('local body scans never travel, even with the system unscanned', () => {
    const state = autobotState(
      { scannedSystemIds: [], scannedBodyIds: ['sol:p0'] },
      { objective: 'SCAN_LOCAL_BODIES' }
    );
    expect(decide(state).kind).toBe('COMPLETE');
  });

  it('completes a route charter at its target with the duties done', () => {
    const route = { objective: 'ROUTE_AND_SCAN' as const, targetSystemId: NEAREST };
    const there = autobotState(
      {
        currentLocationId: NEAREST,
        scannedSystemIds: ['sol', NEAREST],
        scannedBodyIds: [`${NEAREST}:p0`],
      },
      route
    );
    expect(decide(there).kind).toBe('COMPLETE');
    const pending = { ...there, scannedBodyIds: [] };
    expect(decide(pending)).toEqual(
      dispatches({ type: 'SELECT_BODY', payload: { bodyId: `${NEAREST}:p0` } })
    );
  });

  it('a route charter travels without scanning on the way', () => {
    const route = { objective: 'ROUTE_AND_SCAN' as const, targetSystemId: NEAREST };
    expect(decide(autobotState({}, route))).toEqual(
      dispatches({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: NEAREST } })
    );
  });

  it('a route charter pauses when it has no target, no charted lane, or an unseen target', () => {
    const base = { objective: 'ROUTE_AND_SCAN' as const };
    expect(decide(autobotState({}, base)).kind).toBe('PAUSE');
    const farId =
      Object.keys(autobotState().universeNodes).find(
        (id) => !autobotState().revealedNodeIds.includes(id)
      ) ?? 'unrevealed';
    expect(decide(autobotState({}, { ...base, targetSystemId: farId })).kind).toBe('PAUSE');
    const revealedOnly = autobotState(
      { revealedNodeIds: [...autobotState().revealedNodeIds, farId] },
      { ...base, targetSystemId: farId }
    );
    expect(decide(revealedOnly).kind).toBe('PAUSE');
  });

  it('pauses a survey with every scan switched off', () => {
    const state = solDone({}, {}, { scanSystems: false, scanBodies: false });
    expect(decide(state).kind).toBe('PAUSE');
  });
});

describe('planNextAutoBotDecision: fog of war', () => {
  const hidden =
    Object.keys(autobotState().universeNodes).find(
      (id) => !autobotState().revealedNodeIds.includes(id)
    ) ?? 'unrevealed';

  it('is blind to systems the player has not revealed', () => {
    const base = solDone();
    const probe: GameState = {
      ...base,
      universeNodes: {
        ...base.universeNodes,
        [hidden]: { ...base.universeNodes[hidden], name: 'SECRET-NAME' },
      },
      universeBodies: { ...base.universeBodies, [hidden]: [planetOf(hidden), planetOf(hidden, 1)] },
    };
    expect(decide(probe)).toEqual(decide(base));
    expect(JSON.stringify(decide(probe))).not.toContain('SECRET-NAME');
  });

  it('never plots or names a system outside the known map', () => {
    for (let hops = 0; hops < 3; hops += 1) {
      const state = solDone({}, { visitedCharterSystemIds: SOL_LANES.slice(0, hops) });
      const text = JSON.stringify(decide(state));
      expect(text).not.toContain(hidden);
    }
  });
});

function distanceOf(systemId: string): number {
  const edge = autobotState().universeEdges.find(
    (candidate) =>
      (candidate.sourceId === 'sol' && candidate.targetId === systemId) ||
      (candidate.targetId === 'sol' && candidate.sourceId === systemId)
  );
  if (edge === undefined) throw new Error(`no lane from Sol to ${systemId}`);
  return edge.distanceLY;
}

function knownOf(state: GameState): { knownEdges: GameState['universeEdges'] } {
  const scanned = new Set(state.scannedSystemIds);
  const revealed = new Set(state.revealedNodeIds);
  return {
    knownEdges: state.universeEdges.filter(
      (edge) =>
        revealed.has(edge.sourceId) &&
        revealed.has(edge.targetId) &&
        (scanned.has(edge.sourceId) || scanned.has(edge.targetId))
    ),
  };
}

/** A system joined to `systemId` that Sol does not touch: only reachable through `systemId`. */
function laneBeyond(systemId: string): string {
  const state = autobotState();
  const solNeighbours = new Set(
    state.universeEdges
      .filter((edge) => edge.sourceId === 'sol' || edge.targetId === 'sol')
      .flatMap((edge) => [edge.sourceId, edge.targetId])
  );
  const edge = state.universeEdges.find((candidate) => {
    const other = candidate.sourceId === systemId ? candidate.targetId : candidate.sourceId;
    return (
      (candidate.sourceId === systemId || candidate.targetId === systemId) &&
      !solNeighbours.has(other)
    );
  });
  if (edge === undefined) throw new Error(`no system beyond ${systemId} in the fixture universe`);
  return edge.sourceId === systemId ? edge.targetId : edge.sourceId;
}

describe('planNextAutoBotDecision: the d100 minigame rule', () => {
  const scanOf = (orders: Partial<AutoBotStandingOrders> = {}) =>
    autobotState(runningMinigame(SCAN_MINIGAME, ROOM_TRAITS), {}, orders);

  it('is off by default, so AutoBot waits for the player to play', () => {
    expect(DEFAULT_AUTOBOT_ORDERS.allowMinigameD100).toBe(false);
    expect(decide(scanOf())).toEqual({
      kind: 'HOLD',
      reason: 'Waiting for the minigame at the helm to finish',
    });
  });

  it('dispatches the d100 assist for a scan minigame once the rule is on', () => {
    expect(decide(scanOf({ allowMinigameD100: true }))).toEqual(
      dispatches({ type: 'MINIGAME_ASSIST' })
    );
  });

  it('never takes the assist for an ambush or a landing, even when the rule is on', () => {
    const ambush = runningMinigame(AMBUSH_MINIGAME, { ...ROOM_TRAITS, inTransitFamily: true });
    const landing = runningMinigame(LANDING_MINIGAME, { ...ROOM_TRAITS, onBody: true });
    for (const overrides of [ambush, landing]) {
      expect(decide(autobotState(overrides, {}, { allowMinigameD100: true })).kind).toBe('PAUSE');
    }
  });
});
