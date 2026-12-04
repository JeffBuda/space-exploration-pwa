import { TopHudBar } from '@/components/game/TopHudBar';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { Shield, ShieldAlert, ArrowLeft } from 'lucide-react';

export interface LandingScreenProps {
  /** HUD bar: contextual screen name (e.g. "Landing on Mars in Sol") */
  systemName: string;
  /** HUD bar: current credits */
  credits: number;
  /** HUD bar: current energy */
  energy: number;
  bodyName: string;
  safety: 'safe' | 'unsafe';
  landingDurationSeconds: number;
  /** Current descent progress (0-100). */
  descentProgress: number;
  /** Whether descent is complete. */
  descentComplete: boolean;
  /** Remaining seconds until touchdown. */
  descentRemainingSeconds: number;
}

function SafetyBadge({ safety }: { safety: 'safe' | 'unsafe' }) {
  if (safety === 'unsafe') {
    return (
      <StatusBadge tone="destructive" compact>
        <ShieldAlert className="h-3 w-3" /> Unsafe
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="active" compact>
      <Shield className="h-3 w-3" /> Safe
    </StatusBadge>
  );
}

function LandingHeader({ bodyName, safety }: { bodyName: string; safety: 'safe' | 'unsafe' }) {
  return (
    <div className="flex items-center gap-2 text-center">
      <h2 className="text-lg font-bold text-foreground">{bodyName}</h2>
      <SafetyBadge safety={safety} />
    </div>
  );
}

/**
 * LandingScreen — descent staging and active countdown (LANDING_APPROACH /
 * UNSAFE_RECOVERY). Pure presentational component; timer state lives in engine.
 */
export function LandingScreen({
  systemName,
  credits,
  energy,
  bodyName = 'Mars',
  safety = 'safe',
  landingDurationSeconds = 20,
  descentProgress = 0,
  descentComplete = false,
  descentRemainingSeconds = 0,
}: LandingScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar systemName={systemName} credits={credits} energy={energy} />
      <LandingHeader bodyName={bodyName} safety={safety} />
      <div className="w-full rounded-lg border border-border bg-muted/30 p-3">
        <p className="mb-2 text-xs font-medium text-secondary-foreground">Descent</p>
        <ProgressMeter
          label={descentComplete ? 'Touchdown' : 'Descent'}
          value={descentProgress}
          showValue
          className="w-full"
        />
        <div className="text-[10px] text-muted-foreground">
          {descentComplete ? (
            <span>Surface: {safety.charAt(0).toUpperCase() + safety.slice(1)}</span>
          ) : (
            <span>Time to landing: {Math.ceil(descentRemainingSeconds)}s</span>
          )}
        </div>
      </div>
    </div>
  );
}

export interface LandingApproachActionDockProps {
  /** Total descent duration in seconds. */
  landingDurationSeconds: number;
  /** Current remaining seconds (from engine state). */
  descentRemainingSeconds: number;
  /** Whether descent has completed (touchdown). */
  descentComplete: boolean;
  /** Safety rating for the landing (Safe/Unsafe). */
  safety: 'safe' | 'unsafe';
  /** Fired when the player taps Land / Accelerate Descent (dispatches TIME_SKIP_CLICK). */
  onTimeSkip?: (comboTier: number) => void;
  /** Fired when the player taps Abort Descent. */
  onBackToOrbit?: () => void;
  /** Fired when the player taps Leave to System. */
  onLeave?: () => void;
}

/**
 * LandingApproachActionDock — state-change action bar for landing approach.
 * Reads descent timer from engine state (via props). Cadence clicker dispatches
 * TIME_SKIP_CLICK to accelerate descent.
 * Renders:
 * - CadenceClickerButton for Land / Accelerate Descent (while descending)
 * - Abort Descent, Leave to System (always)
 */
export function LandingApproachActionDock({
  landingDurationSeconds = 20,
  descentRemainingSeconds = 0,
  descentComplete,
  safety,
  onTimeSkip,
  onBackToOrbit,
  onLeave,
}: LandingApproachActionDockProps) {
  const progress =
    landingDurationSeconds > 0
      ? ((landingDurationSeconds - descentRemainingSeconds) / landingDurationSeconds) * 100
      : 100;
  const complete = descentComplete || descentRemainingSeconds <= 0;

  return (
    <div className="flex w-full flex-col gap-2">
      {!complete && onTimeSkip && (
        <CadenceClickerButton
          label="Land / Accelerate Descent"
          onTap={onTimeSkip}
          className="min-h-[48px] w-full min-w-[44px]"
        />
      )}
      <div className="flex w-full gap-2">
        <ActionButton variant="outline" className="flex-1" onClick={onBackToOrbit}>
          Abort Descent
        </ActionButton>
        <ActionButton variant="outline" className="flex-1" onClick={onLeave}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Leave to System
        </ActionButton>
      </div>
    </div>
  );
}
