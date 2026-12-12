import { useEffect, useRef } from 'react';
import type { BodyVisualSpec } from '@/engine/celestialAppearance';
import type { LanderConfig, LanderSimState } from '../types';
import { drawLander, readPalette, WORLD_UNITS } from './landerDraw';

/** Subscribes to the run's fixed steps; returns the unsubscribe. */
export type LanderStepSubscribe = (listener: (state: LanderSimState) => void) => () => void;

const MAX_DEVICE_PIXEL_RATIO = 2;

export interface LanderPainterOptions {
  readonly config: LanderConfig;
  /** The state to show before the first step. */
  readonly initial: LanderSimState;
  readonly onStep: LanderStepSubscribe;
  /** The landed body's canonical appearance; tints sky and terrain when present. */
  readonly visualSpec?: BodyVisualSpec;
}

/** Paints the course straight to the canvas on every sim step (no per-frame re-render). */
export function useLanderPainter({ config, initial, onStep, visualSpec }: LanderPainterOptions) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;
    const scale = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
    canvas.width = WORLD_UNITS.width * scale;
    canvas.height = WORLD_UNITS.height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const palette = readPalette(document.documentElement, visualSpec);
    drawLander(ctx, config, initial, palette);
    return onStep((state) => {
      drawLander(ctx, config, state, palette);
    });
  }, [config, initial, onStep, visualSpec]);
  return ref;
}
