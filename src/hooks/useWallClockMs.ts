import { useEffect, useState } from 'react';

/** Wall-clock milliseconds, refreshed on an interval. Display-only: never feeds game rules. */
export function useWallClockMs(refreshMs = 1000): number {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, refreshMs);
    return () => {
      clearInterval(id);
    };
  }, [refreshMs]);
  return nowMs;
}
