import type { PyError } from './errors';

/** The result of a pure operation on values: an answer, or the fault it raises. Faults are values, never thrown. */
export type Outcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: PyError };

export const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });

export const fail = (error: PyError): Outcome<never> => ({ ok: false, error });
