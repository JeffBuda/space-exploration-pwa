import { describe, expect, it } from 'vitest';
import { runPyBot } from '../../../tests/pybot/support/fuzzTarget.ts';
import { generateProgram } from './generator.mjs';

const SAMPLE = 300;
const programs = Array.from({ length: SAMPLE }, (_, index) => generateProgram(7, index));
const everything = programs.join('\n');

/** Construct families the generator must emit; each is an independent regex over the source (S2-7 charter). */
const FAMILIES = {
  'while loop': /^\s*while .*:$/m,
  'for over range': /^\s*for \w+ in range\(/m,
  'for over a collection': /^\s*for \w+ in [lmw]\d:$/m,
  'enumerate or zip': /for \w+(, \w+)? in (enumerate|zip)\(/m,
  break: /^\s*break$/m,
  continue: /^\s*continue$/m,
  'elif and else': /^\s*elif .*:$/m,
  'helper def': /^def h\d\(/m,
  'list method': /\.(append|pop|insert|extend|remove|sort|reverse)\(/m,
  'dict method': /\.(get|setdefault|update|pop|keys|values|items)\(/m,
  'dict item assignment': /^\s*m\d\[.+\] = /m,
  'string method': /\.(upper|lower|strip|replace|split|join|startswith|endswith)\(/m,
  'float arithmetic': /\d\.\d/m,
  'chained comparison': /-?\d+ < \w+\d? < /m,
  'tuple unpacking': /^\s*\w+, \w+ = /m,
  'builtin call': /\b(len|sorted|sum|min|max|abs|round|int|float|str|any|all)\(/m,
  print: /^\s*print\(/m,
  'math module': /math\.\w+/m,
};

/** A bare collection name (l0, m1, w0, t0): the name itself, not a read through it (no `[`, `.` or `(` after it). */
const BARE_NAME = '[lmwt]\\d(?![\\w.(\\[])';

/** `x = l0`: a name bound to a collection. */
const bindsBare = (line) => new RegExp(`^\\s*\\w+ = ${BARE_NAME}\\s*$`).test(line);

/** `l0.append(l1)`, `m0.update({'k': l1})`: a collection stored in another. Reading through a name (`len(l1)`) is fine. */
const storesBare = (line) =>
  new RegExp(
    `\\.(append|insert|extend|update|setdefault)\\((?:[^()]*?[ ,\\[{:])?${BARE_NAME}`
  ).test(line);

/** `return l0`, `return (n0, l0)`: a collection returned by name. `return (sorted(l0))` returns a new list, so it passes. */
const returnsBare = (line) =>
  /^\s*return\b/.test(line) &&
  new RegExp(`(return \\(|, )${BARE_NAME}\\s*[,)]|return ${BARE_NAME}\\s*$`).test(line);

const lines = everything.split('\n');

describe('generator: reproducible from a seed and an index (S2-7)', () => {
  it('gives the same program for the same seed and index', () => {
    expect(generateProgram(7, 41)).toBe(generateProgram(7, 41));
  });

  it('gives different programs for different indices', () => {
    const distinct = new Set(programs);
    expect(distinct.size).toBeGreaterThan(SAMPLE * 0.95);
  });

  it('gives different programs for different seeds at the same index', () => {
    expect(generateProgram(7, 5)).not.toBe(generateProgram(8, 5));
  });
});

describe('generator: every program is one Check accepts (PB-040, PB-042, PB-133)', () => {
  it.each(programs.map((source, index) => [index, source]))(
    'program %i is accepted and runs without a refusal',
    (_index, source) => {
      expect(runPyBot(source).status).not.toBe('refused');
    }
  );

  it('defines main with no parameters in every program', () => {
    expect(programs.every((source) => /^def main\(\):$/m.test(source))).toBe(true);
  });
});

describe('generator: constructs of every family appear in a sample (S2-7 coverage)', () => {
  it.each(Object.entries(FAMILIES))('emits %s', (_name, pattern) => {
    expect(pattern.test(everything)).toBe(true);
  });
});

describe('generator: no collection aliasing shape (PB-125, PB-126; aliasing is S2-8)', () => {
  it('never binds a bare collection name to another name', () => {
    expect(lines.some(bindsBare)).toBe(false);
  });

  it('never stores a bare collection name in another collection', () => {
    expect(lines.some(storesBare)).toBe(false);
  });

  it('never returns a bare collection name', () => {
    expect(lines.some(returnsBare)).toBe(false);
  });

  it('recognises each aliasing shape, so the three rules above can fail', () => {
    expect(bindsBare('    y = l0')).toBe(true);
    expect(storesBare('    l0.append(l1)')).toBe(true);
    expect(storesBare("    m0.update({'k': l1})")).toBe(true);
    expect(returnsBare('    return (n0, l1)')).toBe(true);
  });

  it('accepts the reads the generator does emit through a collection name', () => {
    expect(bindsBare('    y = l0[0]')).toBe(false);
    expect(storesBare('    l0.append(len(l1))')).toBe(false);
    expect(returnsBare('    return (n0, sorted(l1))')).toBe(false);
  });
});

describe('generator: a collection is never changed inside a loop over a collection (LANGUAGE.md section 3)', () => {
  /** The lines of every block that opens with a `for` over a bare collection name (`for x0 in l0:`). */
  const collectionLoopBodies = (source) => {
    const all = source.split('\n');
    return all.flatMap((line, index) => {
      const header = /^(\s*)for \S+ in (?:enumerate\()?(?:zip\()?(?:reversed\()?([lmwt]\d)\b/.exec(
        line
      );
      if (!header) return [];
      const depth = header[1].length;
      const body = [];
      for (let next = index + 1; next < all.length; next += 1) {
        const text = all[next];
        if (text.trim() !== '' && text.length - text.trimStart().length <= depth) break;
        body.push(text);
      }
      return body;
    });
  };

  it('keeps every body of a loop over a collection free of collection mutations', () => {
    const bodies = programs.flatMap((source) => collectionLoopBodies(source)).join('\n');
    expect(
      /^\s*[lmwt]\d(\.(append|insert|extend|pop|remove|sort|reverse|update|setdefault|clear)\(| = |\[.*\] = )/m.test(
        bodies
      )
    ).toBe(false);
  });

  it('finds collection loops in the sample, so the check above is not vacuous', () => {
    expect(programs.some((source) => collectionLoopBodies(source).length > 0)).toBe(true);
  });
});

describe('generator: programs stay inside the budgets, so the oracle is strong', () => {
  it('keeps every program under 90 lines', () => {
    expect(Math.max(...programs.map((source) => source.split('\n').length))).toBeLessThanOrEqual(
      90
    );
  });

  it('indents no line deeper than two loops and one if (16 spaces)', () => {
    const deepest = Math.max(
      ...everything.split('\n').map((line) => line.length - line.trimStart().length)
    );
    expect(deepest).toBeLessThanOrEqual(16);
  });

  it('writes no integer literal of five or more digits (PB-045 keeps products inside 2^53)', () => {
    expect(/\b\d{5,}\b/.test(everything)).toBe(false);
  });
});
