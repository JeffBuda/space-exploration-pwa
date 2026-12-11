import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { RouteSheet } from './RouteSheet';

const VIEW: RouteSheetView = {
  destination: 'Hertz',
  hops: 2,
  energyCost: 3,
  duration: '3m',
  arriveWith: 55,
  safety: { tone: 'success', label: '✓ Safe lanes' },
  stakes: null,
  warpAvailable: true,
  blockedReason: null,
};

function renderSheet(view: RouteSheetView = VIEW) {
  const onEngage = vi.fn();
  const onClear = vi.fn();
  render(
    <RouteSheet
      open
      onOpenChange={() => undefined}
      view={view}
      onEngage={onEngage}
      onClear={onClear}
    />
  );
  return { onEngage, onClear };
}

describe('RouteSheet', () => {
  it('lays out the route, its cost and the safety badge', () => {
    renderSheet();
    expect(screen.getByRole('dialog', { name: 'Route to Hertz' })).toBeInTheDocument();
    expect(screen.getByText('2 hops')).toBeInTheDocument();
    expect(screen.getByText('3 EN')).toBeInTheDocument();
    expect(screen.getByText('3m')).toBeInTheDocument();
    expect(screen.getByText('Arrive with 55 EN')).toBeInTheDocument();
    expect(screen.getByText('✓ Safe lanes')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('engages and clears through its two actions', async () => {
    const { onEngage, onClear } = renderSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Begin Transit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onEngage).toHaveBeenCalledOnce();
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('states the stakes of a risky route and says "1 hop" for a single leg', () => {
    renderSheet({
      ...VIEW,
      hops: 1,
      safety: { tone: 'danger', label: '☠ 1 pirated lane' },
      stakes: 'Pirates will take 2 × Au.',
    });
    expect(screen.getByText('1 hop')).toBeInTheDocument();
    expect(screen.getByText('Pirates will take 2 × Au.')).toBeInTheDocument();
  });

  it('omits Begin Transit outside a star system hub, leaving Clear', () => {
    renderSheet({ ...VIEW, warpAvailable: false });
    expect(screen.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
  });

  it('disables Begin Transit and explains why when energy is short', () => {
    renderSheet({ ...VIEW, arriveWith: null, blockedReason: 'Need 8 more EN' });
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
    expect(screen.getByText('Need 8 more EN')).toBeInTheDocument();
    expect(screen.getByText('Not enough energy')).toBeInTheDocument();
  });
});
