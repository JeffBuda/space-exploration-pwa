import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { FactList, type Fact } from '@/components/elements/FactList';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { LoanOfferView } from '@/lib/loanView';

export interface LoanSlots {
  readonly activeCount: number;
  readonly maxActive: number;
}

const percent = (rate: number): string => `${Math.round(rate * 100)}%`;
const credits = (value: number): string => `${formatWholeNumber(value)} CR`;

/** The terms the player agrees to, in the order the confirmation sheet lists them. */
function takeLoanFacts(view: LoanOfferView, slots: LoanSlots): Fact[] {
  const { offer } = view;
  return [
    { label: 'You receive now', value: credits(offer.principalCredits) },
    { label: 'Term', value: `${offer.termHours}h at ${percent(offer.interestRate)}` },
    { label: 'Interest', value: credits(offer.totalInterestCredits) },
    { label: 'About per hour', value: credits(view.hourlyPaymentCredits) },
    { label: 'Total owed', value: credits(offer.totalOwedCredits), emphasis: true },
    { label: 'Loan slots after', value: `${slots.activeCount + 1} of ${slots.maxActive}` },
  ];
}

function TakeLoanButton({
  view,
  slots,
  onTakeLoan,
}: {
  view: LoanOfferView;
  slots: LoanSlots;
  onTakeLoan?: (offerId: string) => void;
}) {
  const { offer } = view;
  return (
    <ConfirmAction
      label="Take Loan"
      variant="secondary"
      className="mt-2 w-full"
      disabled={view.takeBlocker !== null}
      ariaLabel={`Take loan of ${formatWholeNumber(offer.principalCredits)} credits over ${offer.termHours} hours at ${percent(offer.interestRate)} interest`}
      title={`Take a ${credits(offer.principalCredits)} loan?`}
      description={`The bank pays out ${credits(offer.principalCredits)} now. You repay ${credits(offer.totalOwedCredits)} in hourly installments over ${offer.termHours} hours, or settle early from the Game tab.`}
      confirmLabel="Take Loan"
      onConfirm={() => onTakeLoan?.(offer.id)}
    >
      <FactList ariaLabel="Loan terms" facts={takeLoanFacts(view, slots)} />
    </ConfirmAction>
  );
}

/** One loan on offer at this port: its terms, and Take Loan behind a confirmation sheet. */
export function LoanOfferCard({
  view,
  slots,
  onTakeLoan,
}: {
  view: LoanOfferView;
  slots: LoanSlots;
  onTakeLoan?: (offerId: string) => void;
}) {
  const { offer } = view;
  return (
    <li className="rounded-lg border border-border bg-muted/30 p-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm font-bold text-foreground">
          {credits(offer.principalCredits)}
        </span>
        <StatusBadge tone="neutral" compact>
          {offer.termHours}h · {percent(offer.interestRate)}
        </StatusBadge>
      </div>
      <p className="mt-1 text-label text-muted-foreground">
        Interest {credits(offer.totalInterestCredits)} · Total owed{' '}
        {credits(offer.totalOwedCredits)} · about {credits(view.hourlyPaymentCredits)}/hr
      </p>
      <TakeLoanButton view={view} slots={slots} onTakeLoan={onTakeLoan} />
      {view.takeBlocker ? (
        <p data-testid="take-blocker" className="mt-1 text-label text-muted-foreground">
          {view.takeBlocker}
        </p>
      ) : null}
    </li>
  );
}
