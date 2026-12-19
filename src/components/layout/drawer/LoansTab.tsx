import { LoansSection } from './LoansSection';
import type { ActiveLoanView } from '@/lib/loanView';

export interface LoansTabProps {
  /** Active bank loans with live payoff figures. */
  loans: readonly ActiveLoanView[];
  /** Pay one loan off in full (early payoff waives unearned interest). */
  onPayoffLoan: (loanId: string) => void;
}

/**
 * Loans tab — Comms ▸ Loans: active bank loans with payoff figures and Pay Balance
 * behind a confirmation sheet. Moved here from the Game tab; the tab is ordered
 * after Financials in the Comms tab's sub-tabs.
 */
export function LoansTab({ loans, onPayoffLoan }: LoansTabProps) {
  return (
    <div className="space-y-4 p-2 lg:max-w-md" data-testid="loans-tab">
      {loans.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">No bank loans</p>
      ) : (
        <LoansSection loans={loans} onPayoffLoan={onPayoffLoan} />
      )}
    </div>
  );
}
