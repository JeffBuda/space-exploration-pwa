import { useCallback } from 'react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CadenceClickerButton } from '@/components/elements/CadenceClickerButton';
import { useCountdownTimer } from '@/hooks/useCountdownTimer';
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
 * LANDED_MINING, Unsafe → UNSAFE_RECOVERY (the standard docked
 * UnsafeRecoveryScreen). Leave / Abort Descent returns to ORBITING_BODY /
 * STAR_SYSTEM_HUB.
 */
export function LandingScreen({
  systemName,
  credits,
  energy,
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
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar systemName={systemName} credits={credits} energy={energy} />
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
      <div className="flex w-full flex-wrap gap-2">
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
