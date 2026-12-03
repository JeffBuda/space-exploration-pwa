import { useCallback, useEffect, useRef, useState } from 'react';
import { TopHudBar } from '@/components/game/TopHudBar';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Zap } from 'lucide-react';
import { formatTimeHMS } from '@/lib/game';
import { GAME_CONSTANTS } from '@/engine/constants';

export interface StarTravelScreenProps {
  fromNodeId: string;
  toNodeId: string;
  legDurationSeconds: number;
  energyCost: number;
  remainingSeconds: number;
  legsRemaining: number;
  onTick: (seconds: number) => void;
  onTimeSkip: (comboTier: number) => void;
  onCancelHop: () => void;
  /** HUD bar metrics */
  systemName: string;
  credits: number;
  energy: number;
  regenLabel?: string;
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
 * StarTravelScreen — full-viewport single-leg warp transit (IN_TRANSIT).
 * Live MM:SS countdown driven by requestAnimationFrame + timestamp deltas
 * (never setInterval), goal-gradient progress bar, exponential time-skip
 * clicker, and Cancel Hop (Emergency Drop). No bottom drawer.
 */
export function StarTravelScreen({
  fromNodeId,
  toNodeId,
  legDurationSeconds,
  energyCost,
  remainingSeconds,
  legsRemaining,
  onTick,
  onTimeSkip,
  onCancelHop,
  systemName,
  credits,
  energy,
  regenLabel,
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

  // ── Exponential time-skip clicker (800 ms cadence decay) ──────────────
  const [comboTier, setComboTier] = useState(0);
  const [secondsPerTap, setSecondsPerTap] = useState(1);
  const lastTapRef = useRef(0);

  const handleTimeSkipTap = useCallback(() => {
    const now = performance.now();
    const newCombo =
      now - lastTapRef.current > GAME_CONSTANTS.CLICKER_DECAY_MS ? 0 : Math.min(comboTier + 1, 20);
    setComboTier(newCombo);
    lastTapRef.current = now;
    const skip = newCombo <= 0 ? 1 : Math.floor(Math.pow(1.35, newCombo));
    setSecondsPerTap(skip);
    onTimeSkip(newCombo);
  }, [comboTier, onTimeSkip]);

  return (
    <div className="fixed inset-0 z-50 flex select-none flex-col items-center justify-start bg-background/95 p-6 pt-14 font-sans backdrop-blur-sm">
      <TopHudBar
        systemName={systemName}
        credits={credits}
        energy={energy}
        regenLabel={regenLabel}
        inTransit={true}
        transitTargetName={toNodeId}
      />
      <div className="w-full max-w-[360px] space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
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
            {formatTimeHMS(remainingSeconds)}
          </div>
          <StatusBadge tone="secondary" compact>
            {computeLegsLabel(legsRemaining)}
          </StatusBadge>
        </div>
        <div className="w-full flex-col gap-2">
          <ActionButton variant="default" onClick={handleTimeSkipTap} className="w-full">
            <Zap className="mr-2 h-4 w-4" /> Go Faster ×{secondsPerTap}
          </ActionButton>
          <ActionButton variant="destructive" onClick={onCancelHop} className="w-full">
            ✕ Cancel Hop (Emergency Drop)
          </ActionButton>
        </div>
        <p className="text-center font-mono text-[10px] text-muted-foreground">
          Combo {comboTier}x · decays after {GAME_CONSTANTS.CLICKER_DECAY_MS} ms pause
        </p>
      </div>
    </div>
  );
}
