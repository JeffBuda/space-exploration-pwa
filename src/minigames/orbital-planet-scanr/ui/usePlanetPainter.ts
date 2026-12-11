import { useEffect, useRef } from 'react';
import type { OrbitalPlanetScanrSimState, PlanetAppearance } from '../types';
import { buildPlanetField, gridSizeFor, mosaicOf } from './planetView';

/** Subscribes to the run's fixed steps; returns the unsubscribe. */
export type ScanStepSubscribe = (
  listener: (state: OrbitalPlanetScanrSimState) => void
) => () => void;

export interface PlanetPainterOptions {
  readonly planet: PlanetAppearance;
  readonly targetResolutionSteps: number;
  readonly onStep: ScanStepSubscribe;
}

/** Repaints the mosaic when a scan changes its size; the picture itself is built once per planet. */
export function usePlanetPainter({ planet, targetResolutionSteps, onStep }: PlanetPainterOptions) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const field = buildPlanetField(planet);
    let shown = 0;
    const paint = (scanProgress: number) => {
      const grid = gridSizeFor(scanProgress, targetResolutionSteps);
      if (grid === shown) return;
      shown = grid;
      canvas.width = grid;
      canvas.height = grid;
      ctx.putImageData(new ImageData(mosaicOf(field, grid), grid, grid), 0, 0);
    };
    paint(0);
    return onStep((state) => {
      paint(state.scanProgress);
    });
  }, [planet, targetResolutionSteps, onStep]);
  return ref;
}
