// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';
import { EXPERIMENT_ATTR, NUDGE_SCROLL_PX } from '@/lib/viewportExperiments';
import { GAP_RECOVERY_SETTLE_MS, MAX_RECOVERY_ATTEMPTS } from '@/lib/viewportGapRecovery';
import { KEYBOARD_OPEN_DATA_ATTR } from './useKeyboardTracker';
import { useViewportGapRecovery } from './useViewportGapRecovery';

// iPhone 15 (synopsis §9): 100lvh is 852 while a stuck visual viewport reads 793.
const FULL = 852;
const STUCK = 793;

let scrollTo: Mock;
let largeHeight = FULL;
let viewport: EventTarget & { height: number; scale: number };

function fakeVisualViewport(height: number): void {
  viewport = Object.assign(new EventTarget(), { width: 393, height, scale: 1 });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
}

function resizeViewport(height: number): void {
  viewport.height = height;
  act(() => {
    viewport.dispatchEvent(new Event('resize'));
  });
}

function settle(): void {
  act(() => {
    vi.advanceTimersByTime(GAP_RECOVERY_SETTLE_MS);
  });
}

function nudges(): number {
  return scrollTo.mock.calls.filter(([, y]) => y === NUDGE_SCROLL_PX).length;
}

function recoveryLog(): string[] {
  return getDebugLog()
    .filter((entry) => entry.label === 'gap-recovery')
    .map((entry) => entry.text);
}

function focusField(tag: 'input' | 'select'): HTMLElement {
  const field = document.createElement(tag);
  document.body.append(field);
  field.focus();
  return field;
}

async function setKeyboardFlag(open: boolean): Promise<void> {
  // The hook observes the flag with a MutationObserver (microtask), so flush it.
  await act(async () => {
    if (open) document.documentElement.setAttribute(KEYBOARD_OPEN_DATA_ATTR, 'true');
    else document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
    await Promise.resolve();
  });
}

function setInstalled(installed: boolean): void {
  if (installed) {
    Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true });
  } else {
    Reflect.deleteProperty(window.navigator, 'standalone');
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  scrollTo = vi.fn();
  window.scrollTo = scrollTo;
  largeHeight = FULL;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const height = this.getAttribute('data-viewport-probe') === 'lvh' ? largeHeight : 0;
    return { height, top: 0, bottom: height, left: 0, right: 0, width: 0, x: 0, y: 0 } as DOMRect;
  });
  setInstalled(true);
  clearDebugLog();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  setInstalled(false);
  document.body.innerHTML = '';
  document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
  document.documentElement.removeAttribute(EXPERIMENT_ATTR);
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('useViewportGapRecovery', () => {
  it('nudges the scroll when the keyboard closes with the viewport stuck short', async () => {
    fakeVisualViewport(FULL);
    renderHook(useViewportGapRecovery);
    const field = focusField('input');
    await setKeyboardFlag(true);
    resizeViewport(483);
    field.blur();
    await setKeyboardFlag(false);
    resizeViewport(STUCK);

    settle();
    expect(scrollTo).toHaveBeenCalledWith(0, NUDGE_SCROLL_PX);
    expect(document.documentElement.getAttribute(EXPERIMENT_ATTR)).toBe('tall');
    expect(recoveryLog()[0]).toContain('viewport 793 of 852 (short 59px); nudging scroll 1/2');

    // The nudge returns the scroll and removes the tall root two frames later.
    act(() => {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersToNextFrame();
    });
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    expect(document.documentElement.hasAttribute(EXPERIMENT_ATTR)).toBe(false);
  });

  it('heals a viewport that is already stuck at launch, with no keyboard involved', () => {
    fakeVisualViewport(STUCK);
    renderHook(useViewportGapRecovery);
    expect(nudges()).toBe(0);
    settle();
    expect(nudges()).toBe(1);
  });

  it('does nothing when the viewport is full', () => {
    fakeVisualViewport(FULL);
    renderHook(useViewportGapRecovery);
    settle();
    resizeViewport(FULL);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();
    expect(recoveryLog()).toEqual([]);
  });

  it('does nothing in a browser tab, where toolbars keep the viewport shorter than lvh', () => {
    setInstalled(false);
    fakeVisualViewport(STUCK);
    renderHook(useViewportGapRecovery);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('waits while a keyboard or native picker is up, then heals once it closes', () => {
    fakeVisualViewport(FULL);
    renderHook(useViewportGapRecovery);
    const picker = focusField('select');
    resizeViewport(483);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();

    picker.blur();
    resizeViewport(STUCK);
    settle();
    expect(nudges()).toBe(1);
  });

  it('re-checks when the keyboard flag clears even if no viewport event follows', async () => {
    fakeVisualViewport(STUCK);
    renderHook(useViewportGapRecovery);
    await setKeyboardFlag(true);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();

    await setKeyboardFlag(false);
    settle();
    expect(nudges()).toBe(1);
  });

  it('stops after the attempt cap and says the viewport is still stuck', () => {
    fakeVisualViewport(STUCK);
    renderHook(useViewportGapRecovery);
    for (let i = 0; i < MAX_RECOVERY_ATTEMPTS + 2; i += 1) settle();

    expect(nudges()).toBe(MAX_RECOVERY_ATTEMPTS);
    const log = recoveryLog();
    expect(log.filter((line) => line.includes('nudging scroll'))).toHaveLength(
      MAX_RECOVERY_ATTEMPTS
    );
    expect(log.filter((line) => line.includes('still stuck'))).toHaveLength(1);
  });

  it('reports a heal and re-arms the attempt count for the next episode', () => {
    fakeVisualViewport(STUCK);
    renderHook(useViewportGapRecovery);
    settle();
    expect(nudges()).toBe(1);

    resizeViewport(FULL);
    settle();
    expect(recoveryLog().at(-1)).toContain('healed: viewport 852 of 852 after 1 nudge(s)');

    resizeViewport(STUCK);
    settle();
    expect(nudges()).toBe(2);
    expect(recoveryLog().at(-1)).toContain('nudging scroll 1/2');
  });

  it('leaves a pinch zoom alone', () => {
    fakeVisualViewport(STUCK);
    viewport.scale = 2;
    renderHook(useViewportGapRecovery);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('waits for the page to be visible', () => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    fakeVisualViewport(STUCK);
    renderHook(useViewportGapRecovery);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    settle();
    expect(nudges()).toBe(1);
  });

  it('is a no-op where there is no visual viewport', () => {
    Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
    const { unmount } = renderHook(useViewportGapRecovery);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();
    unmount();
  });

  it('stops listening on unmount', () => {
    fakeVisualViewport(STUCK);
    const { unmount } = renderHook(useViewportGapRecovery);
    unmount();
    resizeViewport(STUCK);
    settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
