/**
 * Exhaustive intent ledger (ARC-006, INT-001, INT-002).
 *
 * Every `GameAction['type']` maps to an `Intent`, to `'internal'` (never a player
 * command: timers, debug, minigame submit, ambush outcomes), or to `'missing'` (a
 * player action that still needs an intent; W6 fills each one). The record type makes
 * a new `GameAction` without an entry a compile error.
 */

import type { GameAction } from '@/engine/gameStateMachine.types';
import { isBuySell, isProbeDirection, isProbeTierId, labelArg, numArg, strArg } from './intentArgs';
import { speak } from './sanitizer';
import type { Intent } from './types';

export type LedgerEntry = Intent | 'internal' | 'missing';

export const INTENT_LEDGER: Record<GameAction['type'], LedgerEntry> = {
  COMPLETE_INSTALL: 'missing',
  SELECT_BODY: {
    name: 'Orbit',
    risk: 'navigate',
    examples: ['orbit <body>', 'fly to <body>'],
    speechTemplate: (args) => speak(`Orbit ${labelArg(args, 'that body')}.`),
    legal: (state) => state.gamePhase === 'STAR_SYSTEM_HUB',
    plan: (_state, args) => {
      const bodyId = strArg(args, 'bodyId');
      return bodyId ? [{ type: 'SELECT_BODY', payload: { bodyId } }] : [];
    },
  },
  ENTER_SPACEPORT: {
    name: 'Dock',
    risk: 'navigate',
    examples: ['dock', 'port'],
    speechTemplate: () => speak('Dock at the spaceport.'),
    legal: (state) => state.gamePhase === 'STAR_SYSTEM_HUB',
    plan: (_state, args) =>
      args.hasSpaceport === true
        ? [{ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }]
        : [],
  },
  ENGAGE_WARP: {
    name: 'Warp',
    risk: 'spend',
    examples: ['warp', 'engage warp', 'jump'],
    speechTemplate: () => speak('Engage warp on the plotted route.'),
    legal: (state) =>
      state.gamePhase === 'STAR_SYSTEM_HUB' || state.gamePhase === 'SPACEPORT_WELCOME',
    plan: (_state, args) => {
      const firstLegEnergyCost = numArg(args, 'firstLegEnergyCost');
      const firstLegSeconds = numArg(args, 'firstLegSeconds');
      if (firstLegEnergyCost === undefined || firstLegSeconds === undefined) return [];
      if (!(firstLegEnergyCost > 0)) return [];
      return [{ type: 'ENGAGE_WARP', payload: { firstLegEnergyCost, firstLegSeconds } }];
    },
  },
  ENTER_MARKET: {
    name: 'Market',
    risk: 'navigate',
    examples: ['market', 'open the market'],
    speechTemplate: () => speak('Open the spaceport market.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_WELCOME',
    plan: () => [{ type: 'ENTER_MARKET' }],
  },
  UNDOCK_TO_ORBIT: {
    name: 'Undock',
    risk: 'navigate',
    examples: ['undock', 'leave spaceport'],
    speechTemplate: () => speak('Return to orbit from the spaceport.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_WELCOME',
    plan: () => [{ type: 'UNDOCK_TO_ORBIT' }],
  },
  LEAVE_MARKET: {
    name: 'Leave market',
    risk: 'navigate',
    examples: ['leave market'],
    speechTemplate: () => speak('Leave the market.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_MARKET',
    plan: () => [{ type: 'LEAVE_MARKET' }],
  },
  LEAVE_JOB_BOARD: {
    name: 'Leave job board',
    risk: 'navigate',
    examples: ['leave job board'],
    speechTemplate: () => speak('Leave the job board.'),
    legal: (state) => state.gamePhase === 'SPACEPORT_JOB_BOARD',
    plan: () => [{ type: 'LEAVE_JOB_BOARD' }],
  },
  ACCEPT_CONTRACT: 'missing',
  COMPLETE_CONTRACT: {
    name: 'Complete contract',
    risk: 'navigate',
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
    risk: 'navigate',
    examples: ['dismiss notice'],
    speechTemplate: () => speak('Dismiss the expired contract notice.'),
    legal: (state) => state.recentExpiredContracts.length > 0,
    plan: () => [{ type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' }],
  },
  EXECUTE_TRADE: {
    name: 'Trade',
    risk: 'spend',
    examples: ['buy 3 <symbol>', 'sell 3 <symbol>'],
    speechTemplate: (args) => {
      const verb = strArg(args, 'direction') === 'SELL' ? 'Sell' : 'Buy';
      return speak(
        `${verb} ${numArg(args, 'quantity') ?? 1} ${strArg(args, 'symbol') ?? 'units'}.`
      );
    },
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
  TIME_SKIP_CLICK: 'missing',
  CANCEL_HOP: {
    name: 'Abort',
    risk: 'risky',
    examples: ['abort', 'drop out of warp'],
    speechTemplate: () => speak('Abort the current hop.'),
    legal: (state) => state.gamePhase === 'IN_TRANSIT' && state.activeHop !== null,
    plan: () => [{ type: 'CANCEL_HOP' }],
  },
  TRIGGER_PIRATE_AMBUSH: 'internal',
  MINIGAME_SUBMIT: 'internal',
  MINIGAME_ASSIST: 'missing',
  PIRATE_BREACH: 'internal',
  ACKNOWLEDGE_PIRATE_LOSS: 'missing',
  START_OR_ADVANCE_SCAN: {
    name: 'Accelerate scan',
    risk: 'navigate',
    examples: ['accelerate scan', 'speed up the scan'],
    speechTemplate: () => speak('Accelerate the orbital scan.'),
    legal: (state) => state.gamePhase === 'ORBITING_BODY',
    plan: (_state, args) => {
      const bodyId = strArg(args, 'bodyId');
      return bodyId ? [{ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId } }] : [];
    },
  },
  APPROACH_LANDING: {
    name: 'Land',
    risk: 'navigate',
    examples: ['land on <body>'],
    speechTemplate: () => speak('Begin landing on the selected body.'),
    legal: (state) => state.gamePhase === 'ORBITING_BODY' && state.selectedBodyId !== null,
    plan: () => [{ type: 'APPROACH_LANDING' }],
  },
  BACK_TO_SYSTEM: {
    name: 'Back to system',
    risk: 'navigate',
    examples: ['back to system'],
    speechTemplate: () => speak('Return to the star system screen.'),
    legal: (state) => state.gamePhase === 'ORBITING_BODY',
    plan: () => [{ type: 'BACK_TO_SYSTEM' }],
  },
  ADVANCE_LANDING: {
    name: 'Accelerate descent',
    risk: 'navigate',
    examples: ['accelerate descent'],
    speechTemplate: () => speak('Accelerate the descent.'),
    legal: (state) => state.gamePhase === 'LANDING_APPROACH',
    plan: () => [{ type: 'ADVANCE_LANDING' }],
  },
  ABORT_LANDING: {
    name: 'Abort landing',
    risk: 'risky',
    examples: ['abort landing'],
    speechTemplate: () => speak('Abort the descent and return to orbit.'),
    legal: (state) => state.gamePhase === 'LANDING_APPROACH',
    plan: () => [{ type: 'ABORT_LANDING' }],
  },
  SELECT_MINING_ELEMENT: {
    name: 'Mine',
    risk: 'spend',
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
    risk: 'spend',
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
    risk: 'navigate',
    examples: ['take off'],
    speechTemplate: () => speak('Lift off and return to orbit.'),
    legal: (state) => state.gamePhase === 'LANDED_MINING',
    plan: () => [{ type: 'TAKE_OFF' }],
  },
  CONTINUE_ENDLESS_MODE: 'missing',
  RESET_NEW_RUN: 'missing',
  TOGGLE_SYSTEM_MENU: 'internal',
  TOGGLE_DEBUG_CONSOLE: 'internal',
  PLOT_ROUTE_NODE: {
    name: 'Plot route node',
    risk: 'navigate',
    examples: ['select <system>', 'plot route to <system>'],
    speechTemplate: (args) => speak(`Plot a route to ${labelArg(args, 'that system')}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const nodeId = strArg(args, 'nodeId');
      return nodeId ? [{ type: 'PLOT_ROUTE_NODE', payload: { nodeId } }] : [];
    },
  },
  TAP_ROUTE_NODE: {
    name: 'Tap route node',
    risk: 'navigate',
    examples: ['tap <system>'],
    speechTemplate: (args) => speak(`Tap ${labelArg(args, 'that system')} on the route.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const nodeId = strArg(args, 'nodeId');
      return nodeId ? [{ type: 'TAP_ROUTE_NODE', payload: { nodeId } }] : [];
    },
  },
  CLEAR_ROUTE: {
    name: 'Clear route',
    risk: 'navigate',
    examples: ['clear route'],
    speechTemplate: () => speak('Clear the plotted route.'),
    legal: (_state) => true,
    plan: () => [{ type: 'CLEAR_ROUTE' }],
  },
  SAVE_ROUTE_SLOT: {
    name: 'Save route slot',
    risk: 'navigate',
    examples: ['save route'],
    speechTemplate: (args) => speak(`Save the route to ${labelArg(args, 'a slot')}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const slotId = strArg(args, 'slotId');
      return slotId ? [{ type: 'SAVE_ROUTE_SLOT', payload: { slotId } }] : [];
    },
  },
  LOAD_ROUTE_SLOT: {
    name: 'Load route slot',
    risk: 'navigate',
    examples: ['load route'],
    speechTemplate: (args) => speak(`Load the route from ${labelArg(args, 'a slot')}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const slotId = strArg(args, 'slotId');
      return slotId ? [{ type: 'LOAD_ROUTE_SLOT', payload: { slotId } }] : [];
    },
  },
  SCAN_CURRENT_SYSTEM: {
    name: 'Scan system',
    risk: 'navigate',
    examples: ['scan system', 'scan'],
    speechTemplate: () => speak('Scan the current system for hyperlanes.'),
    legal: (state) =>
      state.gamePhase === 'STAR_SYSTEM_HUB' || state.gamePhase === 'SPACEPORT_WELCOME',
    plan: () => [{ type: 'SCAN_CURRENT_SYSTEM' }],
  },
  CHART_FRONTIER_EDGE: {
    name: 'Chart frontier edge',
    risk: 'navigate',
    examples: ['chart <system>'],
    speechTemplate: (args) => speak(`Chart the route to ${labelArg(args, 'that frontier')}.`),
    legal: (_state) => true,
    plan: (_state, args) => {
      const nodeId = strArg(args, 'frontierNodeId');
      return nodeId ? [{ type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: nodeId } }] : [];
    },
  },
  BUY_PROBE: {
    name: 'Buy probe',
    risk: 'spend',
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
    risk: 'spend',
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
    risk: 'navigate',
    examples: ['dismiss probe notice'],
    speechTemplate: () => speak('Dismiss the retired probe notice.'),
    legal: (state) => state.latestRetiredProbeNotice !== null,
    plan: () => [{ type: 'DISMISS_PROBE_NOTICE' }],
  },
  DEBUG_SET_CREDITS: 'internal',
  DEBUG_SET_ENERGY: 'internal',
  ENTER_JOB_BOARD: 'missing',
};
