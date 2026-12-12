import { useCallback, useMemo } from 'react';
import { describeBodyVisual, type BodyVisualSpec } from '@/engine/celestialAppearance';
import { cn } from '@/lib/utils';
import { buildPlanetField, mosaicOf, PLANET_GRID_CELLS } from './planetField';

export interface CelestialBodyArtProps {
  /** The canonical appearance of the body (see `getBodyVisualSpec`). */
  readonly spec: BodyVisualSpec;
  /** Mosaic resolution across the picture; defaults to full resolution (256). */
  readonly gridCells?: number;
  /** Decorative-only rendering: hidden from assistive tech, no accessible name. */
  readonly decorative?: boolean;
  /** Washed-out treatment for a body that has not been scanned yet. */
  readonly muted?: boolean;
  /** Accessible name when not decorative; defaults to the spec description. */
  readonly label?: string;
  readonly className?: string;
}

/**
 * The shared procedural planet/moon picture: banded clouds, swirl eddies,
 * spherical terminator shading and tilted rings, painted once from the
 * body's canonical spec. Every screen and minigame uses this (or its field)
 * so the same body always looks the same.
 *
 * Painting rides the callback ref (no effect): React re-invokes the callback
 * with the node whenever its identity changes, so a new spec/grid repaints
 * during commit and nothing else is needed.
 */
export function CelestialBodyArt({
  spec,
  gridCells = PLANET_GRID_CELLS.FULL,
  decorative = false,
  muted = false,
  label,
  className,
}: CelestialBodyArtProps) {
  const grid = Math.max(1, Math.min(PLANET_GRID_CELLS.FULL, Math.round(gridCells)));
  const field = useMemo(() => buildPlanetField(spec), [spec]);
  const paint = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof ImageData === 'undefined') return;
      canvas.width = grid;
      canvas.height = grid;
      ctx.putImageData(new ImageData(mosaicOf(field, grid), grid, grid), 0, 0);
    },
    [field, grid]
  );
  return (
    <canvas
      ref={paint}
      data-testid="celestial-body-art"
      data-palette-id={spec.paletteId}
      data-style-name={spec.styleName}
      data-ring-count={spec.ringCount}
      data-grid-cells={grid}
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': label ?? describeBodyVisual(spec) })}
      className={cn(
        'block h-full w-full [image-rendering:pixelated]',
        muted && 'brightness-[0.8] saturate-[0.15]',
        className
      )}
    />
  );
}
