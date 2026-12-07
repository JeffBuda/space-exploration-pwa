import { describe, expect, it, vi } from 'vitest';
import { createPwaUpdateStore } from './pwaUpdateStore';

describe('createPwaUpdateStore', () => {
  it('starts with no update ready', () => {
    expect(createPwaUpdateStore().getSnapshot()).toEqual({ updateReady: false });
  });

  it('flags a waiting update and notifies subscribers with a new snapshot', () => {
    const store = createPwaUpdateStore();
    const listener = vi.fn();
    const before = store.getSnapshot();
    store.subscribe(listener);
    store.markUpdateReady(vi.fn());
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toEqual({ updateReady: true });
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

  it('applyUpdate without a waiting update does nothing', () => {
    expect(() => createPwaUpdateStore().applyUpdate()).not.toThrow();
  });

  it('keeps the prompt visible and swallows the error when activation fails', async () => {
    const store = createPwaUpdateStore();
    store.markUpdateReady(() => Promise.reject(new Error('boom')));
    store.applyUpdate();
    await Promise.resolve();
    expect(store.getSnapshot().updateReady).toBe(true);
  });

  it('dismiss hides the prompt once and is a no-op when nothing is shown', () => {
    const store = createPwaUpdateStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.dismiss();
    expect(listener).not.toHaveBeenCalled();
    store.markUpdateReady(vi.fn());
    store.dismiss();
    expect(store.getSnapshot()).toEqual({ updateReady: false });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
