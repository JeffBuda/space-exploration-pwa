import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { SOLDIERING_CIRCUIT } from '../constants';
import { SOLDIERING_CIRCUIT_CONFIG } from '../config';
import { SOLDIERING_CIRCUIT_SIM } from '../sim';
import type {
  SoldieringCircuitConfig,
  SoldieringCircuitInput,
  SoldieringCircuitSimState,
} from '../types';
import { SoldieringCircuitHostView } from './SoldieringCircuitHostView';
import {
  useSoldieringCircuitControls,
  type SoldieringCircuitControls,
} from './useSoldieringCircuitControls';

const VIEW: MinigameView<
  SoldieringCircuitConfig,
  SoldieringCircuitSimState,
  SoldieringCircuitInput,
  SoldieringCircuitControls
> = {
  sim: SOLDIERING_CIRCUIT_SIM,
  configFor: () => SOLDIERING_CIRCUIT_CONFIG,
  useControls: useSoldieringCircuitControls,
  View: SoldieringCircuitHostView,
};

/** Soldiering on the host: the gate switches, and the d100 skip in the dock. */
export const SOLDIERING_CIRCUIT_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${String(SOLDIERING_CIRCUIT.D100_SUCCESS_THRESHOLD)}+ wins)`,
});
