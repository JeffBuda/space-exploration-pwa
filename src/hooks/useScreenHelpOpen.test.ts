// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useScreenHelpOpen } from './useScreenHelpOpen';

interface ScreenDue {
  screen: string;
  due: string | null;
}

describe('useScreenHelpOpen', () => {
  it('opens for a screen that is due on arrival', () => {
    const { result } = renderHook(() => useScreenHelpOpen('a', 'a'));
    expect(result.current.open).toBe(true);
  });

  it('stays closed when no screen is due', () => {
    const { result } = renderHook(() => useScreenHelpOpen('a', null));
    expect(result.current.open).toBe(false);
  });

  it('does not reopen after it is closed while the same screen stays due', () => {
    const { result, rerender } = renderHook(
      ({ due }: { due: string | null }) => useScreenHelpOpen('a', due),
      { initialProps: { due: 'a' } }
    );
    act(() => result.current.setOpen(false));
    rerender({ due: 'a' });
    expect(result.current.open).toBe(false);
  });

  it('closes when the player moves to another screen', () => {
    const { result, rerender } = renderHook(({ screen }) => useScreenHelpOpen(screen, null), {
      initialProps: { screen: 'a' },
    });
    act(() => result.current.setOpen(true));
    rerender({ screen: 'b' });
    expect(result.current.open).toBe(false);
  });

  it('opens again when the player returns to a screen that is still due', () => {
    const { result, rerender } = renderHook<ReturnType<typeof useScreenHelpOpen>, ScreenDue>(
      ({ screen, due }) => useScreenHelpOpen(screen, due),
      { initialProps: { screen: 'a', due: 'a' } }
    );
    act(() => result.current.setOpen(false));
    rerender({ screen: 'b', due: null });
    rerender({ screen: 'a', due: 'a' });
    expect(result.current.open).toBe(true);
  });
});
