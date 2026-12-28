import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { StarNode } from '@/engine/mapTypes';
import type { ActiveProbe, LostProbe } from '@/engine/probe.types';
import { lyToCanvasPx } from '@/engine/constants';
import { useProbeUi } from './useProbeUi';

const node = (id: string, x: number, y: number): StarNode => ({
  id,
  name: id,
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 1,
});

const NODES = { a: node('a', 0, 0), b: node('b', 10, 0) };

const probe = { id: 'p1', currentNodeId: 'a', legToNodeId: 'b' } as ActiveProbe;
const lost = { id: 'l1', lastSystemId: 'b' } as LostProbe;
const state = {
  ...createInitialGameState('use-probe-ui'),
  activeProbes: [probe],
  lostProbes: [lost],
};

describe('useProbeUi', () => {
  it('opens and closes a probe from the list', () => {
    const { result } = renderHook(() => useProbeUi(state, NODES, vi.fn()));
    expect(result.current.selectedId).toBeNull();
    act(() => {
      result.current.select('p1');
    });
    expect(result.current.selectedId).toBe('p1');
    act(() => {
      result.current.select(null);
    });
    expect(result.current.selectedId).toBeNull();
  });

  it('jumps to a lost probe: a new request on its last system, and the map comes forward', () => {
    const showMap = vi.fn();
    const { result } = renderHook(() => useProbeUi(state, NODES, showMap));
    expect(result.current.focusRequest).toBeNull();
    act(() => {
      result.current.jump('l1');
    });
    expect(showMap).toHaveBeenCalledTimes(1);
    expect(result.current.focusRequest).toEqual({
      id: 1,
      point: { x: lyToCanvasPx(10), y: lyToCanvasPx(0) },
    });
  });

  it('gives every jump a new id, so jumping to the same probe twice centres twice', () => {
    const { result } = renderHook(() => useProbeUi(state, NODES, vi.fn()));
    act(() => {
      result.current.jump('p1');
    });
    act(() => {
      result.current.jump('p1');
    });
    expect(result.current.focusRequest?.id).toBe(2);
  });

  it('does nothing for a probe it cannot place', () => {
    const showMap = vi.fn();
    const { result } = renderHook(() => useProbeUi(state, NODES, showMap));
    act(() => {
      result.current.jump('nope');
    });
    expect(showMap).not.toHaveBeenCalled();
    expect(result.current.focusRequest).toBeNull();
  });
});
