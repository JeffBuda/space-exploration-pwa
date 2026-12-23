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
