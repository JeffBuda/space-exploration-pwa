/**
 * UI-payload equivalence table (PyBot S0a-4, the second table of the hostile-payload suite).
 *
 * Each step is an action built exactly as a UI call site builds it; `site` names that call
 * site. A step must take effect: the reducer returns a new state, the phase is the one the
 * player sees, and the step's own check holds. A hardening fix that refuses one of these
 * steps has changed legitimate play.
 */
import { describe, expect, it } from 'vitest';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { getPortLoanOffers } from '@/engine/loans';
import { marketAt } from '@/engine/portMarkets';
import { getProbeLaunchBlocker, PROBE_DIRECTIONS, PROBE_TIER_IDS } from '@/engine/probeEngine';
import { getDirectNeighborIds, getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { gameReducer } from '@/game/gameReducer';
import { lookup } from '@/lib/records';
import { PHASE_STATES, must } from '@/test/phaseStates';

// Undocking this seed opens no SPACEPORT_UNDOCK minigame, so the flows below reach orbit.
const UI_SEED = 'state-log-replay-seed-3';

interface UiStep {
  readonly site: string;
  readonly action: (state: GameState) => GameAction;
  readonly then: GamePhase | ((before: GameState) => GamePhase);
  readonly holds?: (before: GameState, after: GameState) => boolean;
}

interface UiFlow {
  readonly name: string;
  readonly start: () => GameState;
  readonly steps: readonly UiStep[];
}

const fresh = (): GameState => createInitialGameState(UI_SEED);
const fixed = (action: GameAction) => (): GameAction => action;

const install: UiStep = {
  site: 'src/app/renderScreens.tsx:74',
  action: fixed({ type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } }),
  then: 'SPACEPORT_WELCOME',
};
const undock: UiStep = {
  site: 'src/app/renderPhases.tsx:148',
  action: fixed({ type: 'UNDOCK_TO_ORBIT' }),
  then: 'STAR_SYSTEM_HUB',
};
const enterMarket: UiStep = {
  site: 'src/app/renderPhases.tsx:135',
  action: fixed({ type: 'ENTER_MARKET' }),
  then: 'SPACEPORT_MARKET',
};
const leaveMarket: UiStep = {
  site: 'src/app/renderScreens.tsx:248',
  action: fixed({ type: 'LEAVE_MARKET' }),
  then: 'SPACEPORT_WELCOME',
};

function listedQuote(state: GameState) {
  const [symbol, quote] = must(
    Object.entries(marketAt(state.portMarkets, state.currentLocationId).prices)[0],
    'a commodity listed at this port'
  );
  return { ...quote, symbol };
}

function cargoOf(state: GameState, symbol: string): number {
  return lookup(state.cargo, symbol) ?? 0;
}

function safeBodyId(state: GameState): string {
  const bodies = lookup(state.universeBodies, state.currentLocationId) ?? [];
  return must(
    bodies.find((body) => body.safety === 'Safe'),
    'a safe body in this system'
  ).id;
}

function firstPirateFreeNeighbour(state: GameState): string {
  const here = state.currentLocationId;
  return must(
    getDirectNeighborIds(here, state.universeEdges).find(
      (id) =>
        !state.universeEdges.some(
          (edge) =>
            edge.hasPirates &&
            [edge.sourceId, edge.targetId].includes(id) &&
            [edge.sourceId, edge.targetId].includes(here)
        )
    ),
    'a pirate-free neighbour'
  );
}

const plannedFirstLeg = (state: GameState) => {
  const destination = must(state.activeRoute[0], 'a planned first leg');
  const lane = must(
    state.universeEdges.find(
      (edge) =>
        [edge.sourceId, edge.targetId].includes(destination) &&
        [edge.sourceId, edge.targetId].includes(state.currentLocationId)
    ),
    'a lane for the planned leg'
  );
  return { destination, ...getEdgeTravelMetrics(lane.distanceLY) };
};

const marketFlow: UiFlow = {
  name: 'market: trade both ways at the spaceport, leave, undock',
  start: fresh,
  steps: [
    install,
    enterMarket,
    {
      site: 'src/app/renderPhases.tsx:198',
      action: (state) => {
        const quote = listedQuote(state);
        return {
          type: 'EXECUTE_TRADE',
          payload: {
            direction: 'BUY',
            symbol: quote.symbol,
            quantity: 1,
            price: quote.ask,
            atomicNumber: quote.atomicNumber,
          },
        };
      },
      then: 'SPACEPORT_MARKET',
      holds: (before, after) =>
        after.credits < before.credits &&
        cargoOf(after, listedQuote(before).symbol) > cargoOf(before, listedQuote(before).symbol),
    },
    {
      site: 'src/app/renderPhases.tsx:204',
      action: (state) => {
        const quote = listedQuote(state);
        return {
          type: 'EXECUTE_TRADE',
          payload: {
            direction: 'SELL',
            symbol: quote.symbol,
            quantity: 1,
            price: quote.bid,
            atomicNumber: quote.atomicNumber,
          },
        };
      },
      then: 'SPACEPORT_MARKET',
      holds: (before, after) => after.credits > before.credits,
    },
    leaveMarket,
    undock,
  ],
};

