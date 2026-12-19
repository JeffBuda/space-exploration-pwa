import type { Span } from '../ast/nodes';

/**
 * Error kinds. The Python names match CPython 3.12 so the future `try/except` behaves the same (LANGUAGE.md section 9).
 * The last four are PyBot's own: resource limits (SPEC.md section 6) and the honest "the VM does not run this yet".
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
  | 'ReturnTypeError'
  | 'BudgetExceeded'
  | 'AllocationLimit'
  | 'MemoryLimit'
  | 'NotYetSupported';

/** A fault: its kind, a message in CPython's shape, and the source position it is reported at. */
export interface PyError {
  readonly kind: ErrorKind;
  readonly message: string;
  readonly span: Span;
}

export function errorAt(kind: ErrorKind, message: string, span: Span): PyError {
  return { kind, message, span };
}
