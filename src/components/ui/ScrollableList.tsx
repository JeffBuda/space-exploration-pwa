import { cn } from '@/lib/utils';

export interface ScrollableListProps {
  /** Scrollable content (list items, etc.). */
  children: React.ReactNode;
  /** Optional max-height for the scrollable region (e.g. 'max-h-40'). */
  maxHeight?: string;
  /** Additional className. */
  className?: string;
  /** Whether to scroll horizontally instead of vertically. */
  horizontal?: boolean;
}

/**
 * Reusable scrollable list primitive.
 *
 * Always renders a visible scrollbar track so users can tell the region is
 * scrollable even before it overflows. Used by RouteTab itinerary and anywhere
 * a list of items may overflow.
 */
export function ScrollableList({
  children,
  maxHeight,
  className,
  horizontal = false,
}: ScrollableListProps) {
  return (
    <div
      data-testid="scrollable-list"
      className={cn(
        'scrollbar-visible',
        horizontal ? 'flex flex-nowrap overflow-x-scroll' : 'flex flex-col overflow-y-scroll',
        maxHeight,
        className
      )}
    >
      {children}
    </div>
  );
}
