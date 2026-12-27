import { describe, expect, it } from 'vitest';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { gameReducer } from '@/game/gameReducer';
import { expectNoNpcWord } from '@/test/noNpcCopy';
import { bigUniverse, replyOf, sector, talk } from '@/test/debugShellFixtures';
import { resolveDebugLine } from '../copilotDebugParser';
import { parseCopilotCommand } from '../shipCopilotParser';

function freighter(overrides: Partial<HackBotRecord>): HackBotRecord {
  return {
    ...createSeededHackBot({
      id: 'bot-1',
      name: 'Freighter One',
      archetype: 'arbitrage',
      seqId: 1,
      route: ['sol', 'tesla'],
      firstTurnAtSeconds: 0,
      homePortId: 'sol',
      awayPortId: 'tesla',
      symbol: 'ORE',
      dummyAccountLabel: 'ACCT-ABC-904',
      batchQty: 5,
    }),
    ...overrides,
  };
}

describe('which chat lines the debug shell claims', () => {
  it.each([
    'debug freighters',
    'Debug bots',
    'dbg ls systems then head 2',
    'debug',
    'debug move ghost',
    'debug ls systems then note',
  ])('reads "%s" as a debug command carrying the line', (input) => {
    expect(parseCopilotCommand(input, sector())?.command).toEqual({
      kind: 'debug',
      line: input.trim(),
    });
  });

  it.each(['debugging the mining run', 'how do i debug this', 'is debug mode on'])(
    'leaves "%s" to the ordinary parser',
    (input) => {
      expect(resolveDebugLine(input)).toBeNull();
      expect(parseCopilotCommand(input, sector())?.command ?? null).not.toMatchObject({
        kind: 'debug',
      });
    }
  );
});

describe('debug find', () => {
  it('lists the bodies that hold an element, even in a system the ship never revealed', () => {
    const text = replyOf('debug find gold');
    expect(text).toContain('1 body holding Gold (Au):');
    expect(text).toContain('ghost-1 · Ghost Prime · system=ghost');
    expect(text).not.toContain('Ghost Two');
  });

  it.each(['debug where is Au', 'debug list gold', 'debug find unscanned bodies with gold'])(
    'answers "%s" with the bodies that hold it',
    (input) => {
      expect(replyOf(input)).toContain('ghost-1 · Ghost Prime');
    }
  );

  it('lists the systems that hold an element when asked for systems', () => {
    expect(replyOf('debug systems with gold')).toContain('ghost · Ghost');
  });

  it('says so when nothing holds the element, and asks when no element is named', () => {
    expect(replyOf('debug find uranium')).toContain('No bodies holding Uranium (U) found.');
    expect(replyOf('debug find')).toContain('Find what?');
    expect(replyOf('debug find zzzzzzqq')).toContain('No matches found.');
  });

  it('is a read: it asks nothing and changes nothing', () => {
    const turn = talk(sector())('debug find iron');
    expect(turn.pending).toBe(false);
    expect(turn.actions).toEqual([]);
  });
});

describe('freighters and the fleet', () => {
  const docked = freighter({ id: 'bot-1', nodeId: 'sol', hijacked: true });
  const flying = freighter({
    id: 'bot-2',
    name: 'Freighter Two',
    seqId: 2,
    nodeId: 'kepler-186',
    leg: { toNodeId: 'ghost', arriveAtSeconds: 125 },
  });
  const state = sector({ hackBots: [docked, flying], elapsedSeconds: 5 });

  it('lists every freighter with the ids of the systems it is at or between', () => {
    const text = replyOf('debug freighters', state);
    expect(text).toContain('2 freighters:');
    expect(text).toContain('bot-1 · Freighter One · hacked=yes status=active state=docked at=sol');
    expect(text).toContain(
      'bot-2 · Freighter Two · hacked=no status=active state=flying at=kepler-186>ghost'
    );
    expectNoNpcWord(text);
  });

  it('keeps probes and freighters together under "fleet" and never prints the word NPC', () => {
    const text = replyOf('debug ls npcs', state);
    expect(text).toContain('2 probes and freighters:');
    expectNoNpcWord(text);
    expect(replyOf('debug help')).not.toMatch(/npc/i);
    expect(replyOf('debug help nouns')).not.toMatch(/npc/i);
  });

  it('says so when there are none', () => {
    expect(replyOf('debug freighters')).toContain('No freighters found.');
  });
});

