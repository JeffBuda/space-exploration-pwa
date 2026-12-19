import type { ParseError } from '../grammar/errors';
import { diagnostic, type Diagnostic } from './diagnostic';
import { unsupportedDiagnostic } from './unsupported';

/** A parse failure, as the one diagnostic the player sees for it (SPEC section 1, PB-042). */
export function parseDiagnostic(error: ParseError): Diagnostic {
  const { code, span, construct } = error;
  if (code !== 'unsupported') {
    return diagnostic(code, span);
  }
  return construct === undefined
    ? diagnostic('syntax', span)
    : unsupportedDiagnostic(construct, span);
}
