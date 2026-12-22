import type { Span } from '../ast/nodes';
import type { PyError, TraceLine } from './errors';
import type { Value } from './values';

/** An active def call: its name, the line it is at, and its latest captured locals snapshot for IDE debugging. */
export interface Frame {
  readonly name: string;
  readonly at: Span;
  /** Set for a helper-library frame, whose `at` is the script's call site, not a line of the library (S3-4). */
  readonly home?: 'pybot';
  /** Snapshot of this frame's local variables when calling a nested def (used by the IDE debugger). */
  readonly locals?: ReadonlyMap<string, Value>;
}

/**
 * The call stack a fault reports (SPEC.md section 6). Each outer call shows the line it was at when it made the next call;
 * the innermost frame shows the fault itself. With no frame, the fault happened in the module's own top level.
 */
function traceOf(frames: readonly Frame[], span: Span): readonly TraceLine[] {
  const outer = frames
    .slice(0, -1)
    .map((frame): TraceLine => ({ name: frame.name, span: frame.at }));
  const innermost = frames.at(-1);
  return innermost === undefined
    ? [{ name: '<module>', span }]
    : [...outer, { name: innermost.name, span }];
}

/** Gives a fault the stack it happened in, unless it already carries one from a deeper frame. */
export function attachTrace(frames: readonly Frame[], error: PyError): PyError {
  return error.trace.length > 0 ? error : { ...error, trace: traceOf(frames, error.span) };
}
