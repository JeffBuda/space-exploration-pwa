import { cn } from '@/lib/utils';

export interface HelpBarProps {
  /** Static help copy. Renders nothing when empty. */
  text?: string;
  className?: string;
}

/**
 * HelpBar — elemental read-only help strip: a small block of static text that
 * explains the current screen and what its call-to-action buttons do.
 */
export function HelpBar({ text, className }: HelpBarProps) {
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
