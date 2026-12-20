// Statement builders for the differential fuzzer (S2-7). Each returns lines of Python source. A statement is offered
// only when its target is writable here, so a loop over a collection never changes that collection (LANGUAGE.md
// section 3), and a `continue` never sits in a `while`, where it would skip the counter.
//
// The scope adds to the expression scope: `writable` (the names a statement may assign), `nest` (open compound
// statements), `loops` (open loops), `innermost` ('for' or 'while'), and `isMain`.

import {
  bounded,
  choose,
  genBool,
  genDict,
  genFloat,
  genInt,
  genIntDict,
  genIntList,
  genStr,
  genTuple,
  KEYS,
  resultExpr,
  signed,
} from './expressions.mjs';

export const MAX_LOOPS = 2;
export const MAX_NEST = 3;

export const indent = (lines) => lines.map((line) => `    ${line}`);

const enter = (ctx) => ({ ...ctx, nest: ctx.nest + 1 });

function loopScope(ctx, innermost, { ints = [], strs = [], freeze = false }) {
  const writable = freeze
    ? { ...ctx.writable, lists: [], dicts: [], intDicts: [], tuples: [] }
    : ctx.writable;
  return {
    ...ctx,
    nest: ctx.nest + 1,
    loops: ctx.loops + 1,
    innermost,
    ints: [...ctx.ints, ...ints],
    strs: [...ctx.strs, ...strs],
    writable,
  };
}

function loopBody(ctx, scope) {
  return indent(genBlock(scope, ctx.rng.int(1, 3)));
}

function intAssign(ctx) {
  const target = ctx.rng.pick(ctx.writable.ints);
  return [`${target} = ${bounded(ctx, genInt(ctx, 2))}`];
}

function intAug(ctx) {
  const { rng } = ctx;
  const target = rng.pick(ctx.writable.ints);
  const op = rng.pick(['+', '-', '*', '//', '%']);
  const operand = ['*', '//', '%'].includes(op) ? signed(rng.int(-3, 3) || 2) : genInt(ctx, 1);
  return ctx.loops > 0
    ? [`${target} = ${bounded(ctx, `${target} ${op} ${operand}`)}`]
    : [`${target} ${op}= ${operand}`];
}

function floatAssign(ctx) {
  return [`${ctx.rng.pick(ctx.writable.floats)} = ${genFloat(ctx, 2)}`];
}

function strAssign(ctx) {
  return [`${ctx.rng.pick(ctx.writable.strs)} = ${genStr(ctx, 2)}`];
}

function listMutation(ctx) {
  const { rng } = ctx;
  const list = rng.pick(ctx.writable.lists);
  return choose(ctx, [
    [true, 3, () => [`${list}.append(${genInt(ctx, 2)})`]],
    [true, 1, () => [`${list}.insert(0, ${genInt(ctx, 1)})`]],
    [true, 1, () => [`${list}.pop()`]],
    [true, 1, () => [`${list}.extend([${genInt(ctx, 1)}, ${genInt(ctx, 1)}])`]],
    [true, 1, () => [`${list}.${rng.pick(['sort()', 'reverse()'])}`]],
    [true, 1, () => [`${list}.remove(${genInt(ctx, 1)})`]],
    [true, 1, () => [`${list}[${rng.int(0, 2)}] = ${genInt(ctx, 1)}`]],
    [true, 2, () => [`${list} = ${genIntList(ctx, 2)}`]],
  ]);
}

function dictMutation(ctx) {
  const { rng } = ctx;
  const dict = rng.pick(ctx.writable.dicts);
  return choose(ctx, [
    [true, 2, () => [`${dict}[${rng.pick(KEYS)}] = ${genInt(ctx, 1)}`]],
    [true, 1, () => [`${dict}.update({${rng.pick(KEYS)}: ${genInt(ctx, 1)}})`]],
    [true, 1, () => [`${dict}.setdefault(${rng.pick(KEYS)}, ${genInt(ctx, 1)})`]],
    [true, 1, () => [`${dict}.pop(${rng.pick(KEYS)}, ${genInt(ctx, 1)})`]],
    [true, 1, () => [`${dict} = ${genDict(ctx, 2)}`]],
  ]);
}

