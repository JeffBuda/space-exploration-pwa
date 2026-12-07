import { describe, expect, it, vi } from 'vitest';
import { createPwaUpdateStore } from './pwaUpdateStore';
import {
  SW_UPDATE_CHECK_MIN_INTERVAL_MS,
  startServiceWorker,
  type RegisterSwOptions,
  type VisibilitySource,
} from './registerServiceWorker';

function setup(isOnline = () => true) {
  const store = createPwaUpdateStore();
  const updateSW = vi.fn().mockResolvedValue(undefined);
  let options: RegisterSwOptions = {};
  const register = vi.fn((given: RegisterSwOptions) => {
    options = given;
    return updateSW;
  });
  let listener: () => void = () => undefined;
  const visibility: VisibilitySource & { visibilityState: DocumentVisibilityState } = {
    visibilityState: 'visible',
    addEventListener: vi.fn((_type, given: () => void) => {
      listener = given;
    }),
  };
  let nowMs = 1_000;
  startServiceWorker({ register, store, visibility, now: () => nowMs, isOnline });
  const registration = { update: vi.fn().mockResolvedValue(undefined) };
  const registerWith = (given: unknown) =>
    options.onRegisteredSW?.('/sw.js', given as ServiceWorkerRegistration | undefined);
  return {
    store,
    updateSW,
    options: () => options,
    registration,
    registerWith,
    visibility,
    resume: (advanceMs: number) => {
      nowMs += advanceMs;
      listener();
    },
  };
}

describe('startServiceWorker', () => {
  it('surfaces a waiting update and only reloads when the player applies it', () => {
    const { store, updateSW, options } = setup();
    expect(store.getSnapshot().updateReady).toBe(false);
    options().onNeedRefresh?.();
    expect(store.getSnapshot().updateReady).toBe(true);
    expect(updateSW).not.toHaveBeenCalled();
    store.applyUpdate();
    expect(updateSW).toHaveBeenCalledWith(true);
  });

  it('checks for a new version on resume, at most once per interval', () => {
    const { registerWith, registration, resume } = setup();
    registerWith(registration);
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS - 1);
    expect(registration.update).not.toHaveBeenCalled();
    resume(1);
    expect(registration.update).toHaveBeenCalledTimes(1);
    resume(10);
    expect(registration.update).toHaveBeenCalledTimes(1);
  });

  it('ignores the page being hidden and skips the check while offline', () => {
    let online = false;
    const { registerWith, registration, resume, visibility } = setup(() => online);
    registerWith(registration);
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    expect(registration.update).not.toHaveBeenCalled();
    online = true;
    visibility.visibilityState = 'hidden';
    resume(0);
    expect(registration.update).not.toHaveBeenCalled();
    visibility.visibilityState = 'visible';
    resume(0);
    expect(registration.update).toHaveBeenCalledTimes(1);
  });

  it('survives a failed update()', async () => {
    const { registerWith, resume } = setup();
    const failing = { update: vi.fn().mockRejectedValue(new Error('offline')) };
    registerWith(failing);
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    await Promise.resolve();
    expect(failing.update).toHaveBeenCalledTimes(1);
  });

  it('does not listen without a registration', () => {
    const { registerWith, visibility } = setup();
    registerWith(undefined);
    expect(visibility.addEventListener).not.toHaveBeenCalled();
  });

  it('defaults to the real document, clock and navigator.onLine', () => {
    const listeners: (() => void)[] = [];
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
    });
    vi.stubGlobal('navigator', { onLine: true });
    const registration = { update: vi.fn().mockResolvedValue(undefined) };
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(0);
    let options: RegisterSwOptions = {};
    startServiceWorker({
      store: createPwaUpdateStore(),
      register: (given) => {
        options = given;
        return vi.fn().mockResolvedValue(undefined);
      },
    });
    options.onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration);
    nowSpy.mockReturnValue(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    listeners.forEach((listener) => listener());
    expect(registration.update).toHaveBeenCalledTimes(1);
    nowSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
