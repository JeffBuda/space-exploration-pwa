/** Running the lines that change the game: new, set and skip. Each one builds its actions and tries them on a copy of the state first. */
import type { DebugSpawnPayload } from '@/engine/debugSpawn.types';
import { COLONY_CONSTANTS } from '@/engine/constants';
import { findBodyById } from '@/engine/gameStateMachine.debugMove';
import { MAX_DEBUG_SKIP_SECONDS } from '@/engine/gameStateMachine.debugSkip';
import { spawnPiece } from '@/engine/gameStateMachine.debugSpawn';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge } from '@/engine/mapTypes';
import { placeLabel } from '../copilotDebugPlaces';
import { applyActions } from '../copilotPlanSupport';
import { formatDuration } from '../game';
import { lookup } from '../records';
import { viewOf } from './findRows';
import { resolveMoveTarget } from './place';
import { sourceOf } from './sources';
import { systemName } from './sources/shared';
import type { DebugView, NounId, Parsed, WriteCommand } from './types';

export interface WriteDone {
  readonly actions: readonly GameAction[];
  readonly next: GameState;
  readonly text: string;
  /** The new piece as a one-row result, so `then note` or `then move` can continue from it. */
  readonly view: DebugView | null;
}

type Made = Parsed<WriteDone>;
type Cmd<K extends WriteCommand['cmd']> = Extract<WriteCommand, { readonly cmd: K }>;

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const err = (error: string): Parsed<never> => ({ ok: false, error });

const MAX_HOLD_SPAWN = 99;

/** Said once, the first time a line changes the game: the run is flagged as using debug commands. */
const marked = (before: GameState): string =>
  before.debug.commandUsed ? '' : ' This run is now marked as using debug commands.';

function systemOf(text: string, state: GameState, fallback: string | null): Parsed<string> {
  if (text === '') {
    return fallback === null
      ? err('Which system? Name one, for example "debug new freighter at kepler-186".')
      : ok(fallback);
  }
  const hit = resolveMoveTarget(text.toLowerCase().split(/\s+/), state);
  if (hit.kind === 'error') return err(hit.error);
  return lookup(state.universeNodes, hit.id) === undefined
    ? err(`“${text}” is a body, not a system. Name a system, for example "debug ls systems".`)
    : ok(hit.id);
}

function bodyOf(text: string, state: GameState): Parsed<string> {
  if (text === '') {
    const orbit = state.selectedBodyId;
    return orbit !== null && findBodyById(state, orbit) !== undefined
      ? ok(orbit)
      : err('Which body? Name one, for example "debug new colony earth", or go into orbit first.');
  }
  const hit = resolveMoveTarget(text.toLowerCase().split(/\s+/), state);
  if (hit.kind === 'error') return err(hit.error);
  return findBodyById(state, hit.id) === undefined
    ? err(
        `“${text}” is a system. Name a planet or moon, for example "debug new colony earth in sol".`
      )
    : ok(hit.id);
}

function newView(noun: NounId, ids: readonly string[], next: GameState, line: string): DebugView {
  const source = sourceOf(noun);
  return viewOf(
    source,
    source.rows(next).filter((row) => ids.includes(row.id)),
    line
  );
}

function spawned(
  before: GameState,
  payload: DebugSpawnPayload,
  refusal: string
): Parsed<{ readonly actions: readonly GameAction[]; readonly next: GameState }> {
  const next = spawnPiece(before, payload);
  return next === before ? err(refusal) : ok({ actions: [{ type: 'DEBUG_SPAWN', payload }], next });
}

function colony(cmd: Cmd<'colony'>, state: GameState, line: string): Made {
  const { MIN_PROFIT_SHARE_PCT: low, MAX_PROFIT_SHARE_PCT: high } = COLONY_CONSTANTS;
  if (cmd.sharePct !== null && (cmd.sharePct < low || cmd.sharePct > high))
    return err(`A profit share runs from ${String(low)}% to ${String(high)}%.`);
  const body = bodyOf(cmd.body, state);
  if (!body.ok) return body;
  const label = placeLabel(state, body.value);
  const payload: DebugSpawnPayload = {
    kind: 'colony',
    bodyId: body.value,
    ...(cmd.sharePct === null ? {} : { profitSharePct: cmd.sharePct }),
  };
  const made = spawned(state, payload, `${label} already has a colony.`);
  if (!made.ok) return made;
  const share = made.value.next.colonies.find((each) => each.bodyId === body.value);
  return ok({
    ...made.value,
    text: `Founded a free colony on ${label} at a ${String(share?.profitSharePct ?? low)}% profit share.${marked(state)}`,
    view: newView('colonies', [body.value], made.value.next, line),
  });
}

