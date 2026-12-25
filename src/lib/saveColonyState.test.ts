import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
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
    omitKey(omitKey(state, 'colonies'), 'colonyEstablishments'),
    'hourlyRemainderSeconds'
  );
}

const build = (bodyId: string, progressSeconds = 0) => ({
  bodyId,
  progressSeconds,
  establishedAtElapsedSeconds: 0,
});

describe('save migration: hourly clock and colonies', () => {
  it('carries the legacy maintenance clock into the hourly remainder', () => {
    expect(migrateSave(legacySave(1800))).toMatchObject({ hourlyRemainderSeconds: 1800 });
  });

  it('backfills an empty colony list and no builds on older saves', () => {
    expect(migrateSave(legacySave(0))).toMatchObject({ colonies: [], colonyEstablishments: [] });
  });

  it('turns the retired single build of an older save into a one-build list', () => {
    const saved = { ...legacySave(0), colonyEstablishment: build('a', 7) };
    const migrated = migrateSave(saved);
    expect(migrated).toMatchObject({ colonyEstablishments: [build('a', 7)] });
    expect(migrated).not.toHaveProperty('colonyEstablishment');
  });

  it('turns an older save with no build running into an empty list', () => {
    const migrated = migrateSave({ ...legacySave(0), colonyEstablishment: null });
    expect(migrated).toMatchObject({ colonyEstablishments: [] });
    expect(migrated).not.toHaveProperty('colonyEstablishment');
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

  it('keeps every sound build in order and drops malformed ones', () => {
    const repaired = repairColonyFields({
      colonies: [],
      colonyEstablishments: [build('a'), build('b', -5), 'junk', build('c', 5)],
    });
    expect(repaired.colonyEstablishments).toEqual([build('a'), build('c', 5)]);
  });

  it('turns a malformed single build of an older save into none', () => {
    const repaired = repairColonyFields({ colonies: [], colonyEstablishment: build('a', -5) });
    expect(repaired.colonyEstablishments).toEqual([]);
  });
});

describe('isValidColonyState', () => {
  it('rejects a save whose builds are missing, not a list, or malformed', () => {
    const fresh = createInitialGameState('colony-save-seed');
    const withBuilds = (builds: unknown) =>
      ({ ...fresh, colonyEstablishments: builds }) as Partial<GameState>;
    expect(isValidColonyState(withBuilds([build('a')]))).toBe(true);
    expect(isValidColonyState(withBuilds(undefined))).toBe(false);
    expect(isValidColonyState(withBuilds('junk'))).toBe(false);
    expect(isValidColonyState(withBuilds([{ bodyId: 'x', progressSeconds: -1 }]))).toBe(false);
  });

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
