import { useCallback, useEffect, useRef, useState } from 'react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Zap } from 'lucide-react';
import { formatDuration, formatTimeDHMS } from '@/lib/game';
import { GAME_CONSTANTS } from '@/engine/constants';
import type { GameDispatch } from '@/App';

export interface StarTravelScreenProps {
  fromNodeId: string;
  toNodeId: string;
  legDurationSeconds: number;
  energyCost: number;
  remainingSeconds: number;
  legsRemaining: number;
  /** HUD bar metrics */
  systemName: string;
  credits: number;
  energy: number;
  regenLabel?: string;
  /** Dispatch function for transit tick. */
  onTick: (seconds: number) => void;
}

/** Warp progress percentage (0–100). */
function computeWarpProgress(legDurationSeconds: number, remainingSeconds: number): number {
  return legDurationSeconds > 0
    ? ((legDurationSeconds - remainingSeconds) / legDurationSeconds) * 100
    : 0;
}

/** Human-readable remaining legs label. */
function computeLegsLabel(legsRemaining: number): string {
  if (legsRemaining > 0) {
    return `${legsRemaining} leg${legsRemaining > 1 ? 's' : ''} remaining`;
  }
  return 'Final leg';
}

/**
 * StarTravelScreen — single-leg warp transit (IN_TRANSIT).
 * Live countdown driven by requestAnimationFrame + timestamp deltas,
 * goal-gradient progress bar.
 * CTA buttons (Go Faster, Cancel Hop) rendered via Screen's actionDock prop.
 * Bottom drawer is visible like all other screens.
 */
export function StarTravelScreen({
  fromNodeId,
  toNodeId,
  legDurationSeconds,
  energyCost,
  remainingSeconds,
  legsRemaining,
  systemName,
  credits,
  energy,
  regenLabel,
  onTick,
}: StarTravelScreenProps) {
  const remainingRef = useRef(remainingSeconds);
  const onTickRef = useRef(onTick);

  // Keep refs in sync with props (run after commit, never during render).
  useEffect(() => {
    remainingRef.current = remainingSeconds;
    onTickRef.current = onTick;
  }, [remainingSeconds, onTick]);

  // ── Delta-driven transit tick (wall-clock via performance.now) ────────
  // Accumulates elapsed milliseconds and dispatches one tick per elapsed
  // second so background-tab throttling never loses or duplicates seconds.
  useEffect(() => {
    if (remainingRef.current <= 0) return;
    let lastTimestamp: number | null = null;
    let accumulator = 0;
    let animationFrameId = 0;

    const step = (now: number): void => {
      if (lastTimestamp === null) {
        lastTimestamp = now;
      } else {
        accumulator += now - lastTimestamp;
        lastTimestamp = now;
        while (accumulator >= 1000 && remainingRef.current > 0) {
          accumulator -= 1000;
          remainingRef.current -= 1;
          onTickRef.current(1);
        }
      }
      animationFrameId = requestAnimationFrame(step);
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar
        systemName={systemName}
        credits={credits}
        energy={energy}
        regenLabel={regenLabel}
        inTransit={true}
        transitTargetName={toNodeId}
      />
      <div className="w-full space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{fromNodeId}</span>
          <span className="font-mono text-xs text-muted-foreground">{energyCost} EN</span>
          <span className="text-sm font-semibold">{toNodeId}</span>
        </div>
        <div className="space-y-1 text-center">
          <ProgressMeter
            value={computeWarpProgress(legDurationSeconds, remainingSeconds)}
            label="Warp progress"
            accelerateTail
          />
          <div className="font-mono text-2xl font-bold text-primary">
            {formatTimeDHMS(remainingSeconds)}
          </div>
          <StatusBadge tone="secondary" compact>
            {computeLegsLabel(legsRemaining)}
          </StatusBadge>
        </div>
        <p className="text-center font-mono text-[10px] text-muted-foreground">
          Warp drive active · tap Go Faster to accelerate
        </p>
      </div>
    </div>
  );
}

export interface StarTravelActionDockProps {
  /** Current combo tier for the time-skip clicker. */
  comboTier: number;
  /** Seconds per tap at current combo tier. */
  secondsPerTap: number;
  /** Fired when the player taps Go Faster (time-skip). */
  onTimeSkip: (comboTier: number) => void;
  /** Fired when the player taps Cancel Hop. */
  onCancelHop: () => void;
}

/**
 * StarTravelActionDock — state-change action bar for in-transit.
 * Owns the time-skip cadence clicker. Renders:
 * - CadenceClickerButton for Go Faster
 * - Cancel Hop (Emergency Drop)
 */
export function StarTravelActionDock({
  comboTier,
  secondsPerTap,
  onTimeSkip,
  onCancelHop,
}: StarTravelActionDockProps) {
  const [internalComboTier, setInternalComboTier] = useState(comboTier);
  const [internalSecondsPerTap, setInternalSecondsPerTap] = useState(secondsPerTap);
  const lastTapRef = useRef(0);

  const handleTimeSkipTap = useCallback(() => {
    const now = performance.now();
    const newCombo =
      now - lastTapRef.current > GAME_CONSTANTS.CLICKER_DECAY_MS
        ? 0
        : Math.min(internalComboTier + 1, 20);
    setInternalComboTier(newCombo);
    lastTapRef.current = now;
    const skip = newCombo <= 0 ? 1 : Math.floor(Math.pow(1.35, newCombo));
    setInternalSecondsPerTap(skip);
    onTimeSkip(newCombo);
  }, [internalComboTier, onTimeSkip]);

  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton
        variant="default"
        onClick={handleTimeSkipTap}
        className="min-h-[48px] w-full min-w-[44px]"
      >
        <Zap className="mr-2 h-4 w-4" /> Go Faster ×{internalSecondsPerTap}
      </ActionButton>
      <ActionButton variant="destructive" onClick={onCancelHop} className="w-full">
        ✕ Cancel Hop (Emergency Drop)
      </ActionButton>
    </div>
  );
}
