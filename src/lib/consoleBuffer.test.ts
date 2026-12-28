// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_CONSOLE_ENTRIES,
  MAX_PERSISTED_CONSOLE_ENTRIES,
  PERSISTED_CONSOLE_KEY,
  PREVIOUS_LOAD_PREFIX,
  clearConsoleBuffer,
  formatConsoleLine,
  getConsoleBuffer,
  installConsoleBuffer,
  recordConsoleNote,
  subscribeConsoleBuffer,
  type ConsoleBufferInstallTarget,
  type ConsoleBufferStorage,
} from './consoleBuffer';
import { consoleBufferToText, filterConsoleBuffer } from './consoleBufferView';
import { noop } from './noop';

function makeTarget() {
  const calls: Record<string, unknown[][]> = {};
  const record =
    (level: string) =>
    (...args: unknown[]): void => {
      (calls[level] ??= []).push(args);
    };
  // Keyed by type, with ":capture" for the capture phase: an element's own `error` never bubbles to window.
  const listeners = new Map<string, Set<EventListener>>();
  const listenerKey = (type: string, capture: boolean | AddEventListenerOptions | undefined) =>
    capture === true ? `${type}:capture` : type;
  const errorTarget = {
    addEventListener(
      type: string,
      listener: EventListener,
      capture?: boolean | AddEventListenerOptions
    ): void {
      const key = listenerKey(type, capture);
      const set = listeners.get(key) ?? new Set<EventListener>();
      set.add(listener);
      listeners.set(key, set);
    },
    removeEventListener(
      type: string,
      listener: EventListener,
      capture?: boolean | EventListenerOptions
    ): void {
      listeners.get(listenerKey(type, capture))?.delete(listener);
    },
  };
  const dispatchError = (init: ErrorEventInit): void => {
    [...(listeners.get('error') ?? []), ...(listeners.get('error:capture') ?? [])].forEach(
      (listener) => {
        listener(new ErrorEvent('error', init));
      }
    );
  };
  const dispatchResourceError = (element: Element): void => {
    const event = new Event('error');
    Object.defineProperty(event, 'target', { value: element });
    listeners.get('error:capture')?.forEach((listener) => {
      listener(event);
    });
  };
  const dispatchRejection = (reason: unknown): void => {
    // jsdom has no `PromiseRejectionEvent`; a plain event carrying `reason` is what the handler reads.
    const event = new Event('unhandledrejection');
    Object.defineProperty(event, 'reason', { value: reason });
    listeners.get('unhandledrejection')?.forEach((listener) => {
      listener(event);
    });
  };
  const target: ConsoleBufferInstallTarget = {
    consoleLike: {
      log: record('log'),
      info: record('info'),
      warn: record('warn'),
      error: record('error'),
      debug: record('debug'),
      trace: record('trace'),
    },
    errorTarget,
    now: () => 1_700_000_000_000,
  };
  return { target, calls, dispatchError, dispatchRejection, dispatchResourceError };
}

let restore: (() => void) | null = null;

beforeEach(() => {
  clearConsoleBuffer();
});

afterEach(() => {
  restore?.();
  restore = null;
  clearConsoleBuffer();
});

