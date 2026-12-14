import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';
import { KEYBOARD_OPEN_DATA_ATTR, useKeyboardTracker } from './useKeyboardTracker';

interface FakeVisualViewport extends EventTarget {
  height: number;
  offsetTop: number;
  scale: number;
}

function installVisualViewport(height: number, offsetTop = 0): FakeVisualViewport {
  const viewport: FakeVisualViewport = Object.assign(new EventTarget(), {
    height,
    offsetTop,
    scale: 1,
  });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  return viewport;
}

function keyboardOpen(): boolean {
  return document.documentElement.hasAttribute(KEYBOARD_OPEN_DATA_ATTR);
}

function keyboardLines(): string[] {
  return getDebugLog()
    .filter((entry) => entry.label === 'keyboard')
    .map((entry) => entry.text);
}

/** A focused text field: the only state in which a shrunk viewport means "keyboard up". */
function focusTextInput(): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  document.body.append(input);
  input.focus();
  return input;
}

function resizeViewport(viewport: FakeVisualViewport, height: number, type = 'resize'): void {
  viewport.height = height;
  act(() => {
    viewport.dispatchEvent(new Event(type));
  });
}

beforeEach(() => {
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
  clearDebugLog();
});

afterEach(() => {
  document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
  document.body.innerHTML = '';
});

describe('useKeyboardTracker', () => {
  it('flags the keyboard while a focused field shrinks the visual viewport, and clears it after', () => {
    const viewport = installVisualViewport(520);
    focusTextInput();
    renderHook(useKeyboardTracker);
    expect(keyboardOpen()).toBe(true);

    resizeViewport(viewport, 844);
    expect(keyboardOpen()).toBe(false);
  });

  it('never touches the shell size: it writes no layout variables', () => {
    installVisualViewport(520);
    focusTextInput();
    renderHook(useKeyboardTracker);
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--app-height')).toBe('');
    expect(style.getPropertyValue('--app-offset-top')).toBe('');
  });

  it('keeps the keyboard baseline across a dismissal that keeps focus', () => {
    const viewport = installVisualViewport(844);
    focusTextInput();
    renderHook(useKeyboardTracker);

    resizeViewport(viewport, 520);
    expect(keyboardOpen()).toBe(true);
    resizeViewport(viewport, 844);
    expect(keyboardOpen()).toBe(false);
    // Re-opening is still detected: the baseline was not relearned from shrunk heights.
    resizeViewport(viewport, 520);
    expect(keyboardOpen()).toBe(true);
  });

  it('flags nothing without a focused field, however short the viewport reads', () => {
    installVisualViewport(520);
    renderHook(useKeyboardTracker);
    expect(keyboardOpen()).toBe(false);
  });

  it('forgets the baseline on a window resize with nothing focused', () => {
    renderHook(useKeyboardTracker);
    Object.defineProperty(window, 'innerHeight', { value: 390, configurable: true });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(keyboardLines().at(-1)).toContain('baseline=390');
    expect(keyboardLines().at(-1)).toContain('via window resize');
  });

  it('relearns the baseline after an orientation change', () => {
    renderHook(useKeyboardTracker);
    Object.defineProperty(window, 'innerHeight', { value: 390, configurable: true });
    act(() => {
      window.dispatchEvent(new Event('orientationchange'));
    });
    expect(keyboardLines().at(-1)).toContain('baseline=390');
  });

  it('logs a keyboard line only when the flag or baseline changes', () => {
    const viewport = installVisualViewport(844);
    focusTextInput();
    renderHook(useKeyboardTracker);
    expect(keyboardLines()).toHaveLength(1);

    resizeViewport(viewport, 840, 'scroll');
    expect(keyboardLines()).toHaveLength(1);
    resizeViewport(viewport, 520);
    expect(keyboardLines()).toHaveLength(2);
    expect(keyboardLines().at(-1)).toContain('open=true baseline=844 vvh=520');
  });

  it('logs the trigger, before/after flag and the true->false flip on dismissal', () => {
    const viewport = installVisualViewport(520);
    focusTextInput();
    renderHook(useKeyboardTracker);
    resizeViewport(viewport, 844);
    const last = keyboardLines().at(-1) ?? '';
    expect(last).toContain('trigger=vv.resize');
    expect(last).toContain('beforeOpen=true');
    expect(last).toContain('flip=true->false');
    expect(last).toContain('afterOpen=false');
    expect(last).toContain('dataKb=closed');
    expect(last).toContain('focus=INPUT:text');
  });

  it('removes the flag and stops listening on unmount', () => {
    const viewport = installVisualViewport(520);
    focusTextInput();
    const { unmount } = renderHook(useKeyboardTracker);
    expect(keyboardOpen()).toBe(true);

    unmount();
    expect(keyboardOpen()).toBe(false);
    const lines = keyboardLines().length;
    resizeViewport(viewport, 844);
    expect(keyboardLines()).toHaveLength(lines);
  });
});
