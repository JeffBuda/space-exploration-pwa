import { describe, expect, it } from 'vitest';
import { sector } from '@/test/debugShellFixtures';
import { isDebugLine } from '../debugLine';
import { parseDebugLine, writesGame } from './parse';
import type { DebugPipeline, ParsedDebug } from './types';

function parsed(line: string): ParsedDebug {
  const result = parseDebugLine(line, sector());
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const pipelineOf = (line: string): DebugPipeline => parsed(line).pipeline;

describe('which lines are debug lines', () => {
  it.each(['debug', 'Debug ls systems', 'dbg ls bodies', '  DBG count colonies'])(
    'claims "%s"',
    (line) => {
      expect(isDebugLine(line)).toBe(true);
    }
  );

  it.each(['debugging the mining run', 'how do i debug this', 'is debug mode on', 'dbgx ls', ''])(
    'leaves "%s" to the ordinary parser',
    (line) => {
      expect(isDebugLine(line)).toBe(false);
    }
  );
});

describe('the list verbs and the nouns they take', () => {
  it.each([
    ['debug ls systems', 'systems'],
    ['debug list nodes', 'systems'],
    ['debug show stars', 'systems'],
    ['debug dump edges', 'lanes'],
    ['debug enumerate hyperlanes', 'lanes'],
    ['dbg ls bodies', 'bodies'],
    ['debug ls ports', 'ports'],
    ['debug ls markets', 'ports'],
    ['debug ls drones', 'probes'],
    ['debug ls bots', 'freighters'],
    ['debug haulers', 'freighters'],
    ['debug ls npcs', 'fleet'],
    ['debug ls jobs', 'contracts'],
    ['debug colonies', 'colonies'],
    ['debug ls achievements', 'goals'],
  ])('reads "%s" as a list of %s', (line, noun) => {
    expect(pipelineOf(line).source).toMatchObject({ kind: 'list', noun });
  });

  it('reads planets and moons as bodies of that kind', () => {
    expect(pipelineOf('debug ls planets').source).toMatchObject({ kind: 'list', noun: 'bodies' });
    expect(pipelineOf('debug ls moons').source).toMatchObject({ kind: 'list', noun: 'bodies' });
  });

  it('lets the last noun win when a line names several', () => {
    expect(pipelineOf('debug which systems have colonies?').source).toMatchObject({
      noun: 'colonies',
    });
  });
});

describe('find and where is', () => {
  it.each(['debug find gold', 'debug where is Au', 'debug systems with gold', 'debug list gold'])(
    'reads "%s" as a search for gold',
    (line) => {
      expect(pipelineOf(line).source.kind).toMatch(/find|list/);
    }
  );

  it('asks for something to find', () => {
    expect(parseDebugLine('debug find', sector())).toMatchObject({ ok: false });
  });
});

describe('stages and their joiners', () => {
  const ops = (line: string): readonly string[] => pipelineOf(line).stages.map((stage) => stage.op);

  it.each([
    'debug ls systems | head 3 | note',
    'debug ls systems then head 3 then note',
    'debug ls systems > head 3 > note',
    'debug ls systems top 3 then note',
  ])('splits "%s" into a list, a head and a note', (line) => {
    expect(ops(line)).toEqual(['head', 'note']);
  });

  it('reads spoken numbers', () => {
    expect(pipelineOf('debug ls systems top five').stages).toEqual([{ op: 'head', n: 5 }]);
    expect(pipelineOf('debug ls systems tail twenty five').stages).toEqual([{ op: 'tail', n: 25 }]);
  });

  it('treats top as head and last as tail', () => {
    expect(pipelineOf('debug ls systems first 2').stages).toEqual([{ op: 'head', n: 2 }]);
    expect(pipelineOf('debug ls systems last 2').stages).toEqual([{ op: 'tail', n: 2 }]);
  });

  it('keeps a spaced > that is not before a stage word as plain text', () => {
    expect(ops('debug ls lanes where ly > 3')).toEqual([]);
  });
});

describe('spelling', () => {
  it('fixes a misspelt noun and says what it took it to mean', () => {
    const result = parsed('debug ls colnies');
    expect(result.pipeline.source).toMatchObject({ kind: 'list', noun: 'colonies' });
    expect(result.corrections).toEqual([{ typed: 'colnies', meant: 'colonies' }]);
  });

  it('fixes a misspelt verb', () => {
    const result = parsed('debug lisst systems');
    expect(result.pipeline.source).toMatchObject({ kind: 'list', noun: 'systems' });
    expect(result.corrections).toEqual([{ typed: 'lisst', meant: 'list' }]);
  });

  it('does not take the name of an element or a system for a typo', () => {
    expect(parsed('debug find iron').corrections).toEqual([]);
    expect(parsed('debug ls bodies in kepler-186').corrections).toEqual([]);
  });

  it('reads a read with a typo, and refuses a write with one', () => {
    expect(parseDebugLine('debug ls colnies', sector())).toMatchObject({ ok: true });
    const refused = parseDebugLine('debug moev kepler-186', sector());
    expect(refused).toMatchObject({ ok: false });
    expect(refused.ok ? '' : refused.error).toContain('Did you mean “debug move kepler-186”?');
  });

  it('runs a write that is spelt exactly', () => {
    expect(parseDebugLine('debug move kepler-186', sector())).toMatchObject({ ok: true });
  });
});

describe('which lines write to the game', () => {
  it.each([
    ['debug move kepler-186', true],
    ['debug ls systems then head 1 then move', true],
    ['debug ls ports then dock', true],
    ['debug ls systems then note', true],
    ['debug ls systems', false],
    ['debug ls systems then copy', false],
    ['debug ls systems then head 2', false],
    ['debug cat system sol', false],
  ])('"%s" writes: %s', (line, writes) => {
    expect(writesGame(pipelineOf(line))).toBe(writes);
  });
});
