import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_HEIGHT_VAR,
  APP_OFFSET_TOP_VAR,
  KEYBOARD_OPEN_DATA_ATTR,
  useAppViewportHeight,
} from './useAppViewportHeight';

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

function appHeight(): string {
  return document.documentElement.style.getPropertyValue(APP_HEIGHT_VAR);
}

function appOffsetTop(): string {
  return document.documentElement.style.getPropertyValue(APP_OFFSET_TOP_VAR);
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
  document.documentElement.style.removeProperty(APP_OFFSET_TOP_VAR);
});

afterEach(() => {
  document.documentElement.style.removeProperty(APP_HEIGHT_VAR);
  document.documentElement.style.removeProperty(APP_OFFSET_TOP_VAR);
  document.documentElement.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
  document.body.innerHTML = '';
});

describe('useAppViewportHeight', () => {
  it('sets the shell rect from the visual viewport on mount and on resize', () => {
    const viewport = installVisualViewport(520);
    focusTextInput();
    renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('520px');
    expect(appOffsetTop()).toBe('0px');
    expect(keyboardOpen()).toBe(true);

    // Keyboard dismissing grows the visual viewport back; the shell must follow.
    viewport.height = 844;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('844px');
    expect(keyboardOpen()).toBe(false);
  });

  it('follows a pan iOS leaves behind after dismissal instead of leaving a dead band', () => {
    const viewport = installVisualViewport(844);
    focusTextInput();
    renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('844px');

    // Keyboard opens: visual viewport shrinks while the field stays focused.
    viewport.height = 520;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('520px');
    expect(keyboardOpen()).toBe(true);

    // Dismissal restores the visual height but iOS leaves the viewport panned
    // 324px. The shell translates by the pan, so it still covers the display.
    viewport.height = 844;
    viewport.offsetTop = 324;
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(keyboardOpen()).toBe(false);
    expect(appHeight()).toBe('844px');
    expect(appOffsetTop()).toBe('324px');

    // The pan settling back to the origin moves the shell back with it.
    viewport.offsetTop = 0;
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(appOffsetTop()).toBe('0px');
  });

  it('keeps the keyboard baseline across a dismissal that keeps focus', () => {
    const viewport = installVisualViewport(844);
    focusTextInput();
    renderHook(useAppViewportHeight);

    viewport.height = 520;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(keyboardOpen()).toBe(true);

    // Re-opening after a focus-kept dismissal is still detected: the baseline was
    // not relearned from the shrunk heights while the field stayed focused.
    viewport.height = 844;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(keyboardOpen()).toBe(false);
    viewport.height = 520;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(keyboardOpen()).toBe(true);
  });

  it('follows window resize when there is no visual viewport', () => {
    renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('844px');
    expect(appOffsetTop()).toBe('0px');

    Object.defineProperty(window, 'innerHeight', { value: 390, configurable: true });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('390px');
  });

  it('removes both variables and stops listening on unmount', () => {
    const viewport = installVisualViewport(844);
    const { unmount } = renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('844px');

    unmount();
    expect(appHeight()).toBe('');
    expect(appOffsetTop()).toBe('');
    expect(keyboardOpen()).toBe(false);

    viewport.height = 400;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('');
  });
});
