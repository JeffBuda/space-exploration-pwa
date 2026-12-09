/**
 * Sine and cosine in whole degrees and permille (1000 = 1.0), from a table built from integers
 * only (Bhaskara's rational approximation, within 3 permille of the true value).
 */
import { roundDiv } from './fixed';

const FULL_TURN = 360;
const HALF_TURN = 180;

function halfWave(degrees: number): number {
  const product = degrees * (HALF_TURN - degrees);
  return roundDiv(4000 * product, 40500 - product);
}

const SINE_TABLE: readonly number[] = Array.from({ length: FULL_TURN }, (_, degrees) =>
  degrees < HALF_TURN ? halfWave(degrees) : -halfWave(degrees - HALF_TURN)
);

const wrap = (degrees: number): number =>
  ((Math.round(degrees) % FULL_TURN) + FULL_TURN) % FULL_TURN;

export function sinPermille(degrees: number): number {
  return SINE_TABLE[wrap(degrees)];
}

export function cosPermille(degrees: number): number {
  return SINE_TABLE[wrap(degrees + 90)];
}
