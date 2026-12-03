import { useCallback } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';
import { Shield, ShieldAlert, ArrowLeft } from 'lucide-react';

export interface LandingScreenProps {
  bodyName: string;
  safety: 'safe' | 'unsafe';
  landingDurationSeconds: number;
  /** Set by the shell once descent has completed (UNSAFE_RECOVERY overlay owns the outcome). */
  descentComplete?: boolean;
  onBackToOrbit?: () => void;
  onLand?: () => void;
  onLeave?: () => void;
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
 * UNSAFE_RECOVERY).
 * Tap Land / Accelerate Descent to run the foreground descent timer
 * (requestAnimationFrame deltas + exponential time-skip clicker). On completion
 * the parent dispatches ADVANCE_LANDING with the body's safety: Safe →
 * LANDED_MINING, Unsafe → UNSAFE_RECOVERY (UnsafeRecoveryModal overlays this
 * screen). Leave / Abort Descent returns to ORBITING_BODY / STAR_SYSTEM_HUB.
 *
 * The descent meter and Accelerate Descent clicker stay in the scrollable
 * middle area; Abort Descent and Leave to System (both secondary) live in the
 * action dock.
 */
export function LandingScreen({
  bodyName = 'Mars',
  safety = 'safe',
  landingDurationSeconds = 20,
  descentComplete = false,
  onBackToOrbit,
  onLand,
  onLeave,
}: LandingScreenProps) {
  const descent = useCountdownTimer({
    durationSeconds: landingDurationSeconds,
    onComplete: () => {
      onLand?.();
    },
  });
  const complete = descentComplete || descent.remainingSeconds <= 0;
  const progress =
    landingDurationSeconds > 0
      ? ((landingDurationSeconds - descent.remainingSeconds) / landingDurationSeconds) * 100
      : 0;

  const handleDescentTap = useCallback(
    (skip: number) => {
      if (!descent.isRunning) descent.start();
      descent.advance(skip);
    },
    [descent]
  );

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <LandingHeader bodyName={bodyName} safety={safety} />
      <div className="w-full rounded-lg border border-border bg-muted/30 p-3">
        <p className="mb-2 text-xs font-medium text-secondary-foreground">Descent</p>
        <ProgressMeter
          label={complete ? 'Touchdown' : 'Descent'}
          value={progress}
          showValue
          className="w-full"
        />
        <div className="text-[10px] text-muted-foreground">
          {complete ? (
            <span>Surface: {safety.charAt(0).toUpperCase() + safety.slice(1)}</span>
          ) : (
            <span>Time to landing: {Math.ceil(descent.remainingSeconds)}s</span>
          )}
        </div>
      </div>
      {!complete ? (
        <CadenceClickerButton label="Land / Accelerate Descent" onTap={handleDescentTap} />
      ) : null}
    </div>
  );
}

interface LandingScreenActionDockProps {
  onBackToOrbit?: () => void;
  onLeave?: () => void;
}

/**
 * LandingScreenActionDock — state-change action bar for the landing screen.
 * Secondary: Abort Descent and Leave to System.
 */
export function LandingScreenActionDock({ onBackToOrbit, onLeave }: LandingScreenActionDockProps) {
  return (
    <div className="flex w-full flex-wrap gap-2">
      {onBackToOrbit && (
        <ActionButton
          variant="secondary"
          className="min-h-[48px] min-w-[44px] flex-1"
          onClick={onBackToOrbit}
        >
          Abort Descent
        </ActionButton>
      )}
      {onLeave && (
        <ActionButton
          variant="secondary"
          className="min-h-[48px] min-w-[44px] flex-1"
          onClick={onLeave}
        >
          <ArrowLeft className="mr-2 h-4 w-4" /> Leave to System
        </ActionButton>
      )}
    </div>
  );
}
