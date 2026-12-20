// Typed expression builders for the differential fuzzer (S2-7). Each builder returns Python source for one value of
// its type. A form is offered only when the scope holds what it needs, so every program is one Check accepts.
//
// The scope (`ctx`) names what can be read: ints, floats, strs, lists (lists of int), strLists, dicts (str keys to int),
// intDicts (int keys to int), tuples (always two ints), helpers (callable), and rng. `loops` is the loop depth; inside a
// loop a string never grows by concatenation, so repeated iterations stay small (PB-045, LANGUAGE.md section 8).

export const STR_LITERALS = ["'a'", "'bc'", "' x '", "'Hi'", "''", "'1,2'", "'a-b'"];
export const KEYS = ["'a'", "'b'", "'c'"];
export const FLOAT_LITERALS = ['0.5', '1.25', '2.0', '0.1', '(-3.5)', '100.0', '0.0', '3.75'];
const NUMERIC_TEXT = ["'1.5'", "'-2'", "'7'"];
const WRAP = 9973;

export const signed = (value) => (value < 0 ? `(${String(value)})` : String(value));

const nonzero = (rng) => signed(rng.pick([-7, -5, -3, -2, -1, 1, 2, 3, 5, 7]));

/** One of the options that are usable here, chosen by weight, built by calling its function. */
export function choose(ctx, options) {
  const usable = options
    .filter(([available]) => available)
    .map(([, weight, make]) => [weight, make]);
  return ctx.rng.weighted(usable)();
}

/** Wraps a loop's int arithmetic, so the value stays small across many iterations (PB-045). */
export function bounded(ctx, expression) {
  return ctx.loops > 0 ? `(${expression}) % ${WRAP}` : expression;
}

export function genInt(ctx, depth) {
  return depth <= 0 ? intLeaf(ctx) : choose(ctx, intOptions(ctx, depth));
}

function intLeaf(ctx) {
  return choose(ctx, [
    [true, 4, () => signed(ctx.rng.int(-9, 40))],
    [ctx.ints.length > 0, 6, () => ctx.rng.pick(ctx.ints)],
    [ctx.lists.length > 0, 1, () => `len(${ctx.rng.pick(ctx.lists)})`],
  ]);
}

function intOptions(ctx, depth) {
  const { rng } = ctx;
  const sub = () => genInt(ctx, depth - 1);
  const flt = () => genFloat(ctx, depth - 1);
  const str = () => genStr(ctx, depth - 1);
  const pickList = () => rng.pick(ctx.lists);
  return [
    [true, 4, () => intLeaf(ctx)],
    [true, 3, () => `(${sub()} ${rng.pick(['+', '-'])} ${sub()})`],
    [true, 1, () => `(${sub()} * ${signed(rng.int(-3, 3))})`],
    [true, 2, () => `(${sub()} ${rng.pick(['//', '%'])} ${nonzero(rng)})`],
    [true, 1, () => `(${sub()} % ${sub()})`],
    [true, 1, () => `abs(${sub()})`],
    [true, 1, () => `${rng.pick(['min', 'max'])}(${sub()}, ${sub()})`],
    [true, 1, () => `(${rng.int(0, 9)} ** ${rng.int(0, 3)})`],
    [true, 1, () => `int(str(${sub()}))`],
    [true, 1, () => `(${genBool(ctx, depth - 1)} + ${sub()})`],
    [ctx.floats.length > 0, 1, () => `int(${flt()})`],
    [ctx.floats.length > 0, 1, () => `round(${flt()})`],
    [ctx.floats.length > 0, 1, () => `math.floor(${flt()})`],
    [ctx.strs.length > 0, 1, () => `len(${str()})`],
    [ctx.lists.length > 0, 1, () => `sum(${pickList()})`],
    [ctx.lists.length > 0, 1, () => `${pickList()}[${rng.int(0, 2)}]`],
    [ctx.lists.length > 0, 1, () => `${pickList()}.count(${sub()})`],
    [ctx.dicts.length > 0, 1, () => `${rng.pick(ctx.dicts)}.get(${rng.pick(KEYS)}, ${sub()})`],
    [ctx.intDicts.length > 0, 1, () => `${rng.pick(ctx.intDicts)}.get(${rng.int(0, 3)}, ${sub()})`],
    [ctx.tuples.length > 0, 1, () => `${rng.pick(ctx.tuples)}[${rng.int(0, 1)}]`],
    [ctx.helpers.length > 0, 2, () => `${rng.pick(ctx.helpers)}(${sub()}, ${sub()})`],
  ];
}

