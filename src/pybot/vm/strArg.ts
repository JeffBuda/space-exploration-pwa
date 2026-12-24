import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { done, failure, type Step, type VmState } from './state';
import { typeName, type Value } from './values';

export interface StrArgSpec {
  readonly fnName: string;
  readonly param: string;
}

/** A host-service argument that must be a str; any other type is the TypeError CPython would raise. */
export function requireStrArg(
  state: VmState,
  spec: StrArgSpec,
  value: Value,
  span: Span
): Step<string> {
  return value.type === 'str'
    ? done(state, value.value)
    : failure(
        state,
        errorAt(
          'TypeError',
          `${spec.fnName}() argument '${spec.param}' must be str, not ${typeName(value)}`,
          span
        )
      );
}
