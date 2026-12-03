import { StatusBadge } from '@/components/elements/StatusBadge';

export interface TopHudBarProps {
  systemName: string;
  credits: number;
  energy: number;
  /** Solar regen status (e.g. "+1.0 EN/m" or "0 EN/m (Mining)"). */
  regenLabel?: string;
  /** When mid-hop, show "Origin → Destination" instead of just the origin. */
  inTransit?: boolean;
  /** Display name of the hop target, resolved from map nodes. */
  transitTargetName?: string;
}

/** Mirrors Screen.resolveDisplaySystemName so the fixed HUD and shell status bar agree. */
function resolveHudSystemName(
  inTransit: boolean | undefined,
  transitTargetName: string | undefined,
  systemName: string
): string {
  if (!inTransit || !transitTargetName) return systemName;
  return `${systemName} → ${transitTargetName}`;
}

export function TopHudBar({
  systemName,
  credits,
  energy,
  regenLabel,
  inTransit,
  transitTargetName,
}: TopHudBarProps) {
  const displaySystemName = resolveHudSystemName(inTransit, transitTargetName, systemName);
  return (
    <div className="fixed left-0 right-0 top-0 z-10 mx-auto max-w-[430px] border-b border-border bg-background px-4 py-3 shadow-sm">
      <div className="flex flex-col gap-1 px-2">
        <div className="flex w-full items-center gap-2">
          <span className="truncate text-sm font-semibold text-foreground">
            {displaySystemName}
          </span>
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
              {energy}
            </StatusBadge>
            <span className="text-[10px] text-muted-foreground">EN</span>
          </div>
          {regenLabel && (
            <StatusBadge tone="secondary" compact className="flex-shrink-0">
              {regenLabel}
            </StatusBadge>
          )}
        </div>
      </div>
    </div>
  );
}
