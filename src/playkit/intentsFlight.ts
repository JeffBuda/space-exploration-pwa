/** Intents for routes, warp, time, scans, and probes. */

import { DISCOVERY_CONSTANTS } from '@/engine/starMapDiscovery';
import { isProbeDirection, isProbeTierId, labelArg, numArg, strArg, type Args } from './intentArgs';
import { inPhase, isFreeFlight, isRevealed } from './legalRules';
import { speak } from './sanitizer';
import type { GameAction } from '@/engine/gameStateMachine.types';
import type { LedgerEntry, Observation } from './types';

type FlightKey =
  | 'ENTER_SPACEPORT'
  | 'ENGAGE_WARP'
  | 'CANCEL_HOP'
  | 'TIME_SKIP_CLICK'
  | 'PLOT_ROUTE_NODE'
  | 'TAP_ROUTE_NODE'
  | 'CLEAR_ROUTE'
  | 'SAVE_ROUTE_SLOT'
  | 'LOAD_ROUTE_SLOT'
  | 'SCAN_CURRENT_SYSTEM'
  | 'CHART_FRONTIER_EDGE'
  | 'LAUNCH_PROBE'
  | 'DISMISS_PROBE_NOTICE';

const canSkipTime = (obs: Observation): boolean =>
  (inPhase(obs, 'IN_TRANSIT') && obs.activeHop !== null) ||
  inPhase(obs, 'LANDING_APPROACH', 'LANDED_MINING') ||
  (inPhase(obs, 'ORBITING_BODY') && obs.scanRemainingSeconds > 0);

const ownedProbes = (obs: Observation): number => obs.probes.recon + obs.probes.survey;

function routeNodePlan(
  type: 'PLOT_ROUTE_NODE' | 'TAP_ROUTE_NODE',
  obs: Observation,
  args: Args
): readonly GameAction[] {
  const nodeId = strArg(args, 'nodeId');
  return isRevealed(obs, nodeId) ? [{ type, payload: { nodeId } }] : [];
}

function slotPlan(type: 'SAVE_ROUTE_SLOT' | 'LOAD_ROUTE_SLOT', args: Args): readonly GameAction[] {
  const slotId = strArg(args, 'slotId');
  return slotId ? [{ type, payload: { slotId } }] : [];
}

