import { useCallback, useRef, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Zap } from 'lucide-react';
import { formatRemainingTime } from '@/lib/game';
import { GAME_CONSTANTS } from '@/engine/constants';
import type { SystemSummary } from '@/lib/systemSummary';

export interface StarTravelScreenProps {
  /** Display names of the hop's origin and target systems. */
  fromName: string;
  toName: string;
  legDurationSeconds: number;
  energyCost: number;
  remainingSeconds: number;
  legsRemaining: number;
  /** Details about each end of the hop; the panel is hidden when omitted. */
  fromInfo?: SystemSummary;
  toInfo?: SystemSummary;
}

function SystemInfoColumn({ label, info }: { label: string; info: SystemSummary }) {
  return (
    <section
      aria-label={`${label}: ${info.name}`}
      className="min-w-0 space-y-1 rounded-lg border border-border bg-muted/30 p-2 text-xs"
    >
      <p className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <h3 className="truncate text-sm font-semibold text-foreground">{info.name}</h3>
      <p>Planets: {info.planets}</p>
      <p>Moons: {info.moons}</p>
      <p>
        Minerals: {info.minerals.length > 0 ? info.minerals.join(', ') : 'Unknown — not scanned'}
      </p>
    </section>
  );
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
 * Live countdown driven by centralized TICK action from App.tsx.
 * CTA buttons (Go Faster, Emergency drop…) rendered via Screen's actionDock prop.
 * Bottom drawer is visible like all other screens.
 */
export function StarTravelScreen({
  fromName,
  toName,
  legDurationSeconds,
  energyCost,
  remainingSeconds,
  legsRemaining,
  fromInfo,
  toInfo,
}: StarTravelScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="w-full space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{fromName}</span>
          <span className="font-mono text-xs text-muted-foreground">{energyCost} EN</span>
          <span className="text-sm font-semibold">{toName}</span>
        </div>
        <div className="space-y-1 text-center">
          <ProgressMeter
            value={computeWarpProgress(legDurationSeconds, remainingSeconds)}
            label="Warp progress"
            accelerateTail
          />
          <div className="font-mono text-2xl font-bold text-primary">
            {formatRemainingTime(remainingSeconds)}
          </div>
          <StatusBadge tone="secondary" compact>
            {computeLegsLabel(legsRemaining)}
          </StatusBadge>
        </div>
        {fromInfo && toInfo ? (
          <div className="grid grid-cols-2 gap-2">
            <SystemInfoColumn label="From" info={fromInfo} />
            <SystemInfoColumn label="To" info={toInfo} />
          </div>
        ) : null}
        <p className="text-center font-mono text-[10px] text-muted-foreground">
          Warp drive active · tap Go Faster to accelerate
        </p>
      </div>
    </div>
  );
}

export interface StarTravelActionDockProps {
  /** Display name of the hop origin: the system an Emergency drop returns to. */
  fromName: string;
  /** Current combo tier for the time-skip clicker. */
  comboTier: number;
  /** Seconds per tap at current combo tier. */
  secondsPerTap: number;
  /** Fired when the player taps Go Faster (time-skip). */
  onTimeSkip: (comboTier: number) => void;
  /** Fired when the player confirms the Emergency drop. */
  onCancelHop: () => void;
}

/**
 * StarTravelActionDock — state-change action bar for in-transit.
 * Owns the time-skip cadence clicker. Renders:
 * - CadenceClickerButton for Go Faster
 * - Emergency drop… (ghost; asks for confirmation, then cancels the hop)
 */
export function StarTravelActionDock({
  fromName,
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
    <ActionDockGrid>
      <DockBack>
        <ConfirmAction
          label="Emergency drop…"
          variant="ghost"
          className="w-full"
          title="Emergency drop?"
          description={`Return to ${fromName}? Energy already spent on this leg is not refunded and your route is cleared.`}
          confirmLabel="Drop out"
          onConfirm={onCancelHop}
        />
      </DockBack>
      <ActionButton
        variant="default"
        onClick={handleTimeSkipTap}
        className="min-h-[48px] w-full min-w-[44px]"
      >
        <Zap className="mr-2 h-4 w-4" /> Go Faster ×{internalSecondsPerTap}
      </ActionButton>
    </ActionDockGrid>
  );
}
