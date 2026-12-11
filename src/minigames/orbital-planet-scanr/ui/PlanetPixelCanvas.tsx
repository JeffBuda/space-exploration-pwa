import { usePlanetPainter, type PlanetPainterOptions } from './usePlanetPainter';

export interface PlanetPixelCanvasProps extends PlanetPainterOptions {
  readonly label: string;
}

/** The planet as a pixelated canvas; `label` carries the picture for assistive tech. */
export function PlanetPixelCanvas({ label, ...painter }: PlanetPixelCanvasProps) {
  const ref = usePlanetPainter(painter);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      data-testid="planet-canvas"
      className="block h-full w-full [image-rendering:pixelated]"
    />
  );
}
