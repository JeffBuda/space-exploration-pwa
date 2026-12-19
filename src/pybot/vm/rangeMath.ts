/** The three integers of a `range` object. They are PyBot ints, so each one is a safe integer. */
export interface RangeFields {
  readonly start: number;
  readonly stop: number;
  readonly step: number;
}

/**
 * How many items `range(start, stop, step)` holds: ceil((stop - start) / step), and 0 when there are none. BigInt keeps
 * the division exact even when `stop - start` is past 2^53.
 */
export function rangeLength({ start, stop, step }: RangeFields): number {
  const span = step > 0 ? BigInt(stop) - BigInt(start) : BigInt(start) - BigInt(stop);
  const stride = BigInt(Math.abs(step));
  return span <= BigInt(0) ? 0 : Number((span + stride - BigInt(1)) / stride);
}

/** The item at a position that is already known to be in range: `start + index * step`, computed exactly. */
export function rangeItemAt({ start, step }: RangeFields, index: number): number {
  return Number(BigInt(start) + BigInt(index) * BigInt(step));
}

/** The text Python gives `repr(range(...))`: the step is shown only when it is not 1. */
export function rangeText({ start, stop, step }: RangeFields): string {
  return step === 1 ? `range(${start}, ${stop})` : `range(${start}, ${stop}, ${step})`;
}

/** `value in range(...)` for an integer: it is one of the items, which step and start decide. */
export function rangeHolds(range: RangeFields, value: number): boolean {
  const length = rangeLength(range);
  const offset = BigInt(value) - BigInt(range.start);
  const stride = BigInt(range.step);
  return (
    offset % stride === BigInt(0) &&
    offset / stride >= BigInt(0) &&
    offset / stride < BigInt(length)
  );
}
