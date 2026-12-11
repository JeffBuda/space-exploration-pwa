import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useViewportResetOnKeyboardDismiss } from './useViewportResetOnKeyboardDismiss';

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let scrollTo: ReturnType<typeof vi.fn>;

function flushFrames(): void {
  const pending = [...frames.values()];
  frames.clear();
  pending.forEach((callback) => callback(0));
}

function installVisualViewport(
  height: number
): EventTarget & { height: number; offsetTop: number } {
  const viewport = Object.assign(new EventTarget(), { height, offsetTop: 0 });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  return viewport;
}

beforeEach(() => {
  frames = new Map();
  nextFrame = 1;
  scrollTo = vi.fn();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('scrollTo', scrollTo);
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  const form = document.createElement('form');
  const shell = document.createElement('div');
  shell.append(form);
  document.body.append(shell);
  const anchorRef = { current: form };
  const hook = renderHook(() => useViewportResetOnKeyboardDismiss(anchorRef));
  return { shell, ...hook };
}

describe('useViewportResetOnKeyboardDismiss', () => {
  it('schedules one animation-frame reset per blur burst and clears the displaced shell', () => {
    const { shell, result } = setup();
    shell.scrollTop = 0;
    Object.defineProperty(shell, 'scrollTop', { value: 55, writable: true });
    act(() => {
      result.current();
      result.current();
    });
    expect(frames.size).toBe(1);
    expect(scrollTo).not.toHaveBeenCalled();
    act(() => flushFrames());
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(shell.scrollTop).toBe(0);
    act(() => result.current());
    expect(frames.size).toBe(1);
  });

  it('resets when the visual viewport grows back to full height, not while the keyboard is up', () => {
    const viewport = installVisualViewport(500);
    setup();
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(frames.size).toBe(0);
    viewport.height = 844;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(frames.size).toBe(1);
    act(() => flushFrames());
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('resets when the visual viewport settles displaced after the keyboard closed', () => {
    const viewport = installVisualViewport(844);
    setup();
    // Settled at the origin: nothing displaced, no reset.
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(frames.size).toBe(0);

    // iOS pans the visual viewport during dismissal and can leave it displaced.
    viewport.offsetTop = 90;
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(frames.size).toBe(1);
    act(() => flushFrames());
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('does not reset on visual viewport scroll while the keyboard is up', () => {
    const viewport = installVisualViewport(500);
    viewport.offsetTop = 90;
    setup();
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(frames.size).toBe(0);
  });

  it('cancels a pending reset and stops listening on unmount', () => {
    const viewport = installVisualViewport(844);
    const { result, unmount } = setup();
    act(() => result.current());
    expect(frames.size).toBe(1);
    unmount();
    expect(frames.size).toBe(0);
    viewport.dispatchEvent(new Event('resize'));
    expect(frames.size).toBe(0);
  });

  it('works without a visual viewport (desktop / older browsers)', () => {
    const { result } = setup();
    act(() => result.current());
    act(() => flushFrames());
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});
