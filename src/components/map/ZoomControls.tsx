import { ActionButton } from '@/components/elements/ActionButton';
import { GAME_CONSTANTS } from '@/engine/constants';

export interface ZoomControlsProps {
  scale: number;
  onZoom: (delta: number) => void;
}

export function ZoomControls({ scale, onZoom }: ZoomControlsProps) {
  return (
    <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-xl border border-border bg-card/90 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground tabular-nums xl:top-2 xl:right-2 xl:gap-0.5 xl:rounded-lg xl:p-0.5">
      <ActionButton
        variant="outline"
        size="icon"
        disabled={scale <= GAME_CONSTANTS.MIN_MAP_ZOOM}
        onClick={() => onZoom(-0.25)}
        aria-label="Zoom out"
      >
        <span>−</span>
      </ActionButton>
      <span className="text-foreground xl:min-w-9 xl:text-center">{scale.toFixed(1)}x</span>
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
