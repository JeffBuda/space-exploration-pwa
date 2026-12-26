import type { MapInteractionMode } from '@/engine/mapTypes';
import type { ShipFocusStep } from '@/lib/shipFocus';
import { MapModeButtons } from './MapModeButtons';
import { MapZoomSlider } from './MapZoomSlider';
import { ShipFocusButton } from './ShipFocusButton';

export interface MapSideRailProps {
  /** The Edit / View switch; omitted on read-only maps. */
  mode?: MapInteractionMode;
  onModeChange?: (mode: MapInteractionMode) => void;
  locked?: boolean;
  /** What the single ship button does next, and how it does it. */
  shipFocusStep: ShipFocusStep;
  onFocusShip: () => void;
  scale: number;
  /** Lowest zoom the map allows. */
  minScale?: number;
  onZoomTo: (scale: number) => void;
}

/**
 * The phone map's controls: one column at the map's right edge, as wide as a touch target. Edit,
 * View and the ship button stack at the top, and the zoom slider takes all the height under them.
 */
export function MapSideRail(props: MapSideRailProps) {
  const { mode, onModeChange, locked, shipFocusStep, onFocusShip } = props;
  return (
    <div
      data-testid="map-side-rail"
      className="flex w-[44px] shrink-0 flex-col items-stretch gap-1 bg-card py-1"
    >
      {mode && onModeChange ? (
        <MapModeButtons mode={mode} onModeChange={onModeChange} locked={locked} />
      ) : null}
      <ShipFocusButton step={shipFocusStep} onPress={onFocusShip} />
      <MapZoomSlider scale={props.scale} minScale={props.minScale} onZoomTo={props.onZoomTo} />
    </div>
  );
}
