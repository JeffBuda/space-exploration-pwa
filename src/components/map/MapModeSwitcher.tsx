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
        variant={mode === 'edit_route' ? 'default' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('edit_route')}
      >
        Plan
      </ActionButton>
      <ActionButton
        aria-label="System Info"
        variant={mode === 'info' ? 'default' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('info')}
        className={cn(mode === 'info' && 'bg-[hsl(var(--color-warning))] text-primary-foreground')}
      >
        Info
      </ActionButton>
    </div>
  );
}
