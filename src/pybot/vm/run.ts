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

/** A run's outcome with the console lines it printed. The lines are kept whether the run returned or raised. */
export interface RunReport {
  readonly outcome: RunOutcome;
  readonly console: readonly string[];
}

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
  return runWithConsole(program).outcome;
}

/** The same run as `evaluateMain`, with the printed lines a fault would otherwise drop (S2-4, the console survives a fault). */
export function runWithConsole(program: CheckedProgram): RunReport {
  const start: VmState = {
    instructions: 0,
    allocations: 0,
    copied: 0,
    console: [],
    depth: 0,
    scope: { values: new Map(), locals: null },
    module: new Map(),
    runBlock,
    evaluate: evalExpr,
  };
  const top = runBlock(start, program.module.body);
  return top.tag === 'fault'
    ? report(raised(top.error), top.state)
    : callMain(top.state, program.module.span);
}

function callMain(state: VmState, span: Span): RunReport {
  const main = state.module.get('main');
  if (main?.type !== 'function') {
    return report(raised(errorAt('NameError', "name 'main' is not defined", span)), state);
  }
  const called = callFunction(state, main.definition, [], main.definition.span);
  const outcome: RunOutcome = called.ok
    ? { status: 'returned', value: called.value }
    : raised(called.error);
  return report(outcome, called.state);
}

function report(outcome: RunOutcome, state: VmState): RunReport {
  return { outcome, console: state.console };
}

function raised(error: PyError): RunOutcome {
  return { status: 'raised', error };
}
