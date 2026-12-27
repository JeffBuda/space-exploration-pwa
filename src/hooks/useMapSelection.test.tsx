import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import type { MapSelection } from '@/lib/mapSelection';
import { useMapSelection } from './useMapSelection';

const STAR: MapSelection = { kind: 'system', systemId: 'vega' };

function setup(initial: GamePhase, pick: MapSelection | null = null) {
  return renderHook(({ phase }) => useMapSelection(phase, pick), {
    initialProps: { phase: initial },
  });
}

describe('useMapSelection', () => {
  it('starts with nothing picked', () => {
    expect(setup('STAR_SYSTEM_HUB').result.current.selection).toBeNull();
  });

  it('starts from a given pick', () => {
    expect(setup('STAR_SYSTEM_HUB', STAR).result.current.selection).toEqual(STAR);
  });

  it('selects and clears', () => {
    const { result } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.select(STAR));
    expect(result.current.selection).toEqual(STAR);
    act(() => result.current.clear());
    expect(result.current.selection).toBeNull();
  });

  it('keeps the pick across renders of the same phase', () => {
    const { result, rerender } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.select(STAR));
    rerender({ phase: 'STAR_SYSTEM_HUB' });
    expect(result.current.selection).toEqual(STAR);
  });

  it('clears the moment the game phase changes', () => {
    const { result, rerender } = setup('STAR_SYSTEM_HUB');
    act(() => result.current.select(STAR));
    rerender({ phase: 'IN_TRANSIT' });
    expect(result.current.selection).toBeNull();
  });
});
