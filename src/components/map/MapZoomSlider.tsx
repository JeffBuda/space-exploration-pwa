import { VerticalSlider } from '@/components/elements/VerticalSlider';
import { GAME_CONSTANTS } from '@/engine/constants';
import { formatZoom, fractionToZoom, zoomKeyStep, zoomToFraction } from '@/lib/mapZoomScale';

export interface MapZoomSliderProps {
  scale: number;
  /** Lowest zoom the map allows; below the default floor when the chart is vast. */
  minScale?: number;
  onZoomTo: (scale: number) => void;
}

/** The map's zoom as an upright slider: widest view at the bottom, closest at the top. */
export function MapZoomSlider({
  scale,
  minScale = GAME_CONSTANTS.MIN_MAP_ZOOM,
  onZoomTo,
}: MapZoomSliderProps) {
  return (
    <VerticalSlider
      label="Map zoom"
      value={zoomToFraction(scale, minScale)}
      min={0}
      max={1}
      step={zoomKeyStep(minScale)}
      valueText={`${formatZoom(scale)}x`}
      onChange={(fraction) => {
        onZoomTo(fractionToZoom(fraction, minScale));
      }}
    />
  );
}