function intDictMutation(ctx) {
  const { rng } = ctx;
  const dict = rng.pick(ctx.writable.intDicts);
  return choose(ctx, [
    [true, 2, () => [`${dict}[${rng.int(0, 3)}] = ${genInt(ctx, 1)}`]],
    [true, 1, () => [`${dict}.pop(${rng.int(0, 3)}, ${genInt(ctx, 1)})`]],
    [true, 1, () => [`${dict} = ${genIntDict(ctx, 2)}`]],
  ]);
}

function tupleAssign(ctx) {
  const { rng } = ctx;
  const tuple = rng.pick(ctx.writable.tuples);
  const first = rng.pick(ctx.writable.ints);
  const second = rng.pick(ctx.writable.ints);
  return choose(ctx, [
    [true, 1, () => [`${tuple} = ${genTuple(ctx, 2)}`]],
    [true, 2, () => [`${first}, ${second} = ${tuple}`]],
    [true, 1, () => [`${first}, ${second} = ${second}, ${first}`]],
  ]);
}

function printedArgument(ctx) {
  const { rng } = ctx;
  return choose(ctx, [
    [true, 3, () => genInt(ctx, 1)],
    [true, 1, () => genFloat(ctx, 1)],
    [true, 1, () => genStr(ctx, 1)],
    [true, 1, () => genBool(ctx, 1)],
    [ctx.lists.length > 0, 1, () => `sorted(${rng.pick(ctx.lists)})`],
    [ctx.lists.length > 0, 1, () => rng.pick(ctx.lists)],
    [ctx.dicts.length > 0, 1, () => rng.pick(ctx.dicts)],
  ]);
}

function printStatement(ctx) {
  const count = ctx.rng.int(1, 2);
  return [`print(${Array.from({ length: count }, () => printedArgument(ctx)).join(', ')})`];
}

function ifStatement(ctx) {
  const { rng } = ctx;
  const inner = enter(ctx);
  const lines = [`if ${genBool(ctx, 2)}:`, ...indent(genBlock(inner, rng.int(1, 2)))];
  if (rng.chance(0.4)) {
    lines.push(`elif ${genBool(ctx, 2)}:`, ...indent(genBlock(inner, 1)));
  }
  if (rng.chance(0.3)) {
    lines.push('else:', ...indent(genBlock(inner, 1)));
  }
  return lines;
}

function forRangeStatement(ctx) {
  const { rng } = ctx;
  const name = `i${ctx.loops}`;
  const range = rng.pick([
    `${rng.int(0, 5)}`,
    `${signed(rng.int(-3, 3))}, ${rng.int(2, 6)}`,
    `0, ${rng.int(2, 6)}, ${rng.pick([1, 2])}`,
  ]);
  const scope = loopScope(ctx, 'for', { ints: [name] });
  return [`for ${name} in range(${range}):`, ...loopBody(ctx, scope)];
}

