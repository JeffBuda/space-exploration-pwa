import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { StarNode } from '@/engine/mapTypes';
import { useMapInspection } from './useMapInspection';

const star = (id: string): StarNode => ({
  id,
  name: id,
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 1,
});
const NODES = { sol: star('sol'), aaa: star('aaa') };

describe('useMapInspection', () => {
  it('reads no star until the pointer is on one', () => {
    const { result } = renderHook(() => useMapInspection(NODES));
    expect(result.current.hoveredNode).toBeNull();
  });

  it('tracks the hovered star and lets go of it', () => {
    const { result } = renderHook(() => useMapInspection(NODES));
    act(() => result.current.setHoveredId('aaa'));
    expect(result.current.hoveredNode).toBe(NODES.aaa);
    act(() => result.current.setHoveredId(null));
    expect(result.current.hoveredNode).toBeNull();
  });

  it('reads no star for an id the map does not hold', () => {
    const { result } = renderHook(() => useMapInspection(NODES));
    act(() => result.current.setHoveredId('gone'));
    expect(result.current.hoveredNode).toBeNull();
  });
});
