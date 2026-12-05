import { useCallback } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';

/** One contract whose timer ran out while the app was closed. */
export interface WelcomeBackExpiredContract {
  id: string;
  title: string;
  /** "Origin → Destination". */
  route: string;
  depositCredits: number;
  bidCredits: number;
}

export interface WelcomeBackModalProps {
  open: boolean;
  onClose: () => void;
  /** Formatted offline duration in DHMS, e.g. `1d 2h 30m 15s`. Computed by the shell via
   * `formatElapsedDurationDHMS` from the engine (components may not import engine). */
  offlineDurationDHMS: string;
  /** First summary line, e.g. `+960 Iron mined` / `Arrived at Proxima` / `Transit progress updated`. */
  line1: string;
  /** Contracts that expired offline: each lists its route, forfeited deposit and missed payout. */
  expiredContracts?: readonly WelcomeBackExpiredContract[];
}

function ExpiredContractList({ items }: { items: readonly WelcomeBackExpiredContract[] }) {
  if (items.length === 0) return null;
  return (
    <ul data-testid="welcome-back-expired" className="space-y-1 text-left text-xs">
      {items.map((item) => (
        <li key={item.id} className="rounded-lg border border-warning/60 bg-warning-bg/40 p-2">
          <span className="font-semibold">Contract expired: {item.title}</span>
          <br />
          {item.route} · Deposit forfeited -{item.depositCredits} CR · Payout missed{' '}
          {item.bidCredits} CR
        </li>
      ))}
    </ul>
  );
}

/**
 * WelcomeBackModal — shown after the page was hidden longer than 60 seconds.
 * Displays the offline duration in days/hours/minutes/seconds and a summary
 * line of what the offline delta engine resolved; tapping Resume dismisses
 * onto the resolved screen. Pure composition over elemental components — no engine import.
 */
export function WelcomeBackModal({
  open,
  onClose,
  offlineDurationDHMS,
  line1,
  expiredContracts = [],
}: WelcomeBackModalProps) {
  const handleClose = useCallback(() => onClose(), [onClose]);

  if (!open) return null;

  return (
    <div className="z-60 fixed inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        className="w-full max-w-md space-y-2 rounded-2xl border border-border bg-card p-6 shadow-2xl shadow-black/30"
        style={{ maxHeight: '90vh' }}
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <h2 className="text-xl font-bold text-foreground">Welcome Back!</h2>
          <p className="text-sm text-secondary-foreground/60">
            Away for <span className="font-mono font-bold">{offlineDurationDHMS}</span>
          </p>
        </div>

        <div className="py-2 text-center text-sm text-secondary-foreground">{line1}</div>
        <ExpiredContractList items={expiredContracts} />

        <ActionButton variant="default" className="mt-4 w-full" onClick={handleClose}>
          Resume
        </ActionButton>
      </div>
    </div>
  );
}
