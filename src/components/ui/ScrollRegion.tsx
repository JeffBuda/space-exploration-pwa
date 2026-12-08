import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * ScrollRegion — a scrollable pane that keyboard users can focus and scroll with the arrow keys
 * (axe scrollable-region-focusable), with a visible focus ring. Callers supply the layout classes
 * and an accessible name.
 */
export function ScrollRegion({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={cn(
        'scrollbar-visible focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset',
        className
      )}
      {...props}
    />
  );
}
