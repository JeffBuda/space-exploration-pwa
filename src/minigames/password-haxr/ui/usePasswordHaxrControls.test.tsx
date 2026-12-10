import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { letterForKeyEvent, usePasswordHaxrControls } from './usePasswordHaxrControls';

const press = (key: string, init: KeyboardEventInit = {}) =>
  new KeyboardEvent('keydown', { key, ...init });

describe('letterForKeyEvent', () => {
  it('maps a plain letter of either case to its index', () => {
    expect([press('a'), press('K'), press('z')].map(letterForKeyEvent)).toEqual([0, 10, 25]);
  });

  it('ignores digits, named keys and shortcuts', () => {
    const ignored = [
      press('1'),
      press('Enter'),
      press(' '),
      press('é'),
      press('a', { ctrlKey: true }),
      press('a', { metaKey: true }),
      press('a', { altKey: true }),
      press('a', { repeat: true }),
    ];
    expect(ignored.map(letterForKeyEvent)).toEqual(ignored.map(() => null));
  });

  it('ignores a key typed into a text field', () => {
    const field = document.createElement('input');
    document.body.append(field);
    const event = press('a');
    Object.defineProperty(event, 'target', { value: field });
    expect(letterForKeyEvent(event)).toBeNull();
    field.remove();
  });
});

describe('usePasswordHaxrControls', () => {
  it('logs a typed letter as one input', () => {
    const input = vi.fn();
    renderHook(() => usePasswordHaxrControls(input, true));
    fireEvent.keyDown(window, { key: 'h' });
    expect(input).toHaveBeenCalledExactlyOnceWith([7]);
  });

  it('logs a keypad guess as one input', () => {
    const input = vi.fn();
    const { result } = renderHook(() => usePasswordHaxrControls(input, true));
    result.current.onGuess(25);
    expect(input).toHaveBeenCalledExactlyOnceWith([25]);
  });

  it('listens to nothing while the clock is held', () => {
    const input = vi.fn();
    renderHook(() => usePasswordHaxrControls(input, false));
    fireEvent.keyDown(window, { key: 'h' });
    expect(input).not.toHaveBeenCalled();
  });

  it('stops listening once the game unmounts', () => {
    const input = vi.fn();
    const { unmount } = renderHook(() => usePasswordHaxrControls(input, true));
    unmount();
    fireEvent.keyDown(window, { key: 'h' });
    expect(input).not.toHaveBeenCalled();
  });
});
