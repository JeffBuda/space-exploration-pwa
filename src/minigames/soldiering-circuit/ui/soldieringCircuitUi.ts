import { MINIGAME } from '@/engine/constants';
import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { soldieringCircuitConfigFor } from '../config';
import { FAULT_NODE, SINK_NODE, SOURCE_NODE, SOLDIERING_CIRCUIT } from '../constants';
import { SOLDIERING_CIRCUIT_SIM } from '../sim';
import type {
  SoldieringCircuitConfig,
  SoldieringCircuitInput,
  SoldieringCircuitSimState,
} from '../types';
import { soldieringSummaryLines } from './circuitView';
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
  instructions: (config) => ({
    title: 'Soldiering Circuit',
    startLabel: 'Start Routing',
    body: [
      `Swing the junctions so the signal runs from ${SOURCE_NODE} to ${SINK_NODE} before the ${String(config.windowSteps / MINIGAME.STEPS_PER_SECOND)} s window closes.`,
      `Routing the signal onto ${FAULT_NODE} trips a ground fault and ends the run.`,
    ],
    controls: 'Tap a junction to swing it between BUS A (FWD) and BUS B (ALT).',
  }),
  summarizeResult: (result, finalState, config) =>
    soldieringSummaryLines(result, finalState, config),
  configFor: soldieringCircuitConfigFor,
  useControls: useSoldieringCircuitControls,
  View: SoldieringCircuitHostView,
};

/** Soldiering on the host: the gate switches; start verb and Flip a Quark live in the stage shell. */
export const SOLDIERING_CIRCUIT_UI = createMinigameUi(VIEW, {
  roll: (threshold = SOLDIERING_CIRCUIT.D100_SUCCESS_THRESHOLD) =>
    `Flip a Quark (${threshold}+ locks the circuit)`,
});
