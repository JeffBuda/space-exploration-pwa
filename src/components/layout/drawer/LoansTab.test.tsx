import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeLoanView } from '@/test/loanViews';
import { LoansTab } from './LoansTab';

describe('LoansTab', () => {
  const LOANS = [
    makeLoanView(),
    makeLoanView({
      id: 'l2',
      number: 2,
      remainingPrincipalCredits: 800,
      accruedInterestCredits: 40,
      payoffCredits: 840,
      payoffBlocker: 'Payoff needs 840 CR; you have 500 CR.',
    }),
  ];

  it('labels each loan and lists its payoff figures', () => {
    render(<LoansTab loans={LOANS} onPayoffLoan={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Bank loans' })).toBeInTheDocument();
    expect(screen.getByText(/Loan #1 · 400 CR over 72h at 10%/)).toBeInTheDocument();
    expect(screen.getByText(/Principal left 300 CR/)).toBeInTheDocument();
    expect(screen.getByText(/Loan #2/)).toBeInTheDocument();
  });

  it('asks for confirmation before paying, and only then pays', async () => {
    const onPayoffLoan = vi.fn();
    render(<LoansTab loans={LOANS} onPayoffLoan={onPayoffLoan} />);
    await userEvent.click(screen.getByRole('button', { name: /pay balance of 315 credits/i }));
    expect(onPayoffLoan).not.toHaveBeenCalled();
    expect(screen.getByText('Pay off loan #1?')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Payoff')).getByText('685 CR')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pay 315 CR' }));
    expect(onPayoffLoan).toHaveBeenCalledWith('l1');
  });

  it('cancelling the sheet pays nothing', async () => {
    const onPayoffLoan = vi.fn();
    render(<LoansTab loans={LOANS} onPayoffLoan={onPayoffLoan} />);
    await userEvent.click(screen.getByRole('button', { name: /pay balance of 315 credits/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onPayoffLoan).not.toHaveBeenCalled();
  });

  it('warns in the sheet when the payoff leaves too little for the next hour', async () => {
    const tight = makeLoanView({
      reserve: { cashAfterCredits: 3, nextHourBillsCredits: 12, coversNextHour: false },
    });
    render(<LoansTab loans={[tight]} onPayoffLoan={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /pay balance of 315 credits/i }));
    expect(screen.getByTestId('reserve-warning')).toHaveTextContent('12 CR');
    expect(screen.getByRole('button', { name: 'Pay 315 CR' })).toBeEnabled();
  });

  it('shows the engine reason beside a disabled Pay Balance', () => {
    render(<LoansTab loans={LOANS} onPayoffLoan={vi.fn()} />);
    expect(screen.getByRole('button', { name: /pay balance of 840 credits/i })).toBeDisabled();
    expect(screen.getByTestId('payoff-blocker')).toHaveTextContent('Payoff needs 840 CR');
  });

  it('shows no loans section when the captain holds none', () => {
    render(<LoansTab loans={[]} onPayoffLoan={vi.fn()} />);
    expect(screen.queryByRole('heading', { name: 'Bank loans' })).not.toBeInTheDocument();
  });
});
