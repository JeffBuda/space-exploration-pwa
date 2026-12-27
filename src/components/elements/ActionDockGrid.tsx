import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * ActionDockGrid — lays an action dock's CTAs out two per row to save vertical space.
 * Order children secondary-first and the primary CTA LAST: it lands bottom-right (an odd
 * final child is pushed into the right column). A Back/leave CTA goes in DockBack just
 * before the primary so it lands bottom-left. Labels wrap instead of overflowing.
 */
export function ActionDockGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-testid="action-dock-grid"
      className={cn(
        'grid w-full grid-cols-2 gap-1 [&>*:last-child:nth-child(odd)]:col-start-2',
        '[&_button]:h-auto [&_button]:py-2 [&_button]:leading-tight [&_button]:whitespace-normal',
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * A dock child that spans both columns (info cards, cadence clickers). It always starts in the
 * first column: as an odd final child it would otherwise be pushed right with the primary CTA and
 * spill past the dock's edge.
 */
export function DockFullWidth({ children }: { children: ReactNode }) {
  return <div className="col-span-2 !col-start-1">{children}</div>;
}

/** The Back / leave CTA: always starts the last row, so it sits bottom-left beside the primary. */
export function DockBack({ children }: { children: ReactNode }) {
  return <div className="!col-start-1">{children}</div>;
}
