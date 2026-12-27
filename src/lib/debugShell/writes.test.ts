import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getProbeLaunchBlocker } from '@/engine/probeEngine';
import type { ProbeDirection } from '@/engine/probe.types';
import { expectNoNpcWord } from '@/test/noNpcCopy';
import { bigUniverse, play } from '@/test/debugShellFixtures';

const START = bigUniverse();
const BODY = must(START.universeBodies.sol?.at(0), 'a body in sol');
const PORT = must(
  Object.values(START.universeNodes).find((node) => node.hasSpaceport && node.id !== 'sol'),
  'a port'
);
const NO_PORT = must(
  Object.values(START.universeNodes).find((node) => !node.hasSpaceport),
  'a system without a port'
);
const LANE = must(
  START.universeEdges.find((edge) => !edge.hasPirates),
  'a calm lane'
);
const DIRECTIONS: readonly ProbeDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`test setup: missing ${what}`);
  return value;
}

function launchable(): { readonly systemId: string; readonly direction: ProbeDirection } {
  const stocked = { ...START, probes: { ...START.probes, recon_mk1: 1 } };
  for (const systemId of Object.keys(START.universeNodes)) {
    const at: GameState = { ...stocked, currentLocationId: systemId };
    const direction = DIRECTIONS.find(
      (each) => getProbeLaunchBlocker(at, 'recon_mk1', each) === null
    );
    if (direction !== undefined) return { systemId, direction };
  }
  throw new Error('test setup: no launchable bearing');
}

describe('debug new colony', () => {
  it('founds a free colony at once and marks the run', () => {
    const game = play(START);
    const turn = game.say(`debug new colony ${BODY.id}`);
    expect(turn.reply).toContain('Founded a free colony');
    expect(turn.reply).toContain('marked as using debug commands');
    expect(turn.actions).toEqual([
      { type: 'DEBUG_SPAWN', payload: { kind: 'colony', bodyId: BODY.id } },
    ]);
    expect(game.state().colonies.map((colony) => colony.bodyId)).toContain(BODY.id);
    expect(game.state().credits).toBe(START.credits);
  });

  it('takes a profit share and refuses one out of range', () => {
    const game = play(START);
    expect(game.say(`dbg add colony ${BODY.id} 10%`).reply).toContain('10% profit share');
    expect(play(START).say(`debug new colony ${BODY.id} 40%`).reply).toContain('1% to 25%');
  });

  it('asks which body when the ship is not in orbit, and uses the orbit body when it is', () => {
    expect(play(START).say('debug new colony').reply).toContain('Which body?');
    const orbiting = play({ ...START, selectedBodyId: BODY.id });
    expect(orbiting.say('debug new colony').actions).toHaveLength(1);
  });

  it('names a system as the wrong thing, and a second colony as taken', () => {
    expect(play(START).say('debug new colony sol').reply).toContain('is a system');
    const game = play(START);
    game.say(`debug new colony ${BODY.id}`);
    expect(game.say(`debug new colony ${BODY.id}`).reply).toContain('already has a colony');
  });

  it('refuses a misspelt write with the line it would have run', () => {
    const turn = play(START).say(`debug spwan colony ${BODY.id}`);
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain('Did you mean');
    expect(turn.reply).toContain(`debug spawn colony ${BODY.id}`);
  });
});

describe('debug new freighter', () => {
  it('spawns a neutral freighter between two ports, or a hacked one', () => {
    const game = play(START);
    const neutral = game.say(`debug new freighter at ${PORT.id}`);
    expect(neutral.reply).toContain('neutral freighter');
    const hacked = game.say(`debug new freighter at ${PORT.id} hacked`);
    expect(hacked.reply).toContain('hacked freighter');
    const made = game.state().hackBots?.slice(-2) ?? [];
    expect(made.map((bot) => bot.id.startsWith('dbg-'))).toEqual([true, true]);
    expect(made.map((bot) => bot.hijacked)).toEqual([false, true]);
  });

  it('refuses a system without a spaceport and points at the port list', () => {
    const reply = play(START).say(`debug new freighter at ${NO_PORT.id}`).reply;
    expect(reply).toContain('has no spaceport');
    expect(reply).toContain('debug ls ports');
  });

  it('continues into a stage: the new freighter is the open result', () => {
    const turn = play(START).say(`debug new freighter at ${PORT.id} then note ships`);
    expect(turn.actions.map((action) => action.type)).toEqual(['DEBUG_SPAWN', 'NOTE_CREATE']);
  });
});

