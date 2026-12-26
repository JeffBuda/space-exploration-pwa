import type { Span } from '../ast/nodes';
import { appendCharge, appendResult } from './instructionTrace';
import type { Step, VmState } from './state';
import type { Value } from './values';

/** Records the charge just made when the run is traced. `state.instructions` already includes `cost`. */
export function traceCharge(state: VmState, span: Span, kind: string, cost: number): VmState {
  if (state.trace === undefined || cost === 0) {
    return state;
  }
  const facts = { line: span.line, col: span.col, kind, cost, total: state.instructions };
  return { ...state, trace: appendCharge(state.trace, facts) };
}

/** The `seq` of the latest recorded charge; 0 when the run is not traced. */
export function traceSeq(state: VmState): number {
  return state.trace?.count ?? 0;
}

/** Notes the value of the expression charged as `seq`, when the run is traced. */
export function traceResult(step: Step<Value>, seq: number): Step<Value> {
  if (!step.ok || step.state.trace === undefined) {
    return step;
  }
  const trace = appendResult(step.state.trace, seq, step.value);
  return { ...step, state: { ...step.state, trace } };
}
