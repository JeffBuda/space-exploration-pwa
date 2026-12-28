/** "Dec 28, 2026, 7:42:15 PM": a date and time in the player's own language and time zone. */
export function formatStamp(epochMs: number, locale?: string, timeZone?: string): string {
  return new Date(epochMs).toLocaleString(locale, {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone,
  });
}
