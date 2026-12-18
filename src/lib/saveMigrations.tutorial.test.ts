import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { omitKey } from '@/lib/records';
import { migrateSave } from './saveMigrationChain';

const fresh = () => createInitialGameState('tutorial-migration-seed');

describe('tutorial save migration', () => {
  it('gives a save from before tutorial mode an enabled tutorial with nothing understood', () => {
    const legacy = omitKey({ ...fresh() }, 'tutorial');
    expect(migrateSave(legacy)).toMatchObject({
      tutorial: { enabled: true, dismissedScreenIds: [] },
    });
  });

  it('keeps a saved tutorial and drops any screen id that is not a string', () => {
    const saved = {
      ...fresh(),
      tutorial: { enabled: false, dismissedScreenIds: ['install-gate', 7] },
    };
    expect(migrateSave(saved)).toMatchObject({
      tutorial: { enabled: false, dismissedScreenIds: ['install-gate'] },
    });
  });

  it('repairs a malformed tutorial block to the default', () => {
    const malformed = { ...fresh(), tutorial: 'on' };
    expect(migrateSave(malformed)).toMatchObject({
      tutorial: { enabled: true, dismissedScreenIds: [] },
    });
  });
});