describe('debug new probe', () => {
  it('adds probes to the hold when no bearing is given', () => {
    const game = play(START);
    const turn = game.say('debug new probe 3 mk2');
    expect(turn.reply).toContain('Added 3 mk2 probes to the hold');
    expect(game.state().probes.recon_mk2).toBe(START.probes.recon_mk2 + 3);
  });

  it('launches one in flight from a system on a bearing', () => {
    const { systemId, direction } = launchable();
    const game = play(START);
    const turn = game.say(`debug new probe at ${systemId} ${direction}`);
    expect(turn.reply).toContain('Launched mk1 probe');
    expect(game.state().activeProbes).toHaveLength(1);
    expect(game.state().probes).toEqual(START.probes);
  });

  it('says why a probe cannot leave, and how to ask for the hold instead', () => {
    expect(play(START).say(`debug new probe at ${PORT.id}`).reply).toContain('needs a bearing');
    expect(play(START).say('debug new probe 3 north').reply).toContain('one at a time');
    expect(play(START).say('debug new probe 500').reply).toContain('At most 99');
    expect(play(START).say('debug new probe banana').reply).toContain('not a probe tier');
  });
});

describe('debug new pirate', () => {
  it('puts pirates on a lane by id, and on a lane named by its two ends', () => {
    const game = play(START);
    expect(game.say(`debug new pirate on ${LANE.id}`).reply).toContain('Pirates now hold');
    expect(game.state().universeEdges.find((edge) => edge.id === LANE.id)?.hasPirates).toBe(true);
    expect(game.say(`debug new pirate on ${LANE.id}`).reply).toContain('already has pirates');
    const ends = `${LANE.sourceId} to ${LANE.targetId}`;
    expect(play(START).say(`debug new pirate ${ends}`).actions).toHaveLength(1);
  });

  it('picks the first calm lane out of the ship when none is named', () => {
    const turn = play(START).say('debug new pirate');
    expect(turn.actions).toHaveLength(1);
    expect(play(START).say('debug new pirate on nowhere-lane').reply).toContain('No lane matches');
  });
});

describe('what cannot be made', () => {
  it('explains that contracts are found, not made, and asks which kind of fleet piece', () => {
    expect(play(START).say('debug new contract').reply).toContain('debug ls contracts top 1');
    expect(play(START).say('debug new npc').reply).toContain('probe');
    expect(play(START).say('debug new').reply).toContain('Make what?');
    expect(play(START).say('debug new banana').reply).toContain('I cannot make');
  });
});

describe('debug rm', () => {
  const withColony = (): ReturnType<typeof play> => {
    const game = play(START);
    game.say(`debug new colony ${BODY.id}`);
    return game;
  };

  it('asks first, and removes only after the player says yes', () => {
    const game = withColony();
    const asked = game.say(`debug rm colony ${BODY.id}`);
    expect(asked.pending).toBe(true);
    expect(asked.actions).toEqual([]);
    expect(asked.reply).toContain('Remove 1 colony');
    expect(game.state().colonies).toHaveLength(1);
    const done = game.confirm();
    expect(done.actions).toEqual([{ type: 'REMOVE_COLONY', payload: { bodyId: BODY.id } }]);
    expect(game.state().colonies).toHaveLength(0);
  });

  it('removes nothing when the player says no', () => {
    const game = withColony();
    game.say(`debug rm ${BODY.id}`);
    expect(game.cancel().actions).toEqual([]);
    expect(game.state().colonies).toHaveLength(1);
  });

  it('removes every row of the open result, after asking once', () => {
    const game = withColony();
    const before = game.state().hackBots?.length ?? 0;
    game.say(`debug new freighter at ${PORT.id}`);
    const asked = game.say('debug ls freighters named debug then rm');
    expect(asked.reply).toContain('Remove 1 freighter');
    expect(game.confirm().actions.map((action) => action.type)).toEqual(['DEBUG_REMOVE']);
    expect(game.state().hackBots).toHaveLength(before);
  });

  it('lets a bare rm work on the result that is already open', () => {
    const game = withColony();
    game.say('debug ls colonies');
    expect(game.say('debug rm').reply).toContain('Remove 1 colony');
  });

  it('removes a pirate from a lane without touching the lane', () => {
    const game = play(START);
    game.say(`debug new pirate on ${LANE.id}`);
    game.say(`debug rm pirate ${LANE.id}`);
    game.confirm();
    expect(game.state().universeEdges.find((edge) => edge.id === LANE.id)?.hasPirates).toBe(false);
  });

  it('refuses a stale offer instead of forcing it', () => {
    const game = withColony();
    game.say(`debug rm colony ${BODY.id}`);
    game.dispatch({ type: 'REMOVE_COLONY', payload: { bodyId: BODY.id } });
    expect(game.confirm().reply).toContain('already gone');
    expect(game.state().colonies).toHaveLength(0);
  });

  it('removes probes from the fleet list, and pirates from a list of lanes', () => {
    const { systemId, direction } = launchable();
    const game = play(START);
    game.say(`debug new probe at ${systemId} ${direction}`);
    expect(game.say('debug ls fleet named probe then rm').reply).toContain('Remove 1 probe');
    game.confirm();
    expect(game.state().activeProbes).toHaveLength(0);
    game.say(`debug new pirate on ${LANE.id}`);
    expect(game.say('debug ls lanes then rm').reply).toContain('pirated lane');
    game.confirm();
    expect(game.state().universeEdges.find((edge) => edge.id === LANE.id)?.hasPirates).toBe(false);
  });

  it('removes what a find turned up, by the kind of each row', () => {
    const game = withColony();
    expect(game.say(`debug find ${BODY.name} then rm`).reply).toContain('Remove 1 colony');
  });

  it('says a list of lanes with no pirates has nothing to remove', () => {
    const game = play(START);
    expect(game.say(`debug ls lanes in ${LANE.sourceId} then head 1 then rm`).reply).toContain(
      'none of them has pirates'
    );
  });

  it('says what it cannot do instead of guessing', () => {
    const game = withColony();
    expect(game.say('debug ls systems then rm').reply).toContain('“rm” works on');
    expect(game.say('debug ls colonies then rm then note').reply).toContain('last step');
    expect(play(START).say('debug rm').reply).toContain('There is no result');
    expect(game.say('debug rm colonies').reply).toContain('Remove which one?');
    expect(game.say('debug rm colony nosuchthing').reply).toContain('No colony matches');
    expect(game.say('debug ls colonies then note then rm').reply).toContain('only step');
  });
});

