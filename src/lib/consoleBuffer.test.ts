// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_CONSOLE_ENTRIES,
  clearConsoleBuffer,
  consoleBufferToText,
  filterConsoleBuffer,
  formatConsoleLine,
  getConsoleBuffer,
  installConsoleBuffer,
  subscribeConsoleBuffer,
  type ConsoleBufferInstallTarget,
} from './consoleBuffer';

function makeTarget() {
  const calls: Record<string, unknown[][]> = {};
  const record =
    (level: string) =>
    (...args: unknown[]): void => {
      (calls[level] ??= []).push(args);
    };
  const listeners = new Map<string, Set<EventListener>>();
  const errorTarget = {
    addEventListener(type: string, listener: EventListener): void {
      const set = listeners.get(type) ?? new Set<EventListener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type: string, listener: EventListener): void {
      listeners.get(type)?.delete(listener);
    },
  };
  const dispatchError = (init: ErrorEventInit): void => {
    listeners.get('error')?.forEach((listener) => {
      listener(new ErrorEvent('error', init));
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
  return { target, calls, dispatchError, dispatchRejection };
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
