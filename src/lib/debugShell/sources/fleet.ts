/** The things that move on their own: probes in flight, freighters and the two together. */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { hackBotsOf } from '@/engine/hackBotFleet';
import type { ActiveProbe } from '@/engine/probe.types';
import { formatDuration } from '../../game';
import type { DebugRow } from '../types';
import { round1, yn, type NounSource } from './shared';

const tierOf = (probe: ActiveProbe): string => probe.tierId.replace('recon_', '');

function probeRow(probe: ActiveProbe): DebugRow {
  return {
    id: probe.id,
    name: `${tierOf(probe)} ${probe.resolvedDirection}`,
    place: probe.currentNodeId,
    destPlace: probe.legToNodeId,
    systems: [...new Set([probe.originNodeId, probe.currentNodeId, probe.legToNodeId])],
    fields: {
      kind: 'probe',
      tier: tierOf(probe),
      bearing: probe.resolvedDirection,
      status: probe.status,
      state: probe.status === 'traveling' ? 'flying' : probe.status,
      at: probe.currentNodeId,
      to: probe.legToNodeId,
      eta: formatDuration(probe.legRemainingSeconds),
      left: round1(probe.remainingRangeLY),
      range: round1(probe.maxRangeLY),
      found: probe.discoveredCount,
      scanned: probe.bodiesScannedCount,
      cataloged: probe.elementsCatalogedCount,
      script: probe.scriptName,
    },
  };
}

function freighterRow(state: GameState, bot: HackBotRecord): DebugRow {
  const { leg } = bot;
  const cargo = bot.cargo === null ? 'none' : `${String(bot.cargo.qty)} ${bot.cargo.symbol}`;
  return {
    id: bot.id,
    name: bot.name,
    place: leg === null ? bot.nodeId : leg.toNodeId,
    destPlace: leg === null ? bot.awayPortId : leg.toNodeId,
    systems: [...new Set(bot.route)],
    elements: [bot.symbol],
    fields: {
      kind: 'freighter',
      hacked: yn(bot.hijacked),
      status: bot.status.toLowerCase(),
      state: leg === null ? 'docked' : 'flying',
      at: leg === null ? bot.nodeId : `${bot.nodeId}>${leg.toNodeId}`,
      eta:
        leg === null
          ? 'none'
          : formatDuration(Math.max(0, leg.arriveAtSeconds - state.elapsedSeconds)),
      from: bot.homePortId,
      to: bot.awayPortId,
      sym: bot.symbol,
      cargo,
      settle: bot.settlement,
      earned: bot.earnedCredits ?? 0,
    },
    detail: [`route ${bot.route.join(' > ')}`],
  };
}

const probeRows = (state: GameState): readonly DebugRow[] => state.activeProbes.map(probeRow);

const freighterRows = (state: GameState): readonly DebugRow[] =>
  hackBotsOf(state).map((bot) => freighterRow(state, bot));

function holdLine(state: GameState): string {
  const tiers = Object.entries(state.probes).map(
    ([tier, count]) => `${tier.replace('recon_', '')}=${String(count)}`
  );
  return `In the hold: ${tiers.join(' ')}.`;
}

export const PROBES: NounSource = {
  id: 'probes',
  singular: 'probe',
  plural: 'probes',
  columns: ['tier', 'bearing', 'status', 'at', 'to', 'left'],
  rows: probeRows,
  header: holdLine,
};

export const FREIGHTERS: NounSource = {
  id: 'freighters',
  singular: 'freighter',
  plural: 'freighters',
  columns: ['hacked', 'status', 'state', 'at', 'sym', 'cargo'],
  rows: freighterRows,
};

export const FLEET: NounSource = {
  id: 'fleet',
  singular: 'probe or freighter',
  plural: 'probes and freighters',
  columns: ['kind', 'status', 'state', 'at'],
  rows: (state) => [...probeRows(state), ...freighterRows(state)],
  header: holdLine,
};