function freighter(cmd: Cmd<'freighter'>, state: GameState, line: string): Made {
  const home = systemOf(cmd.home, state, state.currentLocationId);
  if (!home.ok) return home;
  const away = cmd.away === '' ? ok(undefined) : systemOf(cmd.away, state, null);
  if (!away.ok) return away;
  const homeName = systemName(state, home.value);
  const ports = [home.value, ...(away.value === undefined ? [] : [away.value])];
  const portless = ports.find((id) => lookup(state.universeNodes, id)?.hasSpaceport !== true);
  if (portless !== undefined)
    return err(
      `${systemName(state, portless)} has no spaceport. Freighters trade between ports: "debug ls ports".`
    );
  const payload: DebugSpawnPayload = {
    kind: 'freighter',
    homePortId: home.value,
    hacked: cmd.hacked,
    ...(away.value === undefined ? {} : { awayPortId: away.value }),
  };
  const made = spawned(
    state,
    payload,
    `No other port is within reach of ${homeName}, so there is nowhere for a freighter to trade.`
  );
  if (!made.ok) return made;
  const bot = made.value.next.hackBots?.at(-1);
  if (bot === undefined) return err('The freighter could not be placed.');
  const kind = cmd.hacked ? 'hacked' : 'neutral';
  return ok({
    ...made.value,
    text: `Spawned ${kind} freighter ${bot.name} (${bot.id}): ${homeName} to ${systemName(state, bot.awayPortId)}, trading ${bot.symbol}.${marked(state)}`,
    view: newView('freighters', [bot.id], made.value.next, line),
  });
}

function probe(cmd: Cmd<'probe'>, state: GameState, line: string): Made {
  const tier = cmd.tier.replace('recon_', '');
  if (cmd.bearing === null) {
    if (cmd.count > MAX_HOLD_SPAWN)
      return err(`At most ${String(MAX_HOLD_SPAWN)} probes at a time.`);
    const held = spawned(
      state,
      { kind: 'probe_hold', tierId: cmd.tier, count: cmd.count },
      'No probes were added.'
    );
    if (!held.ok) return held;
    const plural = cmd.count === 1 ? '' : 's';
    return ok({
      ...held.value,
      text: `Added ${String(cmd.count)} ${tier} probe${plural} to the hold (now ${String(held.value.next.probes[cmd.tier])}).${marked(state)}`,
      view: null,
    });
  }
  const system = systemOf(cmd.system, state, state.currentLocationId);
  if (!system.ok) return system;
  const label = systemName(state, system.value);
  const payload: DebugSpawnPayload = {
    kind: 'probe',
    systemId: system.value,
    tierId: cmd.tier,
    direction: cmd.bearing,
  };
  const launched = spawned(
    state,
    payload,
    `A probe cannot leave ${label} heading ${cmd.bearing}: no lane runs that way within its range.`
  );
  if (!launched.ok) return launched;
  const flying = launched.value.next.activeProbes.at(-1);
  if (flying === undefined) return err('The probe could not be launched.');
  return ok({
    ...launched.value,
    text: `Launched ${tier} probe ${flying.id} from ${label} heading ${cmd.bearing}; its first leg is to ${systemName(state, flying.legToNodeId)}.${marked(state)}`,
    view: newView('probes', [flying.id], launched.value.next, line),
  });
}

const laneName = (state: GameState, edge: RouteEdge): string =>
  `${systemName(state, edge.sourceId)} - ${systemName(state, edge.targetId)}`;

const LANE_JOINERS: ReadonlySet<string> = new Set(['to', 'and', 'between']);

/** The two ends of "sol to tesla" (or "and", "between"), or the whole text when it names no pair. */
function laneEnds(text: string): readonly string[] {
  const words = text.toLowerCase().split(' ');
  const joiner = words.findIndex((word) => LANE_JOINERS.has(word));
  if (joiner < 1 || joiner === words.length - 1) return [text];
  return [words.slice(0, joiner).join(' '), words.slice(joiner + 1).join(' ')];
}

/** A lane named by id, by its two ends ("sol to tesla"), or else the first calm lane out of where the ship is. */
function laneOf(text: string, state: GameState): Parsed<RouteEdge> {
  if (text === '') {
    const calm = state.universeEdges.find(
      (edge) =>
        !edge.hasPirates &&
        (edge.sourceId === state.currentLocationId || edge.targetId === state.currentLocationId)
    );
    return calm === undefined
      ? err(
          'No calm lane leaves here. Name one: "debug new pirate on <lane>", and find lanes with "debug ls lanes".'
        )
      : ok(calm);
  }
  const ends = laneEnds(text);
  const found =
    ends.length === 2
      ? pairLane(ends, state)
      : state.universeEdges.find((edge) => edge.id.toLowerCase() === text.toLowerCase());
  return found === undefined
    ? err(`No lane matches “${text}”. Say its id, or its two ends: "sol to tesla".`)
    : ok(found);
}

