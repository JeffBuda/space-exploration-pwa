import type { InstructionRecord } from '@/pybot/vm/instructionTrace';
import { formatTrace } from '@/pybot/vm/traceFormat';
import type { StepSessionResult, TrialOutcome } from '../sim/session';

/** The runs whose instruction trace the IDE keeps; older runs fall off the front. */
export const MAX_VM_RUNS = 5;

/** One Trial run or Step, with every instruction the VM ran for it. */
export interface VmRun {
  /** Counts up from 1 within a session; never reused while the run is kept. */
  readonly id: number;
  readonly mode: 'trial' | 'step';
  readonly status: 'ok' | 'fault';
  readonly commandText: string;
  /** What the run spent against the instruction limit: the last entry's running total. */
  readonly instructions: number;
  readonly trace: readonly InstructionRecord[];
}

type VmRunDraft = Omit<VmRun, 'id'>;

const TRACE_INDENT = '  ';

function draftOfTrial(outcome: TrialOutcome): VmRunDraft | null {
  if (outcome.status === 'check-error') return null;
  return {
    mode: 'trial',
    status: outcome.status,
    commandText: outcome.commandText,
    instructions: outcome.usage.instructions,
    trace: outcome.trace,
  };
}

function draftOfStep(result: StepSessionResult): VmRunDraft | null {
  if (result.status !== 'ok' && result.status !== 'fault') return null;
  return {
    mode: 'step',
    status: result.status,
    commandText: result.commandText,
    instructions: result.usage?.instructions ?? 0,
    trace: result.trace,
  };
}

function appended(runs: readonly VmRun[], draft: VmRunDraft | null): readonly VmRun[] {
  if (draft === null || draft.trace.length === 0) return runs;
  const id = (runs.at(-1)?.id ?? 0) + 1;
  return [...runs, { ...draft, id }].slice(-MAX_VM_RUNS);
}

export const withTrialRun = (runs: readonly VmRun[], outcome: TrialOutcome): readonly VmRun[] =>
  appended(runs, draftOfTrial(outcome));

export const withStepRun = (runs: readonly VmRun[], result: StepSessionResult): readonly VmRun[] =>
  appended(runs, draftOfStep(result));

/** The one line that names a run above its trace, such as `#3 Trial ok enter_market() 469 instructions`. */
export function vmRunTitle(run: VmRun): string {
  const mode = run.mode === 'trial' ? 'Trial' : 'Step';
  return `#${String(run.id)} ${mode} ${run.status} ${run.commandText} · ${String(run.instructions)} instructions`;
}

function runText(run: VmRun): string {
  const lines = formatTrace(run.trace)
    .split('\n')
    .map((line) => `${TRACE_INDENT}${line}`);
  return [vmRunTitle(run), ...lines].join('\n');
}

export const newestFirst = (runs: readonly VmRun[]): readonly VmRun[] =>
  runs.reduceRight<readonly VmRun[]>((acc, run) => [...acc, run], []);

/** Every kept run, newest first, as pasteable text; empty when none is kept. */
export const vmRunsText = (runs: readonly VmRun[]): string =>
  newestFirst(runs).map(runText).join('\n\n');
