import { useCallback, useState } from 'react';
import { encodeOrders } from '../sim';
import type { Orders } from '../types';
import { DEFAULT_DRAFT } from './encounterView';

export interface CapitalEncounterControls {
  /** The orders being set up; the view reads them through the ship's real limits. */
  readonly draft: Orders;
  /** The turn the last order was fired in, so a double tap cannot fire two turns. */
  readonly firedTurn: number;
  readonly set: (patch: Partial<Orders>) => void;
  readonly fire: (orders: Orders, turn: number) => void;
}

/** Draft orders and the fire button: one input is logged per turn. */
export function useCapitalEncounterControls(
  input: (raw: readonly number[]) => void,
  playing: boolean
): CapitalEncounterControls {
  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const [firedTurn, setFiredTurn] = useState(-1);
  const set = useCallback((patch: Partial<Orders>) => {
    setDraft((current) => ({ ...current, ...patch }));
  }, []);
  const fire = useCallback(
    (orders: Orders, turn: number) => {
      if (!playing || turn === firedTurn) return;
      setFiredTurn(turn);
      input(encodeOrders(orders));
    },
    [input, playing, firedTurn]
  );
  return { draft, firedTurn, set, fire };
}