function pairLane(ends: readonly string[], state: GameState): RouteEdge | undefined {
  const [from, to] = ends.map((end) => systemOf(end, state, null));
  if (!from.ok || !to.ok) return undefined;
  return state.universeEdges.find(
    (edge) =>
      (edge.sourceId === from.value && edge.targetId === to.value) ||
      (edge.sourceId === to.value && edge.targetId === from.value)
  );
}

function pirate(cmd: Cmd<'pirate'>, state: GameState, line: string): Made {
  const lane = laneOf(cmd.lane, state);
  if (!lane.ok) return lane;
  const name = laneName(state, lane.value);
  const made = spawned(
    state,
    { kind: 'pirate', edgeId: lane.value.id },
    `${name} already has pirates.`
  );
  if (!made.ok) return made;
  return ok({
    ...made.value,
    text: `Pirates now hold ${name} (${lane.value.id}). Travellers who have not charted it will not see them coming.${marked(state)}`,
    view: newView('lanes', [lane.value.id], made.value.next, line),
  });
}

function setting(cmd: Cmd<'set'>, state: GameState): Made {
  const action = settingAction(cmd, state);
  if (!action.ok) return action;
  const next = applyActions(state, [action.value]);
  if (next === state) return err('The game rejected that. Nothing was changed.');
  const text = {
    credits: `Credits ${String(state.credits)} to ${String(next.credits)}.`,
    energy: `Energy ${String(state.currentEnergy)} to ${String(next.currentEnergy)} of ${String(state.maxEnergy)}.`,
    bankruptcy: `Bankruptcy limit ${String(state.bankruptcyCreditLimit)} to ${String(next.bankruptcyCreditLimit)} cr.`,
  };
  return ok({
    actions: [action.value],
    next,
    text: `${text[cmd.setting]}${marked(state)}`,
    view: null,
  });
}

function settingAction(cmd: Cmd<'set'>, state: GameState): Parsed<GameAction> {
  const value = cmd.value === 'max' ? state.maxEnergy : cmd.value;
  if (cmd.setting === 'credits')
    return ok({ type: 'DEBUG_SET_CREDITS', payload: { credits: value } });
  if (cmd.setting === 'energy') return ok({ type: 'DEBUG_SET_ENERGY', payload: { energy: value } });
  if (value > state.credits) {
    return err(
      `A limit of ${String(value)} cr is above your balance of ${String(state.credits)} cr, which would end the run at once. Set credits higher first, or pick a lower limit.`
    );
  }
  return ok({ type: 'DEBUG_SET_BANKRUPTCY_LIMIT', payload: { limitCredits: value } });
}

function change(label: string, before: number, after: number): string[] {
  return before === after ? [] : [`${label} ${String(before)} to ${String(after)}`];
}

function skip(cmd: Cmd<'skip'>, state: GameState): Made {
  if (cmd.seconds > MAX_DEBUG_SKIP_SECONDS) {
    return err(
      `A skip covers at most ${formatDuration(MAX_DEBUG_SKIP_SECONDS)} (7 days). Say it in two lines for more.`
    );
  }
  const actions: readonly GameAction[] = [
    { type: 'DEBUG_SKIP_TIME', payload: { seconds: cmd.seconds } },
  ];
  const next = applyActions(state, actions);
  if (next === state || next.elapsedSeconds === state.elapsedSeconds)
    return err('The clock did not move. Nothing was changed.');
  const changes = [
    ...change('Credits', state.credits, next.credits),
    ...change('energy', state.currentEnergy, next.currentEnergy),
  ];
  const tail = changes.length === 0 ? '' : ` ${changes.join(', ')}.`;
  return ok({
    actions,
    next,
    text: `Skipped ${formatDuration(cmd.seconds)}; the clock reads ${formatDuration(next.elapsedSeconds)}.${tail}${marked(state)}`,
    view: null,
  });
}

/** Runs one line that makes something, sets a number or moves the clock. `rm` is planned elsewhere because it asks first. */
export function runWrite(
  write: Exclude<WriteCommand, { readonly cmd: 'remove' | 'removeIds' }>,
  state: GameState,
  line: string
): Made {
  switch (write.cmd) {
    case 'colony':
      return colony(write, state, line);
    case 'freighter':
      return freighter(write, state, line);
    case 'probe':
      return probe(write, state, line);
    case 'pirate':
      return pirate(write, state, line);
    case 'set':
      return setting(write, state);
    case 'skip':
      return skip(write, state);
  }
}
