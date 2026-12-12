import { ActionButton } from '@/components/elements/ActionButton';
import { GAME_CONSTANTS } from '@/engine/constants';

export interface ZoomControlsProps {
  scale: number;
  onZoom: (delta: number) => void;
}

export function ZoomControls({ scale, onZoom }: ZoomControlsProps) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1 font-mono text-label text-muted-foreground tabular-nums">
      <ActionButton
        variant="outline"
        size="icon"
        disabled={scale <= GAME_CONSTANTS.MIN_MAP_ZOOM}
        onClick={() => onZoom(-0.25)}
        aria-label="Zoom out"
      >
        <span>−</span>
      </ActionButton>
      <span className="min-w-9 text-center text-foreground">{scale.toFixed(1)}x</span>
      <ActionButton
        variant="outline"
        size="icon"
        disabled={scale >= GAME_CONSTANTS.MAX_MAP_ZOOM}
        onClick={() => onZoom(0.25)}
        aria-label="Zoom in"
      >
        <span>+</span>
      </ActionButton>
    </div>
  );
}
