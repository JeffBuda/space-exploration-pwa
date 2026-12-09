/** Read-only views of the intent ledger. */

import { INTENT_LEDGER } from './ledger';
import type { Intent } from './types';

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
