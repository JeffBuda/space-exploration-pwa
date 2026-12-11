import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { RoutePeek } from './RoutePeek';

const VIEW: RouteSheetView = {
  destination: 'Hertz',
  hops: 2,
  energyCost: 3,
  duration: '3m',
  arriveWith: 55,
  safety: { tone: 'caution', label: '1 unexplored lane' },
  stakes: 'An ambush would take 1 × Au.',
  warpAvailable: true,
  blockedReason: null,
};

function renderPeek() {
  const onEngageWarp = vi.fn();
  const onClearRoute = vi.fn();
  render(<RoutePeek view={VIEW} onEngageWarp={onEngageWarp} onClearRoute={onClearRoute} />);
  return { onEngageWarp, onClearRoute };
}

describe('RoutePeek', () => {
  it('shows a one-line summary and keeps the sheet closed until tapped', async () => {
    renderPeek();
    const trigger = screen.getByRole('button', { name: /Route to Hertz · 3 EN/ });
    expect(trigger).toHaveTextContent('1 unexplored lane');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Route to Hertz' })).toBeInTheDocument();
  });

  it('closes the sheet and gets underway', async () => {
    const { onEngageWarp } = renderPeek();
    await userEvent.click(screen.getByRole('button', { name: /Route to Hertz/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Begin Transit' }));
    expect(onEngageWarp).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the sheet and clears the route', async () => {
    const { onClearRoute } = renderPeek();
    await userEvent.click(screen.getByRole('button', { name: /Route to Hertz/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClearRoute).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
