import type { CompareOperator, Span } from '../ast/nodes';
import { positionalArgs, type CallArgs, type KeywordArgs } from './arguments';
import { errorAt, type PyError } from './errors';
import { iterate } from './iteration';
import { chargeWork, settle } from './natives';
import { compareOperation } from './operators';
import { fail, ok, type Outcome } from './outcome';
import { sortKeyedItems, type KeyedItem } from './sorting';
import { done, failure, type Step, type VmState } from './state';
import { listValue, typeName, type Value } from './values';

export type ValueInvoker = (
  state: VmState,
  callee: Value,
  callArgs: CallArgs,
  span: Span
) => Step<Value>;

interface KeyContext {
  readonly keyFn: Value | undefined;
  readonly span: Span;
  readonly invoke: ValueInvoker;
}

function checkAllowedKeywords(
  fnName: string,
  keywords: KeywordArgs,
  allowed: readonly string[],
  span: Span
): PyError | undefined {
  const unexpected = [...keywords.keys()].find((key) => !allowed.includes(key));
  return unexpected === undefined
    ? undefined
    : errorAt('TypeError', `${fnName}() got an unexpected keyword argument '${unexpected}'`, span);
}

function parseReverse(value: Value | undefined, span: Span): Outcome<boolean> {
  if (value === undefined) {
    return ok(false);
  }
  if (value.type === 'bool') {
    return ok(value.value);
  }
  if (value.type === 'int') {
    return ok(value.value !== 0);
  }
  return fail(
    errorAt('TypeError', `'${typeName(value)}' object cannot be interpreted as an integer`, span)
  );
}

function computeKeys(
  state: VmState,
  items: readonly Value[],
  ctx: KeyContext
): Step<readonly KeyedItem[]> {
  if (ctx.keyFn === undefined || ctx.keyFn.type === 'None') {
    return done(
      state,
      items.map((item): KeyedItem => ({ key: item, item }))
    );
  }
  const keyFn = ctx.keyFn;
  return items.reduce<Step<readonly KeyedItem[]>>(
    (acc, item) => {
      if (!acc.ok) {
        return acc;
      }
      const keyed = ctx.invoke(acc.state, keyFn, positionalArgs([item]), ctx.span);
      return keyed.ok ? done(keyed.state, [...acc.value, { key: keyed.value, item }]) : keyed;
    },
    done(state, [])
  );
}

interface SortOptions {
  readonly keyFn: Value | undefined;
  readonly reverse: boolean;
}

function parseSortOptions(fnName: string, keywords: KeywordArgs, span: Span): Outcome<SortOptions> {
  const badKw = checkAllowedKeywords(fnName, keywords, ['key', 'reverse'], span);
  if (badKw !== undefined) {
    return fail(badKw);
  }
  const reverse = parseReverse(keywords.get('reverse'), span);
  return reverse.ok ? ok({ keyFn: keywords.get('key'), reverse: reverse.value }) : reverse;
}

/** `sorted(iterable, key=None, reverse=False)` with stable Timsort-equivalent ordering. */
export function callSorted(
  state: VmState,
  callArgs: CallArgs,
  span: Span,
  invoke: ValueInvoker
): Step<Value> {
  const opts = parseSortOptions('sorted', callArgs.keywords, span);
  if (!opts.ok) {
    return failure(state, opts.error);
  }
  if (callArgs.positional.length !== 1) {
    return failure(
      state,
      errorAt('TypeError', `sorted expected 1 argument, got ${callArgs.positional.length}`, span)
    );
  }
  const items = iterate(callArgs.positional[0], span);
  if (!items.ok) {
    return failure(state, items.error);
  }
  const keyed = computeKeys(state, items.value, { keyFn: opts.value.keyFn, span, invoke });
  if (!keyed.ok) {
    return keyed;
  }
  const sorted = sortKeyedItems(keyed.value, opts.value.reverse, span);
  if (!sorted.ok) {
    return failure(keyed.state, sorted.error);
  }
  const result = listValue([...sorted.value]);
  const charged = chargeWork(keyed.state, callArgs.positional, true, span);
  const settled = charged.ok ? settle(charged.state, [result], true, span) : charged;
  return settled.ok ? done(settled.state, result) : settled;
}

