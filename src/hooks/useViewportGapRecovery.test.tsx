// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';
import { EXPERIMENT_ATTR, NUDGE_SCROLL_PX } from '@/lib/viewportExperiments';
import { KEYBOARD_OPEN_DATA_ATTR } from './useKeyboardTracker';
import { useViewportGapRecovery } from './useViewportGapRecovery';

let scrollTo: Mock;
let viewport: EventTarget & { height: number };

function fakeVisualViewport(height: number) {
  viewport = Object.assign(new EventTarget(), {
    width: 393,
    height,
    offsetTop: 0,
    offsetLeft: 0,
    pageTop: 0,
    pageLeft: 0,
    scale: 1,
  });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  return viewport;
}

async function setKeyboardOpen(open: boolean): Promise<void> {
  // The hook observes the flag with a MutationObserver (microtask), so flush it.
  await act(async () => {
    if (open) document.documentElement.setAttribute(KEYBOARD_OPEN_DATA_ATTR, 'true');
    else document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
    await Promise.resolve();
  });
}

function resizeViewport(height: number): void {
  viewport.height = height;
  act(() => {
    viewport.dispatchEvent(new Event('resize'));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  scrollTo = vi.fn();
  window.scrollTo = scrollTo;
  document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
  document.documentElement.removeAttribute(EXPERIMENT_ATTR);
  clearDebugLog();
});

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
  document.documentElement.removeAttribute(EXPERIMENT_ATTR);
});

describe('useViewportGapRecovery', () => {
  it('nudges the scroll once when the keyboard closes with the viewport stuck short', async () => {
    fakeVisualViewport(852);
    renderHook(useViewportGapRecovery);

    // Keyboard up (viewport shrinks under the field), then closed but stuck.
    await setKeyboardOpen(true);
    resizeViewport(483);
    await setKeyboardOpen(false);
    resizeViewport(793);

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(scrollTo).toHaveBeenCalledWith(0, NUDGE_SCROLL_PX);
    expect(document.documentElement.getAttribute(EXPERIMENT_ATTR)).toBe('tall');
    const labels = getDebugLog().map((entry) => entry.label);
    expect(labels).toContain('gap-recovery');

    // The nudge returns the scroll and removes the tall root two frames later.
    act(() => {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersToNextFrame();
    });
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    expect(document.documentElement.hasAttribute(EXPERIMENT_ATTR)).toBe(false);
  });

  it('does nothing when the viewport returns to its baseline on its own', async () => {
    fakeVisualViewport(852);
    renderHook(useViewportGapRecovery);

    await setKeyboardOpen(true);
    resizeViewport(483);
    await setKeyboardOpen(false);
    resizeViewport(852);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does nothing when the keyboard never opened', () => {
    fakeVisualViewport(852);
    renderHook(useViewportGapRecovery);

    resizeViewport(793);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('stops listening on unmount', async () => {
    fakeVisualViewport(852);
    const { unmount } = renderHook(useViewportGapRecovery);
    unmount();

    await setKeyboardOpen(true);
    resizeViewport(793);
    await setKeyboardOpen(false);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
