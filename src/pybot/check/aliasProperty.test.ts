import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { plain, type Plain } from '../../../tests/pybot/support/plain';
import { evaluateMain } from '../vm/run';
import { checkSource } from './check';

/**
 * Charter S2-8 (L3, PB-125, PB-126): for a random straight-line script over three list names, every script Check accepts
 * gives the answer that Python's shared references give, and every script it refuses carries only aliasing diagnostics.
 * The scripts mix the shapes the rule exists for: a second name (`x = y`), a copy (`x = list(y)`), nesting
 * (`x = [y, z]`, `x = y[0]`), a call that hands the list back (`x = keep(y)`), changes in place (append, extend, `+=`,
 * item stores, a change through an item) and a loop that changes one list while reading another.
 * Oracle: a four-line model of Python's semantics below, where a list is one shared object, so the answer does not
 * depend on the VM or on Check. The CPython differential run over the same shapes is L4 (S2-7), not this file.
 */

const SEED = 20261219;
const RUNS = 800;
const NAMES = ['a', 'b', 'c'] as const;
type Name = (typeof NAMES)[number];

interface WithNumber {
  readonly x: Name;
  readonly k: number;
}
interface WithName {
  readonly x: Name;
  readonly y: Name;
}
type Tagged<Tag extends string, Fields> = Tag extends string
  ? Fields & { readonly tag: Tag }
  : never;

type Op =
  | Tagged<'fresh' | 'append' | 'augList' | 'store' | 'inner', WithNumber>
  | Tagged<'share' | 'copy' | 'item' | 'call' | 'extend' | 'augName' | 'storeName', WithName>
  | Tagged<'pair' | 'popInto', WithName & { readonly z: Name }>
  | Tagged<'loop', WithName & { readonly k: number }>;

const name = fc.constantFrom(...NAMES);
const small = fc.integer({ min: 1, max: 9 });

const op: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ tag: fc.constant('fresh' as const), x: name, k: small }),
  fc.record({
    tag: fc.constantFrom('share' as const, 'copy' as const, 'item' as const, 'call' as const),
    x: name,
    y: name,
  }),
  fc.record({
    tag: fc.constantFrom('pair' as const, 'popInto' as const),
    x: name,
    y: name,
    z: name,
  }),
  fc.record({
    tag: fc.constantFrom('append' as const, 'augList' as const, 'store' as const, 'inner' as const),
    x: name,
    k: small,
  }),
  fc.record({
    tag: fc.constantFrom('extend' as const, 'augName' as const, 'storeName' as const),
    x: name,
    y: name,
  }),
  fc.record({ tag: fc.constant('loop' as const), x: name, y: name, k: small })
);

const program = fc.array(op, { minLength: 1, maxLength: 8 });

function linesOf(o: Op): readonly string[] {
  switch (o.tag) {
    case 'fresh':
      return [`${o.x} = [${o.k}]`];
    case 'share':
      return [`${o.x} = ${o.y}`];
    case 'copy':
      return [`${o.x} = list(${o.y})`];
    case 'item':
      return [`${o.x} = ${o.y}[0]`];
    case 'call':
      return [`${o.x} = keep(${o.y})`];
    case 'pair':
      return [`${o.x} = [${o.y}, ${o.z}]`];
    case 'popInto':
      return [`${o.x} = ${o.y} + [${o.z}.pop()]`];
    case 'append':
      return [`${o.x}.append(${o.k})`];
    case 'augList':
      return [`${o.x} += [${o.k}]`];
    case 'store':
      return [`${o.x}[0] = ${o.k}`];
    case 'inner':
      return [`${o.x}[0].append(${o.k})`];
    case 'extend':
      return [`${o.x}.extend(${o.y})`];
    case 'augName':
      return [`${o.x} += ${o.y}`];
    case 'storeName':
      return [`${o.x}[0] = ${o.y}`];
    case 'loop':
      return [`for t in ${o.x}:`, `    ${o.y}.append(${o.k})`];
  }
}

