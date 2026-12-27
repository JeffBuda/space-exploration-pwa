import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface HeroBannerProps {
  /** The picture (a planet, a station): pinned to the right edge, whole in frame, never cropped. */
  art: ReactNode;
  title: string;
  /** Chips under the title: counts and states. */
  badges?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

/**
 * HeroBanner — a short, full-width banner that keeps a focal picture on screen without it
 * taking the screen. The title and chips sit over the left, the art on the right, so the
 * banner costs one compact row of a sheet instead of a square. Its height follows the
 * viewport (clamped) so a short phone gets a shorter banner and the controls below stay in view.
 */
export function HeroBanner({
  art,
  title,
  badges,
  className,
  'data-testid': testId,
}: HeroBannerProps) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'relative flex h-(--hero-h) w-full shrink-0 items-center overflow-hidden rounded-lg border border-border bg-card [--hero-h:clamp(5.5rem,15dvh,9rem)]',
        'bg-[radial-gradient(circle_at_82%_50%,hsl(var(--primary)/0.16),transparent_62%)]',
        className
      )}
    >
      <div className="pointer-events-none absolute inset-y-0 right-0 aspect-square h-full">
        {art}
      </div>
      <div className="relative z-10 flex max-w-[calc(100%-var(--hero-h))] min-w-0 flex-col gap-1.5 p-3">
        <h2 className="text-title font-bold break-words text-foreground">{title}</h2>
        {badges ? <div className="flex flex-wrap gap-1">{badges}</div> : null}
      </div>
    </div>
  );
}
