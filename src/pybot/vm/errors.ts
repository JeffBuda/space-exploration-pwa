import type { Span } from '../ast/nodes';

/**
 * Error kinds. The Python names match CPython 3.12 so the future `try/except` behaves the same (LANGUAGE.md section 9).
 * The kinds after ReturnTypeError are PyBot's own: resource limits, memory rules and rejected commands (SPEC.md section
 * 6), and the honest "the VM does not run this yet".
 */
export type ErrorKind =
  | 'NameError'
  | 'UnboundLocalError'
  | 'TypeError'
  | 'ValueError'
  | 'IndexError'
  | 'KeyError'
  | 'AttributeError'
  | 'ZeroDivisionError'
  | 'OverflowError'
  | 'RecursionError'
  | 'SyntaxError'
  | 'ImportError'
  | 'ReturnTypeError'
  | 'BudgetExceeded'
  | 'AllocationLimit'
  | 'MemoryLimit'
  | 'MemoryTypeError'
  | 'CommandRejected'
  | 'NotYetSupported';

/** One line of a fault's call stack: the function, and the line it was at (its call site, or the fault for the innermost). */
export interface TraceLine {
  readonly name: string;
  readonly span: Span;
}

/**
 * A fault: its kind, a message in CPython's shape, the source position it is reported at, and the call stack it crossed
 * (outermost first). `trace` is empty until the fault meets the state it happened in; `failure` fills it in.
 */
export interface PyError {
  readonly kind: ErrorKind;
  readonly message: string;
  readonly span: Span;
  readonly trace: readonly TraceLine[];
}

export function errorAt(kind: ErrorKind, message: string, span: Span): PyError {
  return { kind, message, span, trace: [] };
}
