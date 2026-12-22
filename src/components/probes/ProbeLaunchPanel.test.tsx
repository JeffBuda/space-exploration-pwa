import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProbeLaunchPanel } from './ProbeLaunchPanel';
import type { ProbeLaunchView } from '@/lib/probeView';
import type { ProbeDirection } from '@/engine/probe.types';

function renderPanel(
  overrides: Partial<ProbeLaunchView> & {
    getBearingFallback?: (direction: ProbeDirection) => ProbeDirection | null;
  } = {}
) {
  const props = {
    owned: { recon_mk1: 1, recon_mk2: 2, recon_mk3: 3 },
    activeCount: 0,
    getLaunchError: () => null,
    onLaunch: vi.fn(),
    ...overrides,
  };
  render(<ProbeLaunchPanel {...props} />);
  return props;
}

async function openPanel() {
  await userEvent.click(screen.getByRole('button', { name: /^Launch Probe/ }));
}

describe('ProbeLaunchPanel', () => {
  it('is capped at the width of every other desktop button', () => {
    renderPanel();
    expect(screen.getByRole('region', { name: 'Launch Probe' })).toHaveClass('lg:max-w-72');
  });

  it('is collapsed to a single toggle row until opened', async () => {
    renderPanel({ activeCount: 3 });
    const toggle = screen.getByRole('button', { name: /^Launch Probe/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('In flight: 3')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('radio')).toHaveLength(11);
    await userEvent.click(toggle);
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('shows owned counts per Recon Probe tier and the in-flight count', async () => {
    renderPanel({ activeCount: 3 });
    await openPanel();
    expect(screen.getByRole('radio', { name: 'Recon Mk I (1)' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Recon Mk II (2)' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Recon Mk III (3)' })).toBeInTheDocument();
    expect(screen.getByText('In flight: 3')).toBeInTheDocument();
  });

  it('offers all eight compass headings with 44px touch targets', async () => {
    renderPanel();
    await openPanel();
    for (const heading of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']) {
      expect(screen.getByRole('radio', { name: heading })).toHaveClass('min-h-[44px]');
    }
  });

  it('launches the chosen tier and heading', async () => {
    const { onLaunch } = renderPanel();
    await openPanel();
    await userEvent.click(screen.getByRole('radio', { name: 'Recon Mk II (2)' }));
    await userEvent.click(screen.getByRole('radio', { name: 'SW' }));
    await userEvent.click(screen.getByRole('button', { name: /Launch SW/ }));
    expect(onLaunch).toHaveBeenCalledWith('recon_mk2', 'SW');
  });

  it('defaults to a Recon Mk I probe heading north', async () => {
    const { onLaunch } = renderPanel();
    await openPanel();
    await userEvent.click(screen.getByRole('button', { name: /Launch N/ }));
    expect(onLaunch).toHaveBeenCalledWith('recon_mk1', 'N');
  });

  it('shows a bearing fallback readout when fallback triggers', async () => {
    renderPanel({
      getBearingFallback: (dir) => (dir === 'N' ? 'NE' : null),
    });
    await openPanel();
    expect(screen.getByTestId('probe-bearing-fallback')).toHaveTextContent(
      'No lane N — closest fallback bearing: NE'
    );
  });

  it('keeps the current pick when the selected pill is tapped again', async () => {
    renderPanel();
    await openPanel();
    await userEvent.click(screen.getByRole('radio', { name: 'N' }));
    expect(screen.getByRole('button', { name: /Launch N/ })).toBeInTheDocument();
  });

  it('blocks a launch the engine rejects and says why', async () => {
    renderPanel({
      getLaunchError: () => 'No hyperlane leaves Sol that way. Pick another heading.',
    });
    await openPanel();
    expect(screen.getByRole('button', { name: /Launch N/ })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('No hyperlane leaves Sol');
  });

  it('points to the Spaceport when the chosen tier is not owned', async () => {
    renderPanel({
      owned: { recon_mk1: 0, recon_mk2: 1, recon_mk3: 0 },
      getLaunchError: () => 'No probe of this type. Buy one at a Spaceport.',
    });
    await openPanel();
    expect(screen.getByRole('status')).toHaveTextContent('Buy at Spaceport');
    expect(screen.getByRole('button', { name: /Launch N/ })).toBeDisabled();
  });
});
