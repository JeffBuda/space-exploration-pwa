import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Information drawn over the stars, below the toolbar. It takes no pointer, so a drag or tap that
 * lands on it still reaches the map; only its own controls opt back in. When the zoom controls
 * float over the map, it sits beneath them.
 */
export function CanvasOverlay({
  children,
  belowFloatingControls,
}: {
  children?: ReactNode;
  belowFloatingControls: boolean;
}) {
  if (children === undefined) return null;
  return (
    <div
      data-testid="map-overlay"
      className={cn(
        'pointer-events-none absolute left-2 z-10 max-w-[calc(100%-1rem)]',
        belowFloatingControls ? 'top-16' : 'top-2'
      )}
    >
      {children}
    </div>
  );
}
