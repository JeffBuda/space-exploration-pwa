import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KEYBOARD_OPEN_DATA_ATTR } from './useAppViewportHeight';
import { useKeyboardOpen } from './useKeyboardOpen';

const root = (): HTMLElement => document.documentElement;

afterEach(() => {
  root().removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
});

describe('useKeyboardOpen', () => {
  it('is false when the tracker has not flagged the keyboard', () => {
    expect(renderHook(useKeyboardOpen).result.current).toBe(false);
  });

  it('is true when the root flag is already set on mount', () => {
    root().setAttribute(KEYBOARD_OPEN_DATA_ATTR, 'true');
    expect(renderHook(useKeyboardOpen).result.current).toBe(true);
  });

  it('follows the root flag as the keyboard opens and dismisses', async () => {
    const { result } = renderHook(useKeyboardOpen);
    await act(async () => {
      root().setAttribute(KEYBOARD_OPEN_DATA_ATTR, 'true');
      await Promise.resolve();
    });
    expect(result.current).toBe(true);
    await act(async () => {
      root().removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
      await Promise.resolve();
    });
    expect(result.current).toBe(false);
  });
});
