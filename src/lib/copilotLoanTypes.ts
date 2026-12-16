/**
 * Spaceport bank commands. `offerIndex` and `index` are 1-based in the order the `loans` reply
 * lists offers and active loans, or null when the line named none. Once a line is proposed the
 * number is bound to the offer or loan it named (`offerId`, `loanId`), and confirmation plans
 * against that identity, never the position, so a list that shifted cannot retarget the order.
 * Payoff `all` settles every loan still active when it runs.
 */
export type LoanCommand =
  | { readonly kind: 'loans' }
  | { readonly kind: 'bank_open' }
  | { readonly kind: 'bank_leave' }
  | { readonly kind: 'loan_take'; readonly offerIndex: number | null; readonly offerId?: string }
  | {
      readonly kind: 'loan_payoff';
      readonly index: number | 'all' | null;
      readonly loanId?: string;
    };
