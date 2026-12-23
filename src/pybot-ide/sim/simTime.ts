const pad = (n: number): string => String(n).padStart(2, '0');

/** Simulated game time as `T+hh:mm:ss`; the test game has no wall clock, so its Log reads in game time. */
export function formatSimTime(millis: number): string {
  const total = Math.max(0, Math.floor(millis / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `T+${pad(hours)}:${pad(minutes)}:${pad(total % 60)}`;
}
