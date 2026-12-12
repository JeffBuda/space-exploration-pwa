import { useCallback } from 'react';
import { SOLDIERING_CIRCUIT_SIM } from '../sim';
import type { GateId } from '../types';

export interface SoldieringCircuitControls {
  readonly onToggleGate: (gate: GateId) => void;
}

/** Each gate tap is logged as one input for the next step; taps are ignored while the clock is held. */
export function useSoldieringCircuitControls(
  input: (raw: readonly number[]) => void,
  playing: boolean
): SoldieringCircuitControls {
  const onToggleGate = useCallback(
    (gate: GateId) => {
      if (playing) input(SOLDIERING_CIRCUIT_SIM.encodeInput({ gate }));
    },
    [input, playing]
  );
  return { onToggleGate };
}
