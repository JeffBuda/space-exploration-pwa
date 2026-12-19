import type { Span } from '../ast/nodes';
import type { Conversion } from './conversions';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { binaryOperation } from './operators';
import { fail, ok, type Outcome } from './outcome';
import { floatValue, intValue, isIntInRange, numericOf, typeName, type Value } from './values';

/**
 * The running total of `sum`, in the three phases CPython 3.12 runs (bltinmodule.c): exact ints while every item is an
 * int, then floats with Neumaier's compensation while every item is a number, then plain `+` for anything else.
 */
type Total =
  | { readonly tag: 'int'; readonly total: number }
  | { readonly tag: 'float'; readonly sum: number; readonly compensation: number }
  | { readonly tag: 'value'; readonly value: Value };

function startOf(start: Value): Total {
  if (start.type === 'int') {
    return { tag: 'int', total: start.value };
  }
  return start.type === 'float'
    ? { tag: 'float', sum: start.value, compensation: 0 }
    : { tag: 'value', value: start };
}

/** Plain `+` on the running value, as the generic phase of CPython's loop does it. */
function plusValue(value: Value, item: Value, span: Span): Outcome<Total> {
  const sum = binaryOperation('Add', value, item, span);
  return sum.ok ? ok({ tag: 'value', value: sum.value }) : sum;
}

function intStep(total: number, item: Value, span: Span): Outcome<Total> {
  const numeric = numericOf(item);
  if (numeric === undefined || numeric.isFloat) {
    return plusInt(total, item, span);
  }
  const next = total + numeric.value;
  return isIntInRange(next) ? ok({ tag: 'int', total: next }) : plusInt(total, item, span);
}

/** An int with a non-int item: `+` decides it, which may be an OverflowError, a float or a TypeError. */
function plusInt(total: number, item: Value, span: Span): Outcome<Total> {
  const sum = binaryOperation('Add', intValue(total), item, span);
  if (!sum.ok) {
    return sum;
  }
  return sum.value.type === 'float'
    ? ok({ tag: 'float', sum: sum.value.value, compensation: 0 })
    : ok({ tag: 'value', value: sum.value });
}

/** Neumaier's step: the float sum moves to the rounded total and the lost low bits go to the compensation. */
function neumaierStep(
  sum: number,
  compensation: number,
  x: number
): { readonly sum: number; readonly compensation: number } {
  const rounded = sum + x;
  const lost = Math.abs(sum) >= Math.abs(x) ? sum - rounded + x : x - rounded + sum;
  return { sum: rounded, compensation: compensation + lost };
}

type FloatTotal = Extract<Total, { readonly tag: 'float' }>;

function floatStep(total: FloatTotal, item: Value, span: Span): Outcome<Total> {
  if (item.type === 'float') {
    const next = neumaierStep(total.sum, total.compensation, item.value);
    return ok({ tag: 'float', ...next });
  }
  const numeric = numericOf(item);
  if (numeric !== undefined) {
    return ok({ tag: 'float', sum: total.sum + numeric.value, compensation: total.compensation });
  }
  return plusValue(floatValue(total.sum), item, span);
}

function stepOf(total: Total, item: Value, span: Span): Outcome<Total> {
  if (total.tag === 'int') {
    return intStep(total.total, item, span);
  }
  if (total.tag === 'float') {
    return floatStep(total, item, span);
  }
  return plusValue(total.value, item, span);
}

/** The value a finished total is: the compensation is added back only when it is finite, as CPython does. */
function resultOf(total: Total): Value {
  if (total.tag === 'int') {
    return intValue(total.total);
  }
  if (total.tag === 'value') {
    return total.value;
  }
  const finite = Number.isFinite(total.compensation) && total.compensation !== 0;
  return floatValue(finite ? total.sum + total.compensation : total.sum);
}

/** `sum(items, start)`: the items folded in order from start (LANGUAGE.md section 5). */
export function sumValues(start: Value, items: readonly Value[], span: Span): Outcome<Value> {
  if (start.type === 'str') {
    return fail(errorAt('TypeError', "sum() can't sum strings [use ''.join(seq) instead]", span));
  }
  if (items.length === 0) {
    return ok(start);
  }
  if (start.type === 'list' || start.type === 'tuple') {
    const message = `PyBot sums numbers only; use + or a for loop to join ${typeName(start)}s`;
    return fail(errorAt('NotYetSupported', message, span));
  }
  const folded = items.reduce<Outcome<Total>>(
    (total, item) => (total.ok ? stepOf(total.value, item, span) : total),
    ok(startOf(start))
  );
  return folded.ok ? ok(resultOf(folded.value)) : folded;
}

/** `sum(iterable, start=0)`. Python's keyword form is refused by Check, so start is the second positional argument. */
export const toSum: Conversion = (args, span) => {
  if (args.length === 0 || args.length > 2) {
    const message = `sum expected at least 1 argument, got ${args.length}`;
    return fail(errorAt('TypeError', message, span));
  }
  const items = iterate(args[0], span);
  if (!items.ok) {
    return items;
  }
  return sumValues(args.length === 2 ? args[1] : intValue(0), items.value, span);
};
