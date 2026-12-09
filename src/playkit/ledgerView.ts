/** Read-only views of the intent ledger. */

import { INTENT_LEDGER } from './ledger';
import type { Intent, Observation } from './types';

export interface LedgerIntent {
  readonly key: string;
  readonly intent: Intent;
}

export function ledgerIntents(): readonly LedgerIntent[] {
  return Object.entries(INTENT_LEDGER).flatMap(([key, entry]) =>
    typeof entry === 'string' ? [] : [{ key, intent: entry }]
  );
}

/** Keys in ledger order. */
export function ledgerKeysWithStatus(status: 'internal' | 'missing'): readonly string[] {
  return Object.entries(INTENT_LEDGER)
    .filter(([, entry]) => entry === status)
    .map(([key]) => key);
}

/** The game intents the player can run in `obs`. Reserved commands are always on offer and are not listed. */
export function legalIntents(obs: Observation): readonly LedgerIntent[] {
  return ledgerIntents().filter(({ intent }) => intent.legal(obs));
}
