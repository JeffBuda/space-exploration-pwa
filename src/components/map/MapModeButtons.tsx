import { Info, Pencil, type LucideIcon } from 'lucide-react';
import type { MapInteractionMode } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

export interface MapModeButtonsProps {
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
  locked?: boolean;
}

interface ModeButtonProps {
  target: MapInteractionMode;
  label: string;
  hint: string;
  Icon: LucideIcon;
  active: boolean;
  disabled: boolean;
  onSelect: (mode: MapInteractionMode) => void;
}

function ModeButton({ target, label, hint, Icon, active, disabled, onSelect }: ModeButtonProps) {
  return (
    <ActionButton
      size="icon"
      aria-label={label}
      aria-pressed={active}
      title={hint}
      disabled={disabled}
      variant={active ? 'secondary' : 'outline'}
      className={cn(active && 'ring-1 ring-primary/70')}
      onClick={() => {
        onSelect(target);
      }}
    >
      <Icon aria-hidden className="size-5" />
    </ActionButton>
  );
}

/**
 * Edit (tap stars to plot hops) and View (tap a star to read it, route untouched) as two icon
 * buttons for the map's side rail. Both are surface toggles, never the cyan primary; `locked`
 * disables them while a blocking sheet (mining, minigame, ambush) holds the ship.
 */
export function MapModeButtons({ mode, onModeChange, locked = false }: MapModeButtonsProps) {
  return (
    <>
      <ModeButton
        target="edit_route"
        label="Edit"
        hint="Edit: tap stars to plot a route"
        Icon={Pencil}
        active={mode === 'edit_route'}
        disabled={locked}
        onSelect={onModeChange}
      />
      <ModeButton
        target="info"
        label="View"
        hint="View: tap a star to read it"
        Icon={Info}
        active={mode === 'info'}
        disabled={locked}
        onSelect={onModeChange}
      />
    </>
  );
}
