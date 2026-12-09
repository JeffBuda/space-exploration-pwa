/**
 * Exhaustive intent ledger (ARC-006, INT-001, INT-002).
 *
 * Every `GameAction['type']` maps to an `Intent` or to `'internal'` (actions
 * sb never exposes to the player: timers, debug, arcade, ambush outcomes).
 * The type system forces this record to stay exhaustive: adding a `GameAction`
 * type without an entry here is a compile error.
 */

import type { GameAction } from '@/engine/gameStateMachine.types';
import type { ProbeDirection } from '@/engine/probe.types';
import { speak } from './sanitizer';
import type { Intent, RiskClass } from './types';

function strArg(args: Readonly<Record<string, unknown>>, key: string): string | undefined {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
}

function numArg(args: Readonly<Record<string, unknown>>, key: string): number | undefined {
  const value = args[key];
  return typeof value === 'number' ? value : undefined;
}

const isBuySell = (value: unknown): value is 'BUY' | 'SELL' => value === 'BUY' || value === 'SELL';

const isProbeTierId = (value: unknown): value is 'recon' | 'survey' =>
  value === 'recon' || value === 'survey';

function isProbeDirection(value: unknown): value is ProbeDirection {
  return (
    value === 'N' ||
    value === 'NE' ||
    value === 'E' ||
    value === 'SE' ||
    value === 'S' ||
    value === 'SW' ||
    value === 'W' ||
    value === 'NW'
  );
}

/** Reads never change state (D-003): they run at once, never confirm. */
const NAVIGATE: RiskClass = 'navigate';
const SPEND: RiskClass = 'spend';
const RISKY: RiskClass = 'risky';

