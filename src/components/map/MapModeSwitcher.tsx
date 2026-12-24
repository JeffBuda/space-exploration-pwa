import type { MapInteractionMode } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

export interface MapModeSwitcherProps {
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
  locked?: boolean;
}

/**
 * Edit (tap stars to plot hops) / View (tap a star to read it, route untouched) toggle in the map
 * toolbar. Both are surface toggles, never the cyan primary; `locked` disables them while a
 * blocking sheet (mining, minigame, ambush) holds the ship. Phones get tighter padding so the
 * whole toolbar stays one row.
 */
export function MapModeSwitcher({ mode, onModeChange, locked = false }: MapModeSwitcherProps) {
  return (
    <div className="flex items-center gap-0.5 rounded-xl border border-border bg-card p-0.5 sm:gap-1 sm:p-1">
      <ActionButton
        aria-label="Edit"
        aria-pressed={mode === 'edit_route'}
        disabled={locked}
        variant={mode === 'edit_route' ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('edit_route')}
        className={cn(
          'min-w-[44px] px-2 sm:px-3',
          mode === 'edit_route' && 'ring-1 ring-primary/70'
        )}
      >
        Edit
      </ActionButton>
      <ActionButton
        aria-label="View"
        aria-pressed={mode === 'info'}
        disabled={locked}
        variant={mode === 'info' ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('info')}
        className={cn('min-w-[44px] px-2 sm:px-3', mode === 'info' && 'ring-1 ring-primary/70')}
      >
        View
      </ActionButton>
    </div>
  );
}
