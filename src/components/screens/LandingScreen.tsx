import { useCallback, useEffect, useRef, useState } from 'react';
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
 * UNSAFE_RECOVERY). Pure presentational component; timer logic lives in
 * LandingApproachActionDock.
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
  /** Whether descent has completed (touchdown). */
  descentComplete: boolean;
  /** Safety rating for the landing (Safe/Unsafe). */
  safety: 'safe' | 'unsafe';
  /** Fired when descent completes (touchdown). */
  onLand?: () => void;
  /** Fired when the player taps Abort Descent. */
  onBackToOrbit?: () => void;
  /** Fired when the player taps Leave to System. */
  onLeave?: () => void;
}

/**
 * LandingApproachActionDock — state-change action bar for landing approach.
 * Owns the descent timer and cadence clicker. Renders:
 * - CadenceClickerButton for Land / Accelerate Descent (while descending)
 * - Abort Descent, Leave to System (always)
 */
export function LandingApproachActionDock({
  landingDurationSeconds = 20,
  descentComplete,
  safety,
  onLand,
  onBackToOrbit,
  onLeave,
}: LandingApproachActionDockProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(landingDurationSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const [comboTier, setComboTier] = useState(0);
  const [secondsPerTap, setSecondsPerTap] = useState(1);
  const lastTapRef = useRef(0);
  const animationFrameRef = useRef(0);
  const startTimeRef = useRef(0);
  const tickRef = useRef<((now: number) => void) | null>(null);

  // Sync remainingSeconds with descentComplete prop
  if (descentComplete && remainingSeconds > 0) {
    setRemainingSeconds(0);
  }

  // Tick function stored in ref to avoid circular dependency
  const tick = useCallback(
    (now: number) => {
      if (!isRunning || descentComplete) return;
      const elapsed = (now - startTimeRef.current) / 1000;
      const remaining = Math.max(0, landingDurationSeconds - elapsed);
      setRemainingSeconds(remaining);
      if (remaining <= 0) {
        setIsRunning(false);
        onLand?.();
      } else {
        const currentTick = tickRef.current;
        if (currentTick) {
          animationFrameRef.current = requestAnimationFrame(currentTick);
        }
      }
    },
    [isRunning, descentComplete, landingDurationSeconds, onLand]
  );

  // Update tickRef when tick changes
  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  // Start the timer when the component mounts or when descentComplete becomes false
  const startTimer = useCallback(() => {
    if (isRunning || descentComplete) return;
    setIsRunning(true);
    startTimeRef.current = performance.now();
    const currentTick = tickRef.current;
    if (currentTick) {
      animationFrameRef.current = requestAnimationFrame(currentTick);
    }
  }, [isRunning, descentComplete]);

  // Cleanup on unmount
  const stopTimer = useCallback(() => {
    setIsRunning(false);
    cancelAnimationFrame(animationFrameRef.current);
  }, []);

  const handleTimerStart = useCallback(() => {
    startTimer();
  }, [startTimer]);

  const handleTap = useCallback(
    (skip: number) => {
      handleTimerStart();
      const now = performance.now();
      const newCombo = now - lastTapRef.current > 800 ? 0 : Math.min(comboTier + 1, 20);
      setComboTier(newCombo);
      lastTapRef.current = now;
      const nextSkip = newCombo <= 0 ? 1 : Math.floor(Math.pow(1.35, newCombo));
      setSecondsPerTap(nextSkip);
      setRemainingSeconds((prev) => Math.max(0, prev - nextSkip));
      if (nextSkip >= remainingSeconds) {
        stopTimer();
        onLand?.();
      }
    },
    [comboTier, handleTimerStart, onLand, remainingSeconds, stopTimer]
  );

  const complete = descentComplete || remainingSeconds <= 0;

  return (
    <div className="flex w-full flex-col gap-2">
      {!complete && (
        <CadenceClickerButton
          label="Land / Accelerate Descent"
          onTap={handleTap}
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
