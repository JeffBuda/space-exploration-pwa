import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { omitKey } from '@/lib/records';
import { migrateSave } from './saveMigrationChain';
import { isValidColonyState, repairColonyFields } from './saveColonyState';

/** A save written before mining colonies and the hourly clock existed. */
function legacySave(maintenanceElapsedSeconds: number): Record<string, unknown> {
  const state: Record<string, unknown> = {
    ...createInitialGameState('colony-save-seed'),
    maintenanceElapsedSeconds,
  };
  return omitKey(
    omitKey(omitKey(state, 'colonies'), 'colonyEstablishment'),
    'hourlyRemainderSeconds'
  );
}

describe('save migration: hourly clock and colonies', () => {
  it('carries the legacy maintenance clock into the hourly remainder', () => {
    expect(migrateSave(legacySave(1800))).toMatchObject({ hourlyRemainderSeconds: 1800 });
  });

  it('backfills an empty colony list and no establishment on older saves', () => {
    expect(migrateSave(legacySave(0))).toMatchObject({ colonies: [], colonyEstablishment: null });
  });
});

describe('repairColonyFields', () => {
  it('drops a colony whose profit share is out of range and keeps a sound one', () => {
    const repaired = repairColonyFields({
      colonies: [
        { bodyId: 'a', profitSharePct: 5, establishedAtElapsedSeconds: 10, totalProfitCr: 0 },
        { bodyId: 'b', profitSharePct: 99, establishedAtElapsedSeconds: 10, totalProfitCr: 0 },
      ],
      colonyEstablishment: null,
    });
    expect(repaired.colonies).toEqual([
      { bodyId: 'a', profitSharePct: 5, establishedAtElapsedSeconds: 10, totalProfitCr: 0 },
    ]);
  });

  it('backfills a zero profit total on colonies saved before totals were tracked', () => {
    const repaired = repairColonyFields({
      colonies: [{ bodyId: 'a', profitSharePct: 5, establishedAtElapsedSeconds: 10 }],
      colonyEstablishment: null,
    });
    expect(repaired.colonies).toEqual([
      { bodyId: 'a', profitSharePct: 5, establishedAtElapsedSeconds: 10, totalProfitCr: 0 },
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
      colonies: [
        { bodyId: 'a', profitSharePct: 0, establishedAtElapsedSeconds: 0, totalProfitCr: 0 },
      ],
    };
    expect(isValidColonyState(bad)).toBe(false);
  });
});