const travelFlow: UiFlow = {
  name: 'travel: plot, save and warp to a neighbour, skip time, tick, arrive, scan',
  start: fresh,
  steps: [
    install,
    undock,
    {
      site: 'src/hooks/useRouteHandlers.ts:67',
      action: (state) => ({
        type: 'PLOT_ROUTE_NODE',
        payload: { nodeId: firstPirateFreeNeighbour(state) },
      }),
      then: 'STAR_SYSTEM_HUB',
      holds: (before, after) => after.activeRoute.includes(firstPirateFreeNeighbour(before)),
    },
    {
      site: 'src/hooks/useRouteHandlers.ts:92',
      action: fixed({ type: 'SAVE_ROUTE_SLOT' }),
      then: 'STAR_SYSTEM_HUB',
    },
    {
      site: 'src/hooks/useRouteHandlers.ts:76',
      action: (state) => {
        const leg = plannedFirstLeg(state);
        return {
          type: 'ENGAGE_WARP',
          payload: { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds },
        };
      },
      then: 'IN_TRANSIT',
    },
    {
      site: 'src/app/renderScreens.tsx:171',
      action: fixed({
        type: 'TIME_SKIP_CLICK',
        payload: { comboTier: 1, destinationHasSpaceport: false },
      }),
      then: 'IN_TRANSIT',
      holds: (before, after) => after.elapsedSeconds > before.elapsedSeconds,
    },
    {
      site: 'src/hooks/useCentralizedTick.ts:60',
      action: fixed({ type: 'TICK', payload: { deltaMs: 16.7, deltaSeconds: 0.0167 } }),
      then: 'IN_TRANSIT',
      holds: (before, after) => after.elapsedSeconds > before.elapsedSeconds,
    },
    {
      site: 'src/hooks/useCentralizedTick.ts:60',
      action: (state) => {
        const remaining = must(state.activeHop, 'an active hop').remainingSeconds;
        return { type: 'TICK', payload: { deltaMs: remaining * 1000, deltaSeconds: remaining } };
      },
      then: (before) =>
        lookup(before.universeNodes, must(before.activeHop, 'an active hop').toNodeId)
          ?.hasSpaceport === true
          ? 'SPACEPORT_WELCOME'
          : 'STAR_SYSTEM_HUB',
      holds: (before, after) =>
        after.currentLocationId === must(before.activeHop, 'an active hop').toNodeId,
    },
    {
      site: 'src/hooks/useRouteHandlers.ts:84',
      action: fixed({ type: 'SCAN_CURRENT_SYSTEM' }),
      then: (before) => before.gamePhase,
    },
  ],
};

const orbitFlow: UiFlow = {
  name: 'orbit: select a body, return, select it again and start its scan',
  start: fresh,
  steps: [
    install,
    undock,
    {
      site: 'src/app/renderScreens.tsx:225',
      action: (state) => ({ type: 'SELECT_BODY', payload: { bodyId: safeBodyId(state) } }),
      then: 'ORBITING_BODY',
    },
    {
      site: 'src/app/renderScreens.tsx:270',
      action: fixed({ type: 'BACK_TO_SYSTEM' }),
      then: 'STAR_SYSTEM_HUB',
    },
    {
      site: 'src/app/renderScreens.tsx:225',
      action: (state) => ({ type: 'SELECT_BODY', payload: { bodyId: safeBodyId(state) } }),
      then: 'ORBITING_BODY',
    },
    {
      site: 'src/app/renderScreens.tsx:268',
      action: (state) => ({
        type: 'START_OR_ADVANCE_SCAN',
        payload: { bodyId: safeBodyId(state) },
      }),
      then: 'MINIGAME',
    },
  ],
};

const miningFlow: UiFlow = {
  name: 'mining: choose an element on the surface, then take off',
  start: () => PHASE_STATES.LANDED_MINING,
  steps: [
    {
      site: 'src/app/renderPhases.tsx:304',
      action: fixed({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } }),
      then: 'LANDED_MINING',
      holds: (_before, after) => after.miningElement === 'Fe',
    },
    {
      site: 'src/app/renderScreens.tsx:314',
      action: fixed({ type: 'TAKE_OFF' }),
      then: 'ORBITING_BODY',
    },
  ],
};

const bankFlow: UiFlow = {
  name: 'bank: take a listed loan, then leave',
  start: fresh,
  steps: [
    install,
    {
      site: 'src/app/renderPhases.tsx:137',
      action: fixed({ type: 'ENTER_BANK' }),
      then: 'SPACEPORT_BANK',
    },
    {
      site: 'src/app/renderPhases.tsx:178',
      action: (state) => ({
        type: 'TAKE_LOAN',
        payload: {
          offerId: must(getPortLoanOffers(state, state.currentLocationId)[0], 'a loan offer').id,
        },
      }),
      then: 'SPACEPORT_BANK',
      holds: (before, after) => after.credits > before.credits,
    },
    {
      site: 'src/app/renderScreens.tsx:258',
      action: fixed({ type: 'LEAVE_BANK' }),
      then: 'SPACEPORT_WELCOME',
    },
  ],
};

