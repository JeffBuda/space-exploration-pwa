import { Atom, ClipboardList } from 'lucide-react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { formatHudEnergy } from '@/lib/hudTitle';
import type { HudStats } from '@/lib/hudStats';
import { cn } from '@/lib/utils';

export interface TopHudBarProps {
  /** Active screen / game-state title (e.g. "Star System Hub"). */
  systemName: string;
  /** Current location / system, shown beside the title when it differs. */
  locationName?: string;
  /** Integer credits. */
  credits: number;
  /** Current energy. */
  energy: number;
  /** Solar regen status (e.g. "+1.0 EN/m" or "0 EN/m (Mining)"). */
  regenLabel?: string;
  /** When mid-hop, show "Origin → Destination" instead of just the origin. */
  inTransit?: boolean;
  /** Display name of the hop target, resolved from map nodes. */
  transitTargetName?: string;
  /** Contracts held, cargo variety, route leg and current body; omitted chips stay hidden. */
  stats?: HudStats;
  className?: string;
}

function resolveHudSystemName(
  inTransit: boolean | undefined,
  transitTargetName: string | undefined,
  systemName: string
): string {
  if (!inTransit || !transitTargetName) return systemName;
  return `${systemName} → ${transitTargetName}`;
}

/** "Kepler › Kepler b": system, then the body when the ship is at one. */
function resolveHudLocation(
  locationName: string | undefined,
  bodyName: string | undefined,
  title: string
): string | undefined {
  if (bodyName) return [locationName, bodyName].filter(Boolean).join(' › ');
  return locationName && locationName !== title ? locationName : undefined;
}

const STAT_CHIP_CLASS = 'h-6 flex-shrink-0 gap-1 px-1.5';

function RouteLegChip({ leg }: { leg: NonNullable<HudStats['routeLeg']> }) {
  return (
    <StatusBadge
      tone="alert"
      compact
      className={STAT_CHIP_CLASS}
      aria-label={`Route leg ${leg.current} of ${leg.total}`}
    >
      Leg {leg.current}/{leg.total}
    </StatusBadge>
  );
}

function HudStatChips({ stats }: { stats: HudStats }) {
  const { contractCount, cargoElementCount } = stats;
  return (
    <div className="flex items-center justify-end gap-1">
      <StatusBadge
        tone="inactive"
        compact
        icon={<ClipboardList />}
        className={STAT_CHIP_CLASS}
        aria-label={`${contractCount} active contracts`}
      >
        {contractCount}
      </StatusBadge>
      <StatusBadge
        tone="inactive"
        compact
        icon={<Atom />}
        className={STAT_CHIP_CLASS}
        aria-label={`${cargoElementCount} distinct elements in cargo`}
      >
        {cargoElementCount}
      </StatusBadge>
    </div>
  );
}

/**
 * TopHudBar — read-only HUD pinned at the top of the Screen shell (in normal
 * flow, so the middle content and drawer never render underneath it).
 * Row 1: screen title, then route leg (while a route is underway) + location
 * (system › body). Row 2: Credits, Energy, regen, then compact counters (contracts
 * held, distinct cargo elements).
 */
export function TopHudBar({
  systemName,
  locationName,
  credits,
  energy,
  regenLabel,
  inTransit,
  transitTargetName,
  stats,
  className,
}: TopHudBarProps) {
  const title = resolveHudSystemName(inTransit, transitTargetName, systemName);
  const location = resolveHudLocation(locationName, stats?.bodyName, title);
  return (
    <div
      data-testid="top-hud-bar"
      className={cn(
        'w-full shrink-0 border-b border-border bg-background px-4 pb-3 pt-[calc(max(var(--sat),0.75rem)+0.75rem)] shadow-sm',
        className
      )}
    >
      <div className="flex flex-col gap-1 px-2">
        <div className="flex w-full items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
          <div className="flex min-w-0 items-center gap-2">
            {stats?.routeLeg ? <RouteLegChip leg={stats.routeLeg} /> : null}
            {location ? (
              <span className="truncate text-[10px] text-muted-foreground">{location}</span>
            ) : null}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <StatusBadge tone="default" compact>
                {credits}
              </StatusBadge>
              <span className="text-[10px] text-muted-foreground">Credits</span>
            </div>
            <div className="flex items-center gap-1">
              <StatusBadge tone="default" compact>
                {formatHudEnergy(energy)}
              </StatusBadge>
              <span className="text-[10px] text-muted-foreground">EN</span>
            </div>
            {regenLabel ? (
              <StatusBadge tone="secondary" compact className="flex-shrink-0">
                {regenLabel}
              </StatusBadge>
            ) : null}
          </div>
          {stats ? <HudStatChips stats={stats} /> : null}
        </div>
      </div>
    </div>
  );
}
