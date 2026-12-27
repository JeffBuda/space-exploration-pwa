import { describe, expect, it } from 'vitest';
import { bigUniverse, talk } from '@/test/debugShellFixtures';
import { expectNoNpcWord } from '@/test/noNpcCopy';

const universe = bigUniverse();
const systemCount = Object.keys(universe.universeNodes).length;
const bodyCount = Object.values(universe.universeBodies).flat().length;
const firstName = Object.values(universe.universeNodes)
  .map((node) => node.name)
  .sort((a, b) => a.localeCompare(b))[0];
const rowsOf = (reply: string): string[] =>
  reply.split('\n').filter((line) => line.includes(' · '));

function replyTo(line: string): string {
  return talk(universe)(line).reply;
}

describe('every thing can be listed, with or without rows', () => {
  it.each([
    ['systems', `${String(systemCount)} systems:`],
    ['lanes', ' lanes:'],
    ['bodies', `${String(bodyCount)} bodies:`],
    ['elements', ' elements:'],
    ['ports', ' ports:'],
    ['contracts', ' contracts:'],
    ['goals', ' goals:'],
  ])('lists %s', (noun, header) => {
    const reply = replyTo(`debug ls ${noun}`);
    expect(reply).toContain(header);
    expect(rowsOf(reply).length).toBeGreaterThan(0);
  });

  it.each(['colonies', 'probes', 'freighters', 'fleet', 'pirates', 'notes', 'loans', 'ledger'])(
    'answers for %s even when there is nothing to list',
    (noun) => {
      const reply = replyTo(`debug ls ${noun}`);
      expect(reply.length).toBeGreaterThan(0);
      expect(reply).not.toMatch(/npc/i);
    }
  );

  it('lists the pirated lanes only', () => {
    const all = replyTo('debug ls lanes then count');
    const pirated = replyTo('debug ls pirated lanes then count');
    expect(Number.parseInt(pirated, 10)).toBeLessThan(Number.parseInt(all, 10));
  });

  it('counts with a bare answer', () => {
    expect(replyTo('debug count systems')).toBe(`${String(systemCount)} systems`);
    expect(replyTo('debug how many bodies')).toBe(`${String(bodyCount)} bodies`);
    expect(replyTo('debug ls systems | count')).toBe(`${String(systemCount)} systems`);
  });
});

describe('filters', () => {
  it('lists the bodies of one system, and is not fooled by the fog of war', () => {
    const reply = replyTo('debug ls bodies in sys-003');
    expect(rowsOf(reply)).toHaveLength(universe.universeBodies['sys-003'].length);
    expect(reply).toContain('sys-003:p0');
  });

  it('lists the systems that are unscanned, and the ones the ship has visited', () => {
    expect(replyTo('debug ls systems visited')).toContain('1 system:');
    expect(replyTo('debug ls systems unscanned then count')).toBe(
      `${String(systemCount - 1)} systems`
    );
  });

  it('lists systems within a number of hops of one', () => {
    const reply = replyTo('debug ls systems within 1 hop of sol');
    expect(reply).toContain('sol · Sol');
    expect(rowsOf(reply).length).toBeGreaterThan(1);
  });

  it('compares a field with where', () => {
    const reply = replyTo('debug ls lanes where ly>5');
    for (const line of rowsOf(reply)) {
      expect(Number(/ly=([\d.]+)/.exec(line)?.[1])).toBeGreaterThan(5);
    }
  });

  it.each([
    ['debug ls lanes where ly over 5', 'debug ls lanes where ly>5'],
    ['debug ls lanes where ly under 5', 'debug ls lanes where ly<5'],
    ['debug ls lanes where ly is less than 5', 'debug ls lanes where ly<5'],
    ['debug ls lanes where ly more than 5 and ly below 9', 'debug ls lanes where ly>5 and ly<9'],
  ])('reads the spoken comparison in "%s"', (spoken, symbols) => {
    expect(replyTo(spoken)).toBe(replyTo(symbols));
  });

  it('refuses a comparison it cannot read, naming it', () => {
    expect(replyTo('debug ls lanes where ly')).toContain("I can't read “ly”.");
  });

  it('matches the name text', () => {
    expect(replyTo('debug ls systems named curie')).toContain('Curie');
    expect(replyTo('debug ls systems grep curie')).toContain('Curie');
  });

  it('lists bodies that hold an element', () => {
    const reply = replyTo('debug ls bodies with gold');
    expect(reply).toContain('minables=');
    for (const line of rowsOf(reply)) expect(line).toContain('Au');
  });

  it('says what it cannot filter by instead of ignoring the filter', () => {
    expect(replyTo('debug ls systems where nonsense>3')).toMatch(/nonsense/);
  });

  it('lists contracts leaving a port, and sorted by pay', () => {
    const reply = replyTo('debug ls contracts from sol sort pay desc');
    const pays = rowsOf(reply).map((line) => Number(/pay=(\d+)/.exec(line)?.[1]));
    expect(pays).toEqual([...pays].sort((a, b) => b - a));
  });
});

describe('stages', () => {
  it('takes the head and the tail of a list', () => {
    expect(rowsOf(replyTo('debug ls systems head 2'))).toHaveLength(2);
    const tail = rowsOf(replyTo('debug ls systems tail 2'));
    expect(tail).toHaveLength(2);
    expect(tail[1]).toContain(`sys-0${String(systemCount - 1)}`);
  });

  it('reverses and sorts', () => {
    expect(rowsOf(replyTo('debug ls systems reverse top 1'))[0]).toContain(
      `sys-0${String(systemCount - 1)}`
    );
    expect(rowsOf(replyTo('debug ls systems sort name top 1'))[0]).toContain(firstName);
  });

  it('chooses the columns to show', () => {
    const reply = replyTo('debug ls systems top 2 then fields port');
    expect(reply).toContain('sol · Sol · port=yes');
    expect(reply).not.toContain('bodies=');
  });

  it('shows every field of one record with cat', () => {
    const reply = replyTo('debug cat system sol');
    expect(reply).toContain('sol · Sol');
    expect(reply).toContain('  port: yes');
  });

  it('shows every field of each row of a result with a cat stage', () => {
    expect(replyTo('debug ls systems top 2 | cat')).toContain('  bodies: ');
  });

  it('tells the player which thing it could not find', () => {
    expect(replyTo('debug cat system nowhere')).toContain('No system matches “nowhere”.');
  });

  it('explains a stage it does not know', () => {
    expect(replyTo('debug ls systems | frobnicate')).toContain(
      "I don't know the stage “frobnicate”."
    );
  });
});

describe('spelling in a whole line', () => {
  it('reads a misspelt thing and says so', () => {
    const reply = replyTo('debug ls colnies');
    expect(reply).toContain('I took “colnies” to mean colonies.');
    expectNoNpcWord(reply);
  });

  it('accepts alternative forms for the same list', () => {
    const expected = replyTo('debug ls systems top 3');
    for (const line of [
      'dbg list stars first 3',
      'debug show nodes | head 3',
      'Debug enumerate systems then top three',
    ]) {
      expect(replyTo(line), line).toBe(expected);
    }
  });
});