describe('colonies', () => {
  const state = sector({
    colonies: [
      { bodyId: 'ghost-1', profitSharePct: 7, establishedAtElapsedSeconds: 0, totalProfitCr: 0 },
    ],
    colonyEstablishments: [
      { bodyId: 'sol-earth', progressSeconds: 10, establishedAtElapsedSeconds: 0 },
    ],
  });

  it('lists active and building colonies with the system and share', () => {
    const text = replyOf('debug colonies', state);
    expect(text).toContain('2 colonies:');
    expect(text).toContain('ghost-1 · Ghost Prime · system=ghost state=active share=7');
    expect(text).toContain('sol-earth · Earth · system=sol state=building');
  });

  it('filters by state word', () => {
    const text = replyOf('debug ls colonies building', state);
    expect(text).toContain('1 colony:');
    expect(text).toContain('sol-earth');
    expect(text).not.toContain('ghost-1');
  });
});

describe('debug move', () => {
  it.each([
    ['debug move ghost', 'ghost'],
    ['debug move to Kepler-186', 'kepler-186'],
    ['debug teleport tesla', 'tesla'],
    ['debug move player to ghost', 'ghost'],
    ['debug move earth', 'sol-earth'],
    ['debug move luna in sol', 'sol-luna'],
    ['debug move Ghost Two at ghost', 'ghost-2'],
    ['debug move sol-luna', 'sol-luna'],
  ])('reads "%s" as a move to %s', (input, placeId) => {
    const turn = talk(sector())(input);
    expect(turn.actions).toEqual([{ type: 'DEBUG_MOVE_PLAYER', payload: { placeId } }]);
  });

  it('runs at once and carries the ship to a system it has never revealed', () => {
    const state = sector();
    const turn = talk(state)('debug move ghost');
    expect(turn.pending).toBe(false);
    const moved = turn.actions.reduce(gameReducer, state);
    expect(moved.currentLocationId).toBe('ghost');
    expect(moved.revealedNodeIds).toContain('ghost');
  });

  it('puts the ship in orbit of a body named with its system', () => {
    const state = sector();
    const moved = talk(state)('debug move ghost two in ghost').actions.reduce(gameReducer, state);
    expect(moved.gamePhase).toBe('ORBITING_BODY');
    expect(moved.selectedBodyId).toBe('ghost-2');
  });

  it('tells the player where it went and that the run is marked', () => {
    const text = replyOf('debug move earth');
    expect(text).toContain('Moved to Earth (sol-earth) in Sol (sol), in orbit.');
    expect(text).toContain('marked as using debug commands');
  });

  it('asks where when no place is given', () => {
    expect(replyOf('debug move')).toContain('Where to?');
    expect(replyOf('debug move to the')).toContain('Where to?');
  });

  it('never teleports on a typo: it suggests the place instead', () => {
    const turn = talk(sector())('debug move keplr-186');
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain('Did you mean Kepler-186 (kepler-186)?');
  });

  it('refuses a misspelt command word on a write, and says what it would have run', () => {
    const turn = talk(sector())('debug moev kepler-186');
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain('Did you mean “debug move kepler-186”?');
  });

  it('asks for an id when a name fits several places', () => {
    const base = sector();
    const state = sector({
      universeNodes: {
        ...base.universeNodes,
        'kepler-22': { ...base.universeNodes['kepler-186'], id: 'kepler-22', name: 'Kepler-22' },
      },
    });
    const text = replyOf('debug move kepler', state);
    expect(text).toContain('matches several places');
    expect(text).toContain('Kepler-186 (kepler-186)');
    expect(text).toContain('Kepler-22 (kepler-22)');
  });

  it('refuses where the ship cannot be lifted, and where it already is', () => {
    const turn = talk(sector({ gamePhase: 'INSTALL_GATE' }))('debug move ghost');
    expect(turn.actions).toEqual([]);
    expect(turn.reply).toContain('cannot be moved from here');
    expect(turn.reply).not.toContain('You can say:');
    expect(replyOf('debug move sol')).toContain('You are already at Sol (sol).');
  });

  it('is never run by a question, a negation or a condition', () => {
    for (const input of [
      'can you debug move ghost?',
      "don't debug move ghost",
      'if i have energy debug move ghost',
    ]) {
      expect(talk(sector())(input).actions, input).toEqual([]);
    }
  });
});

describe('help', () => {
  it('lists the verbs, the stages and where to read more', () => {
    const text = replyOf('debug help');
    for (const phrase of [
      'debug ls <thing>',
      'debug find',
      'then note',
      'then copy',
      'debug help nouns',
    ]) {
      expect(text).toContain(phrase);
    }
  });

  it.each([
    ['debug help nouns', 'Things you can list'],
    ['debug help filters', 'Filters go after the thing'],
    ['debug help stages', 'Stages'],
    ['debug help examples', 'Examples'],
    ['debug', 'Debug shell.'],
  ])('answers "%s"', (input, expected) => {
    expect(replyOf(input)).toContain(expected);
  });
});