/** `list.sort(key=None, reverse=False)`: returns stably sorted items for `methodCalls.ts` to store back. */
export function callListSort(
  state: VmState,
  items: readonly Value[],
  callArgs: CallArgs,
  ctx: { readonly span: Span; readonly invoke: ValueInvoker }
): Step<readonly Value[]> {
  const opts = parseSortOptions('sort', callArgs.keywords, ctx.span);
  if (!opts.ok) {
    return failure(state, opts.error);
  }
  if (callArgs.positional.length !== 0) {
    return failure(
      state,
      errorAt(
        'TypeError',
        `sort() takes no positional arguments (${callArgs.positional.length} given)`,
        ctx.span
      )
    );
  }
  const keyed = computeKeys(state, items, {
    keyFn: opts.value.keyFn,
    span: ctx.span,
    invoke: ctx.invoke,
  });
  if (!keyed.ok) {
    return keyed;
  }
  const sorted = sortKeyedItems(keyed.value, opts.value.reverse, ctx.span);
  return sorted.ok ? done(keyed.state, sorted.value) : failure(keyed.state, sorted.error);
}

interface ExtremeSpec {
  readonly name: 'min' | 'max';
  readonly preferred: CompareOperator;
  readonly span: Span;
  readonly invoke: ValueInvoker;
}

function extremeItems(spec: ExtremeSpec, callArgs: CallArgs): Outcome<readonly Value[]> {
  const badKw = checkAllowedKeywords(spec.name, callArgs.keywords, ['key', 'default'], spec.span);
  if (badKw !== undefined) {
    return fail(badKw);
  }
  if (callArgs.positional.length === 0) {
    return fail(
      errorAt('TypeError', `${spec.name} expected at least 1 argument, got 0`, spec.span)
    );
  }
  if (callArgs.positional.length > 1 && callArgs.keywords.has('default')) {
    return fail(
      errorAt(
        'TypeError',
        `Cannot specify a default for ${spec.name}() with multiple positional arguments`,
        spec.span
      )
    );
  }
  return callArgs.positional.length > 1
    ? ok(callArgs.positional)
    : iterate(callArgs.positional[0], spec.span);
}

function pickBest(
  state: VmState,
  entries: readonly KeyedItem[],
  preferred: CompareOperator,
  span: Span
): Step<KeyedItem> {
  const [first, ...rest] = entries;
  return rest.reduce<Step<KeyedItem>>(
    (acc, entry) => {
      if (!acc.ok) {
        return acc;
      }
      const beats = compareOperation(preferred, entry.key, acc.value.key, span);
      if (!beats.ok) {
        return failure(acc.state, beats.error);
      }
      return done(acc.state, beats.value ? entry : acc.value);
    },
    done(state, first)
  );
}

/** `min(..., key=None, default=...)` and `max(..., key=None, default=...)`. */
export function callExtreme(state: VmState, callArgs: CallArgs, spec: ExtremeSpec): Step<Value> {
  const items = extremeItems(spec, callArgs);
  if (!items.ok) {
    return failure(state, items.error);
  }
  if (items.value.length === 0) {
    const fallback = callArgs.keywords.get('default');
    return fallback !== undefined
      ? done(state, fallback)
      : failure(
          state,
          errorAt('ValueError', `${spec.name}() iterable argument is empty`, spec.span)
        );
  }
  const keyed = computeKeys(state, items.value, {
    keyFn: callArgs.keywords.get('key'),
    span: spec.span,
    invoke: spec.invoke,
  });
  if (!keyed.ok) {
    return keyed;
  }
  const best = pickBest(keyed.state, keyed.value, spec.preferred, spec.span);
  if (!best.ok) {
    return best;
  }
  const charged = chargeWork(best.state, callArgs.positional, false, spec.span);
  return charged.ok ? done(charged.state, best.value.item) : charged;
}
