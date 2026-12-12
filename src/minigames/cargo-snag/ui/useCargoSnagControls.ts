import { useCallback } from 'react';
import { encodeCargoSnagInput } from '../sim';

export interface CargoSnagControls {
  readonly onFlip: (bay: number) => void;
  readonly onReset: () => void;
}

/** Each press is logged as one input, encoded by the sim's own codec. */
export function useCargoSnagControls(input: (raw: readonly number[]) => void): CargoSnagControls {
  const onFlip = useCallback(
    (bay: number) => {
      input(encodeCargoSnagInput({ kind: 'FLIP', bay }));
    },
    [input]
  );
  const onReset = useCallback(() => {
    input(encodeCargoSnagInput({ kind: 'RESET_CHAIN' }));
  }, [input]);
  return { onFlip, onReset };
}
