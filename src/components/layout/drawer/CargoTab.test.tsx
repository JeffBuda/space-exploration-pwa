import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CargoTab } from './CargoTab';

const probeLaunch = {
  owned: { recon: 1, survey: 0 },
  activeCount: 1,
  getLaunchError: () => null,
  onLaunch: vi.fn(),
};

describe('CargoTab sub-tabs', () => {
  it('shows the hold by default and switches between Cargo / Contracts / Probes', async () => {
    render(
      <CargoTab
        cargoHold={[{ symbol: 'He', quantity: 3 }]}
        contracts={[]}
        probeLaunch={probeLaunch}
      />
    );

    expect(screen.getByText('He')).toBeInTheDocument();
    expect(screen.queryByText('Active Contracts (0 / 4)')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Contracts' }));
    expect(screen.getByText('Active Contracts (0 / 4)')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Probes' }));
    expect(screen.getByRole('button', { name: /Launch Probe/ })).toBeInTheDocument();
    expect(screen.getByText('In flight: 1')).toBeInTheDocument();
  });

  it('launches a probe from the Probes sub-tab', async () => {
    const onLaunch = vi.fn();
    render(<CargoTab cargoHold={[]} contracts={[]} probeLaunch={{ ...probeLaunch, onLaunch }} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Probes' }));
    await userEvent.click(screen.getByRole('button', { name: /Launch Probe/ }));
    await userEvent.click(screen.getByRole('button', { name: /Launch N/ }));
    expect(onLaunch).toHaveBeenCalledWith('recon', 'N');
  });

  it('shows the empty-hold state on the Cargo sub-tab', () => {
    render(<CargoTab cargoHold={[]} contracts={[]} />);
    expect(screen.getByText('Hold Empty')).toBeInTheDocument();
  });
});
