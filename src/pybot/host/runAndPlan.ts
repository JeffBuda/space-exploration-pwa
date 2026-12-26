import type { CheckedProgram } from '../check/check';
import type { RandomState } from '../vm/random/mersenne';
import type { VmOptions } from '../vm/debugTypes';
import { errorAt, type PyError } from '../vm/errors';
import { runProgramWithOptions, type RunReport } from '../vm/run';
import type { Value } from '../vm/values';
import { hostOf, type HostInput } from './hostScope';
import { planCommand, type PlanContext } from './planCommand';
import type { PlannedAction } from './plannedAction';

/** Everything one planned run needs: the host's view of the game, and the two rules the composition root injects. */
export type PlannedRunInput = HostInput &
  Pick<PlanContext, 'changesGame' | 'callable'> & {
    /** Extra VM configuration for this run, such as `{ trace: true }` to record the instruction trace. */
    readonly vmOptions?: VmOptions;
  };

export interface PlannedRun {
  /** The run as the VM left it. A refused command is a fault: its memory and generator are the ones the run started with. */
  readonly report: RunReport;
  /** The engine actions of the accepted command, in order. Empty when `main()` returned None or the run faulted. */
  readonly actions: readonly PlannedAction[];
}

/**
 * Runs `main()` once and plans the command it returned (SPEC.md section 4, steps 2 to 4). A command that the planner
 * refuses becomes a CommandRejected fault at the line that built it, and the run is rolled back (PB-031, PB-032).
 * Committing the actions and the memory is the runner's job (S4).
 */
export function runAndPlan(
  program: CheckedProgram,
  input: PlannedRunInput,
  memory: Value,
  random: RandomState
): PlannedRun {
  const report = runProgramWithOptions(program, {
    random,
    memory,
    host: hostOf(input, input),
    options: input.vmOptions,
  });
  const { outcome } = report;
  if (outcome.status !== 'returned' || outcome.value.type !== 'command') {
    return { report, actions: [] };
  }
  const command = outcome.value;
  const plan = planCommand(command, input);
  if (plan.ok) {
    return { report, actions: plan.actions };
  }
  const refused = errorAt('CommandRejected', plan.message, command.span);
  return { report: rolledBack(report, refused, random, memory), actions: [] };
}

function rolledBack(
  report: RunReport,
  error: PyError,
  random: RandomState,
  memory: Value
): RunReport {
  return { ...report, outcome: { status: 'raised', error }, random, memory };
}
