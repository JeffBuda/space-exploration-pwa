import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useCodexViewport } from './useCodexViewport';

describe('useCodexViewport', () => {
  it('starts as a minimap and toggles zoom', () => {
    const { result } = renderHook(() => useCodexViewport());
    expect(result.current.zoomed).toBe(false);
    act(() => {
      result.current.toggleZoom();
    });
    expect(result.current.zoomed).toBe(true);
    act(() => {
      result.current.toggleZoom();
    });
    expect(result.current.zoomed).toBe(false);
  });
});
