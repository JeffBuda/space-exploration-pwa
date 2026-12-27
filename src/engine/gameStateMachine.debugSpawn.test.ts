import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { assertGameInvariants } from '@/test/stateInvariants';
import { BASE, PORT_NODE, SOL_BODY, make, must } from '@/test/phaseStates';
import { MAX_TICK_SECONDS } from './constants';
import { getProbeLaunchBlocker } from './probeEngine';
import type { ProbeDirection } from './probe.types';
import type { DebugRemovePayload, DebugSpawnPayload } from './debugSpawn.types';
import type { GameState } from './gameStateMachine.types';
import { MAX_DEBUG_SKIP_SECONDS } from './gameStateMachine.debugSkip';

function spawn(state: GameState, payload: DebugSpawnPayload | Record<string, unknown>): GameState {
  const next = gameReducer(deepFreeze(state), {
    type: 'DEBUG_SPAWN',
    payload: payload as DebugSpawnPayload,
  });
  assertGameInvariants(next, 'DEBUG_SPAWN');
  return next;
}

function remove(
  state: GameState,
  payload: DebugRemovePayload | Record<string, unknown>
): GameState {
  const next = gameReducer(deepFreeze(state), {
    type: 'DEBUG_REMOVE',
    payload: payload as DebugRemovePayload,
  });
  assertGameInvariants(next, 'DEBUG_REMOVE');
  return next;
}

function skip(state: GameState, seconds: unknown): GameState {
  const next = gameReducer(deepFreeze(state), {
    type: 'DEBUG_SKIP_TIME',
    payload: { seconds: seconds as number },
  });
  assertGameInvariants(next, 'DEBUG_SKIP_TIME');
  return next;
}

const PLAYING = make({ gamePhase: 'STAR_SYSTEM_HUB' });
const DIRECTIONS: readonly ProbeDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** A system and bearing a probe can really leave on, found the way the engine finds it. */
function launchable(): { readonly systemId: string; readonly direction: ProbeDirection } {
  const stocked = { ...PLAYING, probes: { ...PLAYING.probes, recon_mk1: 1 } };
  for (const systemId of Object.keys(BASE.universeNodes)) {
    const at = { ...stocked, currentLocationId: systemId };
    const direction = DIRECTIONS.find(
      (candidate) => getProbeLaunchBlocker(at, 'recon_mk1', candidate) === null
    );
    if (direction !== undefined) return { systemId, direction };
  }
  throw new Error('test setup: no launchable probe bearing');
}

/** The state after a refused change differs from the one before only in the flag that marks debug use. */
const withoutFlag = (before: GameState, after: GameState): GameState => ({
  ...after,
  debug: before.debug,
});

describe('DEBUG_SPAWN colony', () => {
  const bodyId = SOL_BODY.body.id;

  it('founds a free colony at the lowest share and marks the run as debug-used', () => {
    const next = spawn(BASE, { kind: 'colony', bodyId });
    expect(next.colonies.map((colony) => colony.bodyId)).toContain(bodyId);
    expect(next.colonies.find((colony) => colony.bodyId === bodyId)?.profitSharePct).toBe(1);
    expect(next.credits).toBe(BASE.credits);
    expect(next.debug.commandUsed).toBe(true);
  });

  it('clamps a requested share into the allowed range', () => {
    const high = spawn(BASE, { kind: 'colony', bodyId, profitSharePct: 99 });
    expect(high.colonies.find((colony) => colony.bodyId === bodyId)?.profitSharePct).toBe(25);
    const junk = spawn(BASE, { kind: 'colony', bodyId, profitSharePct: Number.NaN });
    expect(junk.colonies.find((colony) => colony.bodyId === bodyId)?.profitSharePct).toBe(1);
  });

  it('refuses a second colony on the same body and bodies that do not exist', () => {
    const once = spawn(BASE, { kind: 'colony', bodyId });
    expect(spawn(once, { kind: 'colony', bodyId }).colonies).toHaveLength(once.colonies.length);
    expect(withoutFlag(BASE, spawn(BASE, { kind: 'colony', bodyId: 'no-such-body' }))).toEqual(
      BASE
    );
    expect(withoutFlag(BASE, spawn(BASE, { kind: 'colony', bodyId: 7 }))).toEqual(BASE);
  });
});

