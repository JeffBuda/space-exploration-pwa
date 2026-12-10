import { useEffect, useRef } from 'react';
import { MINIGAME } from '@/engine/constants';
import { scopeShapeOf, type TuningHz, type WaveHz } from './jammerView';
import { wavePath } from '@/lib/waveform';
import { useMediaQuery } from '@/hooks/useMediaQuery';

/** Subscribes to the minigame's fixed steps; returns the unsubscribe. */
export type StepSubscribe = (listener: (step: number) => void) => () => void;

export const SCOPE_WIDTH = 360;
export const SCOPE_HEIGHT = 140;
const MS_PER_STEP = 1000 / MINIGAME.STEPS_PER_SECOND;

export interface ScopePainterOptions {
  readonly wave: WaveHz;
  readonly tuning: TuningHz;
  readonly onStep: StepSubscribe;
}

/** Paints both traces from the sim step count, straight to the DOM (no per-frame re-render). */
export function useScopePainter({ wave, tuning, onStep }: ScopePainterOptions) {
  const carrier = useRef<SVGPathElement>(null);
  const jammer = useRef<SVGPathElement>(null);
  const stepRef = useRef(0);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  useEffect(() => {
    const paint = () => {
      const timeMs = reduceMotion ? 0 : stepRef.current * MS_PER_STEP;
      const size = [SCOPE_WIDTH, SCOPE_HEIGHT] as const;
      carrier.current?.setAttribute('d', wavePath(scopeShapeOf(wave), timeMs, ...size));
      jammer.current?.setAttribute(
        'd',
        wavePath(scopeShapeOf(tuning, tuning.engaged), timeMs, ...size)
      );
    };
    paint();
    return onStep((step) => {
      stepRef.current = step;
      paint();
    });
  }, [wave, tuning, onStep, reduceMotion]);
  return { carrier, jammer };
}
