import { useCallback } from 'react';
import { CORE_IGNITION_SIM } from '../sim';
import type { ReactorControlId } from '../types';

export interface CoreIgnitionControls {
  readonly onControl: (control: ReactorControlId) => void;
}

/** Each press is logged as one control for the next step; the sim decides what it does. */
export function useCoreIgnitionControls(
  input: (raw: readonly number[]) => void
): CoreIgnitionControls {
  const onControl = useCallback(
    (control: ReactorControlId) => {
      input(CORE_IGNITION_SIM.encodeInput(control));
    },
    [input]
  );
  return { onControl };
}
