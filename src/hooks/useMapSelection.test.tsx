import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { bodySelection, systemSelection } from '@/lib/mapSelection';
import { useMapSelection } from './useMapSelection';

function setup(initial: GamePhase) {
  return renderHook(({ phase }) => useMapSelection(phase), { initialProps: { phase: initial } });
}

describe('useMapSelection', () => {
  it('starts with nothing selected', () => {
    const { result } = setup('STAR_SYSTEM_HUB');
    expect(result.current.selection).toBeNull();
  });

  it('selects a system, then a body, and replaces the earlier pick', () => {
    const { result } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.select(systemSelection('vega')));
    expect(result.current.selection).toEqual({ kind: 'system', systemId: 'vega' });
    act(() => result.current.select(bodySelection('sol', 'terra')));
    expect(result.current.selection).toEqual({ kind: 'body', systemId: 'sol', bodyId: 'terra' });
  });

  it('clears the selection', () => {
    const { result } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.select(systemSelection('vega')));
    act(() => result.current.clear());
    expect(result.current.selection).toBeNull();
  });

  it('keeps the selection across renders of the same phase', () => {
    const { result, rerender } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.select(systemSelection('vega')));
    rerender({ phase: 'STAR_SYSTEM_HUB' });
    expect(result.current.selection).not.toBeNull();
  });

  it('resets the moment the game phase changes', () => {
    const { result, rerender } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.select(systemSelection('vega')));
    rerender({ phase: 'IN_TRANSIT' });
    expect(result.current.selection).toBeNull();
  });

  it('hands out a stable clear', () => {
    const { result, rerender } = setup('STAR_SYSTEM_HUB');
    const first = result.current.clear;
    rerender({ phase: 'STAR_SYSTEM_HUB' });
    expect(result.current.clear).toBe(first);
  });
});
