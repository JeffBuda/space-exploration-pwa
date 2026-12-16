import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { LoanOffer } from '@/engine/gameStateMachine.types';
import { formatWholeNumber } from '@/lib/formatNumber';

export interface LoanOfferCardView {
  readonly offer: LoanOffer;
  /** Average hourly instalment over the term, whole credits. */
  readonly hourlyPaymentCredits: number;
  readonly canTake: boolean;
}

export interface ActiveLoanSummaryView {
  readonly id: string;
  readonly remainingPrincipalCredits: number;
  readonly payoffCredits: number;
}

export interface SpaceportBankScreenProps {
  systemName: string;
  offers: readonly LoanOfferCardView[];
  activeLoans: readonly ActiveLoanSummaryView[];
  activeCount: number;
  maxActive: number;
  onTakeLoan?: (offerId: string) => void;
}

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function LoanOfferCard({
  view,
  onTakeLoan,
}: {
  view: LoanOfferCardView;
  onTakeLoan?: (offerId: string) => void;
}) {
  const { offer } = view;
  return (
    <li className="rounded-lg border border-border bg-muted/30 p-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm font-bold text-foreground">
          {formatWholeNumber(offer.principalCredits)} CR
        </span>
        <StatusBadge tone="neutral" compact>
          {offer.termHours}h · {percent(offer.interestRate)}
        </StatusBadge>
      </div>
      <p className="mt-1 text-label text-muted-foreground">
        Interest {formatWholeNumber(offer.totalInterestCredits)} CR · Total owed{' '}
        {formatWholeNumber(offer.totalOwedCredits)} CR · about{' '}
        {formatWholeNumber(view.hourlyPaymentCredits)} CR/hr
      </p>
      <ActionButton
        variant="default"
        className="mt-2 w-full"
        disabled={!view.canTake}
        aria-label={`Take loan of ${formatWholeNumber(offer.principalCredits)} credits over ${offer.termHours} hours at ${percent(offer.interestRate)} interest`}
        onClick={() => onTakeLoan?.(offer.id)}
      >
        {view.canTake ? 'Take Loan' : 'Loan Limit Reached'}
      </ActionButton>
    </li>
  );
}

function ActiveLoansSummary({ loans }: { loans: readonly ActiveLoanSummaryView[] }) {
  if (loans.length === 0) return null;
  return (
    <section aria-label="Active loans" className="w-full space-y-2">
      <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
        Active loans
      </h3>
      <ul className="space-y-1">
        {loans.map((loan) => (
          <li
            key={loan.id}
            className="rounded-lg border border-border bg-muted/30 p-2 text-left text-label text-foreground"
          >
            Remaining principal {formatWholeNumber(loan.remainingPrincipalCredits)} CR · pay off{' '}
            {formatWholeNumber(loan.payoffCredits)} CR in the Game tab
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Spaceport bank: this port's deterministic loan offers and the loans already held. */
export function SpaceportBankScreen({
  systemName,
  offers,
  activeLoans,
  activeCount,
  maxActive,
  onTakeLoan,
}: SpaceportBankScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <h2 className="text-lg font-bold text-foreground">{systemName} Spaceport Bank</h2>
      <p className="text-center text-label text-muted-foreground">
        Borrow against your next haul. Loans bill hourly until paid; pay one off any time from the
        Game tab. {activeCount} of {maxActive} loan slots used.
      </p>
      <ActiveLoansSummary loans={activeLoans} />
      <section aria-label="Loan offers" className="w-full">
        <h3 className="text-label font-semibold tracking-wide text-muted-foreground uppercase">
          Loan offers
        </h3>
        {offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">No loans on offer at this port.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {offers.map((view) => (
              <LoanOfferCard key={view.offer.id} view={view} onTakeLoan={onTakeLoan} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Action dock: Back to Spaceport. */
export function SpaceportBankActionDock({ onLeave }: { onLeave: () => void }) {
  return (
    <ActionDockGrid>
      <DockBack>
        <ActionButton variant="default" className="w-full" onClick={onLeave}>
          Back to Spaceport
        </ActionButton>
      </DockBack>
    </ActionDockGrid>
  );
}
