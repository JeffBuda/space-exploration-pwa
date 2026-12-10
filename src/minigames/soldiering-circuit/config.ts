/** Soldiering's config: the window the circuit is played in. The circuit is fixed, so no key seeds it. */
import { SOLDIERING_CIRCUIT_WINDOW_STEPS } from './constants';
import type { SoldieringCircuitConfig } from './types';

export const SOLDIERING_CIRCUIT_CONFIG: SoldieringCircuitConfig = {
  windowSteps: SOLDIERING_CIRCUIT_WINDOW_STEPS,
};
