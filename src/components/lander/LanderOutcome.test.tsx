import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LanderSimState } from '@/minigames/mining-probe-lander/types';
import { LanderOutcome } from './LanderOutcome';

const base: LanderSimState = {
  mode: 'LANDED',
  step: 900,
  x: 0,
  y: 0,
  vx: 1200,
  vy: 3400,
  fuel: 40_000,
  left: 0,
  right: 0,
  up: 0,
};

describe('LanderOutcome', () => {
  it('reports an anchored probe and continues on request', async () => {
    const onContinue = vi.fn();
    render(<LanderOutcome state={base} onContinue={onContinue} />);
    expect(screen.getByText('Probe anchored')).toBeInTheDocument();
    expect(screen.getByText(/3\.4 m\/s down · 1\.2 m\/s drift/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it('reports a lost signal with the reason', () => {
    render(<LanderOutcome state={{ ...base, mode: 'CRASHED_IMPACT' }} onContinue={vi.fn()} />);
    expect(screen.getByText('Signal lost')).toBeInTheDocument();
    expect(screen.getByText(/too high on contact/)).toBeInTheDocument();
  });
});
