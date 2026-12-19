import type { CheckedProgram } from '../check/check';
import type { Span } from '../ast/nodes';
import { callFunction } from './calls';
import { errorAt, type PyError } from './errors';
import { evalExpr } from './expressions';
import { runBlock } from './statements';
import type { VmState } from './state';
import type { Value } from './values';

/** How one run ended: the value `main()` returned, or the fault that stopped it (SPEC.md section 2). */
export type RunOutcome =
  | { readonly status: 'returned'; readonly value: Value }
  | { readonly status: 'raised'; readonly error: PyError };

/**
 * Runs a checked script (SPEC.md section 2): its top level once, then `main()` with no arguments. Until commands exist
 * (S3), `main()` may return only None; any other value is a ReturnTypeError.
 */
export function runProgram(program: CheckedProgram): RunOutcome {
  const outcome = evaluateMain(program);
  return outcome.status === 'returned' && outcome.value.type !== 'None'
    ? raised(
        errorAt('ReturnTypeError', 'main() must return a command or None', program.module.span)
      )
    : outcome;
}

/** Runs the top level and then `main()`, returning its raw value; `runProgram` adds the return contract on top. */
export function evaluateMain(program: CheckedProgram): RunOutcome {
  const start: VmState = {
    instructions: 0,
    allocations: 0,
    copied: 0,
    depth: 0,
    scope: { values: new Map(), locals: null },
    module: new Map(),
    runBlock,
    evaluate: evalExpr,
  };
  const top = runBlock(start, program.module.body);
  return top.tag === 'fault' ? raised(top.error) : callMain(top.state, program.module.span);
}

function callMain(state: VmState, span: Span): RunOutcome {
  const main = state.module.get('main');
  if (main?.type !== 'function') {
    return raised(errorAt('NameError', "name 'main' is not defined", span));
  }
  const called = callFunction(state, main.definition, [], main.definition.span);
  return called.ok ? { status: 'returned', value: called.value } : raised(called.error);
}

function raised(error: PyError): RunOutcome {
  return { status: 'raised', error };
}
