import type { MapInteractionMode } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

export interface MapModeSwitcherProps {
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
  locked?: boolean;
}

/**
 * Edit Route (tap stars to plot hops) / Inspect (tap a star to read it, route untouched) toggle in
 * the map toolbar. Both are surface toggles, never the cyan primary; `locked` disables them while a
 * blocking sheet (mining, minigame, ambush) holds the ship.
 */
export function MapModeSwitcher({ mode, onModeChange, locked = false }: MapModeSwitcherProps) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
      <ActionButton
        aria-label="Edit Route"
        aria-pressed={mode === 'edit_route'}
        disabled={locked}
        variant={mode === 'edit_route' ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('edit_route')}
        className={cn(mode === 'edit_route' && 'ring-1 ring-primary/70')}
      >
        Edit Route
      </ActionButton>
      <ActionButton
        aria-label="Inspect / Info"
        aria-pressed={mode === 'info'}
        disabled={locked}
        variant={mode === 'info' ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('info')}
        className={cn(mode === 'info' && 'ring-1 ring-primary/70')}
      >
        Inspect
      </ActionButton>
    </div>
  );
}
