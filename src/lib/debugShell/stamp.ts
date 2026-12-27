/** A UTC timestamp for an export header, worked out from the epoch with no `Date` so the shell stays portable. */
const MS_PER_DAY = 86_400_000;
const DAYS_FROM_0000_TO_1970 = 719_468;
const DAYS_PER_ERA = 146_097;
const pad = (value: number): string => String(value).padStart(2, '0');

/** `YYYY-MM-DDTHH:MM:SSZ` (days to civil date: H. Hinnant's algorithm, for a proleptic Gregorian calendar). */
export function isoStamp(epochMs: number): string {
  const days = Math.floor(epochMs / MS_PER_DAY);
  const seconds = Math.floor((epochMs - days * MS_PER_DAY) / 1000);
  const shifted = days + DAYS_FROM_0000_TO_1970;
  const era = Math.floor(shifted / DAYS_PER_ERA);
  const dayOfEra = shifted - era * DAYS_PER_ERA;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthIndex = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthIndex + 2) / 5) + 1;
  const month = monthIndex < 10 ? monthIndex + 3 : monthIndex - 9;
  const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
  const clock = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map(pad)
    .join(':');
  return `${String(year)}-${pad(month)}-${pad(day)}T${clock}Z`;
}
