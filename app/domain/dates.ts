// Calendar dates (A2, A16, DR-11): the site's "today", worked out in the site's time zone from a moment passed in, and
// the one writer of every date a page or mail shows, from fixed English names (never the platform's locale data).

/** The zone used when the `timezone` setting is missing or names no zone (A2, QR-06). */
export const DEFAULT_ZONE = "Europe/London";

/** The zone a `timezone` setting names, or null when it names none: empty, a fixed offset ("+01:00"), or unknown. */
function namedZone(setting: string): string | null {
  if (setting === "" || /^[+\-−]/.test(setting)) return null;
  try {
    return Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(setting).timeZoneId;
  } catch {
    return null;
  }
}

/** The site's time zone: the `timezone` setting when it names a zone of the time-zone database, else DEFAULT_ZONE. */
export function siteZone(setting: string): string {
  return namedZone(setting) ?? DEFAULT_ZONE;
}

/** Whether the `timezone` setting names no zone, so that DEFAULT_ZONE is used instead (DR-09: logged as a warning). */
export function zoneFallsBack(setting: string): boolean {
  return namedZone(setting) === null;
}

/** The calendar date at `now` in the zone the `timezone` setting names (A2). */
export function todayAt(now: Temporal.Instant, zoneSetting: string): Temporal.PlainDate {
  return now.toZonedDateTimeISO(siteZone(zoneSetting)).toPlainDate();
}

// Day names in Temporal's order (dayOfWeek 1 is Monday), month names from January.
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * The short form, as the list shows a date (S-02.01.02 #1a, #1b): the day's name and the month's name in three
 * letters, the day of the month without a leading zero, the year: "Tue 8 Dec 2026".
 */
export function shortDate(date: Temporal.PlainDate): string {
  return `${DAYS[date.dayOfWeek - 1]!.slice(0, 3)} ${date.day} ${MONTHS[date.month - 1]!.slice(0, 3)} ${date.year}`;
}

/** The full form, as the booking page, the mail and the cancel page show a date: "Tuesday 22 December 2026". */
export function fullDate(date: Temporal.PlainDate): string {
  return `${DAYS[date.dayOfWeek - 1]!} ${date.day} ${MONTHS[date.month - 1]!} ${date.year}`;
}
