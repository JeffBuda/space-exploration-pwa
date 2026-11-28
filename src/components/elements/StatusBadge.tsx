import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type StatusTone =
  'default' | 'secondary' | 'outline' | 'destructive' | 'active' | 'inactive' | 'alert';

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  /** Optional leading icon element (e.g. from lucide-react). */
  icon?: React.ReactNode;
  /** Compact layout reduces horizontal padding for dense rows. */
  compact?: boolean;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  default: 'border-transparent bg-primary text-primary-foreground',
  secondary: 'border-transparent bg-secondary text-secondary-foreground',
  outline: 'border-input bg-background text-foreground',
  destructive: 'border-transparent bg-destructive text-destructive-foreground',
  active: 'border-success/50 bg-success-bg/40 text-success',
  inactive: 'border-border bg-muted text-muted-foreground',
  alert: 'border-warning/50 bg-warning-bg/40 text-warning',
};

/**
 * StatusBadge — elemental badge for status/tier indicators.
 * Wraps the shadcn/ui Badge and layers semantic status tones plus an
 * optional icon for recognizable compact rows.
 */
const StatusBadge = React.forwardRef<HTMLSpanElement, StatusBadgeProps>(
  ({ className, tone = 'default', icon, compact = false, children, ...props }, ref) => (
    <Badge
      ref={ref}
      variant="outline"
      className={cn(
        'inline-flex items-center gap-1 font-medium',
        compact ? 'h-7 px-2 text-[11px]' : 'h-8 px-2.5 text-xs',
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    >
      {icon ? (
        <span
          className="inline-flex shrink-0 items-center [&_svg]:h-3.5 [&_svg]:w-3.5"
          aria-hidden="true"
        >
          {icon}
        </span>
      ) : null}
      <span className="truncate">{children}</span>
    </Badge>
  )
);
StatusBadge.displayName = 'StatusBadge';

export { StatusBadge };
