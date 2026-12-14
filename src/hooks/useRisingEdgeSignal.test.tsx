import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useRisingEdgeSignal } from './useRisingEdgeSignal';

describe('useRisingEdgeSignal', () => {
  it('starts at 0 and counts each false-to-true transition once', () => {
    const { result, rerender } = renderHook(
      ({ active }: { active: boolean }) => useRisingEdgeSignal(active),
      { initialProps: { active: false } }
    );
    expect(result.current).toBe(0);
    rerender({ active: true });
    expect(result.current).toBe(1);
    rerender({ active: true });
    expect(result.current).toBe(1);
    rerender({ active: false });
    expect(result.current).toBe(1);
    rerender({ active: true });
    expect(result.current).toBe(2);
  });

  it('does not count starting active as an edge', () => {
    const { result } = renderHook(() => useRisingEdgeSignal(true));
    expect(result.current).toBe(0);
  });
});
