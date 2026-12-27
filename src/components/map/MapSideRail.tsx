import type { ShipFocusStep } from '@/lib/shipFocus';
import { MapZoomSlider } from './MapZoomSlider';
import { ShipFocusButton } from './ShipFocusButton';

export interface MapSideRailProps {
  /** What the single ship button does next, and how it does it. */
  shipFocusStep: ShipFocusStep;
  onFocusShip: () => void;
  scale: number;
  /** Lowest zoom the map allows. */
  minScale?: number;
  onZoomTo: (scale: number) => void;
}

/**
 * The phone map's controls: one column at the map's right edge, as wide as a touch target. The
 * ship button sits at the top and the zoom slider takes all the height under it.
 */
export function MapSideRail({
  shipFocusStep,
  onFocusShip,
  scale,
  minScale,
  onZoomTo,
}: MapSideRailProps) {
  return (
    <div
      data-testid="map-side-rail"
      className="flex w-[44px] shrink-0 flex-col items-stretch gap-1 bg-card py-1"
    >
      <ShipFocusButton step={shipFocusStep} onPress={onFocusShip} />
      <MapZoomSlider scale={scale} minScale={minScale} onZoomTo={onZoomTo} />
    </div>
  );
}
