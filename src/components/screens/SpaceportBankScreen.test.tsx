import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeLoanView, makeOfferView } from '@/test/loanViews';
import { SpaceportBankScreen } from './SpaceportBankScreen';

function renderBank(takeBlocker: string | null = null, onTakeLoan = vi.fn()) {
  render(
    <SpaceportBankScreen
      systemName="Sol"
      offers={[makeOfferView({ takeBlocker })]}
      activeLoans={[makeLoanView()]}
      activeCount={1}
      maxActive={5}
      onTakeLoan={onTakeLoan}
    />
  );
  return onTakeLoan;
}

const TAKE = /Take loan of 500 credits/;

describe('SpaceportBankScreen', () => {
  it('shows the offer terms, the slot usage and the numbered held loan', () => {
    renderBank();
    expect(screen.getByText('Sol Spaceport Bank')).toBeInTheDocument();
    expect(screen.getByText('500 CR')).toBeInTheDocument();
    expect(screen.getByText(/72h · 12%/)).toBeInTheDocument();
    expect(screen.getByText(/1 of 5 loan slots used/)).toBeInTheDocument();
    expect(screen.getByText(/Loan #1: principal left 300 CR/)).toBeInTheDocument();
  });

  it('opens the terms sheet first and takes the loan only on confirm', async () => {
    const onTakeLoan = renderBank();
    await userEvent.click(screen.getByRole('button', { name: TAKE }));
    expect(onTakeLoan).not.toHaveBeenCalled();
    const terms = within(screen.getByRole('dialog')).getByLabelText('Loan terms');
    expect(within(terms).getByText('560 CR')).toBeInTheDocument();
    expect(within(terms).getByText('2 of 5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Take Loan' }));
    expect(onTakeLoan).toHaveBeenCalledWith('sol-loan-1');
  });

  it('cancelling the terms sheet takes nothing', async () => {
    const onTakeLoan = renderBank();
    await userEvent.click(screen.getByRole('button', { name: TAKE }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onTakeLoan).not.toHaveBeenCalled();
  });

  it('disables taking at the loan cap and says why', () => {
    renderBank('Loan limit reached (5 active loans). Pay one off first.');
    expect(screen.getByRole('button', { name: TAKE })).toBeDisabled();
    expect(screen.getByTestId('take-blocker')).toHaveTextContent('Loan limit reached');
  });
});
