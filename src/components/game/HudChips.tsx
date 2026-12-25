import { Coins, Route, Zap } from 'lucide-react';
import { StatusBadge, type StatusBadgeProps } from '@/components/elements/StatusBadge';
import { Tooltip } from '@/components/elements/Tooltip';
import { HUD_TIPS } from '@/lib/hudTooltips';
import type { HudInfoId } from '@/lib/hudInfo';
import { formatDuration } from '@/lib/game';
import { formatHudNumber } from '@/lib/hudFormat';
import { formatHudEnergy } from '@/lib/hudTitle';
import type { HudStats } from '@/lib/hudStats';
import { cn } from '@/lib/utils';

/** Below 360px the icons give way, so the counters and the `Next?` pill share one row. */
const STAT_CHIP_CLASS = 'h-6 shrink-0 gap-1 px-1.5 max-[359px]:[&_svg]:hidden xl:h-5';

/** Opens the explanation popover for the tapped pill. */
export type HudInfoHandler = (id: HudInfoId) => void;

interface HudChipProps extends StatusBadgeProps {
  /** Desktop hover/focus explanation of what the value is. */
  tip: string;
  /** When set, the pill is a button that opens this pill's popover. */
  infoId?: HudInfoId;
  onInfo?: HudInfoHandler;
}

/**
 * One de-emphasised HUD readout: a compact badge with a desktop tooltip.
 * With an `infoId` it is also tappable — click, tap, Enter or Space opens
 * the popover explaining the value (touch never sees the tooltip).
 */
export function HudChip({
  tip,
  tone = 'neutral',
  critical = false,
  className,
  infoId,
  onInfo,
  onClick,
  onKeyDown,
  ...props
}: HudChipProps) {
  const interactive = infoId !== undefined && onInfo !== undefined;
  return (
    <Tooltip content={tip}>
      <StatusBadge
        tone={tone}
        compact
        critical={critical}
        {...props}
        tabIndex={0}
        // Compact HUD info pills stay below the 44px touch floor by design; the
        // marker lets the e2e touch-geometry sweep exempt only these pills.
        data-hud-info-pill={interactive || undefined}
        role={interactive ? 'button' : undefined}
        aria-haspopup={interactive ? 'dialog' : undefined}
        aria-label={props['aria-label']}
        onClick={(event) => {
          onClick?.(event);
          if (interactive) onInfo(infoId);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (interactive && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            onInfo(infoId);
          }
        }}
        className={cn(STAT_CHIP_CLASS, interactive && 'cursor-pointer', className)}
      />
    </Tooltip>
  );
}

export function CreditsChip({ credits, onInfo }: { credits: number; onInfo?: HudInfoHandler }) {
  return (
    <HudChip
      critical
      tip={HUD_TIPS.credits}
      infoId="credits"
      onInfo={onInfo}
      icon={<Coins />}
      data-testid="hud-credits"
      aria-label={`${formatHudNumber(credits)} credits`}
    >
      {formatHudNumber(credits)} CR
    </HudChip>
  );
}

/** Refill time in whole minutes (rounded up) so the HUD does not tick every second. */
function formatRefill(seconds: number): string {
  return formatDuration(Math.ceil(seconds / 60) * 60);
}

interface EnergyChipProps {
  energy: number;
  /** Capacity and refill time; omitted, the chip shows the bare amount. */
  maxEnergy?: number;
  timeToFullSeconds?: number;
  onInfo?: HudInfoHandler;
}

/** "58/100 · 42m to full" (the timer disappears once the tank is full). */
export function EnergyChip({ energy, maxEnergy, timeToFullSeconds = 0, onInfo }: EnergyChipProps) {
  const whole = formatHudEnergy(energy);
  const amount = formatHudNumber(whole);
  const refill = timeToFullSeconds > 0 ? formatRefill(timeToFullSeconds) : null;
  const label =
    maxEnergy === undefined ? `${amount} EN` : `${amount}/${formatHudNumber(maxEnergy)}`;
  return (
    <HudChip
      critical
      tip={HUD_TIPS.energy}
      infoId="energy"
      onInfo={onInfo}
      icon={<Zap />}
      data-testid="hud-energy"
      aria-label={`${amount} energy${refill ? `, full in ${refill}` : ''}`}
    >
      {label}
      {refill ? ` · ${refill} to full` : ''}
    </HudChip>
  );
}

export function RouteLegChip({
  leg,
  onInfo,
}: {
  leg: NonNullable<HudStats['routeLeg']>;
  onInfo?: HudInfoHandler;
}) {
  return (
    <HudChip
      tip={HUD_TIPS.routeLeg}
      infoId="routeLeg"
      onInfo={onInfo}
      icon={<Route />}
      aria-label={`Route leg ${leg.current} of ${leg.total}`}
    >
      Leg {leg.current}/{leg.total}
    </HudChip>
  );
}
