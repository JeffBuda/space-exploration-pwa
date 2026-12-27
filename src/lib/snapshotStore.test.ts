import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { fakeIndexedDb } from '@/test/fakeIndexedDb';
import { importSave } from './persistence';
import { createSnapshotStore } from './snapshotStore';

const GAME = { ...createInitialGameState('snap-seed'), credits: 321, elapsedSeconds: 90 };

describe('createSnapshotStore', () => {
  it('saves a run into a named slot and lists what the slot holds', async () => {
    const store = createSnapshotStore(fakeIndexedDb());
    expect(await store.save('before', GAME, 1_000)).toBe(true);
    const [info] = await store.refresh();
    expect(info).toMatchObject({
      name: 'before',
      savedAtMs: 1_000,
      seed: 'snap-seed',
      elapsedSeconds: 90,
      credits: 321,
    });
    expect(info?.bytes).toBeGreaterThan(1_000);
    expect(store.infos()).toHaveLength(1);
  });

  it('reads the run back as a save whose clock is the time of the restore', async () => {
    const store = createSnapshotStore(fakeIndexedDb());
    await store.save('before', GAME, 1_000);
    const json = await store.read('before', 9_999);
    const restored = importSave(json ?? '');
    expect(restored?.lastTimestampMs).toBe(9_999);
    expect(restored?.state.credits).toBe(321);
    expect(restored?.state.originalSeed).toBe('snap-seed');
  });

  it('replaces a slot of the same name and lists the newest first', async () => {
    const store = createSnapshotStore(fakeIndexedDb());
    await store.save('a', GAME, 1);
    await store.save('b', GAME, 2);
    await store.save('a', { ...GAME, credits: 5 }, 3);
    expect((await store.refresh()).map((info) => `${info.name}:${String(info.credits)}`)).toEqual([
      'a:5',
      'b:321',
    ]);
  });

  it('deletes a slot, and a missing slot reads as nothing', async () => {
    const store = createSnapshotStore(fakeIndexedDb());
    await store.save('a', GAME, 1);
    await store.remove('a');
    expect(await store.refresh()).toEqual([]);
    expect(await store.read('a', 5)).toBeNull();
    expect(await store.read('never', 5)).toBeNull();
  });

  it('keeps nothing, and says so, without IndexedDB', async () => {
    const store = createSnapshotStore(undefined);
    expect(await store.save('a', GAME, 1)).toBe(false);
    expect(await store.refresh()).toEqual([]);
    expect(await store.read('a', 1)).toBeNull();
    await expect(store.remove('a')).resolves.toBeUndefined();
  });
});
