import { AlertTriangle } from 'lucide-react';
import { ProgressMeter } from '@/components/elements/ProgressMeter';

export interface PirateAmbushPanelProps {
  /** Evasion meter in percent (0-100): 0 = the pirates win, 100 = you break free. */
  progress: number;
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

const HEADLINES = {
  active: 'Pirate Interception!',
  evaded: 'Evasion Successful',
  failed: 'Breach — Hold Lost',
} as const;

const SUBTITLES = {
  active: 'Mid-warp ambush — the pirates are closing in',
  evaded: 'Evaded with 0 cargo lost',
  failed: 'Cargo was stolen from the hold',
} as const;

/**
 * PirateAmbushPanel — inline ambush readout for the PIRATE_ENCOUNTER middle
 * viewport: the tug-of-war evasion meter and resolved-state messaging.
 *
 * This is a standard in-flow panel (no fixed backdrop, no focus trap): the
 * TopHudBar and BottomDrawer stay visible and interactive. The CTA (Evasive
 * Maneuvers) lives in the screen action dock.
 *
 * `data-testid` keeps the historical `pirate-ambush-overlay` hook so the
 * existing UAT loop can observe the panel without a full-screen overlay.
 */
export function PirateAmbushPanel({ progress, phase }: PirateAmbushPanelProps) {
  if (phase === 'none') return null;

  return (
    <div
      data-testid="pirate-ambush-overlay"
      className="w-full max-w-[360px] space-y-4 rounded-2xl border bg-card p-5 shadow-xs select-none"
    >
      <div className="flex items-center gap-2 text-center">
        <PirateAmbushIcon phase={phase} />
        <div className="flex-1">
          <div className="text-sm font-bold">{HEADLINES[phase]}</div>
          <div className="text-xs text-muted-foreground">{SUBTITLES[phase]}</div>
        </div>
      </div>

      <ProgressMeter
        value={progress}
        label="Evasion meter"
        showValue
        ariaLabel="Evasion progress"
      />

      {phase === 'active' && (
        <>
          <div className="flex justify-between text-[10px] font-medium text-muted-foreground">
            <span>0% — pirates win</span>
            <span>100% — you escape</span>
          </div>
          <p className="text-center text-[10px] text-muted-foreground">
            The pirates drain the meter. Tap "Evasive Maneuvers!" to push it back up.
          </p>
        </>
      )}
    </div>
  );
}
