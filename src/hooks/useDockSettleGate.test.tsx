import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';
import type { TapRhythm } from '@/lib/tapRhythm';
import { createAppTapRhythm } from '@/hooks/rhythmTimers';
import { DOCK_SETTLE_MS, TapRhythmContext } from './TapRhythmContext';
import { useDockSettleGate } from './useDockSettleGate';

function withRhythm(rhythm: TapRhythm) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <TapRhythmContext.Provider value={rhythm}>{children}</TapRhythmContext.Provider>;
  };
}

function setup() {
  const rhythm = createAppTapRhythm(DOCK_SETTLE_MS);
  const hook = renderHook(() => useDockSettleGate(), { wrapper: withRhythm(rhythm) });
  return { rhythm, ...hook };
}

const tapClicker = (rhythm: TapRhythm): void => {
  act(() => {
    rhythm.recordClickerTap(Date.now());
  });
};

const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  clearDebugLog();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useDockSettleGate', () => {
  it('stays open and admits taps when no clicker tap has landed', () => {
    const { result } = setup();
    expect(result.current.settling).toBe(false);
    expect(result.current.admit('Take Off')).toBe(true);
    expect(getDebugLog().at(-1)).toMatchObject({
      label: 'tap-settle',
      category: 'ui',
      text: 'CTA "Take Off" allowed: no clicker tap yet (settle 800ms)',
    });
  });

  it('settles after a clicker tap and reopens when the window passes', () => {
    const { rhythm, result } = setup();
    tapClicker(rhythm);
    expect(result.current.settling).toBe(true);
    advance(DOCK_SETTLE_MS);
    expect(result.current.settling).toBe(false);
  });

  it('blocks a CTA tap inside the window and logs how soon after the clicker tap it came', () => {
    const { rhythm, result } = setup();
    tapClicker(rhythm);
    advance(120);
    expect(result.current.admit('Take Off')).toBe(false);
    expect(getDebugLog().at(-1)?.text).toBe(
      'CTA "Take Off" blocked: 120ms after clicker tap (settle 800ms)'
    );
    advance(DOCK_SETTLE_MS - 120);
    expect(result.current.admit('Take Off')).toBe(true);
  });

  it('extends the window when the clicker is tapped again before it ends', () => {
    const { rhythm, result } = setup();
    tapClicker(rhythm);
    advance(500);
    tapClicker(rhythm);
    advance(500);
    expect(result.current.settling).toBe(true);
    advance(300);
    expect(result.current.settling).toBe(false);
  });

  it('starts settled when it mounts during a lock from the previous screen', () => {
    const rhythm = createAppTapRhythm(DOCK_SETTLE_MS);
    rhythm.recordClickerTap(Date.now());
    const { result } = renderHook(() => useDockSettleGate(), { wrapper: withRhythm(rhythm) });
    expect(result.current.settling).toBe(true);
  });
});
