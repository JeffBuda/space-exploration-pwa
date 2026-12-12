import { useEffect, useMemo, useRef } from 'react';
import type { BodyVisualSpec } from '@/engine/celestialAppearance';
import { buildPlanetField, mosaicOf, PLANET_GRID_CELLS } from './planetField';

/**
 * Paints the body's mosaic once per spec/grid change (no timers): the full
 * field is built once per spec and sampled down to the requested grid.
 */
export function useCelestialBodyPainter(spec: BodyVisualSpec, gridCells: number) {
  const grid = Math.max(1, Math.min(PLANET_GRID_CELLS.FULL, Math.round(gridCells)));
  const field = useMemo(() => buildPlanetField(spec), [spec]);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || typeof ImageData === 'undefined') return;
    canvas.width = grid;
    canvas.height = grid;
    ctx.putImageData(new ImageData(mosaicOf(field, grid), grid, grid), 0, 0);
  }, [field, grid]);

  return { ref, grid };
}
