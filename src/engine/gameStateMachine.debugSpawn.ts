/**
 * Tester spawns: a colony, a freighter, a probe or a pirate lane made on purpose, and the matching
 * removals. Nothing here is charged or rolled, and nothing new is saved: each result is an ordinary
 * colony, freighter bot, active probe or lane flag. Every payload comes from free text, so each
 * field is checked and anything that cannot be placed leaves the state untouched.
 */
import { lookup } from '@/lib/records';
import { bodyAnywhere, colonyOnBody } from './colony';
import { COLONY_CONSTANTS } from './constants';
import type { GameAction, GameState } from './gameStateMachine.types';
import { MAX_ROUTE_HOPS } from './hackBotConstants';
import { bestSpreadSymbol, loopOfPath } from './hackBotSeeding';
import { createSeededHackBot } from './hackBotTemplates';
import type { HackBotRecord } from './hackBot.types';
import { launchProbe } from './probeEngine';
import { PROBE_SPECS } from './probeBearing';
import type { ProbeDirection, ProbeTierId } from './probe.types';
import { findShortestPath } from './routeEngine';

const DIRECTIONS: ReadonlySet<string> = new Set(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
const MAX_HOLD_SPAWN = 99;
const DEBUG_ACCOUNT = 'ACCT-DBG-000';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

const isPort = (state: GameState, nodeId: unknown): nodeId is string =>
  typeof nodeId === 'string' && lookup(state.universeNodes, nodeId)?.hasSpaceport === true;

const isDirection = (direction: unknown): direction is ProbeDirection =>
  typeof direction === 'string' && DIRECTIONS.has(direction);

const isTier = (tierId: unknown): tierId is ProbeTierId =>
  typeof tierId === 'string' && lookup(PROBE_SPECS, tierId) !== undefined;

function clampShare(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    return COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT;
  return Math.min(
    COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT,
    Math.max(COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT, Math.floor(value))
  );
}

function spawnColony(state: GameState, payload: Readonly<Record<string, unknown>>): GameState {
  const { bodyId } = payload;
  if (typeof bodyId !== 'string' || bodyAnywhere(state, bodyId) === undefined) return state;
  if (colonyOnBody(state, bodyId) !== undefined) return state;
  return {
    ...state,
    colonyEstablishments: state.colonyEstablishments.filter((build) => build.bodyId !== bodyId),
    colonies: [
      ...state.colonies,
      {
        bodyId,
        profitSharePct: clampShare(payload.profitSharePct),
        establishedAtElapsedSeconds: state.elapsedSeconds,
        totalProfitCr: 0,
      },
    ],
  };
}

interface FreighterRoute {
  readonly awayPortId: string;
  readonly path: readonly string[];
}

/** The named away port, or else the nearest other port the lanes reach within the freighters' range. */
function routeFor(
  state: GameState,
  homePortId: string,
  awayPortId: unknown
): FreighterRoute | null {
  const candidates = isPort(state, awayPortId)
    ? [awayPortId]
    : Object.values(state.universeNodes)
        .filter((node) => node.hasSpaceport && node.id !== homePortId)
        .map((node) => node.id);
  const reachable = candidates
    .filter((portId) => portId !== homePortId)
    .flatMap((portId) => {
      const path = findShortestPath(state.universeEdges, homePortId, portId);
      return path !== null && path.length - 1 <= MAX_ROUTE_HOPS
        ? [{ awayPortId: portId, path }]
        : [];
    });
  return reachable.reduce<FreighterRoute | null>(
    (best, route) => (best === null || route.path.length < best.path.length ? route : best),
    null
  );
}

function anySymbol(state: GameState, portId: string): string | null {
  return Object.keys(lookup(state.portMarkets, portId) ?? {}).reduce<string | null>(
    (first, symbol) => (first === null || symbol < first ? symbol : first),
    null
  );
}

function nextBotSeq(bots: readonly HackBotRecord[]): number {
  return bots.reduce((highest, bot) => Math.max(highest, bot.seqId), 0) + 1;
}

function spawnFreighter(state: GameState, payload: Readonly<Record<string, unknown>>): GameState {
  const { homePortId } = payload;
  if (!isPort(state, homePortId) || typeof payload.hacked !== 'boolean') return state;
  const route = routeFor(state, homePortId, payload.awayPortId);
  if (route === null) return state;
  const symbol =
    bestSpreadSymbol(state.portMarkets, homePortId, route.awayPortId) ??
    anySymbol(state, homePortId);
  if (symbol === null) return state;
  const bots = state.hackBots ?? [];
  const seqId = nextBotSeq(bots);
  const seeded = createSeededHackBot({
    id: `dbg-bot-${String(seqId)}`,
    name: `Debug Freighter ${String(seqId)}`,
    archetype: 'arbitrage',
    seqId,
    homePortId,
    awayPortId: route.awayPortId,
    symbol,
    dummyAccountLabel: DEBUG_ACCOUNT,
    batchQty: 5,
    route: loopOfPath(route.path),
    firstTurnAtSeconds: state.elapsedSeconds,
  });
  const bot: HackBotRecord = payload.hacked
    ? { ...seeded, hijacked: true, settlement: 'skim' }
    : seeded;
  return { ...state, hackBots: [...bots, bot] };
}

function spawnProbe(state: GameState, payload: Readonly<Record<string, unknown>>): GameState {
  const { systemId, tierId, direction } = payload;
  if (typeof systemId !== 'string' || lookup(state.universeNodes, systemId) === undefined)
    return state;
  if (!isTier(tierId) || !isDirection(direction)) return state;
  const stocked = {
    ...state,
    currentLocationId: systemId,
    activeHop: null,
    probes: { ...state.probes, [tierId]: state.probes[tierId] + 1 },
  };
  const launched = launchProbe(stocked, tierId, direction);
  if (launched === stocked) return state;
  return {
    ...launched,
    currentLocationId: state.currentLocationId,
    activeHop: state.activeHop,
    probes: state.probes,
  };
}

function spawnProbeHold(state: GameState, payload: Readonly<Record<string, unknown>>): GameState {
  const { tierId, count } = payload;
  if (!isTier(tierId) || typeof count !== 'number' || !Number.isFinite(count)) return state;
  const added = Math.min(MAX_HOLD_SPAWN, Math.floor(count));
  if (added < 1) return state;
  return { ...state, probes: { ...state.probes, [tierId]: state.probes[tierId] + added } };
}

/**
 * Sets or clears the pirate on a lane. A lane that already reads that way is left alone, and what
 * the player knows about the lane is dropped when it stops being true, so the lists never lie.
 */
function setLanePirates(state: GameState, edgeId: unknown, pirated: boolean): GameState {
  if (typeof edgeId !== 'string') return state;
  const edge = state.universeEdges.find((candidate) => candidate.id === edgeId);
  if (edge === undefined || edge.hasPirates === pirated) return state;
  const stale = (id: string): boolean => id !== edgeId;
  return {
    ...state,
    universeEdges: state.universeEdges.map((candidate) =>
      candidate.id === edgeId ? { ...candidate, hasPirates: pirated } : candidate
    ),
    knownPirateEdgeIds: pirated ? state.knownPirateEdgeIds : state.knownPirateEdgeIds.filter(stale),
    knownClearEdgeIds: pirated ? state.knownClearEdgeIds.filter(stale) : state.knownClearEdgeIds,
  };
}

export function spawnPiece(state: GameState, payload: unknown): GameState {
  if (!isRecord(payload)) return state;
  switch (payload.kind) {
    case 'colony':
      return spawnColony(state, payload);
    case 'freighter':
      return spawnFreighter(state, payload);
    case 'probe':
      return spawnProbe(state, payload);
    case 'probe_hold':
      return spawnProbeHold(state, payload);
    case 'pirate':
      return setLanePirates(state, payload.edgeId, true);
    default:
      return state;
  }
}

export function removePiece(state: GameState, payload: unknown): GameState {
  if (!isRecord(payload)) return state;
  switch (payload.kind) {
    case 'freighter':
      return typeof payload.id === 'string'
        ? { ...state, hackBots: (state.hackBots ?? []).filter((bot) => bot.id !== payload.id) }
        : state;
    case 'probe':
      return typeof payload.id === 'string'
        ? { ...state, activeProbes: state.activeProbes.filter((probe) => probe.id !== payload.id) }
        : state;
    case 'pirate':
      return setLanePirates(state, payload.edgeId, false);
    default:
      return state;
  }
}

export const handleDebugSpawn = (state: GameState, action: GameAction): GameState =>
  action.type === 'DEBUG_SPAWN' ? spawnPiece(state, action.payload) : state;

export const handleDebugRemove = (state: GameState, action: GameAction): GameState =>
  action.type === 'DEBUG_REMOVE' ? removePiece(state, action.payload) : state;
