import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXPERIMENT_ATTR } from '@/lib/viewportExperiments';
import * as diagnostics from './useViewportDiagnostics';
import { useViewportExperiments } from './useViewportExperiments';

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute(EXPERIMENT_ATTR);
});

describe('useViewportExperiments', () => {
  it('offers the three experiments, none applied, only the strip a toggle', () => {
    const { result } = renderHook(() => useViewportExperiments());
    expect(result.current.options).toEqual([
      { id: 'nudge-scroll', label: 'Nudge scroll', toggle: false, active: false },
      { id: 'reapply-meta', label: 'Re-apply viewport meta', toggle: false, active: false },
      { id: 'lvh-strip', label: 'lvh shell + red strip', toggle: true, active: false },
    ]);
  });

  it('runs an experiment with the live viewport trace as its log, and reflects a toggle', () => {
    const mark = vi.spyOn(diagnostics, 'markViewportTrace').mockImplementation(() => undefined);
    const { result } = renderHook(() => useViewportExperiments());
    act(() => {
      result.current.run('lvh-strip');
    });
    expect(mark).toHaveBeenCalledWith('exp lvh-strip: on');
    expect(result.current.options.find(({ id }) => id === 'lvh-strip')?.active).toBe(true);
    act(() => {
      result.current.run('lvh-strip');
    });
    expect(result.current.options.find(({ id }) => id === 'lvh-strip')?.active).toBe(false);
  });

  it('ignores an unknown experiment', () => {
    const mark = vi.spyOn(diagnostics, 'markViewportTrace').mockImplementation(() => undefined);
    const { result } = renderHook(() => useViewportExperiments());
    act(() => {
      result.current.run('nope');
    });
    expect(mark).not.toHaveBeenCalled();
  });
});
