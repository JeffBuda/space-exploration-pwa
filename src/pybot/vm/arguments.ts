import type { KeywordNode, ParamNode, Span } from '../ast/nodes';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { done, failure, type Step, type VmState } from './state';
import type { Value } from './values';

/** Evaluated keyword arguments at a call site, in source order. */
export type KeywordArgs = ReadonlyMap<string, Value>;

export const NO_KEYWORDS: KeywordArgs = Object.freeze(new Map<string, Value>());

/** Evaluated positional and keyword arguments for one call. */
export interface CallArgs {
  readonly positional: readonly Value[];
  readonly keywords: KeywordArgs;
}

export function positionalArgs(positional: readonly Value[]): CallArgs {
  return { positional, keywords: NO_KEYWORDS };
}

/** Signature metadata needed to bind arguments to a `def` or `lambda`. */
export interface CallableSignature {
  readonly name: string;
  readonly params: readonly ParamNode[];
  readonly defaults?: ReadonlyMap<string, Value>;
}

/** Evaluates parameter default expressions left-to-right at `def` or `lambda` creation time. */
export function evalDefaults(
  state: VmState,
  params: readonly ParamNode[]
): Step<ReadonlyMap<string, Value>> {
  return params.reduce<Step<ReadonlyMap<string, Value>>>(
    (acc, param) => {
      if (!acc.ok || param.default === null) {
        return acc;
      }
      const evaluated = acc.state.evaluate(acc.state, param.default);
      return evaluated.ok
        ? done(evaluated.state, new Map([...acc.value, [param.name, evaluated.value]]))
        : evaluated;
    },
    done(state, new Map())
  );
}

/** Evaluates call keyword arguments left-to-right, defensively rejecting duplicate keyword names. */
export function evalKeywords(state: VmState, keywords: readonly KeywordNode[]): Step<KeywordArgs> {
  if (keywords.length === 0) {
    return done(state, NO_KEYWORDS);
  }
  return keywords.reduce<Step<KeywordArgs>>(
    (acc, keyword) => {
      if (!acc.ok) {
        return acc;
      }
      if (acc.value.has(keyword.arg)) {
        return failure(
          acc.state,
          errorAt('SyntaxError', `keyword argument repeated: ${keyword.arg}`, keyword.span)
        );
      }
      const evaluated = acc.state.evaluate(acc.state, keyword.value);
      return evaluated.ok
        ? done(evaluated.state, new Map([...acc.value, [keyword.arg, evaluated.value]]))
        : evaluated;
    },
    done(state, new Map())
  );
}

function requiredCount(params: readonly ParamNode[]): number {
  return params.filter((param) => param.default === null).length;
}

function tooManyPositionalError(sig: CallableSignature, given: number, span: Span): Outcome<never> {
  const min = requiredCount(sig.params);
  const max = sig.params.length;
  const expected =
    min === max
      ? `${max} positional ${max === 1 ? 'argument' : 'arguments'}`
      : `from ${min} to ${max} positional arguments`;
  const were = `${given} ${given === 1 ? 'was' : 'were'} given`;
  return fail(errorAt('TypeError', `${sig.name}() takes ${expected} but ${were}`, span));
}

function formatMissingNames(names: readonly string[]): string {
  if (names.length === 1) {
    return `'${names[0]}'`;
  }
  if (names.length === 2) {
    return `'${names[0]}' and '${names[1]}'`;
  }
  const head = names
    .slice(0, -1)
    .map((item) => `'${item}'`)
    .join(', ');
  return `${head}, and '${names[names.length - 1]}'`;
}

function missingRequiredError(
  name: string,
  missing: readonly string[],
  span: Span
): Outcome<never> {
  const word = missing.length === 1 ? 'argument' : 'arguments';
  return fail(
    errorAt(
      'TypeError',
      `${name}() missing ${missing.length} required positional ${word}: ${formatMissingNames(missing)}`,
      span
    )
  );
}

function bindKeywordEntries(
  sig: CallableSignature,
  initial: ReadonlyMap<string, Value>,
  keywords: KeywordArgs,
  span: Span
): Outcome<ReadonlyMap<string, Value>> {
  const paramNames = new Set(sig.params.map((param) => param.name));
  return [...keywords.entries()].reduce<Outcome<ReadonlyMap<string, Value>>>(
    (acc, entry: readonly [string, Value]) => {
      if (!acc.ok) {
        return acc;
      }
      const [key, value] = entry;
      if (!paramNames.has(key)) {
        return fail(
          errorAt('TypeError', `${sig.name}() got an unexpected keyword argument '${key}'`, span)
        );
      }
      if (acc.value.has(key)) {
        return fail(
          errorAt('TypeError', `${sig.name}() got multiple values for argument '${key}'`, span)
        );
      }
      return ok(new Map([...acc.value, [key, value]]));
    },
    ok(initial)
  );
}

function applyDefaults(
  sig: CallableSignature,
  bound: ReadonlyMap<string, Value>
): ReadonlyMap<string, Value> {
  return sig.params.reduce<ReadonlyMap<string, Value>>((acc, param) => {
    if (acc.has(param.name)) {
      return acc;
    }
    const fallback = sig.defaults?.get(param.name);
    return fallback === undefined ? acc : new Map([...acc, [param.name, fallback]]);
  }, bound);
}

/**
 * Binds positional arguments, keyword arguments, and pre-evaluated defaults to a function or lambda's
 * parameters using CPython 3.12's argument-matching rules and TypeError messages.
 */
export function bindArguments(
  sig: CallableSignature,
  callArgs: CallArgs,
  span: Span
): Outcome<ReadonlyMap<string, Value>> {
  if (callArgs.positional.length > sig.params.length) {
    return tooManyPositionalError(sig, callArgs.positional.length, span);
  }
  const positional = new Map<string, Value>(
    callArgs.positional.map((value, index) => [sig.params[index].name, value] as const)
  );
  const keywordResult = bindKeywordEntries(sig, positional, callArgs.keywords, span);
  if (!keywordResult.ok) {
    return keywordResult;
  }
  const withDefaults = applyDefaults(sig, keywordResult.value);
  const missing = sig.params
    .map((param) => param.name)
    .filter((paramName) => !withDefaults.has(paramName));
  return missing.length > 0 ? missingRequiredError(sig.name, missing, span) : ok(withDefaults);
}
