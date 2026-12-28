import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
  const summary = 'Probes aboard: Mk I ×2 · Mk II ×0 · Mk III ×0 · 1 in flight';

  it('shows no probe line without a summary', () => {
    render(<CargoTab cargoHold={[{ symbol: 'Fe', quantity: 3 }]} />);
    expect(screen.queryByTestId('hold-probe-summary')).not.toBeInTheDocument();
  });

  it('shows one probe line under the cargo and no launch controls', () => {
    render(<CargoTab cargoHold={[{ symbol: 'Fe', quantity: 3 }]} probeSummary={summary} />);
    const line = screen.getByTestId('hold-probe-summary');
    expect(line).toHaveTextContent(summary);
    expect(
      screen.getByText('Cargo Hold').compareDocumentPosition(line) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Launch Probe/ })).not.toBeInTheDocument();
  });

  it('keeps the probe line beside an empty hold', () => {
    render(<CargoTab probeSummary={summary} />);
    expect(screen.getByText('Hold Empty')).toBeInTheDocument();
    expect(screen.getByTestId('hold-probe-summary')).toBeInTheDocument();
  });
});
