import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { FactList, type Fact } from '@/components/elements/FactList';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { ActiveLoanView } from '@/lib/loanView';
import { SECTION_CAPTION } from './sectionCaption';

const credits = (value: number): string => `${formatWholeNumber(value)} CR`;

/** What settling the loan today costs and leaves, in the order the confirmation sheet lists it. */
function payoffFacts(loan: ActiveLoanView): Fact[] {
  const { reserve } = loan;
  return [
    { label: 'Principal left', value: credits(loan.remainingPrincipalCredits) },
    { label: 'Interest accrued', value: credits(loan.accruedInterestCredits) },
    { label: 'Pay now', value: credits(loan.payoffCredits), emphasis: true },
    {
      label: 'Cash after',
      value: credits(reserve.cashAfterCredits),
      tone: reserve.coversNextHour ? 'default' : 'caution',
    },
  ];
}

function ReserveWarning({ loan }: { loan: ActiveLoanView }) {
  if (loan.reserve.coversNextHour) return null;
  return (
    <p data-testid="reserve-warning" className="text-label text-warning">
      That leaves too little for the next hour&apos;s bills (
      {credits(loan.reserve.nextHourBillsCredits)}). You can still pay, but earn first if you are
      short.
    </p>
  );
}

function PayBalanceButton({
  loan,
  onPayoff,
}: {
  loan: ActiveLoanView;
  onPayoff?: (loanId: string) => void;
}) {
  return (
    <ConfirmAction
      label={`Pay Balance (${formatWholeNumber(loan.payoffCredits)} CR)`}
      variant="default"
      className="mt-2 w-full"
      disabled={loan.payoffBlocker !== null}
      ariaLabel={`Pay balance of ${loan.payoffCredits} credits on loan ${loan.number}`}
      title={`Pay off loan #${loan.number}?`}
      description="Settles the loan in full today. Interest you have not been billed for yet is waived."
      confirmLabel={`Pay ${credits(loan.payoffCredits)}`}
      onConfirm={() => onPayoff?.(loan.id)}
    >
      <FactList ariaLabel="Payoff" facts={payoffFacts(loan)} />
      <ReserveWarning loan={loan} />
    </ConfirmAction>
  );
}

function LoanRow({
  loan,
  onPayoff,
}: {
  loan: ActiveLoanView;
  onPayoff?: (loanId: string) => void;
}) {
  return (
    <li className="rounded-lg border border-border bg-muted/30 p-2 text-left">
      <p className="text-label font-semibold text-foreground">
        Loan #{loan.number} · {credits(loan.principalCredits)} over {loan.termHours}h at{' '}
        {loan.ratePercent}%
      </p>
      <p className="text-label text-foreground">
        Principal left {formatWholeNumber(loan.remainingPrincipalCredits)} CR · interest accrued{' '}
        {formatWholeNumber(loan.accruedInterestCredits)} CR
      </p>
      <PayBalanceButton loan={loan} onPayoff={onPayoff} />
      {loan.payoffBlocker ? (
        <p data-testid="payoff-blocker" className="mt-1 text-label text-muted-foreground">
          {loan.payoffBlocker}
        </p>
      ) : null}
    </li>
  );
}

/** Active bank loans: what is owed, what settling today costs, and Pay Balance behind a confirmation sheet. */
export function LoansSection({
  loans,
  onPayoffLoan,
}: {
  loans: readonly ActiveLoanView[];
  onPayoffLoan?: (loanId: string) => void;
}) {
  if (loans.length === 0) return null;
  return (
    <section aria-label="Bank loans" className="space-y-1.5">
      <h3 data-ux-critical className={SECTION_CAPTION}>
        Bank loans
      </h3>
      <ul className="space-y-2">
        {loans.map((loan) => (
          <LoanRow key={loan.id} loan={loan} onPayoff={onPayoffLoan} />
        ))}
      </ul>
    </section>
  );
}
