import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useStageSelectionTaps, type StageSelectionTapsOptions } from './useStageSelectionTaps';

function setup(over: Partial<Omit<StageSelectionTapsOptions, 'control'>> = {}) {
  const control = { selection: null, select: vi.fn(), clear: vi.fn() };
  const onChartTap = vi.fn();
  const { result } = renderHook(() =>
    useStageSelectionTaps({ control, desktop: false, frameSystemId: 'sol', onChartTap, ...over })
  );
  return { control, onChartTap, taps: result.current };
}

describe('useStageSelectionTaps', () => {
  it('selects a tapped star on a phone and never charts', () => {
    const { control, onChartTap, taps } = setup();
    taps.onNodeTap('aaa');
    expect(control.select).toHaveBeenCalledWith({ kind: 'system', systemId: 'aaa' });
    expect(onChartTap).not.toHaveBeenCalled();
  });

  it('also charts a click on desktop, except on the framed system', () => {
    const { control, onChartTap, taps } = setup({ desktop: true });
    taps.onNodeTap('aaa');
    expect(onChartTap).toHaveBeenCalledWith('aaa');
    taps.onNodeTap('sol');
    expect(onChartTap).toHaveBeenCalledOnce();
    expect(control.select).toHaveBeenLastCalledWith({ kind: 'system', systemId: 'sol' });
  });

  it('selects a body of the framed system, and the system of any other body', () => {
    const { control, taps } = setup();
    taps.onBodyTap('sol', 'terra');
    expect(control.select).toHaveBeenLastCalledWith({
      kind: 'body',
      systemId: 'sol',
      bodyId: 'terra',
    });
    taps.onBodyTap('vega', 'vega-1');
    expect(control.select).toHaveBeenLastCalledWith({ kind: 'system', systemId: 'vega' });
  });

  it('selects a port’s system and clears on empty space', () => {
    const { control, taps } = setup({ frameSystemId: null });
    taps.onBodyTap('sol', 'terra');
    expect(control.select).toHaveBeenLastCalledWith({ kind: 'system', systemId: 'sol' });
    taps.onPortTap('sol');
    expect(control.select).toHaveBeenLastCalledWith({ kind: 'system', systemId: 'sol' });
    taps.onBackgroundTap();
    expect(control.clear).toHaveBeenCalledOnce();
  });
});
