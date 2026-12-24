import { describe, expect, it } from 'vitest';
import { judgeCtaTap, settleRemainingMs } from './tapSettle';

const SETTLE = 800;

describe('settleRemainingMs', () => {
  it('is open when no clicker tap has landed', () => {
    expect(settleRemainingMs(null, 5000, SETTLE)).toBe(0);
  });

  it('counts down the rest of the window after a clicker tap', () => {
    expect(settleRemainingMs(1000, 1100, SETTLE)).toBe(700);
  });

  it('opens exactly when the window has elapsed', () => {
    expect(settleRemainingMs(1000, 1800, SETTLE)).toBe(0);
    expect(settleRemainingMs(1000, 2500, SETTLE)).toBe(0);
  });

  it('never reports more than the window if the clock steps backwards', () => {
    expect(settleRemainingMs(1000, 900, SETTLE)).toBe(SETTLE);
  });
});

describe('judgeCtaTap', () => {
  it('blocks a CTA tap inside the window and says how long after the clicker tap it came', () => {
    const verdict = judgeCtaTap('Take Off', 1000, 1120, SETTLE);
    expect(verdict.allowed).toBe(false);
    expect(verdict.text).toBe('CTA "Take Off" blocked: 120ms after clicker tap (settle 800ms)');
  });

  it('allows a CTA tap once the window has passed', () => {
    const verdict = judgeCtaTap('Launch', 1000, 1900, SETTLE);
    expect(verdict.allowed).toBe(true);
    expect(verdict.text).toBe('CTA "Launch" allowed: 900ms after clicker tap (settle 800ms)');
  });

  it('allows a CTA tap when no clicker tap has landed', () => {
    const verdict = judgeCtaTap('Back', null, 1000, SETTLE);
    expect(verdict.allowed).toBe(true);
    expect(verdict.text).toBe('CTA "Back" allowed: no clicker tap yet (settle 800ms)');
  });
});
