import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

export interface StatusBarProps {
  /** System name (e.g., "Sol" or "Sol → Proxima" when in transit) */
  systemName: string;
  /** Integer credits */
  credits: number;
  /** Current energy */
  energy: number;
  /** Max energy */
  maxEnergy: number;
  /** Solar regen label (e.g., "+1.0 EN/m" or "0 EN/m (Mining)") */
  regenLabel?: string;
  /** Optional settings action */
  onSettingsClick?: () => void;
}

/**
 * StatusBar — non-fixed top status bar for the Screen shell.
 * Composes elemental StatusBadge and ActionButton.
 */
export function StatusBar({
  systemName,
  credits,
  energy,
  maxEnergy,
  regenLabel = '+1.0 EN/m',
  onSettingsClick,
}: StatusBarProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between border-b border-border bg-background/80 px-3 py-2',
        'pt-[var(--sat)]'
      )}
    >
      <div className="flex items-center gap-2">
        <StatusBadge tone="default" compact>
          {systemName}
        </StatusBadge>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1">
          <StatusBadge tone="default" compact>
            {credits.toLocaleString()}
          </StatusBadge>
          <span className="text-[10px] text-muted-foreground">CR</span>
        </div>
        <div className="flex items-center gap-1">
          <StatusBadge tone="default" compact>
            {energy} / {maxEnergy}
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
  );
}
