import type { Expression, Statement } from '../ast/nodes';
import type { PyError } from './errors';
import type { Value } from './values';

/**
 * Names visible to one frame. `locals` is null at module level, where every name is a global; inside a def it is
 * the set of names the def binds, so a read of one of them before its assignment is UnboundLocalError.
 */
export interface Scope {
  readonly values: ReadonlyMap<string, Value>;
  readonly locals: ReadonlySet<string> | null;
}

export interface VmState {
  readonly instructions: number;
  readonly allocations: number;
  /** Elements copied by collection updates so far (PB-127). */
  readonly copied: number;
  readonly depth: number;
  readonly scope: Scope;
  /** The module's names, which every def reads as globals. Kept equal to `scope.values` at module level. */
  readonly module: ReadonlyMap<string, Value>;
  /** Runs a statement list. Injected by the composition root so calls and statements do not import each other. */
  readonly runBlock: BlockRunner;
  /** Evaluates an expression. Injected for the same reason, so the modules that evaluate parts of a call do not form a cycle. */
  readonly evaluate: ExprEvaluator;
}

export type ExprEvaluator = (state: VmState, node: Expression) => Step<Value>;

export type BlockRunner = (state: VmState, body: readonly Statement[]) => Flow;

/** An expression step: a value and the state after it, or a fault. Faults are values, never thrown (PB-115). */
export type Step<T> =
  | { readonly ok: true; readonly value: T; readonly state: VmState }
  | { readonly ok: false; readonly error: PyError };

/**
 * The outcome of a statement. `next`, `break` and `continue` keep running the enclosing block or loop; `return`
 * leaves the def; `fault` stops the run.
 */
export type Flow =
  | { readonly tag: 'next' | 'break' | 'continue'; readonly state: VmState }
  | { readonly tag: 'return'; readonly value: Value; readonly state: VmState }
  | { readonly tag: 'fault'; readonly error: PyError };

export function done<T>(state: VmState, value: T): Step<T> {
  return { ok: true, value, state };
}

export function failure(error: PyError): Step<never> {
  return { ok: false, error };
}

/** Carries a step into the next flow, or turns its fault into the flow's fault. */
export function continueWith<T>(step: Step<T>, next: (state: VmState, value: T) => Flow): Flow {
  return step.ok ? next(step.state, step.value) : { tag: 'fault', error: step.error };
}