describe('console buffer capture', () => {
  it('captures levels with timestamps and always calls through to the originals', () => {
    const { target, calls } = makeTarget();
    restore = installConsoleBuffer(target);
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    fake.warn('careful', 42);
    fake.log('hello');
    expect(calls.warn).toEqual([['careful', 42]]);
    expect(calls.log).toEqual([['hello']]);
    const buffer = getConsoleBuffer();
    expect(buffer).toHaveLength(2);
    expect(buffer[0]?.level).toBe('warn');
    expect(buffer[0]?.message).toContain('"careful"');
    expect(buffer[0]?.message).toContain('42');
    expect(buffer[1]?.level).toBe('log');
    expect(typeof buffer[0]?.timestampMs).toBe('number');
  });

  it('serializes Errors with stack detail, circular objects, elements and deep values safely', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer(target);
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    const error = new Error('boom');
    fake.error('failed', error);
    const circular: Record<string, unknown> = { name: 'loop' };
    circular.self = circular;
    fake.log(circular);
    const element = document.createElement('button');
    element.id = 'mic';
    element.className = 'primary big';
    fake.info(element);
    fake.debug({ nested: { deep: { deeper: { tooDeep: true } } } });
    const entry = getConsoleBuffer()[0];
    expect(entry?.message).toContain('Error: boom');
    expect(entry?.detail).toContain('Error: boom');
    expect(entry?.detail).toContain('at ');
    const text = consoleBufferToText(getConsoleBuffer());
    expect(text).toContain('[Circular]');
    expect(text).toContain('<button#mic.primary.big>');
    expect(text).toContain('{…}');
    expect(text).not.toContain('tooDeep');
  });

  it('captures a stack for console.trace', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer(target);
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    fake.trace('checkpoint');
    const entry = getConsoleBuffer()[0];
    expect(entry?.level).toBe('trace');
    expect(entry?.detail).toContain('console.trace');
  });

  it('is re-entrancy safe when the original console method logs again', () => {
    const { target } = makeTarget();
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    let recursed = false;
    fake.error = (): void => {
      if (!recursed) {
        recursed = true;
        fake.error('inner');
      }
    };
    restore = installConsoleBuffer(target);
    expect(() => {
      fake.error('outer');
    }).not.toThrow();
    // The inner call went straight to the original; only the outer call was captured.
    expect(getConsoleBuffer()).toHaveLength(1);
    expect(getConsoleBuffer()[0]?.message).toContain('"outer"');
  });

  it('restores the original console methods and stops capturing', () => {
    const { target } = makeTarget();
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    const original = fake.log;
    restore = installConsoleBuffer(target);
    expect(fake.log).not.toBe(original);
    restore();
    restore = null;
    expect(fake.log).toBe(original);
    fake.log('after restore');
    expect(getConsoleBuffer()).toHaveLength(0);
  });
});

describe('console buffer runtime errors', () => {
  it('captures window error events with location and stack', () => {
    const { target, dispatchError } = makeTarget();
    restore = installConsoleBuffer(target);
    dispatchError({
      message: 'Uncaught TypeError: x is not a function',
      filename: 'app.js',
      lineno: 12,
      colno: 3,
      error: new Error('x is not a function'),
    });
    const entry = getConsoleBuffer()[0];
    expect(entry?.level).toBe('unhandled');
    expect(entry?.message).toContain('app.js:12:3');
    expect(entry?.detail).toContain('Error: x is not a function');
  });

  it('captures unhandled promise rejections', () => {
    const { target, dispatchRejection } = makeTarget();
    restore = installConsoleBuffer(target);
    dispatchRejection(new Error('network gone'));
    dispatchRejection('plain string reason');
    const buffer = getConsoleBuffer();
    expect(buffer).toHaveLength(2);
    expect(buffer[0]?.message).toContain('Unhandled promise rejection: Error: network gone');
    expect(buffer[0]?.detail).toContain('network gone');
    expect(buffer[1]?.message).toContain('"plain string reason"');
  });
});