export const INTENT_LEDGER: Record<GameAction['type'], Intent | 'internal'> = {
  COMPLETE_INSTALL: 'internal',
  SELECT_BODY: {
    name: 'Orbit',
    risk: NAVIGATE,
    examples: ['orbit <body>', 'fly to <body>'],
    speechTemplate: (args) => speak(`Orbit ${strArg(args, 'bodyId') ?? 'that body'}.`),
    legal: (state) => state.gamePhase === 'STAR_SYSTEM_HUB',
    plan: (_state, args) => {
      const bodyId = strArg(args, 'bodyId');
      return bodyId ? [{ type: 'SELECT_BODY', payload: { bodyId } }] : [];
    },
  },
  ENTER_SPACEPORT: {
    name: 'Dock',
    risk: NAVIGATE,
    examples: ['dock', 'port'],
    speechTemplate: () => speak('Dock at the spaceport.'),
    legal: (state) => state.gamePhase === 'STAR_SYSTEM_HUB',
    plan: () => [{ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }],
  },
  ENGAGE_WARP: {
    name: 'Warp',
    risk: NAVIGATE,
    examples: ['warp', 'engage warp', 'jump'],
    speechTemplate: () => speak('Engage warp on the plotted route.'),
    legal: (state) =>
      state.gamePhase === 'STAR_SYSTEM_HUB' || state.gamePhase === 'SPACEPORT_WELCOME',
    plan: () => [{ type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 0, firstLegSeconds: 0 } }],
  },
  ENTER_MARKET: {
    name: 'Market',
    risk: NAVIGATE,
    examples: ['market', 'open the market'],
    speechTemplate: () => speak('Open the spaceport market.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_WELCOME',
    plan: () => [{ type: 'ENTER_MARKET' }],
  },
  UNDOCK_TO_ORBIT: {
    name: 'Undock',
    risk: NAVIGATE,
    examples: ['undock', 'leave spaceport'],
    speechTemplate: () => speak('Return to orbit from the spaceport.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_WELCOME',
    plan: () => [{ type: 'UNDOCK_TO_ORBIT' }],
  },
  LEAVE_MARKET: {
    name: 'Leave market',
    risk: NAVIGATE,
    examples: ['leave market'],
    speechTemplate: () => speak('Leave the market.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_MARKET',
    plan: () => [{ type: 'LEAVE_MARKET' }],
  },
  LEAVE_JOB_BOARD: {
    name: 'Leave job board',
    risk: NAVIGATE,
    examples: ['leave job board'],
    speechTemplate: () => speak('Leave the job board.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_JOB_BOARD',
    plan: () => [{ type: 'LEAVE_JOB_BOARD' }],
  },
  ACCEPT_CONTRACT: 'internal',
  COMPLETE_CONTRACT: {
    name: 'Complete contract',
    risk: NAVIGATE,
    examples: ['complete <contract>'],
    speechTemplate: () => speak('Complete the accepted contract.'),
    legal: (state) => state.activeContracts.length > 0,
    plan: (_state, args) => {
      const contractId = strArg(args, 'contractId');
      return contractId ? [{ type: 'COMPLETE_CONTRACT', payload: { contractId } }] : [];
    },
  },
  DISMISS_EXPIRED_CONTRACT_NOTICE: {
    name: 'Dismiss notice',
    risk: NAVIGATE,
    examples: ['dismiss notice'],
    speechTemplate: () => speak('Dismiss the expired contract notice.'),
    legal: (state) => state.recentExpiredContracts.length > 0,
    plan: () => [{ type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' }],
  },
  EXECUTE_TRADE: {
    name: 'Trade',
    risk: SPEND,
    examples: ['buy 3 <symbol>', 'sell 3 <symbol>'],
    speechTemplate: (args) =>
      speak(`Trade ${numArg(args, 'quantity') ?? 0} ${strArg(args, 'symbol') ?? 'that element'}.`),
    legal: (state) => state.gamePhase === 'SPACEPORT_MARKET',
    plan: (_state, args) => {
      const symbol = strArg(args, 'symbol');
      const quantity = numArg(args, 'quantity');
      const direction = strArg(args, 'direction');
      const price = numArg(args, 'price');
      const atomicNumber = numArg(args, 'atomicNumber');
      if (
        !symbol ||
        quantity === undefined ||
        !direction ||
        price === undefined ||
        atomicNumber === undefined
      ) {
        return [];
      }
      if (!isBuySell(direction)) return [];
      return [
        {
          type: 'EXECUTE_TRADE',
          payload: { direction, symbol, quantity, price, atomicNumber },
        },
      ];
    },
  },
  TICK: 'internal',
  TIME_SKIP_CLICK: 'internal',
  CANCEL_HOP: {
    name: 'Abort',
    risk: RISKY,
    examples: ['abort', 'drop out of warp'],
    speechTemplate: () => speak('Abort the current hop.'),
    legal: (state) => state.gamePhase === 'IN_TRANSIT' && state.activeHop !== null,
    plan: () => [{ type: 'CANCEL_HOP' }],
  },
  TRIGGER_PIRATE_AMBUSH: 'internal',
  MINIGAME_SUBMIT: 'internal',
  MINIGAME_ASSIST: 'internal',
  PIRATE_BREACH: 'internal',
  ACKNOWLEDGE_PIRATE_LOSS: 'internal',
  START_OR_ADVANCE_SCAN: {
    name: 'Accelerate scan',
    risk: NAVIGATE,
    examples: ['scan', 'speed up the scan'],
    speechTemplate: () => speak('Accelerate the orbital scan.'),
    legal: (state) => state.gamePhase === 'ORBITING_BODY',
    plan: (_state, args) => {
      const bodyId = strArg(args, 'bodyId');
      return bodyId ? [{ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId } }] : [];
    },
  },
  APPROACH_LANDING: {
    name: 'Land',
    risk: NAVIGATE,
    examples: ['land on <body>'],
    speechTemplate: () => speak('Begin landing on the selected body.'),
    legal: (state) => state.gamePhase === 'ORBITING_BODY' && state.selectedBodyId !== null,
    plan: () => [{ type: 'APPROACH_LANDING' }],
  },
  BACK_TO_SYSTEM: {
    name: 'Back to system',
    risk: NAVIGATE,
    examples: ['back to system'],
    speechTemplate: () => speak('Return to the star system screen.'),
    legal: (state) => state.gamePhase === 'ORBITING_BODY',
    plan: () => [{ type: 'BACK_TO_SYSTEM' }],
  },
  ADVANCE_LANDING: {
    name: 'Accelerate descent',
    risk: NAVIGATE,
    examples: ['accelerate descent'],
    speechTemplate: () => speak('Accelerate the descent.'),
    legal: (state) => state.gamePhase === 'LANDING_APPROACH',
    plan: () => [{ type: 'ADVANCE_LANDING' }],
  },
  ABORT_LANDING: {
    name: 'Abort landing',
    risk: RISKY,
    examples: ['abort landing'],
    speechTemplate: () => speak('Abort the descent and return to orbit.'),
    legal: (state) => state.gamePhase === 'LANDING_APPROACH',
    plan: () => [{ type: 'ABORT_LANDING' }],
  },
  SELECT_MINING_ELEMENT: {
    name: 'Mine',
    risk: SPEND,
    examples: ['mine <symbol>'],
    speechTemplate: (args) => speak(`Mine ${strArg(args, 'elementSymbol') ?? 'that element'}.`),
    legal: (state) => state.gamePhase === 'LANDED_MINING' && state.miningElement === null,
    plan: (_state, args) => {
      const symbol = strArg(args, 'elementSymbol');
      return symbol ? [{ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } }] : [];
    },
  },
  ADVANCE_MINING: {
    name: 'Advance mining',
    risk: SPEND,
    examples: ['advance mining'],
    speechTemplate: () => speak('Advance the extraction cycle.'),
    legal: (state) => state.gamePhase === 'LANDED_MINING' && state.miningElement !== null,
    plan: (_state, args) => {
      const symbol = strArg(args, 'elementSymbol');
      const units = numArg(args, 'units');
      const atomicNumber = numArg(args, 'atomicNumber');
      if (!symbol || units === undefined || atomicNumber === undefined) return [];
      return [{ type: 'ADVANCE_MINING', payload: { elementSymbol: symbol, units, atomicNumber } }];
    },
  },
  TAKE_OFF: {
    name: 'Take off',
    risk: NAVIGATE,
    examples: ['take off'],
    speechTemplate: () => speak('Lift off and return to orbit.'),
    legal: (state) => state.gamePhase === 'LANDED_MINING',
    plan: () => [{ type: 'TAKE_OFF' }],
  },
  CONTINUE_ENDLESS_MODE: 'internal',
  RESET_NEW_RUN: 'internal',
  TOGGLE_SYSTEM_MENU: 'internal',
  TOGGLE_DEBUG_CONSOLE: 'internal',
  PLOT_ROUTE_NODE: {
    name: 'Plot route node',
    risk: NAVIGATE,
    examples: ['select <system>', 'plot route to <system>'],
    speechTemplate: (args) => speak(`Plot a route to ${strArg(args, 'nodeId') ?? 'that system'}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const nodeId = strArg(args, 'nodeId');
      return nodeId ? [{ type: 'PLOT_ROUTE_NODE', payload: { nodeId } }] : [];
    },
  },
  TAP_ROUTE_NODE: {
    name: 'Tap route node',
    risk: NAVIGATE,
    examples: ['tap <system>'],
    speechTemplate: (args) => speak(`Tap ${strArg(args, 'nodeId') ?? 'that system'} on the route.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const nodeId = strArg(args, 'nodeId');
      return nodeId ? [{ type: 'TAP_ROUTE_NODE', payload: { nodeId } }] : [];
    },
  },
  CLEAR_ROUTE: {
    name: 'Clear route',
    risk: NAVIGATE,
    examples: ['clear route'],
    speechTemplate: () => speak('Clear the plotted route.'),
    legal: (_state) => true,
    plan: () => [{ type: 'CLEAR_ROUTE' }],
  },
  SAVE_ROUTE_SLOT: {
    name: 'Save route slot',
    risk: NAVIGATE,
    examples: ['save route'],
    speechTemplate: (args) => speak(`Save the route to ${strArg(args, 'slotId') ?? 'a slot'}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const slotId = strArg(args, 'slotId');
      return slotId ? [{ type: 'SAVE_ROUTE_SLOT', payload: { slotId } }] : [];
    },
  },
  LOAD_ROUTE_SLOT: {
    name: 'Load route slot',
    risk: NAVIGATE,
    examples: ['load route'],
    speechTemplate: (args) => speak(`Load the route from ${strArg(args, 'slotId') ?? 'a slot'}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const slotId = strArg(args, 'slotId');
      return slotId ? [{ type: 'LOAD_ROUTE_SLOT', payload: { slotId } }] : [];
    },
  },
  SCAN_CURRENT_SYSTEM: {
    name: 'Scan system',
    risk: NAVIGATE,
    examples: ['scan system', 'scan'],
    speechTemplate: () => speak('Scan the current system for hyperlanes.'),
    legal: (state) =>
      state.gamePhase === 'STAR_SYSTEM_HUB' || state.gamePhase === 'SPACEPORT_WELCOME',
    plan: () => [{ type: 'SCAN_CURRENT_SYSTEM' }],
  },
  CHART_FRONTIER_EDGE: {
    name: 'Chart frontier edge',
    risk: NAVIGATE,
    examples: ['chart <system>'],
    speechTemplate: (args) =>
      speak(`Chart the route to ${strArg(args, 'frontierNodeId') ?? 'that frontier'}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const nodeId = strArg(args, 'frontierNodeId');
      return nodeId ? [{ type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: nodeId } }] : [];
    },
  },
  BUY_PROBE: {
    name: 'Buy probe',
    risk: SPEND,
    examples: ['buy probe'],
    speechTemplate: () => speak('Buy a probe.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_MARKET',
    plan: (_state, args) => {
      const tierId = strArg(args, 'tierId');
      return tierId && isProbeTierId(tierId) ? [{ type: 'BUY_PROBE', payload: { tierId } }] : [];
    },
  },
  LAUNCH_PROBE: {
    name: 'Launch probe',
    risk: NAVIGATE,
    examples: ['launch probe'],
    speechTemplate: () => speak('Launch a probe.'),
    legal: (_state) => true,
    plan: (_state, args) => {
      const tierId = strArg(args, 'tierId');
      const direction = strArg(args, 'direction');
      return tierId && isProbeTierId(tierId) && direction && isProbeDirection(direction)
        ? [{ type: 'LAUNCH_PROBE', payload: { tierId, direction } }]
        : [];
    },
  },
  DISMISS_PROBE_NOTICE: {
    name: 'Dismiss probe notice',
    risk: NAVIGATE,
    examples: ['dismiss probe notice'],
    speechTemplate: () => speak('Dismiss the retired probe notice.'),
    legal: (state) => state.latestRetiredProbeNotice !== null,
    plan: () => [{ type: 'DISMISS_PROBE_NOTICE' }],
  },
  DEBUG_SET_CREDITS: 'internal',
  DEBUG_SET_ENERGY: 'internal',
  ENTER_JOB_BOARD: 'internal',
};
