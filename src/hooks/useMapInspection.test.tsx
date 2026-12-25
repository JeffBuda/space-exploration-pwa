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
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});
const NODES = { sol: star('sol'), aaa: star('aaa'), bbb: star('bbb') };

describe('useMapInspection', () => {
  it('starts on the given star and tracks the hovered one apart from the pinned one', () => {
    const { result } = renderHook(() => useMapInspection(NODES, 'sol'));
    expect(result.current.inspectedNode).toBe(NODES.sol);
    expect(result.current.hoveredNode).toBeNull();
    act(() => result.current.setHoveredId('aaa'));
    expect(result.current.hoveredNode).toBe(NODES.aaa);
    expect(result.current.inspectedNode).toBe(NODES.sol);
    act(() => result.current.setInspectedId('bbb'));
    expect(result.current.inspectedNode).toBe(NODES.bbb);
    expect(result.current.inspectedId).toBe('bbb');
  });

  it('reads no star for an id the map does not hold', () => {
    const { result } = renderHook(() => useMapInspection(NODES));
    act(() => result.current.setInspectedId('gone'));
    act(() => result.current.setHoveredId('gone'));
    expect(result.current.inspectedNode).toBeNull();
    expect(result.current.hoveredNode).toBeNull();
  });

  it('closes the pinned star and starts empty by default', () => {
    const { result } = renderHook(() => useMapInspection(NODES));
    expect(result.current.inspectedId).toBeNull();
    act(() => result.current.setInspectedId('aaa'));
    act(() => result.current.closePeek());
    expect(result.current.inspectedId).toBeNull();
  });
});
