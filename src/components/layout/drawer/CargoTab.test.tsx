import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DeliveryItem } from '@/lib/contractView';
import { CargoTab } from './CargoTab';

const ITEM: DeliveryItem = {
  contract: {
    id: 'job-1',
    kind: 'passenger',
    distanceTier: 'local',
    deadlineBucket: 'session',
    originSystemId: 'sol',
    destinationSystemId: 'kepler',
    hopCount: 2,
    timeLimitSeconds: 600,
    bidCredits: 100,
    depositCredits: 10,
    acceptedAtElapsedSeconds: 0,
    remainingSeconds: 300,
  },
  atDestination: false,
};

describe('CargoTab contracts', () => {
  it('lets the player pick an active contract to see its route on the map', async () => {
    const onToggle = vi.fn();
    render(
      <CargoTab
        contracts={[ITEM]}
        nameOf={(id) => (id === 'kepler' ? 'Kepler' : id)}
        focus={{ destinationId: null, onToggle }}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Show route to Kepler on the map' }));
    expect(onToggle).toHaveBeenCalledWith('kepler');
  });
});

describe('CargoTab probes', () => {
  const launch = {
    owned: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
    activeCount: 1,
    getLaunchError: () => null,
    onLaunch: vi.fn(),
  };

  it('shows no Probes section without a launch view', () => {
    render(<CargoTab cargoHold={[{ symbol: 'Fe', quantity: 3 }]} />);
    expect(screen.queryByRole('region', { name: 'Probes' })).not.toBeInTheDocument();
  });

  it('lists the probes under the cargo and launches one from the Hold', async () => {
    render(<CargoTab cargoHold={[{ symbol: 'Fe', quantity: 3 }]} probeLaunch={launch} />);
    const probes = screen.getByRole('region', { name: 'Probes' });
    expect(probes).toHaveTextContent('In flight: 1');
    expect(
      screen.getByText('Cargo Hold').compareDocumentPosition(probes) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    await userEvent.click(within(probes).getByRole('button', { name: /^Launch Probe/ }));
    await userEvent.click(within(probes).getByRole('button', { name: 'Launch N' }));
    expect(launch.onLaunch).toHaveBeenCalledWith('recon_mk1', 'N');
  });

  it('keeps the probes beside an empty hold', () => {
    render(<CargoTab probeLaunch={launch} />);
    expect(screen.getByText('Hold Empty')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Probes' })).toBeInTheDocument();
  });
});
