/** Soldiering's seeded config: the circuit the attempt is played on, and the window it is played in. */
import type { Params } from '@/engine/minigames/minigame.types';
import { resolveParams } from '@/engine/minigames/params';
import { SOLDIERING_CIRCUIT_WINDOW_STEPS } from './constants';
import { SOLDIERING_CIRCUIT_PARAMS } from './params';
import { generateCircuit } from './puzzle';
import type { SoldieringCircuitConfig } from './types';

const DEFAULT_PARAMS = resolveParams(SOLDIERING_CIRCUIT_PARAMS);

/** The circuit of the attempt identified by `key`, under `params` (the defaults when absent). */
export function soldieringCircuitConfigFor(
  key: string,
  params: Params = DEFAULT_PARAMS
): SoldieringCircuitConfig {
  const { gateCount } = resolveParams(SOLDIERING_CIRCUIT_PARAMS, params);
  return { windowSteps: SOLDIERING_CIRCUIT_WINDOW_STEPS, ...generateCircuit(key, gateCount) };
}
