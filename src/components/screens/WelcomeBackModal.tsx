import { useCallback } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';

export interface WelcomeBackModalProps {
  open: boolean;
  onClose: () => void;
  /** Formatted offline duration, e.g. `00:08:00:00`. Computed by the shell via
   * `formatElapsedDuration` from the engine (components may not import engine). */
  offlineDurationFormatted: string;
  /** First summary line, e.g. `+960 Iron mined` / `Arrived at Proxima` / `Transit progress updated`. */
  line1: string;
  /** Second summary line, e.g. `+480 EN solar recharged`. */
  line2: string;
}

/**
 * WelcomeBackModal — shown after the page was hidden longer than 60 seconds.
 * Displays the offline duration and a two-line summary of what the offline
 * delta engine resolved; tapping Resume Command dismisses onto the resolved
 * screen. Pure composition over elemental components — no engine import.
 */
export function WelcomeBackModal({
  open,
  onClose,
  offlineDurationFormatted,
  line1,
  line2,
}: WelcomeBackModalProps) {
  const handleClose = useCallback(() => onClose(), [onClose]);

  if (!open) return null;

  return (
    <div className="z-60 fixed inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        className="w-full max-w-md space-y-2 rounded-2xl border border-border bg-card p-6 shadow-2xl shadow-black/30"
        style={{ maxHeight: '90vh' }}
      >
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-foreground">Welcome Back, Captain</h2>
            <p className="text-sm text-secondary-foreground/60">
              Away for <span className="font-mono font-bold">{offlineDurationFormatted}</span>
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <StatusBadge tone="default" compact>
            {line1}
          </StatusBadge>
          <StatusBadge tone="secondary" compact>
            {line2}
          </StatusBadge>
        </div>

        <ActionButton variant="default" className="w-full" onClick={handleClose}>
          Resume Command
        </ActionButton>
      </div>
    </div>
  );
}
