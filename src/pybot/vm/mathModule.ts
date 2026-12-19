import type { Span } from '../ast/nodes';
import { lookup } from '../../lib/records';
import { wholeToInt, type Conversion } from './conversions';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { floatValue, numericOf, typeName, type Value } from './values';

/** The one real argument of a math function, which may be an int, a bool or a float (LANGUAGE.md section 6). */
function realArgument(name: string, args: readonly Value[], span: Span): Outcome<number> {
  if (args.length !== 1) {
    return fail(
      errorAt('TypeError', `${name}() takes exactly one argument (${args.length} given)`, span)
    );
  }
  const numeric = numericOf(args[0]);
  return numeric === undefined
    ? fail(errorAt('TypeError', `must be real number, not ${typeName(args[0])}`, span))
    : ok(numeric.value);
}

/** `math.floor` and `math.ceil`: an int, which must be a whole number within PyBot's int range. */
function wholeFunction(name: string, round: (value: number) => number): Conversion {
  return (args, span) => {
    const value = realArgument(name, args, span);
    return value.ok ? wholeToInt(round(value.value), span) : value;
  };
}

/** `math.sqrt`: IEEE correctly rounded, so every engine agrees; a negative number is a domain error (LANGUAGE.md section 6). */
const sqrt: Conversion = (args, span) => {
  const value = realArgument('sqrt', args, span);
  if (!value.ok) {
    return value;
  }
  return value.value < 0
    ? fail(errorAt('ValueError', 'math domain error', span))
    : ok(floatValue(Math.sqrt(value.value)));
};

/** `math.fabs`: the absolute value, always a float. */
const fabs: Conversion = (args, span) => {
  const value = realArgument('fabs', args, span);
  return value.ok ? ok(floatValue(Math.abs(value.value))) : value;
};

/** The functions of `math`, by their dotted names, which is also how a function value names itself. */
export const MATH_FUNCTIONS: Readonly<Record<string, Conversion>> = Object.freeze({
  'math.floor': wholeFunction('floor', Math.floor),
  'math.ceil': wholeFunction('ceil', Math.ceil),
  'math.sqrt': sqrt,
  'math.fabs': fabs,
});

const MATH_CONSTANTS: Readonly<Record<string, number>> = Object.freeze({
  inf: Infinity,
  pi: Math.PI,
});

/** A member of a whitelisted module as a value: a function, or a constant. Undefined when the module has no such member. */
export function moduleMember(module: string, attr: string): Value | undefined {
  if (module !== 'math') {
    return undefined;
  }
  const constant = lookup(MATH_CONSTANTS, attr);
  if (constant !== undefined) {
    return floatValue(constant);
  }
  const name = `math.${attr}`;
  return lookup(MATH_FUNCTIONS, name) === undefined ? undefined : { type: 'builtin', name };
}
