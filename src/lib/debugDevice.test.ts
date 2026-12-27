// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDebugDevice } from './debugDevice';

const FACTS = { keyboardOpen: false, storagePersisted: null, timeZone: 'America/Chicago' } as const;

function defineOnce(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, configurable: true, writable: true });
}

afterEach(() => {
  Reflect.deleteProperty(window, 'visualViewport');
  Reflect.deleteProperty(window.navigator, 'standalone');
  Reflect.deleteProperty(window.navigator, 'serviceWorker');
  Reflect.deleteProperty(window, 'matchMedia');
  vi.restoreAllMocks();
});

describe('readDebugDevice', () => {
  it('reads the window it is given and the facts the app tracks', () => {
    const info = readDebugDevice(window, { ...FACTS, keyboardOpen: true, storagePersisted: false });
    expect(info.viewport).toEqual({ width: window.innerWidth, height: window.innerHeight });
    expect(info.screen.width).toBe(window.screen.width);
    expect(info.keyboardOpen).toBe(true);
    expect(info.storagePersisted).toBe(false);
    expect(info.userAgent).toBe(window.navigator.userAgent);
    expect(info.timeZone).toBe('America/Chicago');
  });

  it('reads no safe area, no visual viewport and no service worker where the browser has none', () => {
    const info = readDebugDevice(window, FACTS);
    expect(info.safeArea).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    expect(info.visualViewport).toBeNull();
    expect(info.serviceWorker).toBe('unsupported');
    expect(info.displayMode).toBe('browser tab');
  });

  it('reads the visual viewport, which shrinks under the keyboard', () => {
    defineOnce(window, 'visualViewport', {
      width: 393,
      height: 360,
      offsetTop: 12,
      offsetLeft: 0,
      scale: 1,
    });
    expect(readDebugDevice(window, FACTS).visualViewport).toEqual({
      width: 393,
      height: 360,
      offsetTop: 12,
      offsetLeft: 0,
      scale: 1,
    });
  });

  it('tells an installed app from a tab, on iOS and by display mode', () => {
    defineOnce(window.navigator, 'standalone', true);
    expect(readDebugDevice(window, FACTS).displayMode).toBe('standalone (installed app)');
    Reflect.deleteProperty(window.navigator, 'standalone');
    defineOnce(window, 'matchMedia', (query: string) => ({
      matches: query.includes('fullscreen'),
    }));
    expect(readDebugDevice(window, FACTS).displayMode).toBe('fullscreen');
  });

  it('says whether a service worker controls the page', () => {
    defineOnce(window.navigator, 'serviceWorker', { controller: null });
    expect(readDebugDevice(window, FACTS).serviceWorker).toBe('not controlled');
    defineOnce(window.navigator, 'serviceWorker', { controller: {} });
    expect(readDebugDevice(window, FACTS).serviceWorker).toBe('controlled');
  });

  it('measures the safe-area insets from a probe it removes again', () => {
    const before = document.body.childElementCount;
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      paddingTop: '59px',
      paddingRight: '0px',
      paddingBottom: '34px',
      paddingLeft: '',
    } as CSSStyleDeclaration);
    expect(readDebugDevice(window, FACTS).safeArea).toEqual({
      top: 59,
      right: 0,
      bottom: 34,
      left: 0,
    });
    expect(document.body.childElementCount).toBe(before);
  });
});
