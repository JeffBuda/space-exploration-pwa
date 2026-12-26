import type { Span } from '../ast/nodes';
import { findQuery } from '../queries/spec';
import { errorAt } from './errors';
import { spend } from './meter';
import { collect, fail, ok, type Outcome } from './outcome';
import { settle } from './natives';
import { done, failure, type Step, type VmState } from './state';
import { typeName, type Value } from './values';
import { arityFault } from './verbs';

function strArg(name: string, param: string, value: Value, span: Span): Outcome<string> {
  return value.type === 'str'
    ? ok(value.value)
    : fail(
        errorAt(
          'TypeError',
          `${name}() argument '${param}' must be str, not ${typeName(value)}`,
          span
        )
      );
}

/**
 * A call to a native query (API.md section 3). The arguments are checked like a verb's, then the query costs what the
 * table says and the host answers it from its read model. A tuple answer is one allocation (LANGUAGE.md section 8).
 */
export function callQuery(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const spec = findQuery(name);
  if (spec === undefined) {
    return failure(state, errorAt('NameError', `name '${name}' is not defined`, span));
  }
  const arity = arityFault(name, spec.params.length, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const checked = collect(
    args.map((value, index) => strArg(name, spec.params[index] ?? '', value, span))
  );
  if (!checked.ok) {
    return failure(state, checked.error);
  }
  const hosted = state.hosted;
  if (hosted === undefined) {
    return failure(state, errorAt('NotYetSupported', `${name}() needs the game host`, span));
  }
  const charged = spend(state, span, spec.cost, `query ${name}`);
  if (!charged.ok) {
    return charged;
  }
  const value = hosted.query(name, checked.value);
  const settled = settle(charged.state, [value], value.type === 'tuple', span);
  return settled.ok ? done(settled.state, value) : settled;
}
