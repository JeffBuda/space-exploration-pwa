/** Integer lattice noise for the planet's clouds: the same value on every engine. */
import { roundDiv } from '@/minigames/kit/fixed';

/** A well-mixed value from 0 to 255 for one lattice point. */
function latticeValue(seed: number, ix: number, iy: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 255;
}

const cellOf = (value: number, cell: number): number => Math.floor(value / cell);

/** Smooth noise from 0 to 255 at (x, y) permille, on a lattice `cell` permille wide. */
export function valueNoise(seed: number, x: number, y: number, cell: number): number {
  const ix = cellOf(x, cell);
  const iy = cellOf(y, cell);
  const fx = x - ix * cell;
  const fy = y - iy * cell;
  const top = roundDiv(
    latticeValue(seed, ix, iy) * (cell - fx) + latticeValue(seed, ix + 1, iy) * fx,
    cell
  );
  const bottom = roundDiv(
    latticeValue(seed, ix, iy + 1) * (cell - fx) + latticeValue(seed, ix + 1, iy + 1) * fx,
    cell
  );
  return roundDiv(top * (cell - fy) + bottom * fy, cell);
}

/** A stable value from 0 to 255 for a whole-number slot, such as one cloud band. */
export function slotValue(seed: number, slot: number): number {
  return latticeValue(seed, slot, 0);
}
