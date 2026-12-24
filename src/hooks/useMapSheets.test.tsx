import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { useMapSheets } from './useMapSheets';

function setup(initial: GamePhase) {
  return renderHook(({ phase }) => useMapSheets(phase), { initialProps: { phase: initial } });
}

describe('useMapSheets', () => {
  it('starts with the phase sheet open', () => {
    const { result } = setup('SPACEPORT_MARKET');
    expect(result.current.minimized).toBe(false);
  });

  it('folds and reopens the phase sheet', () => {
    const { result } = setup('SPACEPORT_MARKET');
    act(() => result.current.onMinimizedChange(true));
    expect(result.current.minimized).toBe(true);
    act(() => result.current.onMinimizedChange(false));
    expect(result.current.minimized).toBe(false);
  });

  it('keeps the fold across renders of the same phase', () => {
    const { result, rerender } = setup('SPACEPORT_MARKET');
    act(() => result.current.onMinimizedChange(true));
    rerender({ phase: 'SPACEPORT_MARKET' });
    expect(result.current.minimized).toBe(true);
  });

  it('resets the moment the game phase changes', () => {
    const { result, rerender } = setup('SPACEPORT_MARKET');
    act(() => result.current.onMinimizedChange(true));
    rerender({ phase: 'SPACEPORT_WELCOME' });
    expect(result.current.minimized).toBe(false);
  });
});
