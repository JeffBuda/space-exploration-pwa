import { useEffect, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';

/**
 * Milliseconds since mount, advanced every animation frame. Purely visual: it drives
 * waveform motion and never feeds game rules. Holds at 0 when the user prefers reduced motion.
 */
export function useAnimationClock(): number {
  const [timeMs, setTimeMs] = useState(0);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    if (reduceMotion) return undefined;
    const startMs = performance.now();
    let frame = 0;
    const step = (nowMs: number) => {
      setTimeMs(nowMs - startMs);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [reduceMotion]);

  return timeMs;
}
