import type { Database } from "../db/index.ts";
import { judgeCancelling } from "../domain/cancelling.ts";
import { cancelKeyHash } from "./bookings.ts";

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

/** The booking a cancel link names, with what the rules and the page need of it; read under a lock when cancelling. */
async function bookingByKey(db: Database, key: string, lock: boolean) {
  const query = db
    .selectFrom("bookings")
    .innerJoin("seminars", "seminars.id", "bookings.seminar_id")
    .select([
      "bookings.id",
      "bookings.name",
      "bookings.cancelled_at",
      "seminars.title",
      "seminars.seminar_date",
      "seminars.start_time",
      "seminars.removed_at",
    ])
    .where("bookings.cancel_key_hash", "=", cancelKeyHash(key));
  const row = await (lock ? query.forUpdate() : query).executeTakeFirst();
  if (!row) return null;
  const seminarDate = Temporal.PlainDate.from(row.seminar_date);
  return { row, seminarDate, facts: { cancelled: row.cancelled_at !== null, seminarRemoved: row.removed_at !== null, seminarDate } };
}

/**
 * Reads the booking a cancel link names, by the SHA-256 of the key in the link (DR-07): the key itself is compared with
 * nothing, so a malformed key is simply one that names no booking. Changes nothing (A5, A10).
 */
export async function cancelView(db: Database, key: string, now: Temporal.Instant, zoneSetting: string): Promise<CancelView> {
  const found = await bookingByKey(db, key, false);
  const judgement = judgeCancelling(found?.facts ?? null, now, zoneSetting);
  if (judgement !== "cancellable") return { kind: judgement };
  const { row, seminarDate } = found!;
  return { kind: "cancellable", booking: { name: row.name, title: row.title, date: seminarDate, startTime: row.start_time ?? "" } };
}

/**
 * Cancels the booking a cancel link names (A5, QR-13), at the request's moment (A2), as booking does (DR-05): in one
 * transaction the booking and its seminar are read under a lock, the domain's rule judges them (A1), and only a booking
 * it finds cancellable gets its cancellation moment. Of two simultaneous confirmations the second waits for the lock and
 * then finds the booking cancelled. Nothing else changes and no mail is sent (S-03.01.03 #3).
 */
export async function cancelBooking(db: Database, key: string, now: Temporal.Instant, zoneSetting: string): Promise<CancelOutcome> {
  return db.transaction().execute(async (trx): Promise<CancelOutcome> => {
    const found = await bookingByKey(trx, key, true);
    const judgement = judgeCancelling(found?.facts ?? null, now, zoneSetting);
    if (judgement !== "cancellable") return { kind: judgement };
    await trx.updateTable("bookings").set({ cancelled_at: now.toString() }).where("id", "=", found!.row.id).execute();
    return { kind: "cancelled", title: found!.row.title };
  });
}
