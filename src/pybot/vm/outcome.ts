import type { PyError } from './errors';

/** The result of a pure operation on values: an answer, or the fault it raises. Faults are values, never thrown. */
export type Outcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: PyError };

export const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });

export const fail = (error: PyError): Outcome<never> => ({ ok: false, error });

/** Two outcomes as one: both values, or the first fault. */
export function both<A, B>(first: Outcome<A>, second: Outcome<B>): Outcome<readonly [A, B]> {
  if (!first.ok) {
    return first;
  }
  return second.ok ? ok([first.value, second.value] as const) : second;
}

/** Three outcomes as one: all three values, or the first fault. */
export function all3<A, B, C>(
  first: Outcome<A>,
  second: Outcome<B>,
  third: Outcome<C>
): Outcome<readonly [A, B, C]> {
  const pair = both(first, second);
  if (!pair.ok) {
    return pair;
  }
  return third.ok ? ok([...pair.value, third.value] as const) : third;
}

const isFailure = <T>(
  outcome: Outcome<T>
): outcome is Extract<Outcome<T>, { readonly ok: false }> => !outcome.ok;

/** Every value, in order, or the first fault. */
export function collect<T>(outcomes: readonly Outcome<T>[]): Outcome<readonly T[]> {
  const failed = outcomes.find(isFailure);
  if (failed !== undefined) {
    return failed;
  }
  return ok(outcomes.flatMap((outcome): readonly T[] => (outcome.ok ? [outcome.value] : [])));
}
