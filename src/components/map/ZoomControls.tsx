import { ActionButton } from '@/components/elements/ActionButton';
import { GAME_CONSTANTS } from '@/engine/constants';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';
import { cn } from '@/lib/utils';

/** One decimal, or two once the zoom is below 0.1x so the far-out floor never reads as 0.0x. */
function formatZoom(scale: number): string {
  return scale.toFixed(scale < 0.1 ? 2 : 1);
}

export interface ZoomControlsProps {
  scale: number;
  /** Called with the factor to multiply the zoom by. */
  onZoom: (factor: number) => void;
  /** Translucent, so the map shows through when the bar floats over it. */
  floating?: boolean;
}

export function ZoomControls({ scale, onZoom, floating = false }: ZoomControlsProps) {
  const surface = floating ? FLOATING_SURFACE_CLASS : 'bg-card';
  const buttonSurface = floating ? FLOATING_SURFACE_CLASS : undefined;
  return (
    <div
      className={cn(
        'flex items-center gap-0.5 rounded-xl border border-border p-0.5 font-mono text-label text-muted-foreground tabular-nums sm:gap-1 sm:p-1',
        surface
      )}
    >
      <ActionButton
        variant="outline"
        size="icon"
        className={buttonSurface}
        disabled={scale <= GAME_CONSTANTS.MIN_MAP_ZOOM}
        onClick={() => onZoom(1 / GAME_CONSTANTS.MAP_ZOOM_STEP)}
        aria-label="Zoom out"
      >
        <span>−</span>
      </ActionButton>
      <span className="min-w-8 text-center text-foreground sm:min-w-9">{formatZoom(scale)}x</span>
      <ActionButton
        variant="outline"
        size="icon"
        className={buttonSurface}
        disabled={scale >= GAME_CONSTANTS.MAX_MAP_ZOOM}
        onClick={() => onZoom(GAME_CONSTANTS.MAP_ZOOM_STEP)}
        aria-label="Zoom in"
      >
        <span>+</span>
      </ActionButton>
    </div>
  );
}