export function genFloat(ctx, depth) {
  return depth <= 0 ? floatLeaf(ctx) : choose(ctx, floatOptions(ctx, depth));
}

function floatLeaf(ctx) {
  return choose(ctx, [
    [true, 4, () => ctx.rng.pick(FLOAT_LITERALS)],
    [ctx.floats.length > 0, 5, () => ctx.rng.pick(ctx.floats)],
  ]);
}

function floatOptions(ctx, depth) {
  const { rng } = ctx;
  const flt = () => genFloat(ctx, depth - 1);
  const int = () => genInt(ctx, depth - 1);
  return [
    [true, 3, () => floatLeaf(ctx)],
    [true, 2, () => `(${flt()} ${rng.pick(['+', '-', '*'])} ${flt()})`],
    [true, 2, () => `(${flt()} ${rng.pick(['//', '%'])} ${nonzero(rng)})`],
    [true, 1, () => `(${flt()} // ${flt()})`],
    [true, 2, () => `(${int()} / ${nonzero(rng)})`],
    [true, 1, () => `(${int()} / ${int()})`],
    [true, 1, () => `float(${int()})`],
    [true, 1, () => `float(${rng.pick(NUMERIC_TEXT)})`],
    [true, 1, () => `math.sqrt(abs(${int()}))`],
    [true, 1, () => 'math.pi'],
  ];
}

export function genStr(ctx, depth) {
  return depth <= 0 ? strLeaf(ctx) : choose(ctx, strOptions(ctx, depth));
}

function strLeaf(ctx) {
  return choose(ctx, [
    [true, 3, () => ctx.rng.pick(STR_LITERALS)],
    [ctx.strs.length > 0, 5, () => ctx.rng.pick(ctx.strs)],
  ]);
}

function strOptions(ctx, depth) {
  const { rng } = ctx;
  const str = () => genStr(ctx, depth - 1);
  const grows = ctx.loops === 0;
  return [
    [true, 3, () => strLeaf(ctx)],
    [true, 1, () => `str(${genInt(ctx, depth - 1)})`],
    [true, 1, () => `str(${genFloat(ctx, depth - 1)})`],
    [grows, 1, () => `(${str()} + ${str()})`],
    [grows, 1, () => `(${str()} * ${rng.int(0, 3)})`],
    [true, 1, () => `${str()}.${rng.pick(['upper()', 'lower()', 'strip()'])}`],
    [true, 1, () => `${str()}.replace('a', 'b')`],
    [
      true,
      1,
      () =>
        `${rng.pick(["'-'", "' '"])}.join(${rng.pick(ctx.strLists.length ? ctx.strLists : ["['a']"])})`,
    ],
    [true, 1, () => `${str()}.split(',')[0]`],
  ];
}

export function genBool(ctx, depth) {
  return depth <= 0 ? boolLeaf(ctx) : choose(ctx, boolOptions(ctx, depth));
}

function boolLeaf(ctx) {
  const { rng } = ctx;
  const lo = signed(rng.int(-9, 5));
  const hi = signed(rng.int(10, 40));
  return choose(ctx, [
    [
      true,
      4,
      () => `(${genInt(ctx, 1)} ${rng.pick(['<', '<=', '==', '!=', '>', '>='])} ${genInt(ctx, 1)})`,
    ],
    [true, 1, () => `(${lo} < ${genInt(ctx, 1)} < ${hi})`],
    [
      ctx.lists.length > 0,
      1,
      () => `(${genInt(ctx, 1)} ${rng.pick(['in', 'not in'])} ${rng.pick(ctx.lists)})`,
    ],
    [
      ctx.dicts.length > 0,
      1,
      () => `(${rng.pick(KEYS)} ${rng.pick(['in', 'not in'])} ${rng.pick(ctx.dicts)})`,
    ],
    [ctx.lists.length > 0, 1, () => `any(${rng.pick(ctx.lists)})`],
    [ctx.lists.length > 0, 1, () => `all(${rng.pick(ctx.lists)})`],
    [ctx.strs.length > 0, 1, () => `bool(${rng.pick(ctx.strs)})`],
    [true, 1, () => `(${genInt(ctx, 1)} is None)`],
  ]);
}