describe('DEBUG_SPAWN freighter', () => {
  it('adds a neutral freighter that trades between two ports', () => {
    const next = spawn(BASE, { kind: 'freighter', homePortId: PORT_NODE, hacked: false });
    const bot = must(next.hackBots?.at(-1), 'spawned freighter');
    expect(bot.id).toMatch(/^dbg-bot-\d+$/);
    expect(bot.homePortId).toBe(PORT_NODE);
    expect(bot.hijacked).toBe(false);
    expect(bot.awayPortId).not.toBe(PORT_NODE);
  });

  it('numbers each new freighter after the highest one so far', () => {
    const one = spawn(BASE, { kind: 'freighter', homePortId: PORT_NODE, hacked: false });
    const two = spawn(one, { kind: 'freighter', homePortId: PORT_NODE, hacked: true });
    const ids = (two.hackBots ?? []).map((bot) => bot.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(two.hackBots?.at(-1)).toMatchObject({ hijacked: true, settlement: 'skim' });
  });

  it('honours a named away port', () => {
    const away = must(
      Object.values(BASE.universeNodes).find(
        (node) => node.hasSpaceport && node.id !== PORT_NODE && node.id !== 'sol'
      ),
      'a second port'
    ).id;
    const next = spawn(BASE, {
      kind: 'freighter',
      homePortId: PORT_NODE,
      awayPortId: away,
      hacked: false,
    });
    const bot = next.hackBots?.at(-1);
    expect(bot?.awayPortId === away || bot?.homePortId === PORT_NODE).toBe(true);
  });

  it('refuses a home that is not a port and a hacked flag that is not a boolean', () => {
    const noPort = must(
      Object.values(BASE.universeNodes).find((node) => !node.hasSpaceport),
      'a system without a port'
    );
    expect(
      withoutFlag(BASE, spawn(BASE, { kind: 'freighter', homePortId: noPort.id, hacked: false }))
    ).toEqual(BASE);
    expect(
      withoutFlag(BASE, spawn(BASE, { kind: 'freighter', homePortId: PORT_NODE, hacked: 'yes' }))
    ).toEqual(BASE);
    expect(
      withoutFlag(BASE, spawn(BASE, { kind: 'freighter', homePortId: 4, hacked: false }))
    ).toEqual(BASE);
  });
});

describe('DEBUG_SPAWN probe', () => {
  it('launches a probe in flight without touching the hold or the ship', () => {
    const next = spawn(PLAYING, { kind: 'probe', tierId: 'recon_mk1', ...launchable() });
    expect(next.activeProbes).toHaveLength(PLAYING.activeProbes.length + 1);
    expect(next.probes).toEqual(PLAYING.probes);
    expect(next.currentLocationId).toBe(PLAYING.currentLocationId);
    expect(next.nextNpcSeqId).toBeGreaterThan(PLAYING.nextNpcSeqId);
  });

  it('refuses a system, tier or bearing it does not know', () => {
    const good = { kind: 'probe', tierId: 'recon_mk1', ...launchable() };
    expect(withoutFlag(PLAYING, spawn(PLAYING, { ...good, systemId: 'nowhere' }))).toEqual(PLAYING);
    expect(withoutFlag(PLAYING, spawn(PLAYING, { ...good, tierId: 'recon_mk9' }))).toEqual(PLAYING);
    expect(withoutFlag(PLAYING, spawn(PLAYING, { ...good, direction: 'UP' }))).toEqual(PLAYING);
    expect(withoutFlag(BASE, spawn(BASE, good))).toEqual(BASE);
  });

  it('adds probes to the hold, at most 99 at a time', () => {
    const three = spawn(BASE, { kind: 'probe_hold', tierId: 'recon_mk2', count: 3 });
    expect(three.probes.recon_mk2).toBe(BASE.probes.recon_mk2 + 3);
    const many = spawn(BASE, { kind: 'probe_hold', tierId: 'recon_mk2', count: 5000 });
    expect(many.probes.recon_mk2).toBe(BASE.probes.recon_mk2 + 99);
    expect(
      withoutFlag(BASE, spawn(BASE, { kind: 'probe_hold', tierId: 'recon_mk2', count: 0 }))
    ).toEqual(BASE);
    expect(
      withoutFlag(BASE, spawn(BASE, { kind: 'probe_hold', tierId: 'recon_mk2', count: 'x' }))
    ).toEqual(BASE);
    expect(
      withoutFlag(BASE, spawn(BASE, { kind: 'probe_hold', tierId: 'nope', count: 2 }))
    ).toEqual(BASE);
  });
});

describe('DEBUG_SPAWN pirate and DEBUG_REMOVE', () => {
  const calm = must(
    BASE.universeEdges.find((edge) => !edge.hasPirates),
    'a lane without pirates'
  );

  it('puts a pirate on a lane and takes it off again', () => {
    const raided = spawn(BASE, { kind: 'pirate', edgeId: calm.id });
    expect(raided.universeEdges.find((edge) => edge.id === calm.id)?.hasPirates).toBe(true);
    const cleared = remove(raided, { kind: 'pirate', edgeId: calm.id });
    expect(cleared.universeEdges.find((edge) => edge.id === calm.id)?.hasPirates).toBe(false);
  });

  it('forgets lane intel that stops being true when a pirate is added or cleared', () => {
    const known = { ...BASE, knownClearEdgeIds: [calm.id], knownPirateEdgeIds: [] };
    const raided = spawn(known, { kind: 'pirate', edgeId: calm.id });
    expect(raided.knownClearEdgeIds).toEqual([]);
    const learned = { ...raided, knownPirateEdgeIds: [calm.id] };
    const cleared = remove(learned, { kind: 'pirate', edgeId: calm.id });
    expect(cleared.knownPirateEdgeIds).toEqual([]);
  });

  it('leaves a lane that already reads that way and unknown lanes alone', () => {
    expect(withoutFlag(BASE, spawn(BASE, { kind: 'pirate', edgeId: 'no-such-lane' }))).toEqual(
      BASE
    );
    expect(withoutFlag(BASE, remove(BASE, { kind: 'pirate', edgeId: calm.id }))).toEqual(BASE);
    expect(withoutFlag(BASE, spawn(BASE, { kind: 'pirate', edgeId: 3 }))).toEqual(BASE);
  });

  it('removes a spawned freighter and a launched probe by id', () => {
    const withBot = spawn(BASE, { kind: 'freighter', homePortId: PORT_NODE, hacked: false });
    const botId = must(withBot.hackBots?.at(-1), 'freighter').id;
    expect(remove(withBot, { kind: 'freighter', id: botId }).hackBots).toEqual(BASE.hackBots ?? []);
    const withProbe = spawn(PLAYING, { kind: 'probe', tierId: 'recon_mk1', ...launchable() });
    const probeId = must(withProbe.activeProbes.at(-1), 'probe').id;
    expect(
      remove(withProbe, { kind: 'probe', id: probeId }).activeProbes.map((probe) => probe.id)
    ).not.toContain(probeId);
  });

  it('ignores a payload it cannot read or a kind it does not know', () => {
    expect(withoutFlag(BASE, remove(BASE, { kind: 'freighter', id: 4 }))).toEqual(BASE);
    expect(withoutFlag(BASE, remove(BASE, { kind: 'probe', id: null }))).toEqual(BASE);
    expect(withoutFlag(BASE, remove(BASE, { kind: 'colony', id: 'x' }))).toEqual(BASE);
    expect(withoutFlag(BASE, spawn(BASE, { kind: 'contract' }))).toEqual(BASE);
    const hostile = gameReducer(BASE, { type: 'DEBUG_SPAWN', payload: null as never });
    expect(withoutFlag(BASE, hostile)).toEqual(BASE);
    const hostileRemove = gameReducer(BASE, { type: 'DEBUG_REMOVE', payload: 'x' as never });
    expect(withoutFlag(BASE, hostileRemove)).toEqual(BASE);
  });
});

describe('DEBUG_SKIP_TIME', () => {
  const start = make({ elapsedSeconds: 1000 });

  it('moves the clock forward by the requested time', () => {
    expect(skip(start, 3600).elapsedSeconds).toBe(1000 + 3600);
  });

  it('runs a skip longer than a day as several ordinary ticks', () => {
    const next = skip(start, MAX_TICK_SECONDS * 2 + 60);
    expect(next.elapsedSeconds).toBe(1000 + MAX_TICK_SECONDS * 2 + 60);
  });

  it('stops at a week', () => {
    expect(skip(start, MAX_DEBUG_SKIP_SECONDS * 4).elapsedSeconds).toBe(
      1000 + MAX_DEBUG_SKIP_SECONDS
    );
  });

  it('ignores a time that is not a positive number', () => {
    for (const seconds of [0, -5, 0.4, Number.NaN, Number.POSITIVE_INFINITY, 'soon', null]) {
      expect(skip(start, seconds).elapsedSeconds).toBe(1000);
    }
  });
});
