/**
 * Paying a loan off from Comms ▸ Loans reaches the game reducer through the shell:
 * renderShell builds drawerData.loans from buildActiveLoanViews, and the Loans tab's
 * Pay Balance confirmation invokes its onPayoffLoan.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ActiveLoan } from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const LOAN: ActiveLoan = {
  id: 'l1',
  offerId: 'sol-loan-1',
  systemId: 'sol',
  principalCredits: 400,
  interestRate: 0.1,
  termHours: 72,
  totalInterestCredits: 40,
  totalOwedCredits: 440,
  remainingPrincipalCredits: 300,
  interestPaidCredits: 0,
  hoursBilled: 0,
  secondsSinceLastBill: 0,
  accruedSeconds: 0,
  pendingLoanCredits: 0,
  takenAtElapsedSeconds: 0,
};

function renderHubWithLoan(): ReturnType<typeof vi.fn> {
  const dispatch = vi.fn();
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze({
      ...withTutorialOff(createInitialGameState('test-seed')),
      gamePhase: 'STAR_SYSTEM_HUB',
      credits: 2000,
      activeLoans: [LOAN],
    }),
    dispatch,
    hydrated: true,
    welcomeBack: null,
    acknowledgeWelcomeBack: vi.fn(),
    exportSave: () => '{}',
    importSave: () => false,
    getLogSnapshotSync: () => ({ entries: [], errors: [], initialSnapshot: null }),
    copyLogs: vi.fn(),
    copyError: vi.fn(),
    getDiagnosticBundle: () => '',
  });
  render(<App />);
  return dispatch;
}

async function openLoansPanel() {
  const drawer = screen.getByTestId('bottom-drawer');
  await userEvent.click(within(drawer).getByRole('tab', { name: 'Comms' }));
  await userEvent.click(await within(drawer).findByRole('radio', { name: 'Loans' }));
  return drawer;
}

describe('Comms ▸ Loans', () => {
  it('paying a loan off dispatches PAYOFF_LOAN to the shell', async () => {
    const dispatch = renderHubWithLoan();
    const drawer = await openLoansPanel();
    await userEvent.click(
      await within(drawer).findByRole('button', { name: /pay balance of 300 credits/i })
    );
    expect(await screen.findByText('Pay off loan #1?')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /^Pay 300 CR/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'PAYOFF_LOAN', payload: { loanId: 'l1' } });
  });
});