function sourceOf(ops: readonly Op[]): string {
  const body = ops.flatMap(linesOf);
  const lines = ['a = [0]', 'b = [0]', 'c = [0]', ...body, 'return [a, b, c]'];
  return `def keep(v):\n    return v\n\ndef main():\n${lines.map((line) => `    ${line}`).join('\n')}\n`;
}

/** A Python list: one shared object, so changing it through any name changes it for every holder. */
interface Cell {
  readonly items: Value[];
}
type Value = number | Cell;
type Env = Record<Name, Value>;
type Step = 'ok' | 'fault' | 'runaway';

const LOOP_LIMIT = 60;
const isCell = (value: Value): value is Cell => typeof value !== 'number';

function itemOf(env: Env, y: Name): Value | undefined {
  const source = env[y];
  return isCell(source) ? source.items[0] : undefined;
}

function pushAll(target: Value, source: Value): Step {
  if (!isCell(target) || !isCell(source)) {
    return 'fault';
  }
  target.items.push(...[...source.items]);
  return 'ok';
}

function setItem(target: Value, value: Value): Step {
  if (!isCell(target) || target.items.length === 0) {
    return 'fault';
  }
  target.items[0] = value;
  return 'ok';
}

function runLoop(env: Env, o: Extract<Op, { tag: 'loop' }>): Step {
  const reader = env[o.x];
  const writer = env[o.y];
  if (!isCell(reader)) {
    return 'fault';
  }
  for (let index = 0; index < reader.items.length; index += 1) {
    if (index >= LOOP_LIMIT) {
      return 'runaway';
    }
    if (!isCell(writer)) {
      return 'fault';
    }
    writer.items.push(o.k);
  }
  return 'ok';
}

function augment(env: Env, o: Extract<Op, { tag: 'augName' }>): Step {
  const left = env[o.x];
  const right = env[o.y];
  if (typeof left === 'number' && typeof right === 'number') {
    env[o.x] = left + right;
    return 'ok';
  }
  return pushAll(left, right);
}

function innerAppend(env: Env, o: Extract<Op, { tag: 'inner' }>): Step {
  const inner = itemOf(env, o.x);
  if (inner === undefined || !isCell(inner)) {
    return 'fault';
  }
  inner.items.push(o.k);
  return 'ok';
}

function bind(env: Env, x: Name, value: Value | undefined): Step {
  if (value === undefined) {
    return 'fault';
  }
  env[x] = value;
  return 'ok';
}

function appendTo(target: Value, k: number): Step {
  if (!isCell(target)) {
    return 'fault';
  }
  target.items.push(k);
  return 'ok';
}

function copyOf(value: Value): Value | undefined {
  return isCell(value) ? { items: [...value.items] } : undefined;
}

/** `x = y + [z.pop()]`: Python reads y first but adds it after the pop, so a y that is z shows the pop. */
function concatPop(env: Env, o: Extract<Op, { tag: 'popInto' }>): Step {
  const left = env[o.y];
  const source = env[o.z];
  if (!isCell(left) || !isCell(source)) {
    return 'fault';
  }
  const popped = source.items.pop();
  if (popped === undefined) {
    return 'fault';
  }
  env[o.x] = { items: [...left.items, popped] };
  return 'ok';
}

function apply(env: Env, o: Op): Step {
  switch (o.tag) {
    case 'fresh':
      return bind(env, o.x, { items: [o.k] });
    case 'share':
    case 'call':
      return bind(env, o.x, env[o.y]);
    case 'copy':
      return bind(env, o.x, copyOf(env[o.y]));
    case 'item':
      return bind(env, o.x, itemOf(env, o.y));
    case 'pair':
      return bind(env, o.x, { items: [env[o.y], env[o.z]] });
    case 'popInto':
      return concatPop(env, o);
    case 'append':
      return appendTo(env[o.x], o.k);
    case 'augList':
      return appendTo(env[o.x], o.k);
    case 'store':
      return setItem(env[o.x], o.k);
    case 'inner':
      return innerAppend(env, o);
    case 'extend':
      return pushAll(env[o.x], env[o.y]);
    case 'augName':
      return augment(env, o);
    case 'storeName':
      return setItem(env[o.x], env[o.y]);
    case 'loop':
      return runLoop(env, o);
  }
}

