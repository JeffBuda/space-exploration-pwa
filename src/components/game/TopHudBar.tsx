import { StatusBadge } from '@/components/elements/StatusBadge';
import { formatHudEnergy } from '@/lib/hudTitle';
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

/**
 * TopHudBar — read-only HUD pinned at the top of the Screen shell (in normal
 * flow, so the middle content and drawer never render underneath it).
 */
export function TopHudBar({
  systemName,
  locationName,
  credits,
  energy,
  regenLabel,
  inTransit,
  transitTargetName,
  className,
}: TopHudBarProps) {
  const title = resolveHudSystemName(inTransit, transitTargetName, systemName);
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
          {locationName && locationName !== title ? (
            <span className="truncate text-[10px] text-muted-foreground">{locationName}</span>
          ) : null}
        </div>
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex items-center gap-2">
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
      </div>
    </div>
  );
}
