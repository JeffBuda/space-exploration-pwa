import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { useMapSheets } from './useMapSheets';

function setup(initial: GamePhase) {
  return renderHook(({ phase }) => useMapSheets(phase), { initialProps: { phase: initial } });
}

describe('useMapSheets', () => {
  it('starts with every sheet open and the system sheet closed', () => {
    const { result } = setup('STAR_SYSTEM_HUB');
    expect(result.current.minimized).toBe(false);
    expect(result.current.systemOpen).toBe(false);
  });

  it('folds and opens the phase sheet and the system sheet independently', () => {
    const { result } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.onMinimizedChange(true));
    expect(result.current.minimized).toBe(true);
    expect(result.current.systemOpen).toBe(false);
    act(() => result.current.onSystemOpenChange(true));
    expect(result.current.systemOpen).toBe(true);
    expect(result.current.minimized).toBe(true);
  });

  it('keeps both across renders of the same phase', () => {
    const { result, rerender } = setup('SPACEPORT_MARKET');
    act(() => result.current.onMinimizedChange(true));
    rerender({ phase: 'SPACEPORT_MARKET' });
    expect(result.current.minimized).toBe(true);
  });

  it('resets both the moment the game phase changes', () => {
    const { result, rerender } = setup('SPACEPORT_MARKET');
    act(() => {
      result.current.onMinimizedChange(true);
      result.current.onSystemOpenChange(true);
    });
    rerender({ phase: 'SPACEPORT_WELCOME' });
    expect(result.current.minimized).toBe(false);
    expect(result.current.systemOpen).toBe(false);
  });
});
