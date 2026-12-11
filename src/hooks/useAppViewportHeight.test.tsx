import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_HEIGHT_VAR,
  KEYBOARD_OPEN_DATA_ATTR,
  useAppViewportHeight,
} from './useAppViewportHeight';

interface FakeVisualViewport extends EventTarget {
  height: number;
  scale: number;
}

function installVisualViewport(height: number): FakeVisualViewport {
  const viewport: FakeVisualViewport = Object.assign(new EventTarget(), { height, scale: 1 });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  return viewport;
}

function appHeight(): string {
  return document.documentElement.style.getPropertyValue(APP_HEIGHT_VAR);
}

function keyboardOpen(): boolean {
  return document.documentElement.hasAttribute(KEYBOARD_OPEN_DATA_ATTR);
}

/** A focused text field: the only state in which a shrunk viewport means "keyboard up". */
function focusTextInput(): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  document.body.append(input);
  input.focus();
  return input;
}

beforeEach(() => {
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
  document.documentElement.style.removeProperty(APP_HEIGHT_VAR);
});

afterEach(() => {
  document.documentElement.style.removeProperty(APP_HEIGHT_VAR);
  document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
  document.body.innerHTML = '';
});

describe('useAppViewportHeight', () => {
  it('sets the shell height from the visual viewport on mount and on resize', () => {
    const viewport = installVisualViewport(520);
    focusTextInput();
    renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('520px');
    expect(keyboardOpen()).toBe(true);

    // Keyboard dismissing grows the visual viewport back; the shell must follow.
    viewport.height = 844;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('844px');
  });

  it('restores the full height after dismissal even when iOS reports stuck-short heights', () => {
    const viewport = installVisualViewport(844);
    const input = focusTextInput();
    renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('844px');

    // Keyboard opens: visual viewport shrinks while the field stays focused.
    viewport.height = 520;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('520px');
    expect(keyboardOpen()).toBe(true);

    // Dismissal blurs the field, but both heights stay stuck at 520 and no
    // resize fires — only the visual viewport scrolls back. The remembered
    // full height must win so no dead band is left below the app.
    act(() => {
      input.blur();
    });
    Object.defineProperty(window, 'innerHeight', { value: 520, configurable: true });
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(keyboardOpen()).toBe(false);
    expect(appHeight()).toBe('844px');
  });

  it('follows window resize when there is no visual viewport', () => {
    renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('844px');

    Object.defineProperty(window, 'innerHeight', { value: 390, configurable: true });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('390px');
  });

  it('removes the variable and stops listening on unmount', () => {
    const viewport = installVisualViewport(844);
    const { unmount } = renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('844px');

    unmount();
    expect(appHeight()).toBe('');
    expect(keyboardOpen()).toBe(false);

    viewport.height = 400;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('');
  });
});
