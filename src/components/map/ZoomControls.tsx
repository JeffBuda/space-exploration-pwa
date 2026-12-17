import { ActionButton } from '@/components/elements/ActionButton';
import { GAME_CONSTANTS } from '@/engine/constants';

/** One decimal, or two once the zoom is below 0.1x so the far-out floor never reads as 0.0x. */
function formatZoom(scale: number): string {
  return scale.toFixed(scale < 0.1 ? 2 : 1);
}

export interface ZoomControlsProps {
  scale: number;
  /** Called with the factor to multiply the zoom by. */
  onZoom: (factor: number) => void;
}

export function ZoomControls({ scale, onZoom }: ZoomControlsProps) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1 font-mono text-label text-muted-foreground tabular-nums">
      <ActionButton
        variant="outline"
        size="icon"
        disabled={scale <= GAME_CONSTANTS.MIN_MAP_ZOOM}
        onClick={() => onZoom(1 / GAME_CONSTANTS.MAP_ZOOM_STEP)}
        aria-label="Zoom out"
      >
        <span>−</span>
      </ActionButton>
      <span className="min-w-9 text-center text-foreground">{formatZoom(scale)}x</span>
      <ActionButton
        variant="outline"
        size="icon"
        disabled={scale >= GAME_CONSTANTS.MAX_MAP_ZOOM}
        onClick={() => onZoom(GAME_CONSTANTS.MAP_ZOOM_STEP)}
        aria-label="Zoom in"
      >
        <span>+</span>
      </ActionButton>
    </div>
  );
}
