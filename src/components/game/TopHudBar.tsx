import { Tooltip } from '@/components/elements/Tooltip';
import { CreditsChip, EnergyChip, HudStatChips, RouteLegChip } from './HudChips';
import { HUD_TIPS } from '@/lib/hudTooltips';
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

/** "Sol · 3 stops to Kepler": where the plotted route starts, how long it is and where it ends. */
function RouteSynopsisLine({ synopsis }: { synopsis: NonNullable<HudStats['routeSynopsis']> }) {
  const stops = synopsis.stops === 1 ? '1 stop' : `${synopsis.stops} stops`;
  return (
    <Tooltip content={HUD_TIPS.routeSynopsis}>
      <span
        data-testid="hud-route-synopsis"
        className="truncate text-[10px] text-muted-foreground xl:text-[11px]"
      >
        {synopsis.fromName} · {stops} to {synopsis.destinationName}
      </span>
    </Tooltip>
  );
}

interface HudTitleRowProps {
  title: string;
  stats?: HudStats;
  location?: string;
}

/** Row 1: title, then route leg, route synopsis (or bare location) and body. */
function HudTitleRow({ title, stats, location }: HudTitleRowProps) {
  const synopsis = stats?.routeSynopsis;
  // The synopsis already starts at the current system, so it replaces the bare system name.
  const headline = synopsis && !stats.bodyName ? undefined : location;
  return (
    <div className="flex w-full items-center justify-between gap-2 xl:contents">
      <h1 className="truncate text-sm font-semibold text-foreground xl:order-1">{title}</h1>
      <div className="flex min-w-0 items-center gap-2 xl:order-3 xl:ml-auto">
        {stats?.routeLeg ? <RouteLegChip leg={stats.routeLeg} /> : null}
        {synopsis ? <RouteSynopsisLine synopsis={synopsis} /> : null}
        {headline ? (
          <span className="truncate text-[10px] text-muted-foreground xl:text-[11px]">
            {headline}
          </span>
        ) : null}
      </div>
    </div>
  );
}

interface HudWalletRowProps {
  credits: number;
  energy: number;
  regenLabel?: string;
  stats?: HudStats;
}

/** Row 2: Credits, Energy, regen, then the compact counters. */
function HudWalletRow({ credits, energy, regenLabel, stats }: HudWalletRowProps) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 xl:contents">
      <div className="flex items-center gap-1 xl:order-2">
        <CreditsChip credits={credits} />
        <EnergyChip energy={energy} />
        {regenLabel ? (
          <Tooltip content={HUD_TIPS.regen}>
            <span className="ml-1 shrink-0 text-[10px] text-muted-foreground xl:text-[11px]">
              {regenLabel}
            </span>
          </Tooltip>
        ) : null}
      </div>
      {stats ? <HudStatChips stats={stats} /> : null}
    </div>
  );
}

/**
 * TopHudBar — read-only HUD pinned at the top of the Screen shell (in normal
 * flow, so the middle content and drawer never render underneath it).
 * Row 1: screen title, then route leg (while a route is underway), the route
 * synopsis ("Sol · 3 stops to Kepler") or location (system › body). Row 2:
 * Credits, Energy, regen, then compact counters (mining progress, codex
 * discovered/total, contracts held, distinct cargo elements).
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
    <header
      data-testid="top-hud-bar"
      className={cn(
        'w-full shrink-0 border-b border-border bg-background px-4 pt-[calc(max(var(--sat),0.75rem)+0.75rem)] pb-3 shadow-xs',
        // Desktop: one ~40px strip. There is no notch, so the safe-area top padding is dropped.
        'xl:flex xl:h-10 xl:items-center xl:px-3 xl:py-0',
        className
      )}
    >
      <div className="flex flex-col gap-1 px-2 xl:w-full xl:min-w-0 xl:flex-row xl:items-center xl:gap-4 xl:px-0">
        <HudTitleRow title={title} stats={stats} location={location} />
        <HudWalletRow credits={credits} energy={energy} regenLabel={regenLabel} stats={stats} />
      </div>
    </header>
  );
}