export const FLIGHT_INTENTS: Readonly<Record<FlightKey, LedgerEntry>> = {
  ENTER_SPACEPORT: {
    name: 'Dock',
    risk: 'navigate',
    examples: ['dock', 'port'],
    speechTemplate: () => speak('Dock at the spaceport.'),
    legal: (obs) => inPhase(obs, 'STAR_SYSTEM_HUB') && obs.systemHasSpaceport,
    plan: (obs) =>
      obs.systemHasSpaceport ? [{ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }] : [],
  },
  ENGAGE_WARP: {
    name: 'Warp',
    risk: 'spend',
    examples: ['warp', 'engage warp', 'jump'],
    speechTemplate: () => speak('Engage warp on the plotted route.'),
    legal: (obs) =>
      isFreeFlight(obs) && obs.firstLeg !== null && obs.currentEnergy >= obs.firstLeg.energyCost,
    plan: (obs) => {
      const leg = obs.firstLeg;
      if (!isFreeFlight(obs) || leg === null || !(leg.energyCost > 0)) return [];
      if (obs.currentEnergy < leg.energyCost) return [];
      const payload = {
        firstLegEnergyCost: leg.energyCost,
        firstLegSeconds: leg.durationSeconds,
      };
      return [{ type: 'ENGAGE_WARP', payload }];
    },
  },
  CANCEL_HOP: {
    name: 'Abort hop',
    risk: 'risky',
    examples: ['abort hop', 'drop out of warp'],
    speechTemplate: () => speak('Abort the current hop.'),
    legal: (obs) => inPhase(obs, 'IN_TRANSIT') && obs.activeHop !== null,
    plan: () => [{ type: 'CANCEL_HOP' }],
  },
  TIME_SKIP_CLICK: {
    name: 'Skip time',
    risk: 'navigate',
    examples: ['skip time', 'speed up'],
    speechTemplate: () => speak('Skip ahead on the running timer.'),
    legal: canSkipTime,
    plan: (obs, args) => {
      if (!canSkipTime(obs)) return [];
      const comboTier = numArg(args, 'comboTier') ?? 0;
      const destinationHasSpaceport = obs.destinationHasSpaceport;
      return [{ type: 'TIME_SKIP_CLICK', payload: { comboTier, destinationHasSpaceport } }];
    },
  },
  PLOT_ROUTE_NODE: {
    name: 'Plot route node',
    risk: 'navigate',
    examples: ['select <system>', 'plot route to <system>'],
    speechTemplate: (args) => speak(`Plot a route to ${labelArg(args, 'that system')}.`),
    legal: isFreeFlight,
    plan: (obs, args) => routeNodePlan('PLOT_ROUTE_NODE', obs, args),
  },
  TAP_ROUTE_NODE: {
    name: 'Tap route node',
    risk: 'navigate',
    examples: ['tap <system>'],
    speechTemplate: (args) => speak(`Tap ${labelArg(args, 'that system')} on the route.`),
    legal: isFreeFlight,
    plan: (obs, args) => routeNodePlan('TAP_ROUTE_NODE', obs, args),
  },
  CLEAR_ROUTE: {
    name: 'Clear route',
    risk: 'navigate',
    examples: ['clear route'],
    speechTemplate: () => speak('Clear the plotted route.'),
    legal: (obs) => isFreeFlight(obs) && obs.activeRoute.length > 0,
    plan: () => [{ type: 'CLEAR_ROUTE' }],
  },
  SAVE_ROUTE_SLOT: {
    name: 'Save route slot',
    risk: 'navigate',
    examples: ['save route'],
    speechTemplate: (args) => speak(`Save the route to ${labelArg(args, 'a slot')}.`),
    legal: (obs) => isFreeFlight(obs) && obs.activeRoute.length > 0,
    plan: (_obs, args) => slotPlan('SAVE_ROUTE_SLOT', args),
  },
  LOAD_ROUTE_SLOT: {
    name: 'Load route slot',
    risk: 'navigate',
    examples: ['load route'],
    speechTemplate: (args) => speak(`Load the route from ${labelArg(args, 'a slot')}.`),
    legal: isFreeFlight,
    plan: (_obs, args) => slotPlan('LOAD_ROUTE_SLOT', args),
  },
  SCAN_CURRENT_SYSTEM: {
    name: 'Scan system',
    risk: 'navigate',
    examples: ['scan system', 'scan'],
    speechTemplate: () => speak('Scan the current system for hyperlanes.'),
    legal: (obs) =>
      isFreeFlight(obs) &&
      !obs.scannedSystemIds.includes(obs.currentLocationId) &&
      obs.currentEnergy >= DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST,
    plan: () => [{ type: 'SCAN_CURRENT_SYSTEM' }],
  },
  CHART_FRONTIER_EDGE: {
    name: 'Chart frontier edge',
    risk: 'navigate',
    examples: ['chart <system>'],
    speechTemplate: (args) => speak(`Chart the route to ${labelArg(args, 'that frontier')}.`),
    legal: isFreeFlight,
    plan: (obs, args) => {
      const frontierNodeId = strArg(args, 'frontierNodeId');
      return isRevealed(obs, frontierNodeId)
        ? [{ type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId } }]
        : [];
    },
  },
  LAUNCH_PROBE: {
    name: 'Launch probe',
    risk: 'spend',
    examples: ['launch probe'],
    speechTemplate: () => speak('Launch a probe.'),
    legal: (obs) => isFreeFlight(obs) && ownedProbes(obs) > 0,
    plan: (obs, args) => {
      const tierId = strArg(args, 'tierId');
      const direction = strArg(args, 'direction');
      if (!isProbeTierId(tierId) || !isProbeDirection(direction)) return [];
      return obs.probes[tierId] > 0
        ? [{ type: 'LAUNCH_PROBE', payload: { tierId, direction } }]
        : [];
    },
  },
  DISMISS_PROBE_NOTICE: {
    name: 'Dismiss probe notice',
    risk: 'navigate',
    examples: ['dismiss probe notice'],
    speechTemplate: () => speak('Dismiss the retired probe notice.'),
    legal: (obs) => obs.latestRetiredProbeNotice !== null,
    plan: () => [{ type: 'DISMISS_PROBE_NOTICE' }],
  },
};
