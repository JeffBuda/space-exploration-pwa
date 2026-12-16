import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LoanOffer } from '@/engine/gameStateMachine.types';
import { SpaceportBankScreen } from './SpaceportBankScreen';

const OFFER: LoanOffer = {
  id: 'sol-loan-1',
  systemId: 'sol',
  principalCredits: 500,
  interestRate: 0.12,
  termHours: 72,
  totalInterestCredits: 60,
  totalOwedCredits: 560,
};

function renderBank(canTake = true, onTakeLoan = vi.fn()) {
  render(
    <SpaceportBankScreen
      systemName="Sol"
      offers={[{ offer: OFFER, hourlyPaymentCredits: 8, canTake }]}
      activeLoans={[{ id: 'l1', remainingPrincipalCredits: 300, payoffCredits: 315 }]}
      activeCount={1}
      maxActive={5}
      onTakeLoan={onTakeLoan}
    />
  );
  return onTakeLoan;
}

describe('SpaceportBankScreen', () => {
  it('shows the offer terms, the slot usage and the held loan summary', () => {
    renderBank();
    expect(screen.getByText('Sol Spaceport Bank')).toBeInTheDocument();
    expect(screen.getByText('500 CR')).toBeInTheDocument();
    expect(screen.getByText(/72h · 12%/)).toBeInTheDocument();
    expect(screen.getByText(/1 of 5 loan slots used/)).toBeInTheDocument();
    expect(screen.getByText(/Remaining principal 300 CR/)).toBeInTheDocument();
  });

  it('takes the loan on click', async () => {
    const onTakeLoan = renderBank();
    await userEvent.click(screen.getByRole('button', { name: /Take loan of 500 credits/ }));
    expect(onTakeLoan).toHaveBeenCalledWith('sol-loan-1');
  });

  it('disables taking at the loan cap', () => {
    renderBank(false);
    expect(screen.getByRole('button', { name: /Take loan of 500 credits/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Take loan of 500 credits/ })).toHaveTextContent(
      'Loan Limit Reached'
    );
  });
});
