import { usePlanetPainter, type PlanetPainterOptions } from './usePlanetPainter';

export interface PlanetPixelCanvasProps extends PlanetPainterOptions {
  readonly label: string;
}

/** The planet as a pixelated canvas; `label` carries the picture for assistive tech. */
export function PlanetPixelCanvas({ label, spec, ...painter }: PlanetPixelCanvasProps) {
  const ref = usePlanetPainter({ spec, ...painter });
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      data-testid="planet-canvas"
      data-palette-id={spec.paletteId}
      data-style-name={spec.styleName}
      data-ring-count={spec.ringCount}
      className="block h-full w-full [image-rendering:pixelated]"
    />
  );
}
