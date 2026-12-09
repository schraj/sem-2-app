// The cancelling rules (A1, A5): the window in which a booking can be cancelled, and which case a cancel link meets.
// The moment and the zone setting are passed in (A2).

import { todayAt } from "./dates.ts";

/**
 * The earliest seminar date whose bookings can still be cancelled at `now`: the site's date, in the zone the `timezone`
 * setting names (A2). A booking can be cancelled up to the end of its seminar's day and is refused from the day after
 * (S-03.01.05 #1, #2 as the owner changed them, #12; docs/differences.md row 1). The one definition of the window: the
 * service gives this date to the database, and `cancellingOpen` reads it too.
 */
export function cancellableFrom(now: Temporal.Instant, zoneSetting: string): Temporal.PlainDate {
  return todayAt(now, zoneSetting);
}

/** Whether a booking of a seminar on `date` can be cancelled at `now`: the site's date is not later than `date`. */
export function cancellingOpen(date: Temporal.PlainDate, now: Temporal.Instant, zoneSetting: string): boolean {
  return Temporal.PlainDate.compare(date, cancellableFrom(now, zoneSetting)) >= 0;
}

/** What a cancel link comes to (A5). */
export type CancelJudgement = "not-found" | "date-passed" | "cancellable";

/**
 * The cases of A5, in their order: a key that names no booking, a booking already cancelled, or one whose seminar the
 * team has removed (A7) is not found, and the page does not say which (S-03.01.04 #3); otherwise a seminar whose date
 * has passed refuses; otherwise the booking can be cancelled.
 */
export function judgeCancelling(
  booking: { cancelled: boolean; seminarRemoved: boolean; seminarDate: Temporal.PlainDate } | null,
  now: Temporal.Instant,
  zoneSetting: string,
): CancelJudgement {
  if (booking === null || booking.cancelled || booking.seminarRemoved) return "not-found";
  if (!cancellingOpen(booking.seminarDate, now, zoneSetting)) return "date-passed";
  return "cancellable";
}