describe('paging through a long result', () => {
  it('shows 15 rows with a footer, and more, prev and page N move through it', () => {
    const say = talk(bigUniverse());
    const first = say('debug ls systems').reply;
    expect(first).toContain('54 systems:');
    expect(first).toContain('Rows 1 to 15 of 54. Say "more" for the next page.');
    expect(first).toContain('sol · Sol');
    const second = say('more').reply;
    expect(second).toContain('Rows 16 to 30 of 54.');
    expect(second).toContain('"prev" goes back.');
    expect(second).not.toContain('sol · Sol');
    expect(say('prev').reply).toContain('Rows 1 to 15 of 54.');
    expect(say('page 4').reply).toContain('Rows 46 to 54 of 54. That is the end.');
  });

  it('answers a bare "more" only while a result is open', () => {
    const say = talk(bigUniverse());
    expect(say('more').reply).not.toContain('Rows');
    say('debug ls systems');
    expect(say('more').reply).toContain('Rows 16 to 30 of 54.');
  });

  it('pages with the long forms too', () => {
    const say = talk(bigUniverse());
    say('debug ls systems');
    expect(say('debug more').reply).toContain('Rows 16 to 30');
    expect(say('debug page 1').reply).toContain('Rows 1 to 15');
  });
});

describe('exporting a result', () => {
  it('saves the whole result, not just the page on screen, as a note with a header line', () => {
    const turn = talk(bigUniverse())('debug ls systems then note all systems');
    const [action] = turn.actions;
    expect(action).toMatchObject({ type: 'NOTE_CREATE', payload: { title: 'all systems' } });
    const body = action.type === 'NOTE_CREATE' ? (action.payload?.body ?? '') : '';
    expect(body.split('\n')[0]).toMatch(
      /^# debug ls systems then note all systems · seed debug-shell · 2026-12-\d\dT.* · 54 rows$/
    );
    expect(body.split('\n')).toHaveLength(55);
    expect(turn.reply).toContain('Saved 54 rows to a new note called “all systems”.');
  });

  it('gives the note a default title', () => {
    const turn = talk(bigUniverse())('debug ls lanes then head 2 then note');
    expect(turn.actions[0]).toMatchObject({
      type: 'NOTE_CREATE',
      payload: { title: expect.stringContaining('ls lanes') as string },
    });
  });

  it('copies the whole result to the clipboard text, and changes nothing in the game', () => {
    const turn = talk(bigUniverse())('debug ls systems | copy');
    expect(turn.actions).toEqual([]);
    expect(turn.copyText?.split('\n')).toHaveLength(55);
    expect(turn.reply).toContain('Copying 54 rows to the clipboard.');
  });

  it('exports the result that is open when the stage comes on its own line', () => {
    const say = talk(bigUniverse());
    say('debug ls systems top 3');
    const turn = say('debug note three systems');
    expect(turn.actions[0]).toMatchObject({
      type: 'NOTE_CREATE',
      payload: { title: 'three systems' },
    });
  });

  it.each(['debug to note my list', 'debug new note my list'])(
    'reads "%s" as a note called "my list"',
    (line) => {
      const say = talk(bigUniverse());
      say('debug ls ports');
      expect(say(line).actions[0]).toMatchObject({
        type: 'NOTE_CREATE',
        payload: { title: 'my list' },
      });
    }
  );

  it.each([
    'debug ls ports | to clipboard',
    'debug ls ports then copy',
    'debug ls ports > to buffer',
  ])('copies for "%s"', (line) => {
    expect(talk(bigUniverse())(line).copyText).toContain('# ');
  });

  it('has nothing to export from an empty result', () => {
    expect(replyOf('debug ls freighters then copy')).toContain('There are no rows to copy.');
  });
});

describe('travelling to where something is', () => {
  it('moves to the origin port of the listed contract, then docks', () => {
    const state = bigUniverse({ currentLocationId: 'sys-005' });
    const say = talk(state);
    const turn = say('debug ls contracts from sol top 1 then move then dock');
    expect(turn.actions.map((action) => action.type)).toEqual([
      'DEBUG_MOVE_PLAYER',
      'ENTER_SPACEPORT',
    ]);
    expect(turn.reply).toContain('Moved to Sol (sol)');
    expect(turn.reply).toContain('Docked at Sol');
  });

  it('moves to the destination of the listed contract with "move dest"', () => {
    const turn = talk(bigUniverse())('debug ls contracts from sol top 1 then move dest');
    expect(turn.actions).toHaveLength(1);
    expect(turn.actions[0]).toMatchObject({ type: 'DEBUG_MOVE_PLAYER' });
  });

  it('moves to row N of the result that is open', () => {
    const say = talk(bigUniverse());
    say('debug ls systems');
    const turn = say('debug move 2');
    expect(turn.actions).toEqual([{ type: 'DEBUG_MOVE_PLAYER', payload: { placeId: 'sys-001' } }]);
  });

  it('says so when there is no such row', () => {
    const say = talk(bigUniverse());
    say('debug ls systems top 3');
    expect(say('debug move 9').reply).toContain('There is no row 9.');
  });
});
