// Random programs that share, pass, store, change and return lists and dicts, for the differential fuzzer (S2-8, L4,
// PB-126). `npm run pybot:fuzz:diff -- --shapes aliasing` uses it in place of the general generator, which never binds a
// bare collection name. A program Check accepts must match CPython; one it refuses must carry an `alias.*` message.
// The output is a pure function of (seed, index).

import { streamFor } from './prng.mjs';

const LISTS = ['a', 'b', 'c'];
const DICTS = ['p', 'q'];

const list = (rng) => rng.pick(LISTS);
const dict = (rng) => rng.pick(DICTS);
const small = (rng) => rng.int(1, 9);

/** Each shape is one statement (or a short block) over the three lists a, b, c and the two dicts p, q. */
const SHAPES = [
  [3, (rng) => [`${list(rng)} = [${small(rng)}]`]],
  [4, (rng) => [`${list(rng)} = ${list(rng)}`]],
  [3, (rng) => [`${list(rng)} = list(${list(rng)})`]],
  [2, (rng) => [`${list(rng)} = ${list(rng)}[0]`]],
  [3, (rng) => [`${list(rng)} = keep(${list(rng)})`]],
  [3, (rng) => [`${list(rng)} = [${list(rng)}, ${list(rng)}]`]],
  [5, (rng) => [`${list(rng)}.append(${small(rng)})`]],
  [2, (rng) => [`${list(rng)} += [${small(rng)}]`]],
  [2, (rng) => [`${list(rng)}[0] = ${small(rng)}`]],
  [3, (rng) => [`${list(rng)}[0].append(${small(rng)})`]],
  [3, (rng) => [`${list(rng)}.extend(${list(rng)})`]],
  [3, (rng) => [`${list(rng)} += ${list(rng)}`]],
  [2, (rng) => [`${list(rng)}[0] = ${list(rng)}`]],
  [2, (rng) => [`${list(rng)} = ${list(rng)} + [${list(rng)}.pop()]`]],
  [
    3,
    (rng) => {
      const target = list(rng);
      return [
        `for t in ${list(rng)}:`,
        `    if len(${target}) < 6:`,
        `        ${target}.append(${small(rng)})`,
      ];
    },
  ],
  [2, (rng) => [`${dict(rng)} = ${dict(rng)}`]],
  [2, (rng) => [`${dict(rng)} = dict(${dict(rng)})`]],
  [2, (rng) => [`${dict(rng)}['k'] = ${small(rng)}`]],
  [2, (rng) => [`${dict(rng)}['k'] = ${list(rng)}`]],
  [2, (rng) => [`${dict(rng)}.update(${dict(rng)})`]],
  [2, (rng) => [`${dict(rng)}['k'] += [${small(rng)}]`]],
];

function genStatements(rng, count) {
  return Array.from({ length: count }, () => rng.weighted(SHAPES)(rng)).flat();
}

/** One program for (seed, index): three lists and two dicts, a few shape statements, and `return [a, b, c, p, q]`. */
export function generateAliasingProgram(seed, index) {
  const rng = streamFor(seed, index);
  const body = genStatements(rng, rng.int(2, 9));
  const lines = [
    'a = [0]',
    'b = [0]',
    'c = [0]',
    "p = {'k': 0}",
    "q = {'k': 0}",
    ...body,
    'return [a, b, c, p, q]',
  ];
  return [
    'def keep(v):',
    '    return v',
    '',
    'def main():',
    ...lines.map((line) => `    ${line}`),
    '',
  ].join('\n');
}
