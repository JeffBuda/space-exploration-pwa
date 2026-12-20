// Random PyBot programs for the differential fuzzer (S2-7, TESTING.md "Differential fuzzer").
//
// Every program uses only the v1 allowlist (LANGUAGE.md sections 2 to 5): `import math`, constants, helper defs with
// positional int parameters, and `def main():` with no parameters. It returns a tuple of scalars and one new list, so
// no collection is bound, stored, passed or returned by name (PB-125, PB-126: aliasing is S2-8's job). The output is a
// pure function of (seed, index): `npm run pybot:fuzz:diff -- --seed <seed>` regenerates any program it reports.

import { FLOAT_LITERALS, genInt, resultExpr, signed, STR_LITERALS } from './expressions.mjs';
import { streamFor } from './prng.mjs';
import { genBlock, indent } from './statements.mjs';

const NO_COLLECTIONS = {
  floats: [],
  strs: [],
  lists: [],
  strLists: [],
  dicts: [],
  intDicts: [],
  tuples: [],
};

/** A helper's scope: two int parameters and the constant K0. Helpers hold no statements, so they never loop. */
function helperScope(rng, ints) {
  return {
    ...NO_COLLECTIONS,
    rng,
    loops: 0,
    nest: 0,
    innermost: null,
    isMain: false,
    helpers: [],
    ints,
    writable: { ...NO_COLLECTIONS, ints: [] },
  };
}

function helperDefinition(rng, name) {
  const parameters = helperScope(rng, ['a', 'b', 'K0']);
  const withLocal = helperScope(rng, ['a', 'b', 'r', 'K0']);
  return [
    `def ${name}(a, b):`,
    `    r = ${genInt(parameters, 2)}`,
    `    return ${genInt(withLocal, 2)}`,
    '',
  ];
}

/** The main scope: every name `main` initialises, and which of them a statement may assign. K0 is read-only. */
function mainScope(rng, helpers) {
  return {
    ...NO_COLLECTIONS,
    rng,
    loops: 0,
    nest: 0,
    innermost: null,
    isMain: true,
    helpers,
    ints: ['n0', 'n1', 'n2', 'K0'],
    floats: ['f0', 'f1'],
    strs: ['s0', 's1'],
    lists: ['l0', 'l1'],
    strLists: ['w0'],
    dicts: ['m0'],
    intDicts: ['m1'],
    tuples: ['t0'],
    writable: {
      ints: ['n0', 'n1', 'n2'],
      floats: ['f0', 'f1'],
      strs: ['s0', 's1'],
      lists: ['l0', 'l1'],
      dicts: ['m0'],
      intDicts: ['m1'],
      tuples: ['t0'],
    },
  };
}

/** Literal-only assignments, so every name exists before the body runs. */
function mainInitialisers(rng) {
  const int = () => signed(rng.int(-9, 40));
  return [
    `n0 = ${int()}`,
    `n1 = ${int()}`,
    `n2 = ${int()}`,
    `f0 = ${rng.pick(FLOAT_LITERALS)}`,
    `f1 = ${rng.pick(FLOAT_LITERALS)}`,
    `s0 = ${rng.pick(STR_LITERALS)}`,
    `s1 = ${rng.pick(STR_LITERALS)}`,
    `l0 = [${int()}, ${int()}, ${int()}]`,
    `l1 = [${int()}, ${int()}]`,
    `w0 = [${rng.pick(STR_LITERALS)}, ${rng.pick(STR_LITERALS)}]`,
    `m0 = {'a': ${int()}, 'b': ${int()}}`,
    `m1 = {0: ${int()}, 1: ${int()}}`,
    `t0 = (${int()}, ${int()})`,
  ];
}

/** One program for (seed, index): the module header, the helpers, and `main`. */
export function generateProgram(seed, index) {
  const rng = streamFor(seed, index);
  const helperNames = Array.from(
    { length: rng.chance(0.5) ? rng.int(1, 2) : 0 },
    (_, n) => `h${n}`
  );
  const helperDefs = helperNames.flatMap((name) => helperDefinition(rng, name));
  const scope = mainScope(rng, helperNames);
  const body = genBlock(scope, rng.int(4, 9));
  const mainLines = [...mainInitialisers(rng), ...body, `return ${resultExpr(scope)}`];
  return [
    'import math',
    '',
    `K0 = ${signed(rng.int(-9, 40))}`,
    '',
    ...helperDefs,
    'def main():',
    ...indent(mainLines),
    '',
  ].join('\n');
}
