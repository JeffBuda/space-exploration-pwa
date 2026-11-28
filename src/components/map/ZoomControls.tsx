import { ActionButton } from '@/components/elements/ActionButton';
import { GAME_CONSTANTS } from '@/engine/constants';
import { cn } from '@/lib/utils';

export interface ZoomControlsProps {
  scale: number;
  onZoom: (delta: number) => void;
}

export function ZoomControls({ scale, onZoom }: ZoomControlsProps) {
  return (
    <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-xl border border-border bg-card/90 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
      <ActionButton
        variant="outline"
        size="icon"
        disabled={scale <= GAME_CONSTANTS.MIN_MAP_ZOOM}
        onClick={() => onZoom(-0.25)}
        aria-label="Zoom out"
      >
        <span>−</span>
      </ActionButton>
      <span className="text-foreground">{scale.toFixed(1)}x</span>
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
