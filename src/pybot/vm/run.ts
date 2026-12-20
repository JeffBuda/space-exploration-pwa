import type { CheckedProgram } from '../check/check';
import type { Span } from '../ast/nodes';
import { callFunction } from './calls';
import { attachTrace } from './trace';
import { errorAt, type PyError } from './errors';
import { evalExpr } from './expressions';
import { emptyMemory } from './memory';
import { MEMORY_NAME } from './names';
import { seededRandom, type RandomState } from './random/mersenne';
import { runBlock } from './statements';
import type { Host, VmState } from './state';
import type { Value } from './values';

/** How one run ended: the value `main()` returned, or the fault that stopped it (SPEC.md section 2). */
export type RunOutcome =
  | { readonly status: 'returned'; readonly value: Value }
  | { readonly status: 'raised'; readonly error: PyError };

/** What a run spent, from its own counters (LANGUAGE.md section 8). Each only grows during a run. */
export interface Usage {
  readonly instructions: number;
  readonly allocations: number;
  readonly copied: number;
}

/**
 * A run's outcome with what it left behind. The console lines are kept whether the run returned or raised. `random` and
 * `memory` are the ones to keep: after a return they hold the run's writes; after a fault they are the ones the run
 * started with, so a fault leaves no trace in either (PB-031).
 */
export interface RunReport {
  readonly outcome: RunOutcome;
  readonly console: readonly string[];
  readonly random: RandomState;
  readonly memory: Value;
  readonly usage: Usage;
}

/**
 * The host's run contract (SPEC.md section 2): the top level once, then `main()` with no arguments. `main()` may return
 * None or a command value; the host plans a command after the run (src/pybot/host). Any other value is a
 * ReturnTypeError, and that rolls the run back like any fault.
 */
export function runProgram(
  program: CheckedProgram,
  random: RandomState = seededRandom(0),
  memory: Value = emptyMemory(),
  host?: Host
): RunReport {
  const report = runWithConsole(program, random, memory, host);
  const returnsNothingOrCommand =
    report.outcome.status === 'returned' &&
    (report.outcome.value.type === 'None' || report.outcome.value.type === 'command');
  return report.outcome.status === 'returned' && !returnsNothingOrCommand
    ? faultedReport(
        report,
        errorAt('ReturnTypeError', 'main() must return a command or None', program.module.span),
        random,
        memory
      )
    : report;
}

/** The raw outcome of a run, with no return contract; the tests and goldens read values through it. */
export function evaluateMain(program: CheckedProgram): RunOutcome {
  return runWithConsole(program).outcome;
}

/**
 * The raw run, with no return contract. The console is kept whatever happens; the generator and memory are kept only
 * if the run returns (SPEC.md section 6). A run given no generator starts from seed 0.
 */
export function runWithConsole(
  program: CheckedProgram,
  random: RandomState = seededRandom(0),
  memory: Value = emptyMemory(),
  host?: Host
): RunReport {
  const globals = new Map<string, Value>([[MEMORY_NAME, memory]]);
  const start: VmState = {
    hosted:
      host === undefined
        ? undefined
        : { scope: host.global, built: new Set<string>(), query: host.query },
    instructions: 0,
    allocations: 0,
    copied: 0,
    console: [],
    random,
    frames: [],
    scope: { values: globals, locals: null },
    module: globals,
    runBlock,
    evaluate: evalExpr,
  };
  const top = runBlock(start, program.module.body);
  return top.tag === 'fault'
    ? reportOf(raised(top.error), top.state, random, memory)
    : callMain(top.state, program.module.span, random, memory);
}

function callMain(state: VmState, span: Span, random: RandomState, memory: Value): RunReport {
  const main = state.module.get('main');
  if (main?.type !== 'function') {
    return reportOf(
      raised(errorAt('NameError', "name 'main' is not defined", span)),
      state,
      random,
      memory
    );
  }
  const called = callFunction(state, main, [], main.definition.span);
  const outcome: RunOutcome = called.ok
    ? { status: 'returned', value: called.value }
    : raised(called.error);
  return reportOf(outcome, called.state, random, memory);
}

/** Keeps the run's writes after a return, and the starting state after a fault (PB-031). */
function reportOf(
  outcome: RunOutcome,
  state: VmState,
  started: RandomState,
  startMemory: Value
): RunReport {
  const returned = outcome.status === 'returned';
  return {
    outcome,
    console: state.console,
    random: returned ? state.random : started,
    memory: returned ? (state.module.get(MEMORY_NAME) ?? startMemory) : startMemory,
    usage: {
      instructions: state.instructions,
      allocations: state.allocations,
      copied: state.copied,
    },
  };
}

function faultedReport(
  report: RunReport,
  error: PyError,
  started: RandomState,
  startMemory: Value
): RunReport {
  return { ...report, outcome: raised(error), random: started, memory: startMemory };
}

function raised(error: PyError): RunOutcome {
  return { status: 'raised', error: attachTrace([], error) };
}
