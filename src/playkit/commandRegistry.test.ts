import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { COMMANDS, type CommandSpec } from '@/engine/commands';
import { lookup } from '@/lib/records';
import { INTENT_LEDGER } from './ledger';
import type { LedgerEntry } from './types';

const registry: Readonly<Record<string, CommandSpec>> = COMMANDS;
const ledgerKeys = Object.keys(INTENT_LEDGER);

function specOf(key: string): CommandSpec {
  const spec = lookup(registry, key);
  if (!spec) throw new Error(`no registry entry for ${key}`);
  return spec;
}

function ledgerEntryOf(key: string): LedgerEntry {
  const entry = lookup(INTENT_LEDGER, key);
  if (!entry) throw new Error(`no ledger entry for ${key}`);
  return entry;
}

function ledgerRisk(entry: LedgerEntry): string {
  return typeof entry === 'string' ? entry : entry.risk;
}

describe('charter: every GameAction type has exactly one registry entry', () => {
  it('names the same action types as the ledger, no more and no fewer', () => {
    expect(Object.keys(registry).sort()).toEqual([...ledgerKeys].sort());
  });
});

describe('charter: every ledger intent maps to its registry entry, and internal stays internal', () => {
  it.each(ledgerKeys)('%s keeps the ledger risk', (key) => {
    expect(specOf(key).risk).toBe(ledgerRisk(ledgerEntryOf(key)));
  });
});

describe('charter: PyBot-callable actions carry pybot names in the registry (PB-100, OQ-10)', () => {
  it('marks MINIGAME_ACKNOWLEDGE_RESULT and all player verbs callable by PyBot', () => {
    const named = ledgerKeys.flatMap((key) => {
      const name = specOf(key).pybot;
      return name === undefined ? [] : [{ key, name }];
    });
    expect(named).toContainEqual({
      key: 'MINIGAME_ACKNOWLEDGE_RESULT',
      name: 'acknowledge_result',
    });
    expect(named).toContainEqual({ key: 'UNDOCK_TO_ORBIT', name: 'undock' });
    expect(named).toContainEqual({ key: 'EXECUTE_TRADE', name: ['buy', 'sell'] });
    expect(named.length).toBe(35);
  });
});

describe('charter: the API.md excluded set carries no pybot name (default deny)', () => {
  const excludedByName = [
    'TICK',
    'RESET_NEW_RUN',
    'COMPLETE_INSTALL',
    'MINIGAME_SUBMIT',
    'MINIGAME_ABORT',
    'ABORT_LANDING',
    'START_MINIGAME',
    'TRIGGER_PIRATE_AMBUSH',
    'PIRATE_BREACH',
    'TAP_ROUTE_NODE',
    'RECORD_AUTOBOT_STEP',
    'START_AUTOBOT_CHARTER',
    'UPDATE_AUTOBOT_ORDERS',
    'SET_AUTOBOT_MODE',
    'DISMISS_FINANCIAL_ALERT',
    'CONTINUE_ENDLESS_MODE',
  ];
  const excludedPrefixes = ['DEBUG_', 'TOGGLE_'];
  const excluded = [
    ...excludedByName,
    ...ledgerKeys.filter((key) => excludedPrefixes.some((prefix) => key.startsWith(prefix))),
  ];

  it.each(excluded)('%s has no pybot name', (key) => {
    expect(specOf(key).pybot, key).toBeUndefined();
  });

  it('has no entry for ADVANCE_MINING, which is no longer an action (S0a-2)', () => {
    expect(lookup(registry, 'ADVANCE_MINING')).toBeUndefined();
  });
});

describe('L3 property: the registry marks an action internal exactly when the ledger does', () => {
  it('holds for any action type drawn from the ledger', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ledgerKeys),
        (key) => (specOf(key).risk === 'internal') === (ledgerEntryOf(key) === 'internal')
      )
    );
  });
});
