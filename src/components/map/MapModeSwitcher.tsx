import type { MapInteractionMode } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

export interface MapModeSwitcherProps {
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
}

export function MapModeSwitcher({ mode, onModeChange }: MapModeSwitcherProps) {
  return (
    <div className="absolute top-3 left-3 z-20 flex items-center gap-1 rounded-xl border border-border bg-card/90 p-1 shadow-lg backdrop-blur-xs xl:top-2 xl:left-2 xl:gap-0.5 xl:rounded-lg xl:p-0.5 xl:shadow-md">
      <ActionButton
        aria-label="Edit Route"
        variant={mode === 'edit_route' ? 'default' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('edit_route')}
      >
        Edit Route
      </ActionButton>
      <ActionButton
        aria-label="System Info"
        variant={mode === 'info' ? 'default' : 'ghost'}
        size="sm"
        onClick={() => onModeChange('info')}
        className={cn(mode === 'info' && 'bg-[hsl(var(--color-warning))] text-primary-foreground')}
      >
        System Info
      </ActionButton>
    </div>
  );
}
