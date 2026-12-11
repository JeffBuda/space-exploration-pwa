import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APP_HEIGHT_VAR, useAppViewportHeight } from './useAppViewportHeight';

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

beforeEach(() => {
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
  document.documentElement.style.removeProperty(APP_HEIGHT_VAR);
});

afterEach(() => {
  document.documentElement.style.removeProperty(APP_HEIGHT_VAR);
});

describe('useAppViewportHeight', () => {
  it('sets the shell height from the visual viewport on mount and on resize', () => {
    const viewport = installVisualViewport(520);
    renderHook(useAppViewportHeight);
    expect(appHeight()).toBe('520px');

    // Keyboard dismissing grows the visual viewport back; the shell must follow.
    viewport.height = 844;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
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

    viewport.height = 400;
    act(() => {
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(appHeight()).toBe('');
  });
});
