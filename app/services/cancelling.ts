import type { Database } from "../db/index.ts";
import { cancellableFrom, judgeCancelling } from "../domain/cancelling.ts";
import { cancelKeyHash } from "./bookings.ts";
import { offered } from "./seminars.ts";

/** What the cancel page shows of a booking it can cancel (S-03.01.02 #1, #2): nothing more (A21). */
export type CancellableBooking = {
  /** The name copied onto the booking when it was made. */
  name: string;
  title: string;
  date: Temporal.PlainDate;
  /** As stored. */
  startTime: string;
};

/** What a cancel link comes to on opening it. */
export type CancelView = { kind: "not-found" } | { kind: "date-passed" } | { kind: "cancellable"; booking: CancellableBooking };

/** What came of confirming. */
export type CancelOutcome = { kind: "not-found" } | { kind: "date-passed" } | { kind: "cancelled"; title: string };

/**
 * Reads the booking a cancel link names, by the SHA-256 of the key in the link (DR-07): the key itself is compared with
 * nothing, so a malformed key is simply one that names no booking. Changes nothing (A5, A10).
 */
export async function cancelView(db: Database, key: string, now: Temporal.Instant, zoneSetting: string): Promise<CancelView> {
  const row = await db
    .selectFrom("bookings")
    .innerJoin("seminars", "seminars.id", "bookings.seminar_id")
    .select([
      "bookings.name",
      "bookings.cancelled_at",
      "seminars.title",
      "seminars.seminar_date",
      "seminars.start_time",
      "seminars.removed_at",
    ])
    .where("bookings.cancel_key_hash", "=", cancelKeyHash(key))
    .executeTakeFirst();
  const seminarDate = row ? Temporal.PlainDate.from(row.seminar_date) : null;
  const judgement = judgeCancelling(
    row && seminarDate ? { cancelled: row.cancelled_at !== null, seminarRemoved: row.removed_at !== null, seminarDate } : null,
    now,
    zoneSetting,
  );
  if (judgement !== "cancellable") return { kind: judgement };
  return { kind: "cancellable", booking: { name: row!.name, title: row!.title, date: seminarDate!, startTime: row!.start_time ?? "" } };
}

/**
 * Cancels the booking a cancel link names (A5, QR-13), at the request's moment (A2). One conditional statement sets
 * the cancellation moment only while the booking is live, its seminar offered (A7) and the site's date not later than
 * the seminar's (the window of app/domain/cancelling.ts), so of two simultaneous confirmations one cancels and the other
 * finds nothing to cancel. Nothing else changes and no mail is sent (S-03.01.03 #3). When nothing was cancelled, the
 * link is read again to say why.
 */
export async function cancelBooking(
  db: Database,
  key: string,
  now: Temporal.Instant,
  zoneSetting: string,
  again = true,
): Promise<CancelOutcome> {
  const hash = cancelKeyHash(key);
  const done = await db
    .updateTable("bookings")
    .set({ cancelled_at: now.toString() })
    .where("cancel_key_hash", "=", hash)
    .where("cancelled_at", "is", null)
    .where("seminar_id", "in", (eb) =>
      eb
        .selectFrom("seminars")
        .select("seminars.id")
        .where(offered)
        .where("seminars.seminar_date", ">=", cancellableFrom(now, zoneSetting).toString()),
    )
    .returning("seminar_id")
    .executeTakeFirst();
  if (done) {
    const seminar = await db.selectFrom("seminars").select("title").where("id", "=", done.seminar_id).executeTakeFirstOrThrow();
    return { kind: "cancelled", title: seminar.title };
  }
  const view = await cancelView(db, key, now, zoneSetting);
  if (view.kind !== "cancellable") return { kind: view.kind };
  // Live, offered and within the window, yet not cancelled above: the statement and this read disagree only when the
  // booking or its seminar changed between them (the team's work), which one more attempt settles.
  return again ? cancelBooking(db, key, now, zoneSetting, false) : { kind: "not-found" };
}
