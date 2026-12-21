import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { useKnownMapView } from './useKnownMapView';

describe('useKnownMapView', () => {
  it('shows only the systems the player knows, with the ship at its own', () => {
    const state = createInitialGameState('known-map');
    const { result } = renderHook(() => useKnownMapView(state));
    const known = Object.keys(result.current.nodes);
    expect(known).toContain(state.currentLocationId);
    expect(known.length).toBeLessThan(Object.keys(state.universeNodes).length);
  });

  it('keeps the same view until what the player knows changes', () => {
    const state = createInitialGameState('known-map');
    const { result, rerender } = renderHook(
      (props: { s: typeof state }) => useKnownMapView(props.s),
      {
        initialProps: { s: state },
      }
    );
    const first = result.current;
    rerender({ s: { ...state, credits: state.credits + 10 } });
    expect(result.current).toBe(first);
    rerender({ s: { ...state, scannedSystemIds: [...state.scannedSystemIds, 'other'] } });
    expect(result.current).not.toBe(first);
  });
});
