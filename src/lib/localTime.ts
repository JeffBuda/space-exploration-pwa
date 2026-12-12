/**
 * Local time of day for StarBot greetings. The clock is injected: callers pass the current
 * `Date` (the hook reads `new Date()`), so tests stay deterministic and nothing here touches
 * the network or transmits the time zone anywhere — it only labels the greeting.
 */

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export interface LocalTimeContext {
  readonly now: Date;
  readonly timeZone: string | null;
  readonly timeOfDay: TimeOfDay;
}

const GREETING_PHRASE: Record<TimeOfDay, string> = {
  morning: 'Good morning.',
  afternoon: 'Good afternoon.',
  evening: 'Good evening.',
  night: 'Good night.',
};

function timeOfDayForHour(hour: number): TimeOfDay {
  if (!Number.isFinite(hour)) return 'night';
  const h = Math.floor(hour);
  if (h < 0 || h > 23) return 'night';
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

/** The candidate as a canonical IANA name, or `null` when it is missing or invalid. */
function validTimeZone(candidate: string | null | undefined): string | null {
  if (candidate === null || candidate === undefined || candidate.trim() === '') return null;
  try {
    return Intl.DateTimeFormat(undefined, { timeZone: candidate.trim() }).resolvedOptions()
      .timeZone;
  } catch {
    return null;
  }
}

function resolvedTimeZone(): string | null {
  try {
    return validTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return null;
  }
}

/**
 * The local-time context for `now`. `getHours()` is the browser's local hour, never UTC.
 * `timeZoneOverride` exists for deterministic tests: pass a name to validate it, or `null`
 * for no zone; omit it to resolve the browser's zone. Invalid input falls back to `null`.
 */
export function getLocalTimeContext(now: Date, timeZoneOverride?: string | null): LocalTimeContext {
  return {
    now,
    timeZone: timeZoneOverride === undefined ? resolvedTimeZone() : validTimeZone(timeZoneOverride),
    timeOfDay: timeOfDayForHour(now.getHours()),
  };
}

/** "Good morning." / "Good afternoon." / "Good evening." / "Good night." for the context. */
export function timeAwareGreeting(context: LocalTimeContext): string {
  return GREETING_PHRASE[context.timeOfDay];
}
