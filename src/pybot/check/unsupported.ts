import type { Span, UnsupportedConstruct } from '../ast/nodes';
import { diagnostic, type Diagnostic } from './diagnostic';

/** A construct the grammar recognised and v1 refuses. Its children are not checked: one refusal per construct. */
export function unsupportedDiagnostic(construct: UnsupportedConstruct, span: Span): Diagnostic {
  return diagnostic(`unsupported.${construct}`, span);
}
