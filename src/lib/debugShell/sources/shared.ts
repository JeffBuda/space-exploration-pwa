import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '../../records';
import type { DebugRow, NounId } from '../types';

/** A noun's records: how to list them and which fields to print by default. */
export interface NounSource {
  readonly id: NounId;
  readonly singular: string;
  readonly plural: string;
  readonly columns: readonly string[];
  readonly rows: (state: GameState) => readonly DebugRow[];
  /** A line printed above the rows, for facts that are not rows (the probes in the hold). */
  readonly header?: (state: GameState) => string | null;
}

export const yn = (value: boolean): 'yes' | 'no' => (value ? 'yes' : 'no');

export const round1 = (value: number): number => Math.round(value * 10) / 10;

export function systemName(state: GameState, systemId: string): string {
  return lookup(state.universeNodes, systemId)?.name ?? systemId;
}

export const listOrNone = (items: readonly string[]): string =>
  items.length === 0 ? 'none' : items.join(',');
