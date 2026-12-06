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

describe('ProbeLaunchPanel', () => {
  it('shows owned counts per tier and the in-flight count', () => {
    renderPanel({ activeCount: 3 });
    expect(screen.getByRole('radio', { name: 'Recon (1)' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Survey (2)' })).toBeInTheDocument();
    expect(screen.getByText('In flight: 3')).toBeInTheDocument();
  });

  it('offers all eight compass headings with 44px touch targets', () => {
    renderPanel();
    for (const heading of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']) {
      expect(screen.getByRole('radio', { name: heading })).toHaveClass('min-h-[44px]');
    }
  });

  it('launches the chosen tier and heading', async () => {
    const { onLaunch } = renderPanel();
    await userEvent.click(screen.getByRole('radio', { name: 'Survey (2)' }));
    await userEvent.click(screen.getByRole('radio', { name: 'SW' }));
    await userEvent.click(screen.getByRole('button', { name: /Launch SW/ }));
    expect(onLaunch).toHaveBeenCalledWith('survey', 'SW');
  });

  it('defaults to a Recon probe heading north', async () => {
    const { onLaunch } = renderPanel();
    await userEvent.click(screen.getByRole('button', { name: /Launch N/ }));
    expect(onLaunch).toHaveBeenCalledWith('recon', 'N');
  });

  it('keeps the current pick when the selected pill is tapped again', async () => {
    renderPanel();
    await userEvent.click(screen.getByRole('radio', { name: 'N' }));
    expect(screen.getByRole('button', { name: /Launch N/ })).toBeInTheDocument();
  });

  it('blocks a launch the engine rejects and says why', () => {
    renderPanel({
      getLaunchError: () => 'No hyperlane leaves Sol that way. Pick another heading.',
    });
    expect(screen.getByRole('button', { name: /Launch N/ })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('No hyperlane leaves Sol');
  });

  it('points to the Spaceport when the chosen tier is not owned', () => {
    renderPanel({
      owned: { recon: 0, survey: 1 },
      getLaunchError: () => 'No probe of this type. Buy one at a Spaceport.',
    });
    expect(screen.getByRole('status')).toHaveTextContent('Buy at Spaceport');
    expect(screen.getByRole('button', { name: /Launch N/ })).toBeDisabled();
  });
});