const DEPTH = 8;

function shown(value: Value, depth: number): Plain {
  if (!isCell(value)) {
    return value;
  }
  return depth <= 0 ? 'cycle' : value.items.map((item) => shown(item, depth - 1));
}

/** What Python answers: the three lists after every step, or `fault` the moment one step raises. */
function pythonAnswer(ops: readonly Op[]): Plain {
  const env: Env = { a: { items: [0] }, b: { items: [0] }, c: { items: [0] } };
  for (const item of ops) {
    const step = apply(env, item);
    if (step !== 'ok') {
      return { other: step };
    }
  }
  return [shown(env.a, DEPTH), shown(env.b, DEPTH), shown(env.c, DEPTH)];
}

/** What PyBot answers, or undefined when Check refuses the script. */
function pybotAnswer(source: string): Plain | undefined {
  const outcome = checkSource(source);
  if (!outcome.ok) {
    return undefined;
  }
  const run = evaluateMain(outcome.program);
  return run.status === 'returned' ? plain(run.value) : { other: 'fault' };
}

describe('charter S2-8 (L3): what Check accepts answers as shared references would', () => {
  const tally = { accepted: 0, refused: 0 };

  it(
    'never accepts a script whose answer differs from the one Python gives',
    { timeout: 120_000 },
    () => {
      fc.assert(
        fc.property(program, (ops) => {
          const source = sourceOf(ops);
          const answer = pybotAnswer(source);
          if (answer === undefined) {
            tally.refused += 1;
            return;
          }
          tally.accepted += 1;
          expect(answer, source).toEqual(pythonAnswer(ops));
        }),
        { seed: SEED, numRuns: RUNS }
      );
    }
  );

  it('refuses only with aliasing diagnostics, each inside the script', { timeout: 120_000 }, () => {
    fc.assert(
      fc.property(program, (ops) => {
        const source = sourceOf(ops);
        const outcome = checkSource(source);
        if (outcome.ok) {
          return;
        }
        const lineCount = source.split('\n').length;
        outcome.diagnostics.forEach((item) => {
          expect(item.code.startsWith('alias.'), `${item.code} for\n${source}`).toBe(true);
          expect(item.span.line).toBeGreaterThanOrEqual(1);
          expect(item.span.line).toBeLessThanOrEqual(lineCount);
        });
      }),
      { seed: SEED + 1, numRuns: RUNS }
    );
  });

  it('is deterministic, so the same script gets the same diagnostics twice', () => {
    fc.assert(
      fc.property(program, (ops) => {
        const source = sourceOf(ops);
        expect(checkSource(source)).toEqual(checkSource(source));
      }),
      { seed: SEED + 2, numRuns: 300 }
    );
  });

  it('exercises both outcomes, so the soundness check is not vacuous', () => {
    expect(tally.accepted).toBeGreaterThan(100);
    expect(tally.refused).toBeGreaterThan(100);
  });

  it('accepts a script that copies every list it names before changing it', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ x: name, y: name, k: small }), { minLength: 1, maxLength: 6 }),
        (steps) => {
          const lines = steps.flatMap((step) => [
            `${step.x} = list(${step.y})`,
            `${step.x}.append(${step.k})`,
          ]);
          const source = `def main():\n    a = [0]\n    b = [0]\n    c = [0]\n${lines.map((line) => `    ${line}`).join('\n')}\n    return [a, b, c]\n`;
          expect(checkSource(source).ok, source).toBe(true);
        }
      ),
      { seed: SEED + 3, numRuns: 300 }
    );
  });
});
