import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type StatusTone = 'neutral' | 'action' | 'success' | 'caution' | 'danger';

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  /** Optional leading icon element (e.g. from lucide-react). */
  icon?: React.ReactNode;
  /** Compact layout reduces horizontal padding for dense rows. */
  compact?: boolean;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'border-border bg-muted text-secondary-foreground',
  action: 'border-transparent bg-primary text-primary-foreground',
  success: 'border-success/50 bg-success-bg/40 text-success',
  caution: 'border-warning/50 bg-warning-bg/40 text-warning',
  danger: 'border-transparent bg-destructive text-destructive-foreground',
};

/**
 * StatusBadge — elemental badge for status/tier indicators.
 * Wraps the shadcn/ui Badge and layers semantic status tones plus an
 * optional icon for recognizable compact rows.
 */
const StatusBadge = React.forwardRef<HTMLSpanElement, StatusBadgeProps>(
  ({ className, tone = 'neutral', icon, compact = false, children, ...props }, ref) => (
    <Badge
      ref={ref}
      variant="outline"
      className={cn(
        'inline-flex max-w-full items-center gap-1 font-medium',
        compact ? 'h-7 px-2 text-label' : 'h-8 px-2.5 text-label',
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
      <span
        className="min-w-0 truncate"
        data-ux-critical
        data-ux-truncation="intentional"
        title={typeof children === 'string' ? children : undefined}
      >
        {children}
      </span>
    </Badge>
  )
);
StatusBadge.displayName = 'StatusBadge';

export { StatusBadge };
