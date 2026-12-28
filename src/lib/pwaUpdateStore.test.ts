import { describe, expect, it, vi } from 'vitest';
import { createPwaUpdateStore } from './pwaUpdateStore';

describe('createPwaUpdateStore', () => {
  it('starts with no update ready', () => {
    expect(createPwaUpdateStore().getSnapshot()).toEqual({
      updateReady: false,
      applying: false,
      canCheck: false,
      check: 'idle',
      lastCheckedAt: null,
    });
  });

  it('flags a waiting update and notifies subscribers with a new snapshot', () => {
    const store = createPwaUpdateStore();
    const listener = vi.fn();
    const before = store.getSnapshot();
    store.subscribe(listener);
    store.markUpdateReady(vi.fn());
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toMatchObject({ updateReady: true });
    expect(store.getSnapshot()).not.toBe(before);
    expect(store.getSnapshot()).toBe(store.getSnapshot());
  });

  it('stops notifying after unsubscribe', () => {
    const store = createPwaUpdateStore();
    const listener = vi.fn();
    store.subscribe(listener)();
    store.markUpdateReady(vi.fn());
    expect(listener).not.toHaveBeenCalled();
  });

  it('applyUpdate runs the registered activation callback', () => {
    const store = createPwaUpdateStore();
    const apply = vi.fn().mockResolvedValue(undefined);
    store.markUpdateReady(apply);
    store.applyUpdate();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('shows applying from the tap on, and ignores a second tap meanwhile', () => {
    const store = createPwaUpdateStore();
    const apply = vi.fn(() => new Promise<void>(() => undefined));
    store.markUpdateReady(apply);
    store.applyUpdate();
    expect(store.getSnapshot().applying).toBe(true);
    store.applyUpdate();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('applyUpdate without a waiting update does nothing', () => {
    expect(() => createPwaUpdateStore().applyUpdate()).not.toThrow();
  });

  it('keeps the prompt visible and swallows the error when activation fails', async () => {
    const store = createPwaUpdateStore();
    store.markUpdateReady(() => Promise.reject(new Error('boom')));
    store.applyUpdate();
    await Promise.resolve();
    expect(store.getSnapshot().updateReady).toBe(true);
    await vi.waitFor(() => expect(store.getSnapshot().applying).toBe(false));
  });

  it('dismiss hides the prompt once and is a no-op when nothing is shown', () => {
    const store = createPwaUpdateStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.dismiss();
    expect(listener).not.toHaveBeenCalled();
    store.markUpdateReady(vi.fn());
    store.dismiss();
    expect(store.getSnapshot().updateReady).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('does not publish again when the same waiting update is reported twice', () => {
    const store = createPwaUpdateStore();
    const listener = vi.fn();
    store.markUpdateReady(vi.fn());
    store.subscribe(listener);
    const second = vi.fn();
    store.markUpdateReady(second);
    expect(listener).not.toHaveBeenCalled();
    store.applyUpdate();
    expect(second).toHaveBeenCalledTimes(1);
  });

  describe('checkForUpdate', () => {
    it('does nothing until a checker is attached', async () => {
      const store = createPwaUpdateStore();
      const listener = vi.fn();
      store.subscribe(listener);
      await store.checkForUpdate();
      expect(listener).not.toHaveBeenCalled();
      expect(store.getSnapshot().canCheck).toBe(false);
    });

    it('attaching a checker makes checks possible', () => {
      const store = createPwaUpdateStore();
      store.attachChecker(() => Promise.resolve('current'));
      expect(store.getSnapshot().canCheck).toBe(true);
    });

    it.each([
      ['current', 'current'],
      ['offline', 'offline'],
      ['failed', 'failed'],
      ['update-ready', 'idle'],
    ] as const)('maps the outcome %s to the state %s', async (outcome, state) => {
      const store = createPwaUpdateStore();
      store.attachChecker(() => Promise.resolve(outcome));
      await store.checkForUpdate();
      expect(store.getSnapshot().check).toBe(state);
    });

    it('shows checking while the look is under way, and runs one look at a time', async () => {
      const store = createPwaUpdateStore();
      let finish: (outcome: 'current') => void = () => undefined;
      const checker = vi.fn(
        () =>
          new Promise<'current'>((resolve) => {
            finish = resolve;
          })
      );
      store.attachChecker(checker);
      const first = store.checkForUpdate();
      expect(store.getSnapshot().check).toBe('checking');
      await store.checkForUpdate();
      expect(checker).toHaveBeenCalledTimes(1);
      finish('current');
      await first;
      expect(store.getSnapshot().check).toBe('current');
    });

    it('reports a checker that throws as failed', async () => {
      const store = createPwaUpdateStore();
      store.attachChecker(() => Promise.reject(new Error('boom')));
      await store.checkForUpdate();
      expect(store.getSnapshot().check).toBe('failed');
    });

    it('keeps an update that became ready while the look was running', async () => {
      const store = createPwaUpdateStore();
      store.attachChecker(() => {
        store.markUpdateReady(vi.fn());
        return Promise.resolve('update-ready');
      });
      await store.checkForUpdate();
      expect(store.getSnapshot()).toMatchObject({
        updateReady: true,
        canCheck: true,
        check: 'idle',
      });
    });
  });

  describe('recordCheck', () => {
    it('keeps the time of the last answered look and notifies subscribers', () => {
      const store = createPwaUpdateStore();
      const listener = vi.fn();
      store.subscribe(listener);
      store.recordCheck(4_000);
      expect(store.getSnapshot().lastCheckedAt).toBe(4_000);
      store.recordCheck(9_000);
      expect(store.getSnapshot().lastCheckedAt).toBe(9_000);
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('survives a later check that finds nothing new', async () => {
      const store = createPwaUpdateStore();
      store.attachChecker(() => Promise.resolve('offline'));
      store.recordCheck(4_000);
      await store.checkForUpdate();
      expect(store.getSnapshot().lastCheckedAt).toBe(4_000);
    });
  });
});