const jobBoardFlow: UiFlow = {
  name: 'job board: accept a listed contract, then leave',
  start: fresh,
  steps: [
    install,
    {
      site: 'src/app/renderPhases.tsx:136',
      action: fixed({ type: 'ENTER_JOB_BOARD' }),
      then: 'SPACEPORT_JOB_BOARD',
    },
    {
      site: 'src/app/useContractsShell.ts:142',
      action: (state) => ({
        type: 'ACCEPT_CONTRACT',
        payload: {
          contract: must(
            getAvailableContractsForPort(state, state.currentLocationId)[0],
            'a listed contract'
          ),
        },
      }),
      then: 'SPACEPORT_JOB_BOARD',
      holds: (before, after) => after.activeContracts.length > before.activeContracts.length,
    },
    {
      site: 'src/app/renderScreens.tsx:253',
      action: fixed({ type: 'LEAVE_JOB_BOARD' }),
      then: 'SPACEPORT_WELCOME',
    },
  ],
};

const probeTier = must(PROBE_TIER_IDS[0], 'a probe tier');
const launchableDirection = (state: GameState) =>
  must(
    PROBE_DIRECTIONS.find(
      (direction) => getProbeLaunchBlocker(state, probeTier, direction) === null
    ),
    'a direction the probe can launch in'
  );

const probeFlow: UiFlow = {
  name: 'probes: buy one at the market, leave, launch it',
  start: fresh,
  steps: [
    install,
    enterMarket,
    {
      site: 'src/lib/probeView.ts:161',
      action: fixed({ type: 'BUY_PROBE', payload: { tierId: probeTier } }),
      then: 'SPACEPORT_MARKET',
      holds: (before, after) =>
        (lookup(after.probes, probeTier) ?? 0) > (lookup(before.probes, probeTier) ?? 0),
    },
    leaveMarket,
    {
      site: 'src/lib/probeView.ts:168',
      action: (state) => ({
        type: 'LAUNCH_PROBE',
        payload: { tierId: probeTier, direction: launchableDirection(state) },
      }),
      then: 'SPACEPORT_WELCOME',
      holds: (before, after) => after.activeProbes.length > before.activeProbes.length,
    },
  ],
};

const endgameFlows: readonly UiFlow[] = [
  {
    name: 'end game: continue in endless mode',
    start: () => PHASE_STATES.END_GAME,
    steps: [
      {
        site: 'src/app/renderScreens.tsx:301',
        action: fixed({ type: 'CONTINUE_ENDLESS_MODE' }),
        then: 'STAR_SYSTEM_HUB',
      },
    ],
  },
  {
    name: 'end game: start a new run',
    start: () => PHASE_STATES.END_GAME,
    steps: [
      {
        site: 'src/app/renderScreens.tsx:303',
        action: fixed({ type: 'RESET_NEW_RUN' }),
        then: 'SPACEPORT_WELCOME',
      },
    ],
  },
];

const pirateFlow: UiFlow = {
  name: 'pirates: acknowledge the loss and continue transit',
  start: () => PHASE_STATES.PIRATE_LOSS,
  steps: [
    {
      site: 'src/app/renderScreens.tsx:288',
      action: fixed({ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} }),
      then: 'IN_TRANSIT',
    },
  ],
};

const debugFlow: UiFlow = {
  name: 'debug cheats are legal in the hub (PB-150)',
  start: () => PHASE_STATES.STAR_SYSTEM_HUB,
  steps: [
    {
      site: 'src/app/renderScreens.tsx:87',
      action: fixed({ type: 'DEBUG_SET_CREDITS', payload: { credits: 500 } }),
      then: 'STAR_SYSTEM_HUB',
      holds: (_before, after) => after.credits === 500,
    },
    {
      site: 'src/app/renderScreens.tsx:90',
      action: fixed({ type: 'DEBUG_SET_ENERGY', payload: { energy: 1 } }),
      then: 'STAR_SYSTEM_HUB',
      holds: (_before, after) => after.currentEnergy === 1,
    },
  ],
};

const FLOWS: readonly UiFlow[] = [
  marketFlow,
  travelFlow,
  orbitFlow,
  miningFlow,
  bankFlow,
  jobBoardFlow,
  probeFlow,
  ...endgameFlows,
  pirateFlow,
  debugFlow,
];

describe('UI-payload equivalence table', () => {
  it.each(FLOWS)('$name: every payload the UI sends takes effect', (flow) => {
    let state = flow.start();
    for (const step of flow.steps) {
      const before = state;
      state = gameReducer(before, step.action(before));
      expect(state, step.site).not.toBe(before);
      const phase = typeof step.then === 'function' ? step.then(before) : step.then;
      expect(state.gamePhase, step.site).toBe(phase);
      expect(step.holds?.(before, state) ?? true, step.site).toBe(true);
    }
  });
});
