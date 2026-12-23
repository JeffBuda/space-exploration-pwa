import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useContractFocus } from './useContractFocus';

describe('useContractFocus', () => {
  it('starts with nothing picked and toggles a destination on and off', () => {
    const { result } = renderHook(() => useContractFocus(['kepler']));
    expect(result.current.destinationId).toBeNull();
    act(() => result.current.onToggle('kepler'));
    expect(result.current.destinationId).toBe('kepler');
    act(() => result.current.onToggle('kepler'));
    expect(result.current.destinationId).toBeNull();
  });

  it('switches straight to another destination', () => {
    const { result } = renderHook(() => useContractFocus(['kepler', 'hertz']));
    act(() => result.current.onToggle('kepler'));
    act(() => result.current.onToggle('hertz'));
    expect(result.current.destinationId).toBe('hertz');
  });

  it('drops the pick once no contract goes there, and does not bring it back', () => {
    const { result, rerender } = renderHook(({ destinations }) => useContractFocus(destinations), {
      initialProps: { destinations: ['kepler'] },
    });
    act(() => result.current.onToggle('kepler'));
    rerender({ destinations: [] });
    expect(result.current.destinationId).toBeNull();
    rerender({ destinations: ['kepler'] });
    expect(result.current.destinationId).toBeNull();
  });
});
