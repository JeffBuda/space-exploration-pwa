import { AlertTriangle } from 'lucide-react';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { formatRemainingTime } from '@/lib/game';

export interface PirateAmbushPanelProps {
  /** Seconds left on the ambush countdown. */
  remainingSeconds: number;
  /** Evasion charge in percent (0-100). */
  charge: number;
  phase: 'none' | 'active' | 'evaded' | 'failed';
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

/**
 * PirateAmbushPanel — inline ambush readout for the PIRATE_ENCOUNTER middle
 * viewport: countdown, evasion meter, and resolved-state messaging.
 *
 * This is a standard in-flow panel (no fixed backdrop, no focus trap): the
 * TopHudBar and BottomDrawer stay visible and interactive. The state-change
 * CTA (Continue Transit) lives in the screen action dock.
 *
 * `data-testid` keeps the historical `pirate-ambush-overlay` hook so the
 * existing UAT loop can observe the panel without a full-screen overlay.
 */
export function PirateAmbushPanel({ remainingSeconds, charge, phase }: PirateAmbushPanelProps) {
  if (phase === 'none') return null;

  const isResolved = phase === 'evaded' || phase === 'failed';

  return (
    <div
      data-testid="pirate-ambush-overlay"
      className="w-full max-w-[360px] select-none space-y-4 rounded-2xl border bg-card p-5 shadow-sm"
    >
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
          <div className="font-mono text-xs text-muted-foreground">
            {formatRemainingTime(remainingSeconds)}
          </div>
        </div>
      </div>

      <ProgressMeter value={charge} label="Evasion meter" showValue ariaLabel="Evasion progress" />

      {!isResolved && (
        <p className="text-center text-[10px] text-muted-foreground">
          Tap "Pulse Thrusters" to fill the evasion meter — {formatRemainingTime(remainingSeconds)}{' '}
          left
        </p>
      )}
    </div>
  );
}
