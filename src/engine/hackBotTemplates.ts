/**
 * The script a freighter is born with. It is generated from the bot's saved parameters and the
 * universe, so the save never stores it, and it documents the whole route hop by hop: every port,
 * its distance and its flight time. The engine only writes text; the VM that runs it lives outside.
 */
import { lookup } from '@/lib/records';
import { HACK_BOT_DWELL_SECONDS } from './hackBotConstants';
import type { HackBotArchetype, HackBotRecord } from './hackBot.types';
import type { RouteEdge, StarNode } from './mapTypes';
import { getEdgeTravelMetrics } from './starMapDiscovery';

/** The slice of the universe a script's hop comments read. */
export interface ScriptWorld {
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly universeEdges: readonly RouteEdge[];
}

/** The saved parameters a default script is generated from. */
export interface FreighterScriptParams {
  readonly name: string;
  readonly route: readonly string[];
  readonly homePortId: string;
  readonly awayPortId: string;
  readonly symbol: string;
  readonly batchQty: number;
}

export interface SeedHackBotParams extends FreighterScriptParams {
  readonly id: string;
  readonly archetype: HackBotArchetype;
  readonly seqId: number;
  readonly dummyAccountLabel: string;
  /** Game time the freighter first runs its script, which staggers the fleet. */
  readonly firstTurnAtSeconds: number;
}

interface Hop {
  readonly from: string;
  readonly to: string;
  readonly distanceLY: number;
  readonly seconds: number;
}

/** The script a cleared bot runs: it does nothing on each run, and it passes the real Check. */
export function disabledHackBotScript(): string {
  return [
    '# Cleared: this freighter waits at its port and does nothing.',
    'def main():',
    '    return None',
    '',
  ].join('\n');
}

/** `2h 05m` for a flight time; hours are not folded into days, so a long lane stays readable. */
export function formatFlightTime(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function laneBetween(
  edges: readonly RouteEdge[],
  fromId: string,
  toId: string
): RouteEdge | undefined {
  return edges.find(
    (edge) =>
      (edge.sourceId === fromId && edge.targetId === toId) ||
      (edge.sourceId === toId && edge.targetId === fromId)
  );
}

function hopsOf(route: readonly string[], edges: readonly RouteEdge[]): readonly Hop[] {
  return route.map((from, index) => {
    const to = route[(index + 1) % route.length] ?? from;
    const lane = laneBetween(edges, from, to);
    const distanceLY = lane?.distanceLY ?? 0;
    return {
      from,
      to,
      distanceLY,
      seconds: lane === undefined ? 0 : getEdgeTravelMetrics(distanceLY).durationSeconds,
    };
  });
}

function nameOf(world: ScriptWorld, nodeId: string): string {
  return lookup(world.universeNodes, nodeId)?.name ?? nodeId;
}

function hopComment(world: ScriptWorld, hop: Hop, index: number): string {
  const ports = `${nameOf(world, hop.from)} -> ${nameOf(world, hop.to)}`;
  return `#   hop ${index + 1}: ${ports}   ${hop.distanceLY.toFixed(1)} ly   ${formatFlightTime(hop.seconds)}`;
}

function headerLines(params: FreighterScriptParams, world: ScriptWorld): readonly string[] {
  const hops = hopsOf(params.route, world.universeEdges);
  const lap = hops.reduce((sum, hop) => sum + hop.seconds, 0);
  return [
    `# ${params.name}: ${hops.length} hops per lap, ${formatFlightTime(lap)} of flight per lap.`,
    '#',
    ...hops.map((hop, index) => hopComment(world, hop, index)),
    '#',
    `# Trade: buys ${params.batchQty} ${params.symbol} at ${nameOf(world, params.homePortId)} and sells all of it at ${nameOf(world, params.awayPortId)}.`,
    `# Each stop waits ${formatFlightTime(HACK_BOT_DWELL_SECONDS)} before the script runs; a trade runs it again at once.`,
  ];
}

function stopsLines(params: FreighterScriptParams, world: ScriptWorld): readonly string[] {
  return [
    'STOPS = [',
    ...params.route.map((nodeId) => `    ${JSON.stringify(nodeId)},  # ${nameOf(world, nodeId)}`),
    ']',
  ];
}

const LOGIC_LINES: readonly string[] = [
  '',
  '',
  'def next_stop(here):',
  '    # A route may pass the same port twice, so the loop position is kept in notes.',
  '    i = notes.read("stop", 0)',
  '    if i >= len(STOPS) or STOPS[i] != here:',
  '        i = STOPS.index(here)',
  '    i = (i + 1) % len(STOPS)',
  '    notes.write("stop", i)',
  '    return STOPS[i]',
  '',
  '',
  'def main():',
  '    here = route.here()',
  '    if here == SELL_AT and trade.held(GOOD) > 0:',
  '        return trade.sell_all(GOOD)',
  '    if here == BUY_AT and trade.held(GOOD) == 0:',
  '        return trade.buy(GOOD, BATCH)',
  '    target = next_stop(here)',
  '    log.info("leaving " + here + " for " + target)',
  '    return route.depart(target)',
  '',
];

/**
 * The generated script of a freighter: every hop as a comment, the stops, the good and the batch as
 * constants, and the loop that buys at home, hauls to the away port, sells, and flies on.
 */
export function defaultScriptOf(params: FreighterScriptParams, world: ScriptWorld): string {
  return [
    ...headerLines(params, world),
    'from pybot.v1.freighter import log, notes, route, trade',
    '',
    ...stopsLines(params, world),
    `BUY_AT = ${JSON.stringify(params.homePortId)}`,
    `SELL_AT = ${JSON.stringify(params.awayPortId)}`,
    `GOOD = ${JSON.stringify(params.symbol)}`,
    `BATCH = ${params.batchQty}`,
    ...LOGIC_LINES,
  ].join('\n');
}

/** A freshly spawned, unhacked freighter docked at its home port, trading into its own account. */
export function createSeededHackBot(params: SeedHackBotParams): HackBotRecord {
  return {
    id: params.id,
    name: params.name,
    archetype: params.archetype,
    seqId: params.seqId,
    homePortId: params.homePortId,
    awayPortId: params.awayPortId,
    symbol: params.symbol,
    dummyAccountLabel: params.dummyAccountLabel,
    batchQty: params.batchQty,
    hijacked: false,
    status: 'ACTIVE',
    settlement: 'dummy',
    memory: {},
    route: params.route,
    nodeId: params.homePortId,
    leg: null,
    cargo: null,
    nextTurnAtSeconds: params.firstTurnAtSeconds,
    turnsRun: 0,
  };
}
