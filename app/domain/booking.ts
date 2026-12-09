// The booking rules (A1, A4): the deadline, the order of the refusals, and the dietary text. The moment, the closing
// hour (the organisation's value, DR-09) and the zone setting are passed in.

import { siteZone } from "./dates.ts";
import type { Places } from "./places.ts";
import { readTyped } from "./typed-text.ts";

/**
 * The moment booking a seminar on `date` closes: the closing hour on the day before, local time in the site's zone
 * (S-02.02.03 #1, QR-02). On a day the clocks change it is still that hour on the clock (B-16): the hour is never
 * counted from midnight.
 */
export function bookingCloses(date: Temporal.PlainDate, closeHour: number, zoneSetting: string): Temporal.Instant {
  return date
    .subtract({ days: 1 })
    .toZonedDateTime({ timeZone: siteZone(zoneSetting), plainTime: new Temporal.PlainTime(closeHour) })
    .toInstant();
}

/**
 * Whether booking a seminar on `date` is open at `now`: strictly before the moment it closes. A seminar dated today or
 * earlier is always closed (S-02.02.03 #2), as the closing moment is then already past.
 */
export function bookingOpen(date: Temporal.PlainDate, now: Temporal.Instant, closeHour: number, zoneSetting: string): boolean {
  return Temporal.Instant.compare(now, bookingCloses(date, closeHour, zoneSetting)) < 0;
}

/** What a booking request comes to (A4). */
export type BookingJudgement = "closed" | "already-booked" | "full" | "book";

/**
 * The checks of A4, in their order, on an offered seminar: booking open; the account holds no live booking on it
 * (S-02.02.04 #1a); a place is left (S-02.02.05 #1a, by the one places rule, so a seminar the list shows "Full" is
 * refused, B-09). The one-place check comes before the capacity check (S-02.02.05 #3).
 */
export function judgeBooking(facts: { open: boolean; alreadyBooked: boolean; places: Places }): BookingJudgement {
  if (!facts.open) return "closed";
  if (facts.alreadyBooked) return "already-booked";
  if (facts.places.full) return "full";
  return "book";
}

/** How many characters of the dietary text are kept (S-02.02.07 #3a, QR-05). */
export const DIETARY_LIMIT = 200;

/**
 * The dietary text as it is stored: read as typed text is read (A22), trimmed (S-02.02.07 #2), then cut to its first
 * DIETARY_LIMIT characters without telling the person (S-02.02.07 #3a). Characters are counted as the database counts
 * them (code points), so a character is never split (B-14).
 */
export function dietaryText(value: unknown): string {
  const text = readTyped(value, { trim: true });
  const characters = Array.from(text);
  return characters.length <= DIETARY_LIMIT ? text : characters.slice(0, DIETARY_LIMIT).join("");
}
