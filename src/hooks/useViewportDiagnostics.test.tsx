import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';
import { markViewportTrace, useViewportDiagnostics } from './useViewportDiagnostics';

function labels(): string[] {
  return getDebugLog().map((entry) => entry.label);
}

function fakeVisualViewport(): EventTarget & { height: number; offsetTop: number } {
  const viewport = Object.assign(new EventTarget(), {
    width: 390,
    height: 844,
    offsetTop: 0,
    offsetLeft: 0,
    pageTop: 0,
    pageLeft: 0,
    scale: 1,
  });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  return viewport;
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(window, 'matchMedia', {
    value: () => ({ matches: false }),
    configurable: true,
  });
  document.body.innerHTML = '<main></main>';
  clearDebugLog();
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('useViewportDiagnostics', () => {
  it('starts a trace on mount and removes its probes on unmount', () => {
    const { unmount } = renderHook(useViewportDiagnostics);
    expect(labels()).toEqual(['session', 'start']);
    expect(document.querySelectorAll('[data-viewport-probe]')).toHaveLength(5);
    unmount();
    expect(document.querySelectorAll('[data-viewport-probe]')).toHaveLength(0);
  });

  it('logs the visual viewport resize and scroll as they change', () => {
    const viewport = fakeVisualViewport();
    renderHook(useViewportDiagnostics);
    viewport.height = 464;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    viewport.offsetTop = 380;
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(labels()).toEqual(expect.arrayContaining(['vv.resize', 'vv.scroll']));
    expect(getDebugLog().find((e) => e.label === 'vv.scroll')?.text).toContain('t=380');
  });

  it('logs focus changes with the element they happened on', () => {
    renderHook(useViewportDiagnostics);
    const input = document.createElement('input');
    document.body.append(input);
    act(() => {
      input.focus();
    });
    expect(labels().some((label) => label.startsWith('focusin INPUT'))).toBe(true);
    act(() => {
      input.blur();
    });
    expect(labels().some((label) => label.startsWith('focusout INPUT'))).toBe(true);
  });

  it('logs window, orientation, page and visibility events', () => {
    renderHook(useViewportDiagnostics);
    act(() => {
      window.dispatchEvent(new Event('orientationchange'));
      window.dispatchEvent(new Event('pageshow'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(labels()).toEqual(
      expect.arrayContaining(['orientationchange', 'pageshow', 'visibilitychange'])
    );
  });

  it('traces touches while the trace is hot', () => {
    renderHook(useViewportDiagnostics);
    act(() => {
      document.dispatchEvent(new Event('touchstart'));
      document.dispatchEvent(new Event('touchend'));
    });
    expect(labels()).toEqual(expect.arrayContaining(['touchstart', 'touchend']));
  });

  it('names where a touch landed and what it hit, to see taps below a stale viewport', () => {
    renderHook(useViewportDiagnostics);
    const button = document.createElement('button');
    document.body.append(button);
    act(() => {
      const touch = Object.assign(new Event('touchstart', { bubbles: true }), {
        changedTouches: { item: () => ({ clientY: 829.6 }) },
      });
      button.dispatchEvent(touch);
      const empty = Object.assign(new Event('touchend', { bubbles: true }), {
        changedTouches: { item: () => null },
      });
      button.dispatchEvent(empty);
    });
    expect(labels()).toEqual(expect.arrayContaining(['touchstart y=830 BUTTON', 'touchend']));
  });

  it('marks on demand, and is a no-op once unmounted', () => {
    const { unmount } = renderHook(useViewportDiagnostics);
    act(() => {
      markViewportTrace('mark');
    });
    expect(labels()).toContain('mark');
    unmount();
    const before = getDebugLog().length;
    markViewportTrace('mark');
    expect(getDebugLog()).toHaveLength(before);
  });

  it('stops listening on unmount', () => {
    const viewport = fakeVisualViewport();
    const { unmount } = renderHook(useViewportDiagnostics);
    unmount();
    const before = getDebugLog().length;
    viewport.height = 300;
    viewport.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    expect(getDebugLog()).toHaveLength(before);
  });
});