function boolOptions(ctx, depth) {
  const bool = () => genBool(ctx, depth - 1);
  return [
    [true, 4, () => boolLeaf(ctx)],
    [true, 2, () => `(${bool()} and ${bool()})`],
    [true, 2, () => `(${bool()} or ${bool()})`],
    [true, 1, () => `(not ${bool()})`],
    [ctx.strs.length > 0, 1, () => `(${genStr(ctx, 1)} == ${genStr(ctx, 1)})`],
    [ctx.floats.length > 0, 1, () => `(${genFloat(ctx, 1)} >= ${genInt(ctx, 1)})`],
  ];
}

export function genIntList(ctx, depth) {
  const { rng } = ctx;
  const int = () => genInt(ctx, depth - 1);
  return choose(ctx, [
    [true, 2, () => `[${int()}, ${int()}]`],
    [true, 1, () => `list(range(${rng.int(0, 5)}))`],
    [ctx.lists.length > 0, 2, () => `sorted(${rng.pick(ctx.lists)})`],
    [ctx.lists.length > 0, 2, () => `${rng.pick(ctx.lists)} + [${int()}]`],
    [ctx.lists.length > 0, 1, () => `[${int()}] * ${rng.int(0, 3)}`],
    [ctx.tuples.length > 0, 1, () => `list(${rng.pick(ctx.tuples)})`],
    [ctx.intDicts.length > 0, 1, () => `sorted(${rng.pick(ctx.intDicts)})`],
    [ctx.intDicts.length > 0, 1, () => `list(${rng.pick(ctx.intDicts)}.values())`],
  ]);
}

export function genStrList(ctx) {
  const { rng } = ctx;
  return choose(ctx, [
    [true, 2, () => `['a', ${genStr(ctx, 0)}]`],
    [true, 1, () => `${genStr(ctx, 0)}.split(',')`],
    [ctx.dicts.length > 0, 1, () => `sorted(${rng.pick(ctx.dicts)})`],
    [ctx.dicts.length > 0, 1, () => `list(${rng.pick(ctx.dicts)}.keys())`],
  ]);
}

export function genDict(ctx, depth) {
  const { rng } = ctx;
  const int = () => genInt(ctx, depth - 1);
  return choose(ctx, [
    [true, 2, () => `{'a': ${int()}, 'b': ${int()}}`],
    [true, 1, () => '{}'],
    [ctx.dicts.length > 0, 1, () => `dict(${rng.pick(ctx.dicts)})`],
  ]);
}

export function genIntDict(ctx, depth) {
  const { rng } = ctx;
  const int = () => genInt(ctx, depth - 1);
  return choose(ctx, [
    [true, 2, () => `{0: ${int()}, 1: ${int()}}`],
    [true, 1, () => '{}'],
    [ctx.intDicts.length > 0, 1, () => `dict(${rng.pick(ctx.intDicts)})`],
  ]);
}

export function genTuple(ctx, depth) {
  return `(${genInt(ctx, depth - 1)}, ${genInt(ctx, depth - 1)})`;
}

/** The value `main` returns: a tuple of scalars and one new list, never a bare collection name (PB-125, PB-126). */
export function resultExpr(ctx) {
  return `(${genInt(ctx, 2)}, ${genFloat(ctx, 1)}, ${genStr(ctx, 1)}, ${genBool(ctx, 1)}, sorted(${ctx.rng.pick(ctx.lists)}))`;
}
