import { StatusBadge } from '@/components/elements/StatusBadge';

export interface TopHudBarProps {
  systemName: string;
  /** Read-only screen title derived from the active GamePhase (e.g. "Star System", "Market"). */
  screenTitle?: string;
  credits: number;
  energy: number;
  /** Solar regen status (e.g. "+1.0 EN/m" or "0 EN/m (Mining)"). */
  regenLabel?: string;
}

export function TopHudBar({
  systemName,
  screenTitle,
  credits,
  energy,
  regenLabel,
}: TopHudBarProps) {
  return (
    <div className="fixed left-0 right-0 top-0 z-10 mx-auto max-w-[430px] border-b border-border bg-background px-4 py-3 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {screenTitle && (
            <StatusBadge tone="secondary" compact className="max-w-[120px] flex-shrink-0 truncate">
              {screenTitle}
            </StatusBadge>
          )}
          <StatusBadge tone="default" compact>
            {systemName}
          </StatusBadge>
        </div>
        <div className="flex items-center gap-3">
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
