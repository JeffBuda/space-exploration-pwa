import { ELEMENTS, type PeriodicElement } from './elements';

export interface PeriodicPosition {
  readonly period: number;
  /** Table column 1–18; null for the lanthanides and actinides (the f-block). */
  readonly group: number | null;
}

const PERIOD_FIRST_Z = [1, 3, 11, 19, 37, 55, 87] as const;
const S_BLOCK_WIDTH = 2;
const F_BLOCK_END_OFFSET = 17;
const FIRST_D_GROUP_AFTER_F = 4;
const FIRST_P_GROUP_SHORT_PERIOD = 13;

function periodOf(atomicNumber: number): number {
  return PERIOD_FIRST_Z.filter((first) => first <= atomicNumber).length || 1;
}

function groupOf(period: number, atomicNumber: number): number | null {
  const offset = atomicNumber - PERIOD_FIRST_Z[period - 1];
  if (period === 1) return offset === 0 ? 1 : 18;
  if (period <= 3)
    return offset < S_BLOCK_WIDTH
      ? offset + 1
      : offset + FIRST_P_GROUP_SHORT_PERIOD - S_BLOCK_WIDTH;
  if (period <= 5) return offset + 1;
  if (offset < S_BLOCK_WIDTH) return offset + 1;
  return offset < F_BLOCK_END_OFFSET ? null : offset - F_BLOCK_END_OFFSET + FIRST_D_GROUP_AFTER_F;
}

/** Row and column of an element in the standard 18-column periodic table. */
export function periodicPosition(atomicNumber: number): PeriodicPosition {
  const period = periodOf(atomicNumber);
  return { period, group: groupOf(period, atomicNumber) };
}

/** Elements within `span` atomic numbers of `atomicNumber` that share its period, in order. */
export function rowNeighbours(atomicNumber: number, span = 2): readonly PeriodicElement[] {
  const { period } = periodicPosition(atomicNumber);
  return ELEMENTS.filter(
    (e) =>
      Math.abs(e.atomicNumber - atomicNumber) <= span &&
      periodicPosition(e.atomicNumber).period === period
  );
}
