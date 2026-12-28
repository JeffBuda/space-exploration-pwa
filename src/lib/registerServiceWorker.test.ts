import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPwaUpdateStore } from './pwaUpdateStore';
import {
  SW_UPDATE_CHECK_MIN_INTERVAL_MS,
  UPDATE_RELOAD_FALLBACK_MS,
  applyWaitingUpdate,
  checkForServiceWorkerUpdate,
  startServiceWorker,
  type CheckableRegistration,
  type RegisterSwOptions,
  type VisibilitySource,
} from './registerServiceWorker';

/** A worker whose state the test moves, announcing each move like the browser does. */
function fakeWorker(initial: ServiceWorkerState) {
  const listeners = new Set<() => void>();
  const worker = {
    state: initial,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  return {
    worker: worker as unknown as ServiceWorker,
    moveTo: (state: ServiceWorkerState) => {
      worker.state = state;
      [...listeners].forEach((listener) => listener());
    },
    listenerCount: () => listeners.size,
  };
}

function fakeRegistration(overrides: Partial<CheckableRegistration> = {}) {
  return {
    update: vi.fn().mockResolvedValue(undefined),
    installing: null,
    waiting: null,
    ...overrides,
  } satisfies CheckableRegistration;
}

/** A service worker container whose `controllerchange` the test fires, as the browser does. */
function fakeContainer() {
  const listeners: (() => void)[] = [];
  return {
    serviceWorker: {
      addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
    },
    changeController: () => listeners.forEach((listener) => listener()),
    listenerCount: () => listeners.length,
  };
}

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
  const container = fakeContainer();
  const reload = vi.fn();
  const note = vi.fn();
  startServiceWorker({
    register,
    store,
    visibility,
    now: () => nowMs,
    isOnline,
    serviceWorker: container.serviceWorker,
    reload,
    note,
  });
  const registration = fakeRegistration();
  const registerWith = (given: unknown) =>
    options.onRegisteredSW?.('/sw.js', given as ServiceWorkerRegistration | undefined);
  return {
    store,
    updateSW,
    container,
    reload,
    note,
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

describe('checkForServiceWorkerUpdate', () => {
  it('reports offline without asking the server', async () => {
    const registration = fakeRegistration();
    await expect(checkForServiceWorkerUpdate(registration, () => false)).resolves.toBe('offline');
    expect(registration.update).not.toHaveBeenCalled();
  });

  it('reports a failed server lookup', async () => {
    const registration = fakeRegistration({ update: vi.fn().mockRejectedValue(new Error('x')) });
    await expect(checkForServiceWorkerUpdate(registration, () => true)).resolves.toBe('failed');
  });

  it('reports current when the server has nothing newer', async () => {
    const registration = fakeRegistration();
    await expect(checkForServiceWorkerUpdate(registration, () => true)).resolves.toBe('current');
    expect(registration.update).toHaveBeenCalledTimes(1);
  });

  it('reports an update that is already waiting, such as one the player put off', async () => {
    const registration = fakeRegistration({ waiting: fakeWorker('installed').worker });
    await expect(checkForServiceWorkerUpdate(registration, () => true)).resolves.toBe(
      'update-ready'
    );
  });

  it('waits for a worker that is still installing, then reports it waiting', async () => {
    const incoming = fakeWorker('installing');
    const registration = fakeRegistration({ installing: incoming.worker });
    const outcome = checkForServiceWorkerUpdate(registration, () => true);
    await Promise.resolve();
    await Promise.resolve();
    incoming.moveTo('installed');
    Object.assign(registration, { waiting: incoming.worker, installing: null });
    await expect(outcome).resolves.toBe('update-ready');
    expect(incoming.listenerCount()).toBe(0);
  });

  it('reports failed when the installing worker is discarded', async () => {
    const incoming = fakeWorker('parsed');
    const registration = fakeRegistration({ installing: incoming.worker });
    const outcome = checkForServiceWorkerUpdate(registration, () => true);
    await Promise.resolve();
    await Promise.resolve();
    incoming.moveTo('redundant');
    await expect(outcome).resolves.toBe('failed');
  });

  it('does not wait for a worker that has already finished installing', async () => {
    const registration = fakeRegistration({
      installing: fakeWorker('installed').worker,
      waiting: fakeWorker('installed').worker,
    });
    await expect(checkForServiceWorkerUpdate(registration, () => true)).resolves.toBe(
      'update-ready'
    );
  });
});

describe('applyWaitingUpdate', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function setupApply(activate: () => Promise<void> = () => Promise.resolve()) {
    vi.useFakeTimers();
    const container = fakeContainer();
    const reload = vi.fn();
    const note = vi.fn();
    const apply = applyWaitingUpdate({
      activate,
      serviceWorker: container.serviceWorker,
      reload,
      note,
    });
    return { container, reload, note, apply };
  }

  it('restarts the page as soon as the new worker takes over', async () => {
    const { container, reload, apply } = setupApply();
    await apply;
    container.changeController();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('restarts after the fallback delay when the browser never reports the takeover', async () => {
    const { reload, note, apply } = setupApply();
    await apply;
    vi.advanceTimersByTime(UPDATE_RELOAD_FALLBACK_MS - 1);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(note).toHaveBeenCalledWith(
      'warn',
      expect.stringContaining('did not report taking over')
    );
  });

  it('restarts only once, and says nothing, when the takeover comes before the fallback', async () => {
    const { container, reload, note, apply } = setupApply();
    await apply;
    container.changeController();
    vi.advanceTimersByTime(UPDATE_RELOAD_FALLBACK_MS);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(note).not.toHaveBeenCalled();
  });

  it('schedules no restart when activation fails, so the prompt can be retried', async () => {
    const { reload, note, apply } = setupApply(() =>
      Promise.reject(new Error('no waiting worker'))
    );
    await expect(apply).rejects.toThrow('no waiting worker');
    expect(vi.getTimerCount()).toBe(0);
    expect(reload).not.toHaveBeenCalled();
    expect(note).toHaveBeenCalledWith('error', expect.stringContaining('no waiting worker'));
  });
});

describe('startServiceWorker', () => {
  it('Reload on the prompt restarts the page even though workbox reports no update', async () => {
    const { store, container, reload, options } = setup();
    options().onNeedRefresh?.();
    store.applyUpdate();
    expect(store.getSnapshot().applying).toBe(true);
    await vi.waitFor(() => expect(container.listenerCount()).toBe(1));
    container.changeController();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('falls back to a timed restart for a page no worker controlled', async () => {
    vi.useFakeTimers();
    const { store, reload, options } = setup();
    options().onNeedRefresh?.();
    store.applyUpdate();
    await vi.advanceTimersByTimeAsync(UPDATE_RELOAD_FALLBACK_MS);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('records a registration failure, which the service worker would otherwise swallow', () => {
    const { options, note } = setup();
    options().onRegisterError?.(new TypeError('SecurityError: insecure context'));
    expect(note).toHaveBeenCalledWith(
      'error',
      'Service worker registration failed (TypeError: SecurityError: insecure context)'
    );
  });

  it('records an update check that could not fetch or install the new version', async () => {
    const { store, registerWith, note } = setup();
    registerWith(fakeRegistration({ update: vi.fn().mockRejectedValue(new Error('x')) }));
    await vi.waitFor(() => expect(store.getSnapshot().canCheck).toBe(true));
    await store.checkForUpdate();
    expect(note).toHaveBeenCalledWith('warn', expect.stringContaining('Update check failed'));
  });

  it('surfaces a waiting update and only reloads when the player applies it', () => {
    const { store, updateSW, options } = setup();
    expect(store.getSnapshot().updateReady).toBe(false);
    options().onNeedRefresh?.();
    expect(store.getSnapshot().updateReady).toBe(true);
    expect(updateSW).not.toHaveBeenCalled();
    store.applyUpdate();
    expect(updateSW).toHaveBeenCalledWith(true);
  });

  it('looks for a new version as soon as the app opens', () => {
    const { registerWith, registration } = setup();
    registerWith(registration);
    expect(registration.update).toHaveBeenCalledTimes(1);
  });

  it('does not look at launch while offline, and looks again at the next resume', () => {
    let online = false;
    const { registerWith, registration, resume } = setup(() => online);
    registerWith(registration);
    expect(registration.update).not.toHaveBeenCalled();
    online = true;
    resume(0);
    expect(registration.update).toHaveBeenCalledTimes(1);
  });

  it('checks again on resume, at most once per interval', () => {
    const { registerWith, registration, resume } = setup();
    registerWith(registration);
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS - 1);
    expect(registration.update).toHaveBeenCalledTimes(1);
    resume(1);
    expect(registration.update).toHaveBeenCalledTimes(2);
    resume(10);
    expect(registration.update).toHaveBeenCalledTimes(2);
  });

  it('ignores the page being hidden and skips the check while offline', () => {
    let online = true;
    const { registerWith, registration, resume, visibility } = setup(() => online);
    registerWith(registration);
    online = false;
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    expect(registration.update).toHaveBeenCalledTimes(1);
    online = true;
    visibility.visibilityState = 'hidden';
    resume(0);
    expect(registration.update).toHaveBeenCalledTimes(1);
    visibility.visibilityState = 'visible';
    resume(0);
    expect(registration.update).toHaveBeenCalledTimes(2);
  });

  it('survives a failed update()', async () => {
    const { registerWith, resume } = setup();
    const failing = fakeRegistration({ update: vi.fn().mockRejectedValue(new Error('offline')) });
    registerWith(failing);
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    await Promise.resolve();
    expect(failing.update).toHaveBeenCalledTimes(2);
  });

  it('brings back a prompt the player put off when a check finds the update still waiting', async () => {
    const { store, registerWith, resume, updateSW } = setup();
    registerWith(fakeRegistration({ waiting: fakeWorker('installed').worker }));
    await vi.waitFor(() => expect(store.getSnapshot().updateReady).toBe(true));
    store.dismiss();
    expect(store.getSnapshot().updateReady).toBe(false);
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    await vi.waitFor(() => expect(store.getSnapshot().updateReady).toBe(true));
    store.applyUpdate();
    expect(updateSW).toHaveBeenCalledWith(true);
  });

  it('lets the player check by hand and shows an update the check found', async () => {
    const { store, registerWith } = setup();
    const registration = fakeRegistration();
    registerWith(registration);
    expect(store.getSnapshot().canCheck).toBe(true);
    await store.checkForUpdate();
    expect(store.getSnapshot().check).toBe('current');
    Object.assign(registration, { waiting: fakeWorker('installed').worker });
    await store.checkForUpdate();
    expect(registration.update).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().updateReady).toBe(true);
  });

  it('does not listen without a registration', () => {
    const { registerWith, visibility, store } = setup();
    registerWith(undefined);
    expect(visibility.addEventListener).not.toHaveBeenCalled();
    expect(store.getSnapshot().canCheck).toBe(false);
  });

  it('defaults to the real document, clock and navigator.onLine', () => {
    const listeners: (() => void)[] = [];
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
    });
    vi.stubGlobal('navigator', { onLine: true });
    const registration = fakeRegistration();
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
    expect(registration.update).toHaveBeenCalledTimes(1);
    nowSpy.mockReturnValue(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    listeners.forEach((listener) => listener());
    expect(registration.update).toHaveBeenCalledTimes(2);
    nowSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe('startServiceWorker default restart', () => {
  it('uses the real service worker container, window.location and a timer', async () => {
    vi.useFakeTimers();
    const container = fakeContainer();
    const reload = vi.fn();
    vi.stubGlobal('navigator', { onLine: true, serviceWorker: container.serviceWorker });
    vi.stubGlobal('window', { location: { reload } });
    const store = createPwaUpdateStore();
    let options: RegisterSwOptions = {};
    startServiceWorker({
      store,
      visibility: { visibilityState: 'visible', addEventListener: vi.fn() },
      register: (given) => {
        options = given;
        return vi.fn().mockResolvedValue(undefined);
      },
    });
    options.onNeedRefresh?.();
    store.applyUpdate();
    await vi.advanceTimersByTimeAsync(UPDATE_RELOAD_FALLBACK_MS);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
});

describe('startServiceWorker last check time', () => {
  it('notes the time of each look the server answered, at launch and on resume', async () => {
    const { store, registerWith, registration, resume } = setup();
    registerWith(registration);
    await vi.waitFor(() => expect(store.getSnapshot().lastCheckedAt).toBe(1_000));
    resume(SW_UPDATE_CHECK_MIN_INTERVAL_MS);
    await vi.waitFor(() =>
      expect(store.getSnapshot().lastCheckedAt).toBe(1_000 + SW_UPDATE_CHECK_MIN_INTERVAL_MS)
    );
  });

  it('notes the time when the look found an update', async () => {
    const { store, registerWith } = setup();
    registerWith(fakeRegistration({ waiting: fakeWorker('installed').worker }));
    await vi.waitFor(() => expect(store.getSnapshot().lastCheckedAt).toBe(1_000));
  });

  it('does not note a look that failed or could not run offline', async () => {
    const failing = setup();
    failing.registerWith(
      fakeRegistration({ update: vi.fn().mockRejectedValue(new Error('down')) })
    );
    await vi.waitFor(() => expect(failing.store.getSnapshot().canCheck).toBe(true));
    await failing.store.checkForUpdate();
    expect(failing.store.getSnapshot().check).toBe('failed');
    expect(failing.store.getSnapshot().lastCheckedAt).toBeNull();

    const offline = setup(() => false);
    offline.registerWith(offline.registration);
    await offline.store.checkForUpdate();
    expect(offline.store.getSnapshot().check).toBe('offline');
    expect(offline.store.getSnapshot().lastCheckedAt).toBeNull();
  });
});
