import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { X } from 'lucide-react';

export interface TopHudBarProps {
  systemName: string;
  credits: number;
  energy: number;
  /** Solar regen status (e.g. "+1.0 EN/m" or "0 EN/m (Mining)"). */
  regenLabel?: string;
  onSettingsClick?: () => void;
}

export function TopHudBar({
  systemName,
  credits,
  energy,
  regenLabel,
  onSettingsClick,
}: TopHudBarProps) {
  return (
    <div className="fixed left-0 right-0 top-0 z-10 mx-auto max-w-[430px] border-b border-border bg-background px-4 py-3 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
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
          <ActionButton aria-label="Settings" onClick={onSettingsClick} className="flex-shrink-0">
            <X className="h-4 w-4" />
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
