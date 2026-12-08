import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProbeLaunchPanel } from './ProbeLaunchPanel';
import type { ProbeLaunchView } from '@/lib/probeView';

function renderPanel(overrides: Partial<ProbeLaunchView> = {}) {
  const props: ProbeLaunchView = {
    owned: { recon: 1, survey: 2 },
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
    expect(screen.getAllByRole('radio')).toHaveLength(10);
    await userEvent.click(toggle);
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('shows owned counts per tier and the in-flight count', async () => {
    renderPanel({ activeCount: 3 });
    await openPanel();
    expect(screen.getByRole('radio', { name: 'Recon (1)' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Survey (2)' })).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole('radio', { name: 'Survey (2)' }));
    await userEvent.click(screen.getByRole('radio', { name: 'SW' }));
    await userEvent.click(screen.getByRole('button', { name: /Launch SW/ }));
    expect(onLaunch).toHaveBeenCalledWith('survey', 'SW');
  });

  it('defaults to a Recon probe heading north', async () => {
    const { onLaunch } = renderPanel();
    await openPanel();
    await userEvent.click(screen.getByRole('button', { name: /Launch N/ }));
    expect(onLaunch).toHaveBeenCalledWith('recon', 'N');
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
      owned: { recon: 0, survey: 1 },
      getLaunchError: () => 'No probe of this type. Buy one at a Spaceport.',
    });
    await openPanel();
    expect(screen.getByRole('status')).toHaveTextContent('Buy at Spaceport');
    expect(screen.getByRole('button', { name: /Launch N/ })).toBeDisabled();
  });
});