describe('debug set', () => {
  it('sets credits, energy and the bankruptcy limit', () => {
    const game = play(START);
    expect(game.say('debug set credits 5k').reply).toContain(
      `Credits ${String(START.credits)} to 5000`
    );
    expect(game.state().credits).toBe(5000);
    game.say('debug set energy 10');
    expect(game.state().currentEnergy).toBe(10);
    game.say('debug set energy max');
    expect(game.state().currentEnergy).toBe(START.maxEnergy);
    game.say('debug set bankruptcy -250');
    expect(game.state().bankruptcyCreditLimit).toBe(-250);
  });

  it('refuses a limit above the balance, and a word that is not a number', () => {
    expect(play(START).say('debug set bankruptcy 99999999').reply).toContain('end the run at once');
    expect(play(START).say('debug set credits lots').reply).toContain('not a number');
    expect(play(START).say('debug set').reply).toContain('Set what?');
    expect(play(START).say('debug set credits').reply).toContain('to what?');
    expect(play(START).say('debug set credits max').reply).toContain('not a number');
  });
});

describe('debug skip', () => {
  it('moves the clock forward and reports what changed', () => {
    const game = play(START);
    const turn = game.say('debug skip 2 hours');
    expect(turn.reply).toContain('Skipped 2h');
    expect(game.state().elapsedSeconds).toBe(START.elapsedSeconds + 7200);
  });

  it('reads compact and spoken lengths', () => {
    for (const [line, seconds] of [
      ['debug skip 1h30m', 5400],
      ['debug skip ten minutes', 600],
      ['debug wait an hour', 3600],
      ['debug skip half an hour', 1800],
      ['debug skip 90s', 90],
    ] as const) {
      const game = play(START);
      game.say(line);
      expect(game.state().elapsedSeconds).toBe(START.elapsedSeconds + seconds);
    }
  });

  it('refuses more than a week, and a length it cannot read', () => {
    expect(play(START).say('debug skip 8d').reply).toContain('at most');
    expect(play(START).say('debug skip soon').reply).toContain('Skip how long?');
    expect(play(START).say('debug skip 90').reply).toContain('Skip how long?');
  });
});

describe('player-facing wording', () => {
  it('never says NPC in anything a write prints', () => {
    const game = play(START);
    const lines = [
      `debug new colony ${BODY.id}`,
      `debug new freighter at ${PORT.id}`,
      'debug new probe 2',
      'debug new npc',
      'debug ls fleet then rm',
      'debug set credits 10',
      'debug skip 1m',
    ];
    for (const line of lines) expectNoNpcWord(game.say(line).reply);
  });
});
