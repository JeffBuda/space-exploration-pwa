import { AlertTriangle } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';

export interface PirateAmbushOverlayProps {
  /** Seconds left on the ambush countdown. */
  remainingSeconds: number;
  /** Evasion charge in percent (0-100). */
  charge: number;
  phase: 'none' | 'active' | 'evaded' | 'failed';
  onDismiss: () => void;
}

function PirateAmbushIcon({ phase }: { phase: 'active' | 'evaded' | 'failed' }) {
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full">
      {phase === 'evaded' ? (
        <div className="flex items-center justify-center rounded-full bg-[hsl(var(--color-success-bg))]">
          <span className="text-xl text-[hsl(var(--color-success))]">✓</span>
        </div>
      ) : phase === 'failed' ? (
        <div className="flex items-center justify-center rounded-full bg-[hsl(var(--color-danger-bg))]">
          <span className="text-xl text-[hsl(var(--color-danger))]">☠</span>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-full bg-[hsl(var(--color-warning-bg))]">
          <AlertTriangle className="text-xl text-[hsl(var(--color-warning))]" />
        </div>
      )}
    </div>
  );
}

export function PirateAmbushOverlay({
  remainingSeconds,
  charge,
  phase,
  onDismiss,
}: PirateAmbushOverlayProps) {
  if (phase === 'none') return null;

  const isResolved = phase === 'evaded' || phase === 'failed';

  return (
    <div
      data-testid="pirate-ambush-overlay"
      className="z-60 fixed inset-0 flex select-none flex-col items-center justify-center bg-background/95 p-6 font-sans backdrop-blur-sm"
    >
      <div className="w-full max-w-[360px] space-y-4 rounded-2xl border bg-card p-5 shadow-2xl">
        <div className="flex items-center gap-2 text-center">
          <PirateAmbushIcon phase={phase} />
          <div className="flex-1">
            <div className="text-sm font-bold">
              {phase === 'evaded'
                ? 'Evasion Successful'
                : phase === 'failed'
                  ? 'Breach — Hold Lost'
                  : 'Pirate Interception!'}
            </div>
            <div className="text-xs text-muted-foreground">
              {phase === 'evaded'
                ? 'Evaded with 0 cargo lost'
                : phase === 'failed'
                  ? 'Cargo was stolen from the hold'
                  : 'Mid-warp ambush — pulse thrusters to evade'}
            </div>
            <div className="font-mono text-xs text-muted-foreground">{remainingSeconds}s</div>
          </div>
        </div>

        <ProgressMeter
          value={charge}
          label="Evasion meter"
          showValue
          ariaLabel="Evasion progress"
        />

        {isResolved ? (
          <div className="space-y-2 text-center">
            <ActionButton variant="default" className="w-full" onClick={onDismiss}>
              Resume Transit
            </ActionButton>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-center text-[10px] text-muted-foreground">
              Tap "Pulse Thrusters" to fill the evasion meter before {remainingSeconds}s expires
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
