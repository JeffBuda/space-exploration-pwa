import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionButton } from '@/components/elements/ActionButton';

/** High-priority notice that temporarily takes over the help slot. */
export interface HelpBarAlert {
  message: string;
  /** Extra notices waiting behind this one. */
  moreCount?: number;
  onDismiss: () => void;
}

export interface HelpBarProps {
  /** Static help copy. Renders nothing when empty (and no alert is active). */
  text?: string;
  /** When set, replaces the help copy with a dismissible warning notice. */
  alert?: HelpBarAlert;
  className?: string;
}

function HelpBarAlertNotice({ alert, className }: { alert: HelpBarAlert; className?: string }) {
  return (
    <div
      role="alert"
      aria-label="Contract alert"
      data-testid="help-bar"
      data-variant="alert"
      className={cn(
        'flex shrink-0 select-none items-start gap-2 border-t-2 border-warning bg-warning-bg/70 px-3 py-1.5 text-[11px] font-medium leading-snug text-foreground',
        className
      )}
    >
      <p className="min-w-0 flex-1">
        {alert.message}
        {alert.moreCount ? ` (+${alert.moreCount} more)` : ''}
      </p>
      <ActionButton
        variant="outline"
        size="sm"
        className="h-8 min-h-[44px] shrink-0 px-2 text-[11px]"
        aria-label="Dismiss contract alert"
        onClick={alert.onDismiss}
      >
        <X className="mr-1 h-3 w-3" /> Dismiss
      </ActionButton>
    </div>
  );
}

/**
 * HelpBar — elemental read-only help strip: a small block of static text that
 * explains the current screen and what its call-to-action buttons do. An `alert`
 * temporarily replaces that copy with a dismissible high-priority warning, so
 * urgent news never needs a blocking popup or a HUD banner.
 */
export function HelpBar({ text, alert, className }: HelpBarProps) {
  if (alert) return <HelpBarAlertNotice alert={alert} className={className} />;
  if (!text) return null;
  return (
    <p
      role="note"
      aria-label="Help"
      data-testid="help-bar"
      className={cn(
        'shrink-0 select-none border-t border-border bg-muted/40 px-3 py-1.5 text-[11px] leading-snug text-muted-foreground',
        className
      )}
    >
      {text}
    </p>
  );
}
