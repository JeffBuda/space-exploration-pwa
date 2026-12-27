import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TransitConfirmationView } from '@/engine/gameStateMachine.types';
import { TransitConfirmModal } from './TransitConfirmModal';

const STANDARD: TransitConfirmationView = {
  currentSystemName: 'Sol',
  destinationSystemName: 'Hertz',
  travelDurationSeconds: 180,
  travelDuration: '3m',
  energyCost: 3,
  currentEnergy: 80,
  projectedEnergyAfterLaunch: 77,
  upfrontExpenseCredits: 1,
  currentCredits: 100,
  projectedCreditsAfterDeparture: 99,
  energyShortfall: 0,
  variant: 'standard',
  canDepart: true,
  isLowEnergy: false,
  isCreditStrained: false,
  isDebtWarning: false,
  nearestContractRemainingSeconds: null,
  hasPirateRisk: false,
  pirateLaneKnown: false,
};

function renderModal(view: TransitConfirmationView = STANDARD) {
  const onConfirm = vi.fn();
  const onAbort = vi.fn();
  render(<TransitConfirmModal open view={view} onConfirm={onConfirm} onAbort={onAbort} />);
  return { onConfirm, onAbort };
}

describe('TransitConfirmModal', () => {
  it('shows the breakdown, current balances and the projected snapshot', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: 'Transit to Hertz' })).toBeInTheDocument();
    expect(
      screen.getByText('Traveling from Sol to Hertz will take 3m and expend 3 EN.')
    ).toBeInTheDocument();
    expect(
      screen.getByText("While traveling you'll incur 1 CR based on travel duration.")
    ).toBeInTheDocument();
    expect(screen.getByText('You currently have 80 EN and 100 CR.')).toBeInTheDocument();
    expect(screen.getByTestId('transit-projection')).toHaveTextContent(
      'After departure: 77 EN · 99 CR'
    );
    expect(
      screen.getByText(
        'Once engaged, the ship is committed until it arrives. Abort keeps your plotted course.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText('Standard departure')).not.toBeInTheDocument();
    expect(screen.queryByText(/departure$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Thin energy reserves/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Active contract deadline/)).not.toBeInTheDocument();
    expect(screen.queryByText(/pirate interdiction/)).not.toBeInTheDocument();
  });

  it('floats centered on a phone instead of docking to the bottom edge', () => {
    renderModal();
    const cls = screen.getByRole('dialog').className;
    expect(cls).toContain('top-1/2');
    expect(cls).toContain('left-1/2');
    expect(cls).not.toContain('bottom-0');
  });

  it('names the origin and destination and carries one primary CTA', () => {
    renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Transit to Hertz' });
    expect(dialog).toHaveTextContent('Sol');
    expect(dialog).toHaveTextContent('Hertz');
    const primaries = screen
      .getAllByRole('button')
      .filter((b) => b.className.includes('bg-primary'));
    expect(primaries.map((b) => b.textContent)).toEqual(['Begin Transit']);
  });

  it('Abort closes without confirming; Begin Transit confirms', async () => {
    const { onConfirm, onAbort } = renderModal();
    await userEvent.click(screen.getByRole('button', { name: 'Abort' }));
    expect(onAbort).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Begin Transit' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('low energy warns about thin reserves and passive recharge', () => {
    renderModal({
      ...STANDARD,
      variant: 'low_energy',
      isLowEnergy: true,
      currentEnergy: 20,
      projectedEnergyAfterLaunch: 15,
    });
    expect(screen.getByText(/Thin energy reserves on arrival \(15 EN left\)/)).toBeInTheDocument();
    expect(screen.getByText(/\+1\.0 EN\/min/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeEnabled();
  });

  it('insufficient energy names the shortfall and disables Begin Transit', () => {
    renderModal({
      ...STANDARD,
      variant: 'insufficient_energy',
      canDepart: false,
      energyShortfall: 8,
      currentEnergy: 2,
      projectedEnergyAfterLaunch: -1,
    });
    expect(screen.getByText(/Need 8 more EN to depart/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Abort' })).toBeEnabled();
  });

  it('debt warning blocks departure with the bankruptcy limit named', () => {
    renderModal({
      ...STANDARD,
      variant: 'debt_warning',
      canDepart: false,
      isDebtWarning: true,
      isCreditStrained: true,
      currentCredits: -95,
      upfrontExpenseCredits: 20,
      projectedCreditsAfterDeparture: -115,
    });
    expect(screen.getByText(/below the bankruptcy limit/)).toBeInTheDocument();
    expect(screen.getAllByText(/-115 CR/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
  });

  it('both low shows both warnings plus contract and pirate callouts', () => {
    renderModal({
      ...STANDARD,
      variant: 'both_low',
      isLowEnergy: true,
      isCreditStrained: true,
      currentCredits: 6,
      projectedCreditsAfterDeparture: 5,
      nearestContractRemainingSeconds: 125,
      hasPirateRisk: true,
      pirateLaneKnown: false,
    });
    expect(screen.getByText(/Thin energy reserves/)).toBeInTheDocument();
    expect(screen.getByText(/Upfront transit burn of 1 CR leaves 5 CR/)).toBeInTheDocument();
    expect(screen.getByText('Active contract deadline: 2m 5s remaining')).toBeInTheDocument();
    expect(
      screen.getByText('Uncharted / non-Sol sector: pirate interdiction possible.')
    ).toBeInTheDocument();
  });
});