describe('console buffer store', () => {
  it('evicts oldest entries past the bound (FIFO)', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer(target);
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    for (let i = 0; i < MAX_CONSOLE_ENTRIES + 5; i += 1) fake.log(`line ${String(i)}`);
    const buffer = getConsoleBuffer();
    expect(buffer).toHaveLength(MAX_CONSOLE_ENTRIES);
    expect(buffer[0]?.message).toContain('"line 5"');
    expect(buffer.at(-1)?.message).toContain(`"line ${String(MAX_CONSOLE_ENTRIES + 4)}"`);
  });

  it('filters by level and formats pasteable lines', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer(target);
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    fake.debug('noise');
    fake.info('heads up');
    fake.warn('careful');
    fake.error('broken');
    expect(filterConsoleBuffer(getConsoleBuffer(), 'error')).toHaveLength(1);
    expect(filterConsoleBuffer(getConsoleBuffer(), 'warn')).toHaveLength(2);
    expect(filterConsoleBuffer(getConsoleBuffer(), 'info')).toHaveLength(3);
    expect(filterConsoleBuffer(getConsoleBuffer(), 'all')).toHaveLength(4);
    const snapshot = consoleBufferToText(filterConsoleBuffer(getConsoleBuffer(), 'warn'));
    expect(snapshot).toContain('[WARN]');
    expect(snapshot).toContain('[ERROR]');
    expect(snapshot).not.toContain('[INFO]');
    const first = getConsoleBuffer()[0];
    if (!first) throw new Error('expected entry');
    expect(formatConsoleLine(first)).toMatch(/^\d{2}:\d{2}:\d{2}\.\d{3} \[DEBUG\] "noise"$/);
  });

  it('notifies subscribers and clears', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer(target);
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    const listener = vi.fn();
    const unsubscribe = subscribeConsoleBuffer(listener);
    fake.log('one');
    expect(listener).toHaveBeenCalledTimes(1);
    clearConsoleBuffer();
    expect(getConsoleBuffer()).toHaveLength(0);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    fake.log('two');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('console buffer resource failures', () => {
  it('captures a script, stylesheet or image that failed to load, with its address', () => {
    const { target, dispatchResourceError } = makeTarget();
    restore = installConsoleBuffer(target);
    const script = document.createElement('script');
    script.setAttribute('src', '/assets/DebugLogPanel-1a2b.js');
    const link = document.createElement('link');
    link.setAttribute('href', '/assets/index.css');
    dispatchResourceError(script);
    dispatchResourceError(link);
    dispatchResourceError(document.createElement('img'));
    expect(getConsoleBuffer().map((entry) => [entry.level, entry.message])).toEqual([
      ['error', 'Failed to load script /assets/DebugLogPanel-1a2b.js'],
      ['error', 'Failed to load link /assets/index.css'],
      ['error', 'Failed to load img'],
    ]);
  });

  it('records an uncaught script error once, not also as a resource failure', () => {
    const { target, dispatchError } = makeTarget();
    restore = installConsoleBuffer(target);
    dispatchError({ message: 'boom', filename: 'a.js', lineno: 1, colno: 1 });
    expect(getConsoleBuffer()).toHaveLength(1);
  });

  it('sees a real element failing through window, though its error event never bubbles', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, errorTarget: window });
    const image = document.createElement('img');
    image.setAttribute('src', '/missing.png');
    document.body.append(image);
    image.dispatchEvent(new Event('error', { bubbles: false }));
    image.remove();
    expect(getConsoleBuffer().map((entry) => entry.message)).toEqual([
      'Failed to load img /missing.png',
    ]);
  });

  it('stops listening for failed loads when uninstalled', () => {
    const { target, dispatchResourceError } = makeTarget();
    installConsoleBuffer(target)();
    dispatchResourceError(document.createElement('script'));
    expect(getConsoleBuffer()).toHaveLength(0);
  });
});

describe('console buffer format specifiers', () => {
  it('records a printf-style call as the sentence a browser console would show', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer(target);
    target.consoleLike?.error(
      'Key %s is missing on %o (%d of %i)',
      'id',
      { a: 1 },
      3,
      4.9,
      'extra'
    );
    expect(getConsoleBuffer()[0]?.message).toBe('"Key id is missing on {a: 1} (3 of 4)" "extra"');
  });

  it('keeps the first Error as stack detail when a message is formatted around it', () => {
    const { target } = makeTarget();
    restore = installConsoleBuffer(target);
    target.consoleLike?.error('Failed: %s', new Error('network gone'));
    expect(getConsoleBuffer()[0]?.message).toBe('"Failed: Error: network gone"');
    expect(getConsoleBuffer()[0]?.detail).toContain('network gone');
  });
});

describe('console buffer notes from the app', () => {
  it('records a warning or error the app raises, which survives a reload like any other', () => {
    const { storage, data } = memoryStorage();
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, storage });
    recordConsoleNote('warn', 'Update: restarted anyway');
    recordConsoleNote('error', 'Service worker registration failed');
    expect(getConsoleBuffer().map((entry) => [entry.level, entry.message])).toEqual([
      ['warn', 'Update: restarted anyway'],
      ['error', 'Service worker registration failed'],
    ]);
    expect(storedRecords(data)).toHaveLength(2);
  });
});

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: ConsoleBufferStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
  return { storage, data };
}

