import type { MapInteractionMode } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

export interface MapModeSwitcherProps {
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
}

/** Plan (tap stars to plot hops) / Info (tap a star to inspect it) toggle in the map toolbar. */
export function MapModeSwitcher({ mode, onModeChange }: MapModeSwitcherProps) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
      <ActionButton
        aria-label="Edit Route"
        aria-pressed={mode === 'edit_route'}
        variant={mode === 'edit_route' ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('edit_route')}
        className={cn(mode === 'edit_route' && 'ring-1 ring-primary/70')}
      >
        Plan
      </ActionButton>
      <ActionButton
        aria-label="System Info"
        aria-pressed={mode === 'info'}
        variant={mode === 'info' ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('info')}
        className={cn(mode === 'info' && 'ring-1 ring-primary/70')}
      >
        Info
      </ActionButton>
    </div>
  );
}
