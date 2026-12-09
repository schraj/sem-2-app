import { sql, type ExpressionBuilder } from "kysely";
import type { Database } from "../db/index.ts";
import type { DB } from "../db/tables.ts";

/**
 * "Offered": a seminar the team has not marked removed (A7, DR-04). The one definition every page uses (the list,
 * booking, cancelling), so a removed seminar is absent from all of them alike.
 */
export const offered = (eb: ExpressionBuilder<DB, "seminars">) => eb("seminars.removed_at", "is", null);

/**
 * The places taken on the seminar of the current row: its live bookings, those not cancelled (S-02.01.03 #1). The one
 * count the list and booking use with the places rule (app/domain/places.ts).
 */
export const placesTaken = (eb: ExpressionBuilder<DB, "seminars">) =>
  eb
    .selectFrom("bookings")
    .select((b) => b.fn.countAll<number>().as("taken"))
    .whereRef("bookings.seminar_id", "=", "seminars.id")
    .where("bookings.cancelled_at", "is", null);

/** A seminar on the list, with the places taken on it. Missing text reads as empty. */
export type ComingSeminar = {
  id: number;
  title: string;
  date: Temporal.PlainDate;
  startTime: string;
  room: string;
  capacity: number;
  taken: number;
};

/**
 * The offered seminars dated `today` or later (S-02.01.01 #1, #2), by date, then by title compared by character code
 * (S-02.01.01 #3a, #3b: legacy's order, whatever the database's collation), then by number so the order is fixed.
 */
export async function comingSeminars(db: Database, today: Temporal.PlainDate): Promise<ComingSeminar[]> {
  const rows = await db
    .selectFrom("seminars")
    .select((eb) => [
      "seminars.id",
      "seminars.title",
      "seminars.seminar_date",
      "seminars.start_time",
      "seminars.room",
      "seminars.capacity",
      placesTaken(eb).as("taken"),
    ])
    .where(offered)
    .where("seminars.seminar_date", ">=", today.toString())
    .orderBy("seminars.seminar_date")
    .orderBy(sql`seminars.title COLLATE "C"`)
    .orderBy("seminars.id")
    .execute();
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    date: Temporal.PlainDate.from(r.seminar_date),
    startTime: r.start_time ?? "",
    room: r.room ?? "",
    capacity: r.capacity,
    taken: Number(r.taken ?? 0),
  }));
}
