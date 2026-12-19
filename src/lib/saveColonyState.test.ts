import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { omitKey } from '@/lib/records';
import { migrateSave } from './saveMigrationChain';
import { isValidColonyState, repairColonyFields } from './saveColonyState';

/** A save written before mining colonies and the hourly clock existed. */
function legacySave(maintenanceElapsedSeconds: number): Record<string, unknown> {
  const state: Record<string, unknown> = { ...createInitialGameState('colony-save-seed') };
  return ['colonies', 'colonyEstablishment', 'hourlyRemainderSeconds'].reduce(
    (acc, key) => omitKey(acc, key),
    { ...state, maintenanceElapsedSeconds }
  );
}

describe('save migration: hourly clock and colonies', () => {
  it('carries the legacy maintenance clock into the hourly remainder', () => {
    const migrated = migrateSave(legacySave(1800)) as { hourlyRemainderSeconds: number };
    expect(migrated.hourlyRemainderSeconds).toBe(1800);
  });

  it('backfills an empty colony list and no establishment on older saves', () => {
    const migrated = migrateSave(legacySave(0)) as {
      colonies: unknown[];
      colonyEstablishment: unknown;
    };
    expect(migrated.colonies).toEqual([]);
    expect(migrated.colonyEstablishment).toBeNull();
  });
});

describe('repairColonyFields', () => {
  it('drops a colony whose profit share is out of range and keeps a sound one', () => {
    const repaired = repairColonyFields({
      colonies: [
        { bodyId: 'a', profitSharePct: 5, establishedAtElapsedSeconds: 10 },
        { bodyId: 'b', profitSharePct: 99, establishedAtElapsedSeconds: 10 },
      ],
      colonyEstablishment: null,
    });
    expect(repaired.colonies).toEqual([
      { bodyId: 'a', profitSharePct: 5, establishedAtElapsedSeconds: 10 },
    ]);
  });

  it('turns a malformed establishment into none', () => {
    const repaired = repairColonyFields({
      colonies: [],
      colonyEstablishment: { bodyId: 'a', progressSeconds: -5, establishedAtElapsedSeconds: 0 },
    });
    expect(repaired.colonyEstablishment).toBeNull();
  });
});

describe('isValidColonyState', () => {
  it('accepts a fresh run and rejects a colony outside the profit-share range', () => {
    const fresh = createInitialGameState('colony-save-seed');
    expect(isValidColonyState(fresh)).toBe(true);
    const bad = {
      ...fresh,
      colonies: [{ bodyId: 'a', profitSharePct: 0, establishedAtElapsedSeconds: 0 }],
    };
    expect(isValidColonyState(bad)).toBe(false);
  });
});
