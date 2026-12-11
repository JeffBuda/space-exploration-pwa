/**
 * The `time` and `date` replies of the Ship Co-Pilot. They read the player's local clock, which the
 * host injects as `nowMs`; nothing here touches `Date.now()`, the network or the game state.
 */
import { readOnlyPlan } from './copilotPlanSupport';
import type { CopilotPlan } from './copilotTypes';
import { getLocalTimeContext } from './localTime';

const WEEKDAYS: readonly string[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const MONTHS: readonly string[] = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const NO_CLOCK = "I can't read the clock from here.";

/** "3:05 PM": the local hour on a 12-hour dial, the minute padded to two digits. */
function clockText(now: Date): string {
  const hour = now.getHours() % 12 === 0 ? 12 : now.getHours() % 12;
  const minute = String(now.getMinutes()).padStart(2, '0');
  return `${hour}:${minute} ${now.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** "Friday, December 11, 2026". */
function dateText(now: Date): string {
  return `${WEEKDAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
}

function zoneSuffix(zone: string | null): string {
  return zone === null ? '' : ` (${zone})`;
}

/** The local time or date at `nowMs`. Without a clock the reply says so and the plan stays valid. */
export function planClock(kind: 'time' | 'date', nowMs: number | undefined): CopilotPlan {
  const summary = kind === 'time' ? 'Report the local time' : 'Report the local date';
  if (nowMs === undefined) return readOnlyPlan(summary, { text: NO_CLOCK });
  const now = new Date(nowMs);
  const { timeZone } = getLocalTimeContext(now);
  const text =
    kind === 'time'
      ? `It's ${clockText(now)}${zoneSuffix(timeZone)}.`
      : `Today is ${dateText(now)}${zoneSuffix(timeZone)}.`;
  return readOnlyPlan(summary, { text });
}
