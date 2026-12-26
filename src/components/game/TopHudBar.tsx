import { useState } from 'react';
import { Tooltip } from '@/components/elements/Tooltip';
import { CreditsChip, EnergyChip, RouteLegChip, type HudInfoHandler } from './HudChips';
import { HudStatChips } from './HudStatChips';
import { HudInfoPopover } from './HudInfoPopover';
import { HUD_TIPS } from '@/lib/hudTooltips';
import { HUD_INFO, type HudInfoId } from '@/lib/hudInfo';
import { hudInfoValue } from '@/lib/hudInfoValue';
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
  /** The `Help` pill, shown at the end of the title row. */
  help?: React.ReactNode;
  /**
   * The `Next?` pill: beside `Help` in the title row, or on the wallet row while a route leg
   * chip or the long "Traveling A → B" title already fills the title row.
   */
  next?: React.ReactNode;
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
  onInfo,
}: {
  synopsis: NonNullable<HudStats['routeSynopsis']>;
  onInfo?: HudInfoHandler;
}) {
  const stops = synopsis.stops === 1 ? '1 stop' : `${synopsis.stops} stops`;
  const label = `${synopsis.fromName} · ${stops} to ${synopsis.destinationName}`;
  return (
    <Tooltip content={HUD_TIPS.routeSynopsis}>
      <span
        data-testid="hud-route-synopsis"
        data-hud-info-pill={onInfo ? true : undefined}
        role={onInfo ? 'button' : undefined}
        tabIndex={onInfo ? 0 : undefined}
        aria-haspopup={onInfo ? 'dialog' : undefined}
        aria-label={onInfo ? `Plotted route: ${label}` : undefined}
        className="cursor-pointer truncate text-label text-muted-foreground"
        onClick={() => onInfo?.('routeSynopsis')}
        onKeyDown={(event) => {
          if (onInfo && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            onInfo('routeSynopsis');
          }
        }}
      >
        {label}
      </span>
    </Tooltip>
  );
}

interface HudTitleRowProps {
  title: string;
  help?: React.ReactNode;
  next?: React.ReactNode;
  stats?: HudStats;
  location?: string;
  onInfo?: HudInfoHandler;
}

/** Row 1: title, then route leg, route synopsis (or bare location) and body. */
function HudTitleRow({ title, stats, location, help, next, onInfo }: HudTitleRowProps) {
  const synopsis = stats?.routeSynopsis;
  // The synopsis already starts at the current system, so it replaces the bare system name.
  const headline = synopsis && !stats.bodyName ? undefined : location;
  return (
    <div className="flex h-7 w-full items-center justify-between gap-2 xl:contents">
      <h1
        data-ux-critical
        data-ux-truncated
        className="shrink-0 text-body font-semibold whitespace-nowrap text-foreground max-[359px]:min-w-0 max-[359px]:shrink max-[359px]:truncate xl:order-1"
      >
        {title}
      </h1>
      <div className="flex min-w-0 items-center justify-end gap-2 xl:order-3 xl:ml-auto">
        {stats?.routeLeg ? <RouteLegChip leg={stats.routeLeg} onInfo={onInfo} /> : null}
        {synopsis ? <RouteSynopsisLine synopsis={synopsis} onInfo={onInfo} /> : null}
        {headline ? (
          <span
            data-ux-critical
            data-ux-truncated
            className="min-w-8 truncate text-label text-muted-foreground"
          >
            {headline}
          </span>
        ) : null}
        <span className="flex shrink-0 items-center gap-1">
          {next}
          {help}
        </span>
      </div>
    </div>
  );
}

interface HudWalletRowProps {
  credits: number;
  energy: number;
  stats?: HudStats;
  next?: React.ReactNode;
  onInfo?: HudInfoHandler;
}

/** Row 2 (one fixed-height line, never wraps): Credits, Energy with refill time, then counters. */
function HudWalletRow({ credits, energy, stats, next, onInfo }: HudWalletRowProps) {
  return (
    <div className="flex h-7 w-full items-center justify-between gap-2 xl:contents">
      <div className="flex shrink-0 items-center gap-1 xl:order-2">
        <CreditsChip credits={credits} onInfo={onInfo} />
        <EnergyChip
          energy={energy}
          maxEnergy={stats?.maxEnergy}
          timeToFullSeconds={stats?.timeToFullSeconds}
          onInfo={onInfo}
        />
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1 xl:contents">
        {next ? <span className="shrink-0 xl:order-2">{next}</span> : null}
        {stats ? <HudStatChips stats={stats} onInfo={onInfo} /> : null}
      </div>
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
 * Every pill is tappable: it opens a popover explaining the value and how it
 * should inform the player's next decision (desktop keeps the hover tips too).
 */
export function TopHudBar({
  systemName,
  locationName,
  credits,
  energy,
  inTransit,
  transitTargetName,
  stats,
  help,
  next,
  className,
}: TopHudBarProps) {
  const title = resolveHudSystemName(inTransit, transitTargetName, systemName);
  const nextOnWalletRow = Boolean(inTransit) || Boolean(stats?.routeLeg);
  const location = resolveHudLocation(locationName, stats?.bodyName, title);
  const [selectedInfo, setSelectedInfo] = useState<HudInfoId | null>(null);
  const openInfo = (id: HudInfoId) => setSelectedInfo(id);
  const info = selectedInfo
    ? { ...HUD_INFO[selectedInfo], value: hudInfoValue(selectedInfo, { credits, energy, stats }) }
    : null;
  return (
    <>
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
          <HudTitleRow
            title={title}
            stats={stats}
            location={location}
            help={help}
            next={nextOnWalletRow ? undefined : next}
            onInfo={openInfo}
          />
          <HudWalletRow
            credits={credits}
            energy={energy}
            stats={stats}
            next={nextOnWalletRow ? next : undefined}
            onInfo={openInfo}
          />
        </div>
      </header>
      <HudInfoPopover info={info} onClose={() => setSelectedInfo(null)} />
    </>
  );
}
