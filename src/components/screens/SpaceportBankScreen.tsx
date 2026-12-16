import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { LoanOfferCard } from '@/components/screens/LoanOfferCard';
import type { ActiveLoanView, LoanOfferView } from '@/lib/loanView';
import { formatWholeNumber } from '@/lib/formatNumber';

export interface SpaceportBankScreenProps {
  systemName: string;
  offers: readonly LoanOfferView[];
  activeLoans: readonly ActiveLoanView[];
  activeCount: number;
  maxActive: number;
  onTakeLoan?: (offerId: string) => void;
}

function ActiveLoansSummary({ loans }: { loans: readonly ActiveLoanView[] }) {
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
            Loan #{loan.number}: principal left {formatWholeNumber(loan.remainingPrincipalCredits)}{' '}
            CR · pay off {formatWholeNumber(loan.payoffCredits)} CR in the Game tab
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
              <LoanOfferCard
                key={view.offer.id}
                view={view}
                slots={{ activeCount, maxActive }}
                onTakeLoan={onTakeLoan}
              />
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
