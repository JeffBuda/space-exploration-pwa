import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HudStatChips } from './HudStatChips';
import type { HudStats } from '@/lib/hudStats';

const BASE_STATS: HudStats = {
  maxEnergy: 100,
  timeToFullSeconds: 0,
  contractCount: 0,
};

describe('HudStatChips', () => {
  it('renders separate pills for non-zero Recon Probe Mk I, Mk II, and Mk III counts', () => {
    render(
      <HudStatChips
        stats={{
          ...BASE_STATS,
          probes: { recon: 6, survey: 0, recon_mk1: 1, recon_mk2: 2, recon_mk3: 3 },
        }}
      />
    );
    expect(screen.getByTestId('hud-probe-recon_mk1')).toHaveTextContent('1 Mk I');
    expect(screen.getByTestId('hud-probe-recon_mk2')).toHaveTextContent('2 Mk II');
    expect(screen.getByTestId('hud-probe-recon_mk3')).toHaveTextContent('3 Mk III');
  });

  it('hides zero-count tiers', () => {
    render(
      <HudStatChips
        stats={{
          ...BASE_STATS,
          probes: { recon: 2, survey: 0, recon_mk1: 0, recon_mk2: 2, recon_mk3: 0 },
        }}
      />
    );
    expect(screen.queryByTestId('hud-probe-recon_mk1')).not.toBeInTheDocument();
    expect(screen.getByTestId('hud-probe-recon_mk2')).toHaveTextContent('2 Mk II');
    expect(screen.queryByTestId('hud-probe-recon_mk3')).not.toBeInTheDocument();
  });
});
