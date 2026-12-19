import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { runPlain } from '../../../tests/pybot/support/plain';

/**
 * Charter S2-3 properties (L3, TESTING.md): for any lists, strings and dicts drawn from a small alphabet, the VM agrees
 * with a plain JavaScript model of Python's rules.
 * Invariants: sort gives the ordered permutation and keeps equal items in order; reverse twice is the identity;
 * append then pop returns the item and restores the list; `+` adds lengths; `in`, `index` and `count` agree with a
 * linear scan; insert clamps like splice; `sep.join(s.split(sep))` gives `s` back; replace agrees with split and join;
 * a dict keeps first-insertion order and the last value of a key; an update never changes a value taken before it.
 * Oracle: the JavaScript model written next to each property, with seed and run count fixed so a failure repeats.
 */

const SEED = 20261219;
const RUNS = 120;
const options = { seed: SEED, numRuns: RUNS };

const ints = fc.array(fc.integer({ min: -9, max: 9 }), { maxLength: 12 });
const literal = (items: readonly number[]): string => `[${items.join(', ')}]`;
const ascii = fc.string({ unit: fc.constantFrom('a', 'b', ',', ' ', '-', 'X'), maxLength: 14 });
const quote = (text: string): string => JSON.stringify(text);

function inMain(...lines: readonly string[]): string {
  return `def main():\n${lines.map((line) => `    ${line}`).join('\n')}\n`;
}

describe('lists (charter: list invariants)', () => {
  it('sorts into the ordered permutation and is stable', () => {
    fc.assert(
      fc.property(ints, (items) => {
        const sorted = runPlain(inMain(`xs = ${literal(items)}`, 'xs.sort()', 'return xs'));
        expect(sorted).toEqual([...items].sort((x, y) => x - y));
      }),
      options
    );
  });

  it('is its own inverse under reverse, and append then pop restores the list', () => {
    fc.assert(
      fc.property(ints, fc.integer({ min: -9, max: 9 }), (items, extra) => {
        const source = inMain(
          `xs = ${literal(items)}`,
          'xs.reverse()',
          'xs.reverse()',
          `xs.append(${extra})`,
          'last = xs.pop()',
          'return [xs, last]'
        );
        expect(runPlain(source)).toEqual([items, extra]);
      }),
      options
    );
  });

  it('adds lengths under + and repeats under *', () => {
    fc.assert(
      fc.property(ints, ints, fc.integer({ min: -2, max: 4 }), (left, right, times) => {
        const source = inMain(
          `a = ${literal(left)}`,
          `b = ${literal(right)}`,
          `return [a + b, a * ${times}]`
        );
        const repeated = Array.from({ length: Math.max(times, 0) }, () => left).flat();
        expect(runPlain(source)).toEqual([[...left, ...right], repeated]);
      }),
      options
    );
  });

  it('agrees with a linear scan on in, count and index', () => {
    fc.assert(
      fc.property(ints, fc.integer({ min: -9, max: 9 }), (items, needle) => {
        const source = inMain(
          `xs = ${literal(items)}`,
          `return [${needle} in xs, xs.count(${needle})]`
        );
        expect(runPlain(source)).toEqual([
          items.includes(needle),
          items.filter((item) => item === needle).length,
        ]);
        if (items.includes(needle)) {
          expect(runPlain(inMain(`xs = ${literal(items)}`, `return xs.index(${needle})`))).toBe(
            items.indexOf(needle)
          );
        }
      }),
      options
    );
  });

  it('inserts like splice, clamping the position', () => {
    fc.assert(
      fc.property(ints, fc.integer({ min: -20, max: 20 }), (items, at) => {
        const model = [...items];
        model.splice(at < 0 ? Math.max(items.length + at, 0) : Math.min(at, items.length), 0, 99);
        expect(
          runPlain(inMain(`xs = ${literal(items)}`, `xs.insert(${at}, 99)`, 'return xs'))
        ).toEqual(model);
      }),
      options
    );
  });

  it('never changes a copy taken before an update', () => {
    fc.assert(
      fc.property(ints, (items) => {
        const source = inMain(
          `xs = ${literal(items)}`,
          'before = list(xs)',
          'xs.append(1)',
          'xs.extend(before)',
          'return [before, len(xs)]'
        );
        expect(runPlain(source)).toEqual([items, items.length * 2 + 1]);
      }),
      options
    );
  });
});

describe('strings (charter: string invariants)', () => {
  it('gives the text back from join after split, for any non-empty separator', () => {
    fc.assert(
      fc.property(ascii, fc.constantFrom(',', '-', 'ab', ' '), (text, separator) => {
        const source = inMain(
          `s = ${quote(text)}`,
          `return ${quote(separator)}.join(s.split(${quote(separator)}))`
        );
        expect(runPlain(source)).toBe(text);
      }),
      options
    );
  });

  it('agrees with split and join on replace, and repeats by multiplication', () => {
    fc.assert(
      fc.property(
        ascii,
        fc.constantFrom('a', 'ab', ','),
        fc.constantFrom('', 'Z', 'zz'),
        fc.integer({ min: 0, max: 4 }),
        (text, old, next, times) => {
          const source = inMain(
            `s = ${quote(text)}`,
            `return [s.replace(${quote(old)}, ${quote(next)}), len(s * ${times})]`
          );
          expect(runPlain(source)).toEqual([text.split(old).join(next), text.length * times]);
        }
      ),
      options
    );
  });

  it('strips what trim strips for the whitespace both agree on, and cases ASCII text like JavaScript', () => {
    fc.assert(
      fc.property(ascii, (text) => {
        const source = inMain(
          `s = ${quote(text)}`,
          'return [s.strip(), s.upper(), s.lower(), s.startswith("a"), s.endswith("b")]'
        );
        expect(runPlain(source)).toEqual([
          text.trim(),
          text.toUpperCase(),
          text.toLowerCase(),
          text.startsWith('a'),
          text.endsWith('b'),
        ]);
      }),
      options
    );
  });
});

describe('dicts (charter: dict invariants)', () => {
  const pairs = fc.array(
    fc.tuple(fc.constantFrom<string>('a', 'b', 'c', 'd'), fc.integer({ min: 0, max: 9 })),
    { maxLength: 10 }
  );

  it('keeps first-insertion order and the last value of each key', () => {
    fc.assert(
      fc.property(pairs, (entries) => {
        const lines = entries.map(([key, value]) => `d[${quote(key)}] = ${value}`);
        const model = new Map(entries);
        const source = inMain('d = {}', ...lines, 'return list(d.items())');
        expect(runPlain(source)).toEqual(
          [...model].map(([key, value]) => ({ tuple: [key, value] }))
        );
      }),
      options
    );
  });

  it('answers get and pop like a Map, and builds the same dict from pairs', () => {
    fc.assert(
      fc.property(pairs, fc.constantFrom('a', 'b', 'z'), (entries, key) => {
        const model = new Map(entries);
        const built = `dict([${entries.map(([name, value]) => `(${quote(name)}, ${value})`).join(', ')}])`;
        const source = inMain(
          `d = ${built}`,
          `taken = d.pop(${quote(key)}, -1)`,
          `return [taken, ${quote(key)} in d, len(d)]`
        );
        const had = model.has(key);
        expect(runPlain(source)).toEqual([model.get(key) ?? -1, false, model.size - (had ? 1 : 0)]);
      }),
      options
    );
  });
});
