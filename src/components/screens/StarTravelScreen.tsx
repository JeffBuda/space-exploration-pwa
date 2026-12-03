import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Zap } from 'lucide-react';
import { formatTimeHMS, CLICKER_DECAY_MS } from '@/lib/game';
import { useCadenceClicker } from '@/hooks/useCadenceClicker';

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
}

/**
 * StarTravelScreen — full-viewport single-leg warp transit (IN_TRANSIT).
 * Live MM:SS countdown driven by requestAnimationFrame + timestamp deltas
 * (never setInterval), goal-gradient progress bar, exponential time-skip
 * clicker in the scrollable middle area, and Cancel Hop (Emergency Drop) as a
 * danger action in the bottom dock.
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
}: StarTravelScreenProps) {
  const remainingRef = useRef(remainingSeconds);
  const onTickRef = useRef(onTick);

  useEffect(() => {
    remainingRef.current = remainingSeconds;
    onTickRef.current = onTick;
  }, [remainingSeconds, onTick]);

  // Delta-driven transit tick (wall-clock via performance.now).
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

  const { comboTier, secondsPerTap, tap } = useCadenceClicker();

  const handleTimeSkipTap = () => {
    tap(Date.now());
    onTimeSkip(comboTier);
  };

  const progress =
    legDurationSeconds > 0
      ? ((legDurationSeconds - remainingSeconds) / legDurationSeconds) * 100
      : 0;
  const legsLabel =
    legsRemaining > 0
      ? `${legsRemaining} leg${legsRemaining > 1 ? 's' : ''} remaining`
      : 'Final leg';

  return (
    <div className="fixed inset-0 z-50 flex select-none flex-col items-center bg-background/95 p-6 font-sans backdrop-blur-sm">
      <div className="w-full flex-1 items-center justify-center">
        <div className="w-full max-w-[360px] space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{fromNodeId}</span>
            <span className="font-mono text-xs text-muted-foreground">{energyCost} EN</span>
            <span className="text-sm font-semibold">{toNodeId}</span>
          </div>
          <div className="space-y-1 text-center">
            <ProgressMeter value={progress} label="Warp progress" accelerateTail />
            <div className="font-mono text-2xl font-bold text-primary">
              {formatTimeHMS(remainingSeconds)}
            </div>
            <StatusBadge tone="secondary" compact>
              {legsLabel}
            </StatusBadge>
          </div>
          <ActionButton
            variant="default"
            onClick={handleTimeSkipTap}
            className="min-h-[48px] w-full min-w-[44px]"
          >
            <Zap className="mr-2 h-4 w-4" /> Spool Drive ×{secondsPerTap}
          </ActionButton>
          <p className="text-center font-mono text-[10px] text-muted-foreground">
            Combo {comboTier}x · decays after {CLICKER_DECAY_MS} ms pause
          </p>
        </div>
      </div>
      <div
        className="w-full max-w-[360px] border-t border-border bg-card/95 p-2 pb-1 pt-1"
        data-testid="screen-action-dock"
      >
        <ActionButton
          variant="destructive"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onCancelHop}
        >
          ✕ Cancel Hop (Emergency Drop)
        </ActionButton>
      </div>
    </div>
  );
}
