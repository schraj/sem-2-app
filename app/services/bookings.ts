import { createHash, randomBytes } from "node:crypto";
import type { Database } from "../db/index.ts";
import { bookingOpen, dietaryText, judgeBooking } from "../domain/booking.ts";
import { confirmationMail } from "../domain/confirmation-mail.ts";
import { places } from "../domain/places.ts";
import type { Services } from "./index.ts";
import { offered, placesTaken } from "./seminars.ts";
import type { Settings } from "./settings.ts";

/** An offered seminar, as the booking page and the mail show it. Missing text reads as empty. */
export type SeminarDetails = {
  id: number;
  title: string;
  date: Temporal.PlainDate;
  startTime: string;
  room: string;
  description: string;
};

type SeminarRow = {
  id: number;
  title: string;
  seminar_date: string;
  start_time: string | null;
  room: string | null;
  description: string | null;
};

const details = (r: SeminarRow): SeminarDetails => ({
  id: r.id,
  title: r.title,
  date: Temporal.PlainDate.from(r.seminar_date),
  startTime: r.start_time ?? "",
  room: r.room ?? "",
  description: r.description ?? "",
});

const SEMINAR_COLUMNS = ["id", "title", "seminar_date", "start_time", "room", "description"] as const;

/** The offered seminar with this number, or null (A7: a removed seminar is absent). */
export async function offeredSeminar(db: Database, id: number): Promise<SeminarDetails | null> {
  const row = await db.selectFrom("seminars").select(SEMINAR_COLUMNS).where("id", "=", id).where(offered).executeTakeFirst();
  return row ? details(row) : null;
}

/** A new cancel key (DR-07): 256 random bits, written so that it can stand in an address. */
export const newCancelKey = (): string => randomBytes(32).toString("base64url");

/** What is stored of a cancel key (DR-07): its SHA-256. */
export const cancelKeyHash = (key: string): Buffer => createHash("sha256").update(key, "utf8").digest();

/** The name of the unique index that backs one live booking per account and seminar (§5). */
const ONE_LIVE_PER_ACCOUNT = "bookings_one_live_per_account";

export type BookingRequest = {
  seminarId: number;
  /** The account of the session (A4: never one named by the form). */
  accountId: number;
  /** The dietary text as the form sent it. */
  dietary: unknown;
  /** The organisation's closing hour (DR-09). */
  closeHour: number;
  /** The `timezone` setting (A2). */
  zoneSetting: string;
};

export type BookingOutcome =
  | { kind: "not-offered" }
  | { kind: "closed" }
  | { kind: "already-booked" }
  | { kind: "full" }
  | {
      kind: "booked";
      /** The stored booking's number. */
      bookingId: number;
      /** The cancel key, for the mail only: it is not stored (DR-07). */
      key: string;
      /** The account's address, for the mail and the page. */
      address: string;
      /** The name copied onto the booking. */
      name: string;
      seminar: SeminarDetails;
    };

/**
 * Books a place (A4, DR-05). In one transaction: the seminar's row is locked; the moment is read after the lock (A2);
 * then, in order, the seminar must be offered, booking open, the account hold no live booking on it, and a place be
 * left. Only then is the booking inserted for the account, with a copy of its name, the dietary text as A22 and
 * S-02.02.07 have it, the hash of a new cancel key, and the moment. A refusal stores nothing. Simultaneous requests on
 * one seminar wait for the lock, so the capacity holds; the unique index backs one live booking per account.
 */
export async function bookPlace(
  db: Database,
  request: BookingRequest,
  clock: () => Temporal.Instant = () => Temporal.Now.instant(),
): Promise<BookingOutcome> {
  try {
    return await db.transaction().execute(async (trx): Promise<BookingOutcome> => {
      const seminar = await trx
        .selectFrom("seminars")
        .select([...SEMINAR_COLUMNS, "capacity"])
        .where("id", "=", request.seminarId)
        .where(offered)
        .forUpdate()
        .executeTakeFirst();
      if (!seminar) return { kind: "not-offered" };
      const now = clock();

      const counts = await trx
        .selectFrom("seminars")
        .select((eb) => [
          placesTaken(eb).as("taken"),
          eb
            .selectFrom("bookings")
            .select((b) => b.fn.countAll<number>().as("mine"))
            .whereRef("bookings.seminar_id", "=", "seminars.id")
            .where("bookings.account_id", "=", request.accountId)
            .where("bookings.cancelled_at", "is", null)
            .as("mine"),
        ])
        .where("seminars.id", "=", seminar.id)
        .executeTakeFirstOrThrow();

      const judgement = judgeBooking({
        open: bookingOpen(Temporal.PlainDate.from(seminar.seminar_date), now, request.closeHour, request.zoneSetting),
        alreadyBooked: Number(counts.mine ?? 0) > 0,
        places: places(seminar.capacity, Number(counts.taken ?? 0)),
      });
      if (judgement !== "book") return { kind: judgement };

      const account = await trx
        .selectFrom("accounts")
        .select(["name", "email"])
        .where("id", "=", request.accountId)
        .executeTakeFirstOrThrow();
      const key = newCancelKey();
      const inserted = await trx
        .insertInto("bookings")
        .values({
          seminar_id: seminar.id,
          account_id: request.accountId,
          name: account.name,
          dietary: dietaryText(request.dietary),
          cancel_key_hash: cancelKeyHash(key),
          created_at: now.toString(),
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      return { kind: "booked", bookingId: inserted.id, key, address: account.email, name: account.name, seminar: details(seminar) };
    });
  } catch (e) {
    // The database's backing of one live booking per account (DR-05: recognised by the index's name).
    if ((e as { code?: unknown; constraint?: unknown }).code === "23505" && (e as { constraint?: unknown }).constraint === ONE_LIVE_PER_ACCOUNT) {
      return { kind: "already-booked" };
    }
    throw e;
  }
}

/** What the booking page is told: the refusal, or the booking and whether its mail was sent. Never the key. */
export type BookingResult =
  | { kind: "not-offered" | "closed" | "already-booked" | "full" }
  | { kind: "booked"; address: string; mailSent: boolean };

/**
 * Books a place for the session's account (A4) and, once the booking's transaction has committed, makes exactly one
 * attempt to send its confirmation mail (A6, DR-10): to the account's address, from the `mail_from` setting, with the
 * cancel link built from the configured site address. No mail for a refusal. A failed mail leaves the booking as it
 * is (a gap: S-02.03.04 #1) and is logged by the mailer.
 */
export async function bookAndConfirm(
  services: Pick<Services, "db" | "mailer" | "config">,
  request: { seminarId: number; accountId: number; dietary: unknown },
  settings: Settings,
): Promise<BookingResult> {
  const outcome = await bookPlace(services.db, {
    ...request,
    closeHour: services.config.bookingCloseHour,
    zoneSetting: settings.timezone,
  });
  if (outcome.kind !== "booked") return { kind: outcome.kind };
  const mail = confirmationMail({
    to: outcome.address,
    from: settings.mailFrom,
    name: outcome.name,
    title: outcome.seminar.title,
    date: outcome.seminar.date,
    startTime: outcome.seminar.startTime,
    room: outcome.seminar.room,
    siteOrigin: services.config.siteUrl.origin,
    key: outcome.key,
  });
  const mailSent = await services.mailer.send(mail, { bookingId: outcome.bookingId, seminarId: outcome.seminar.id });
  return { kind: "booked", address: outcome.address, mailSent };
}
