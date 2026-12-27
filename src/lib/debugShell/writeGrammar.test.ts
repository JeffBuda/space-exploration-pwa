import { describe, expect, it } from 'vitest';
import { sector } from '@/test/debugShellFixtures';
import { parseDebugLine, writesGame } from './parse';
import { parseDuration } from './duration';
import { tokenize } from './tokens';
import type { DebugPipeline, WriteCommand } from './types';

function pipelineOf(line: string): DebugPipeline {
  const result = parseDebugLine(line, sector());
  if (!result.ok) throw new Error(result.error);
  return result.value.pipeline;
}

function writeOf(line: string): WriteCommand {
  const { source } = pipelineOf(line);
  if (source.kind !== 'write') throw new Error(`not a write: ${line}`);
  return source.write;
}

const errorOf = (line: string): string => {
  const result = parseDebugLine(line, sector());
  return result.ok ? '' : result.error;
};

describe('make verbs and the pieces they name', () => {
  it.each(['new', 'add', 'spawn', 'create', 'make'])(
    'reads "%s colony earth" as a colony',
    (verb) => {
      expect(writeOf(`debug ${verb} colony earth`)).toEqual({
        cmd: 'colony',
        body: 'earth',
        sharePct: null,
      });
    }
  );

  it.each([
    ['debug new colony earth 5%', 5],
    ['debug new colony earth 5 percent', 5],
    ['debug new colony earth share 7', 7],
    ['debug new colony on earth 12pct', 12],
  ])('reads the share in "%s"', (line, pct) => {
    expect(writeOf(line)).toMatchObject({ cmd: 'colony', body: 'earth', sharePct: pct });
  });

  it('reads the ports and the hacked flag of a freighter in any order', () => {
    expect(writeOf('debug new freighter at sol to tesla hacked')).toEqual({
      cmd: 'freighter',
      home: 'sol',
      away: 'tesla',
      hacked: true,
    });
    expect(writeOf('debug new freighter')).toMatchObject({ home: '', away: '', hacked: false });
    expect(writeOf('debug spawn neutral freighter from sol')).toMatchObject({ home: 'sol' });
  });

  it('reads a probe count, a tier and a bearing', () => {
    expect(writeOf('debug new probe 3 mk2')).toMatchObject({
      count: 3,
      tier: 'recon_mk2',
      bearing: null,
    });
    expect(writeOf('debug new probe at sol NE')).toMatchObject({ system: 'sol', bearing: 'NE' });
    expect(writeOf('debug new probe north')).toMatchObject({ bearing: 'N' });
    expect(writeOf('debug new probe three')).toMatchObject({ count: 3 });
    expect(writeOf('debug add drone mk3 southwest')).toMatchObject({
      tier: 'recon_mk3',
      bearing: 'SW',
    });
  });

  it('reads a lane for a pirate, with or without the word lane', () => {
    expect(writeOf('debug new pirate on lane e-sol-kepler')).toEqual({
      cmd: 'pirate',
      lane: 'e-sol-kepler',
    });
    expect(writeOf('debug new pirate sol to kepler-186')).toMatchObject({
      lane: 'sol to kepler-186',
    });
  });

  it('keeps "new note" an export, not a make', () => {
    expect(pipelineOf('debug ls systems then new note').stages.at(-1)).toMatchObject({
      op: 'note',
    });
    expect(pipelineOf('debug new note my title').stages).toEqual([
      { op: 'note', title: 'my title' },
    ]);
  });
});

describe('remove, set and skip', () => {
  it('reads a named piece, a typed id list and a bare rm', () => {
    expect(writeOf('debug rm colony earth')).toEqual({
      cmd: 'remove',
      ref: 'earth',
      noun: 'colonies',
    });
    expect(writeOf('debug delete earth')).toEqual({ cmd: 'remove', ref: 'earth', noun: null });
    expect(writeOf('debug rm colony:sol-earth probe:p-1')).toEqual({
      cmd: 'removeIds',
      targets: [
        { kind: 'colony', id: 'sol-earth' },
        { kind: 'probe', id: 'p-1' },
      ],
    });
    expect(pipelineOf('debug rm')).toEqual({ source: { kind: 'view' }, stages: [{ op: 'rm' }] });
    expect(pipelineOf('debug ls colonies then rm').stages).toEqual([{ op: 'rm' }]);
  });

  it('refuses a mixed id list and says what to give', () => {
    expect(errorOf('debug rm colony:sol-earth earth')).toContain('kind:id');
    expect(errorOf('debug rm colony')).toContain('Remove which one?');
  });

  it.each([
    ['debug set credits 5000', 'credits', 5000],
    ['debug set money 5k', 'credits', 5000],
    ['debug set credits 2m', 'credits', 2_000_000],
    ['debug set bankruptcy limit -250', 'bankruptcy', -250],
    ['debug set energy to 40', 'energy', 40],
    ['debug set energy to ten', 'energy', 10],
  ])('reads "%s"', (line, setting, value) => {
    expect(writeOf(line)).toEqual({ cmd: 'set', setting, value });
  });

  it('reads energy max, and refuses max for anything else', () => {
    expect(writeOf('debug set energy full')).toEqual({
      cmd: 'set',
      setting: 'energy',
      value: 'max',
    });
    expect(errorOf('debug set credits full')).toContain('not a number');
  });

  it('reads a length of time after skip, wait, advance or ff', () => {
    for (const verb of ['skip', 'wait', 'advance', 'ff']) {
      expect(writeOf(`debug ${verb} 10m`)).toEqual({ cmd: 'skip', seconds: 600 });
    }
    expect(errorOf('debug skip')).toContain('Skip how long?');
  });
});

describe('which lines change the game', () => {
  it.each([
    'debug new colony earth',
    'debug rm colony earth',
    'debug ls colonies then rm',
    'debug set credits 5',
    'debug skip 5m',
  ])('counts "%s" as a write', (line) => {
    expect(writesGame(pipelineOf(line))).toBe(true);
  });

  it('refuses a misspelt make or remove with the line it would have run', () => {
    expect(errorOf('debug spwan colony earth')).toContain(
      'Did you mean “debug spawn colony earth”'
    );
    expect(errorOf('debug delte colony earth')).toContain(
      'Did you mean “debug delete colony earth”'
    );
    expect(errorOf('debug new colnies earth')).toContain('Did you mean');
  });

  it('keeps rm last, since it asks before it acts', () => {
    expect(errorOf('debug ls colonies then rm then head 1')).toContain('last step');
  });
});

describe('lengths of time', () => {
  const seconds = (text: string): number | null => parseDuration(tokenize(text));

  it.each([
    ['90', null],
    ['90s', 90],
    ['10 minutes', 600],
    ['2 hours', 7200],
    ['1h30m', 5400],
    ['an hour', 3600],
    ['a day', 86400],
    ['half an hour', 1800],
    ['2 hours and 30 minutes', 9000],
    ['for ten minutes', 600],
    ['soon', null],
    ['10 parsecs', null],
    ['half', null],
    ['0s', null],
  ])('reads "%s" as %s seconds', (text, expected) => {
    expect(seconds(text)).toBe(expected);
  });
});