function forCollectionStatement(ctx) {
  const { rng } = ctx;
  const depth = ctx.loops;
  const loop = (header, scope) => [header, ...loopBody(ctx, scope)];
  const overList = () => {
    const list = rng.pick(ctx.lists);
    return loop(
      `for x${depth} in ${list}:`,
      loopScope(ctx, 'for', { ints: [`x${depth}`], freeze: true })
    );
  };
  return choose(ctx, [
    [ctx.lists.length > 0, 2, overList],
    [
      ctx.lists.length > 0,
      1,
      () =>
        loop(
          `for j${depth}, x${depth} in enumerate(${rng.pick(ctx.lists)}):`,
          loopScope(ctx, 'for', { ints: [`j${depth}`, `x${depth}`], freeze: true })
        ),
    ],
    [
      ctx.lists.length > 1,
      1,
      () =>
        loop(
          `for x${depth}, y${depth} in zip(${ctx.lists[0]}, ${ctx.lists[1]}):`,
          loopScope(ctx, 'for', { ints: [`x${depth}`, `y${depth}`], freeze: true })
        ),
    ],
    [
      ctx.lists.length > 0,
      1,
      () =>
        loop(
          `for x${depth} in reversed(${rng.pick(ctx.lists)}):`,
          loopScope(ctx, 'for', { ints: [`x${depth}`], freeze: true })
        ),
    ],
    [
      ctx.dicts.length > 0,
      1,
      () =>
        loop(
          `for k${depth} in ${rng.pick(ctx.dicts)}:`,
          loopScope(ctx, 'for', { strs: [`k${depth}`], freeze: true })
        ),
    ],
    [
      ctx.intDicts.length > 0,
      1,
      () =>
        loop(
          `for x${depth} in ${rng.pick(ctx.intDicts)}:`,
          loopScope(ctx, 'for', { ints: [`x${depth}`], freeze: true })
        ),
    ],
    [
      ctx.strs.length > 0,
      1,
      () =>
        loop(
          `for k${depth} in ${rng.pick(ctx.strs)}:`,
          loopScope(ctx, 'for', { strs: [`k${depth}`], freeze: true })
        ),
    ],
  ]);
}

function whileStatement(ctx) {
  const { rng } = ctx;
  const counter = `c${ctx.loops}`;
  const scope = loopScope(ctx, 'while', {});
  const body = [...genBlock(scope, rng.int(1, 3)), `${counter} += 1`];
  return [`${counter} = 0`, `while ${counter} < ${rng.int(1, 4)}:`, ...indent(body)];
}

function breakOrContinue(ctx) {
  const keyword = ctx.innermost === 'for' && ctx.rng.chance(0.5) ? 'continue' : 'break';
  return [`if ${genBool(ctx, 1)}:`, ...indent([keyword])];
}

function earlyReturn(ctx) {
  return [`if ${genBool(ctx, 1)}:`, ...indent([`return ${resultExpr(ctx)}`])];
}

function helperCall(ctx) {
  return [`${ctx.rng.pick(ctx.helpers)}(${genInt(ctx, 1)}, ${genInt(ctx, 1)})`];
}

/** One statement, chosen among the forms this scope can hold. */
export function genStatement(ctx) {
  const canNest = ctx.nest < MAX_NEST;
  const canLoop = canNest && ctx.loops < MAX_LOOPS;
  const writable = ctx.writable;
  const collections = ctx.lists.length + ctx.dicts.length + ctx.strs.length;
  return choose(ctx, [
    [writable.ints.length > 0, 4, () => intAssign(ctx)],
    [writable.ints.length > 0, 2, () => intAug(ctx)],
    [writable.floats.length > 0, 2, () => floatAssign(ctx)],
    [writable.strs.length > 0, 2, () => strAssign(ctx)],
    [writable.lists.length > 0, 3, () => listMutation(ctx)],
    [writable.dicts.length > 0, 2, () => dictMutation(ctx)],
    [writable.intDicts.length > 0, 1, () => intDictMutation(ctx)],
    [writable.tuples.length > 0 && writable.ints.length > 1, 1, () => tupleAssign(ctx)],
    [true, 2, () => printStatement(ctx)],
    [canNest, 2, () => ifStatement(ctx)],
    [canLoop, 2, () => forRangeStatement(ctx)],
    [canLoop && collections > 0, 2, () => forCollectionStatement(ctx)],
    [canLoop, 1, () => whileStatement(ctx)],
    [ctx.helpers.length > 0, 1, () => helperCall(ctx)],
    [ctx.loops > 0 && canNest, 1, () => breakOrContinue(ctx)],
    [ctx.isMain && canNest, 1, () => earlyReturn(ctx)],
    [true, 1, () => ['pass']],
  ]);
}

/** `count` statements in one block, as lines (the caller indents a nested block). */
export function genBlock(ctx, count) {
  return Array.from({ length: count }, () => genStatement(ctx)).flat();
}
