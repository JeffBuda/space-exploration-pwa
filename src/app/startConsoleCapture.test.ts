// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ConsoleBufferModule from '@/lib/consoleBuffer';

let buffer: typeof ConsoleBufferModule;

/** A fresh copy of the buffer and of the entry module that installs it, as a page load gives. */
async function loadPage(): Promise<void> {
  vi.resetModules();
  buffer = await import('@/lib/consoleBuffer');
  await import('./startConsoleCapture');
}

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  buffer.installConsoleBuffer()();
  vi.restoreAllMocks();
});

describe('startConsoleCapture entry module', () => {
  it('starts capturing on import and keeps warnings across a reload', async () => {
    await loadPage();
    console.warn('early warning');
    expect(buffer.getConsoleBuffer().map((entry) => entry.message)).toContain('"early warning"');
    expect(window.localStorage.getItem(buffer.PERSISTED_CONSOLE_KEY)).toContain('early warning');
  });

  it('still captures when the browser blocks storage', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    await loadPage();
    console.warn('no storage');
    expect(buffer.getConsoleBuffer().map((entry) => entry.message)).toContain('"no storage"');
  });
});