function storedRecords(data: Map<string, string>): { message: string; level: string }[] {
  return JSON.parse(data.get(PERSISTED_CONSOLE_KEY) ?? '[]') as {
    message: string;
    level: string;
  }[];
}

describe('console buffer across a reload', () => {
  it('keeps warnings and errors, but not routine logs, in storage', () => {
    const { storage, data } = memoryStorage();
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, storage });
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    fake.log('routine');
    expect(data.has(PERSISTED_CONSOLE_KEY)).toBe(false);
    fake.warn('careful');
    fake.error('broken');
    expect(storedRecords(data).map((record) => record.level)).toEqual(['warn', 'error']);
  });

  it('restores the previous page load first, marked as such, and keeps it for the next load', () => {
    const first = makeTarget();
    const before = memoryStorage();
    restore = installConsoleBuffer({ ...first.target, storage: before.storage });
    first.target.consoleLike?.error('Importing a module script failed.');
    restore();
    clearConsoleBuffer();

    const second = makeTarget();
    restore = installConsoleBuffer({ ...second.target, storage: before.storage });
    second.target.consoleLike?.warn('new this load');
    const messages = getConsoleBuffer().map((entry) => entry.message);
    expect(messages[0]).toBe(`${PREVIOUS_LOAD_PREFIX}"Importing a module script failed."`);
    expect(messages[1]).toBe('"new this load"');
    expect(new Set(getConsoleBuffer().map((entry) => entry.id)).size).toBe(2);
    expect(storedRecords(before.data)).toHaveLength(2);
  });

  it('keeps only the newest warnings', () => {
    const { storage, data } = memoryStorage();
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, storage });
    const fake = target.consoleLike;
    if (!fake) throw new Error('expected fake console');
    for (let i = 0; i < MAX_PERSISTED_CONSOLE_ENTRIES + 3; i += 1) fake.warn(`w${String(i)}`);
    const stored = storedRecords(data);
    expect(stored).toHaveLength(MAX_PERSISTED_CONSOLE_ENTRIES);
    expect(stored.at(-1)?.message).toBe(`"w${String(MAX_PERSISTED_CONSOLE_ENTRIES + 2)}"`);
  });

  it('clearing the buffer clears the stored copy', () => {
    const { storage, data } = memoryStorage();
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, storage });
    target.consoleLike?.error('gone soon');
    expect(data.has(PERSISTED_CONSOLE_KEY)).toBe(true);
    clearConsoleBuffer();
    expect(data.has(PERSISTED_CONSOLE_KEY)).toBe(false);
  });

  it.each([
    ['unparseable text', '{not json'],
    ['a value that is not a list', '{"a":1}'],
    [
      'records of the wrong shape',
      '[1,{"timestampMs":"x"},{"timestampMs":1,"level":"log","message":"m","detail":null}]',
    ],
  ])('ignores a stored slot holding %s', (_name, raw) => {
    const { storage } = memoryStorage({ [PERSISTED_CONSOLE_KEY]: raw });
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, storage });
    expect(getConsoleBuffer()).toHaveLength(0);
  });

  it('survives storage that refuses to read or write', () => {
    const refusing: ConsoleBufferStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: noop,
    };
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, storage: refusing });
    target.consoleLike?.error('still captured');
    expect(getConsoleBuffer()).toHaveLength(1);
  });

  it('keeps a restored record that has a detail string', () => {
    const raw = JSON.stringify([
      { timestampMs: 5, level: 'error', message: 'm', detail: 'stack here' },
    ]);
    const { storage } = memoryStorage({ [PERSISTED_CONSOLE_KEY]: raw });
    const { target } = makeTarget();
    restore = installConsoleBuffer({ ...target, storage });
    expect(getConsoleBuffer()[0]).toMatchObject({ timestampMs: 5, detail: 'stack here' });
  });
});
