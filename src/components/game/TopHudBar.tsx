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
  /** When mid-hop, show "Origin → Destination" instead of just the origin. */
  inTransit?: boolean;
  /** Display name of the hop target, resolved from map nodes. */
  transitTargetName?: string;
  /** Contracts held, cargo variety, route leg and current body; omitted chips stay hidden. */
  stats?: HudStats;
  /** Phone-only overflow control (the `⋯` menu), shown at the end of the title row. */
  menu?: React.ReactNode;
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
function RouteSynopsisLine({
  synopsis,
  className,
}: {
  synopsis: NonNullable<HudStats['routeSynopsis']>;
  className?: string;
}) {
  const stops = synopsis.stops === 1 ? '1 stop' : `${synopsis.stops} stops`;
  return (
    <Tooltip content={HUD_TIPS.routeSynopsis}>
      <span
        data-testid="hud-route-synopsis"
        className={cn('truncate text-label text-muted-foreground', className)}
        data-ux-critical
        data-ux-truncation="intentional"
        title={`${synopsis.fromName} · ${stops} to ${synopsis.destinationName}`}
      >
        {synopsis.fromName} · {stops} to {synopsis.destinationName}
      </span>
    </Tooltip>
  );
}

interface HudTitleRowProps {
  title: string;
  menu?: React.ReactNode;
  stats?: HudStats;
  location?: string;
}

/** Row 1: title, then route leg, route synopsis (or bare location) and body. */
function HudTitleRow({ title, stats, location, menu }: HudTitleRowProps) {
  const synopsis = stats?.routeSynopsis;
  // The synopsis already starts at the current system, so it replaces the bare system name.
  const headline = synopsis && !stats.bodyName ? undefined : location;
  return (
    <div className="flex h-7 w-full items-center justify-between gap-2 xl:contents">
      <h1 className="shrink-0 text-body font-semibold whitespace-nowrap text-foreground xl:order-1">
        {title}
      </h1>
      <div className="flex min-w-0 items-center justify-end gap-2 xl:order-3 xl:ml-auto">
        {stats?.routeLeg ? <RouteLegChip leg={stats.routeLeg} /> : null}
        {synopsis ? (
          <RouteSynopsisLine
            synopsis={synopsis}
            // Narrow phones have no room for title + leg chip + synopsis + menu: the
            // synopsis was squeezed to 0px wide (invisible). Its destination is already
            // in the title while the leg chip is shown, so hide it below shell width.
            className={stats.routeLeg ? 'hidden min-[430px]:block' : undefined}
          />
        ) : null}
        {headline ? (
          <span
            className="truncate text-label text-muted-foreground"
            data-ux-critical
            data-ux-truncation="intentional"
            title={headline}
          >
            {headline}
          </span>
        ) : null}
        {menu}
      </div>
    </div>
  );
}

interface HudWalletRowProps {
  credits: number;
  energy: number;
  stats?: HudStats;
}

/** Row 2 (one fixed-height line, never wraps): Credits, Energy with refill time, then counters. */
function HudWalletRow({ credits, energy, stats }: HudWalletRowProps) {
  return (
    <div className="flex h-7 w-full items-center justify-between gap-2 xl:contents">
      <div
        data-ux-layout-group="hud-wallet-chips"
        className="flex shrink-0 items-center gap-1 xl:order-2"
      >
        <CreditsChip credits={credits} />
        <EnergyChip
          energy={energy}
          maxEnergy={stats?.maxEnergy}
          timeToFullSeconds={stats?.timeToFullSeconds}
        />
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
 * Credits, Energy with time to full, then compact counters (mining progress,
 * codex discovered/total, contracts held, probes). Both rows have a fixed height.
 */
export function TopHudBar({
  systemName,
  locationName,
  credits,
  energy,
  inTransit,
  transitTargetName,
  stats,
  menu,
  className,
}: TopHudBarProps) {
  const title = resolveHudSystemName(inTransit, transitTargetName, systemName);
  const location = resolveHudLocation(locationName, stats?.bodyName, title);
  return (
    <header
      data-testid="top-hud-bar"
      data-app-chrome="top"
      className={cn(
        'w-full shrink-0 border-b border-border bg-background px-4 pt-[calc(max(var(--sat),0.75rem)+0.75rem)] pb-3 shadow-xs',
        // Desktop: one ~40px strip. There is no notch, so the safe-area top padding is dropped.
        'xl:flex xl:h-10 xl:items-center xl:px-3 xl:py-0',
        className
      )}
    >
      <div
        data-ux-layout-group="hud-rows"
        className="flex flex-col gap-1 px-2 xl:w-full xl:min-w-0 xl:flex-row xl:items-center xl:gap-4 xl:px-0"
      >
        <HudTitleRow title={title} stats={stats} location={location} menu={menu} />
        <HudWalletRow credits={credits} energy={energy} stats={stats} />
      </div>
    </header>
  );
}
