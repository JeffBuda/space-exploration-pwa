import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MenuRowProps {
  /** Leading tinted icon tile content (an icon element). */
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  /** A third, quieter line under the subtitle. */
  detail?: string;
  /** Trailing slot rendered before the chevron (e.g. a StatusBadge). */
  trailing?: ReactNode;
  onClick?: () => void;
  /** Accessible name; defaults to the title plus subtitle. */
  ariaLabel?: string;
  /** Disclosure toggle: chevron points down and `aria-expanded` reflects state. */
  expanded?: boolean;
  /** Region id controlled by this row when `expanded` is set. */
  ariaControls?: string;
  className?: string;
}

/**
 * MenuRow — one iOS-Settings-style list row: tinted icon tile, title, optional
 * subtitle, trailing slot, and a disclosure chevron. Whole-row tap target,
 * at least 52px tall. Desktop cap mirrors ActionButton (`lg:max-w-72`).
 */
export function MenuRow({
  icon,
  title,
  subtitle,
  detail,
  trailing,
  onClick,
  ariaLabel,
  expanded,
  ariaControls,
  className,
}: MenuRowProps) {
  const isDisclosure = expanded !== undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? [title, subtitle, detail].filter(Boolean).join('. ')}
      aria-expanded={isDisclosure ? expanded : undefined}
      aria-controls={isDisclosure ? ariaControls : undefined}
      className={cn(
        'flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden lg:max-w-72',
        className
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary [&>svg]:size-5"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          data-ux-critical
          data-ux-truncated
          className="block truncate text-body font-medium text-foreground"
        >
          {title}
        </span>
        {subtitle ? (
          <span className="block truncate text-label text-muted-foreground">{subtitle}</span>
        ) : null}
        {detail ? (
          <span className="block truncate text-label text-muted-foreground/80">{detail}</span>
        ) : null}
      </span>
      {trailing}
      <ChevronRight
        aria-hidden="true"
        className={cn(
          'h-5 w-5 shrink-0 text-muted-foreground transition-transform',
          expanded ? 'rotate-90' : null
        )}
      />
    </button>
  );
}
