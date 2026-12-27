/** The checks on what the player owns: colonies, freighters and probes, and the numbers on the ship. */
import { COLONY_CONSTANTS } from '@/engine/constants';
import { findBodyById } from '@/engine/gameStateMachine.debugMove';
import { findLaneEdge } from '@/engine/pirates';
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '../records';
import { duplicates, type Check } from './checkTypes';

const isSystem = (state: GameState, id: string): boolean =>
  lookup(state.universeNodes, id) !== undefined;

function colonies(state: GameState): readonly string[] {
  const { MIN_PROFIT_SHARE_PCT: low, MAX_PROFIT_SHARE_PCT: high } = COLONY_CONSTANTS;
  const active = state.colonies.map((colony) => colony.bodyId);
  const building = state.colonyEstablishments.map((build) => build.bodyId);
  return [
    ...[...active, ...building]
      .filter((id) => findBodyById(state, id) === undefined)
      .map((id) => `A colony is on “${id}”, which is not a body.`),
    ...duplicates([...active, ...building]).map((id) => `${id} has more than one colony.`),
    ...state.colonies
      .filter((colony) => colony.profitSharePct < low || colony.profitSharePct > high)
      .map(
        (colony) =>
          `${colony.bodyId} has a ${String(colony.profitSharePct)}% share, outside ${String(low)}-${String(high)}.`
      ),
  ];
}

function freighterProblems(state: GameState, bot: NonNullable<GameState['hackBots']>[number]) {
  const ends = [bot.homePortId, bot.awayPortId];
  const portless = ends.filter((id) => lookup(state.universeNodes, id)?.hasSpaceport !== true);
  const loop = bot.route.flatMap((id, at) => {
    const next = bot.route[(at + 1) % bot.route.length];
    return findLaneEdge(state.universeEdges, id, next) === undefined
      ? [`${bot.id}: no lane joins ${id} and ${next} on its route.`]
      : [];
  });
  return [
    ...portless.map((id) => `${bot.id}: “${id}” is not a port.`),
    ...(bot.route.length < 2 ? [`${bot.id} has no route.`] : loop),
  ];
}

function freighters(state: GameState): readonly string[] {
  const bots = state.hackBots ?? [];
  return [
    ...duplicates(bots.map((bot) => bot.id)).map((id) => `The freighter id ${id} is used twice.`),
    ...bots.flatMap((bot) => freighterProblems(state, bot)),
  ];
}

function probes(state: GameState): readonly string[] {
  const flying = state.activeProbes;
  const held = Object.entries(state.probes).filter(
    ([, count]) => !Number.isInteger(count) || count < 0
  );
  return [
    ...duplicates(flying.map((probe) => probe.id)).map((id) => `The probe id ${id} is used twice.`),
    ...flying.flatMap((probe) =>
      [probe.originNodeId, probe.currentNodeId, probe.legToNodeId]
        .filter((id) => !isSystem(state, id))
        .map((id) => `${probe.id} is at “${id}”, which is not a system.`)
    ),
    ...held.map(([tier, count]) => `The hold has ${String(count)} ${tier} probes.`),
  ];
}

function numbers(state: GameState): readonly string[] {
  const outside = state.currentEnergy < 0 || state.currentEnergy > state.maxEnergy;
  return [
    ...(Number.isFinite(state.credits) ? [] : [`Credits read ${String(state.credits)}.`]),
    ...(outside
      ? [`Energy ${String(state.currentEnergy)} is outside 0 to ${String(state.maxEnergy)}.`]
      : []),
  ];
}

export const HOLDINGS_CHECKS: readonly Check[] = [
  { id: 'colonies', title: 'Colonies sit on real bodies, one each', problems: colonies },
  { id: 'freighters', title: 'Freighters trade between real ports', problems: freighters },
  { id: 'probes', title: 'Probes are at real systems', problems: probes },
  { id: 'ship-numbers', title: 'Credits and energy are sound', problems: numbers },
];
