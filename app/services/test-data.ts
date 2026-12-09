import type { Database } from "../db/index.ts";
import { dietaryText } from "../domain/booking.ts";
import { normaliseAddress } from "../domain/typed-text.ts";
import { cancelKeyHash, newCancelKey } from "./bookings.ts";
import { offered } from "./seminars.ts";

// Test data for the comparison suite's setup (DR-15, A14): reached only through the test-only routes, which exist only
// with APP_ENV=test on a loopback site address.

export class TestDataError extends Error {}

/**
 * Makes sure the account holds a live booking on the offered seminar with this title, by storing one when it holds
 * none. Unlike a booking made on the page, nothing is checked (no deadline, no capacity) and no mail is sent: it is how
 * the suite puts a seminar over its capacity, which the page never does (B-09). True when a booking was stored.
 */
export async function ensureBooking(
  db: Database,
  wanted: { seminarTitle: unknown; accountAddress: unknown; dietary?: unknown },
  now: Temporal.Instant,
): Promise<boolean> {
  if (typeof wanted.seminarTitle !== "string" || typeof wanted.accountAddress !== "string") {
    throw new TestDataError("give seminarTitle and accountAddress as text");
  }
  return db.transaction().execute(async (trx) => {
    const seminars = await trx.selectFrom("seminars").select("id").where("title", "=", wanted.seminarTitle as string).where(offered).forUpdate().execute();
    if (seminars.length !== 1) throw new TestDataError(`${seminars.length} offered seminars have that title`);
    const seminarId = seminars[0]!.id;
    const account = await trx.selectFrom("accounts").select(["id", "name"]).where("email", "=", normaliseAddress(wanted.accountAddress)).executeTakeFirst();
    if (!account) throw new TestDataError("no account has that address");
    const live = await trx
      .selectFrom("bookings")
      .select("id")
      .where("seminar_id", "=", seminarId)
      .where("account_id", "=", account.id)
      .where("cancelled_at", "is", null)
      .executeTakeFirst();
    if (live) return false;
    await trx
      .insertInto("bookings")
      .values({
        seminar_id: seminarId,
        account_id: account.id,
        name: account.name,
        dietary: dietaryText(wanted.dietary),
        cancel_key_hash: cancelKeyHash(newCancelKey()),
        created_at: now.toString(),
      })
      .execute();
    return true;
  });
}
