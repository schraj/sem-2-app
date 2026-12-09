import { createHash, randomBytes } from "node:crypto";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { appDb, emptyDatabase, ownerDb, teamHash } from "./db.ts";

let owner: Database;
let app: Database;
let hash: string;

beforeAll(async () => {
  owner = ownerDb();
  app = appDb();
  await emptyDatabase(owner);
  hash = await teamHash(owner, "a test password");
});
afterAll(async () => {
  await app.destroy();
  await owner.destroy();
});

const key = () => createHash("sha256").update(randomBytes(32)).digest();

async function accountAndSeminar(email: string) {
  const account = await owner
    .insertInto("accounts")
    .values({ email, password_hash: hash, name: "Test Person" })
    .returning("id")
    .executeTakeFirstOrThrow();
  const seminar = await owner
    .insertInto("seminars")
    .values({ title: "Test seminar", seminar_date: "2030-01-15", capacity: 2 })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { accountId: account.id, seminarId: seminar.id };
}

describe("A7: records are kept (the application's database role and the booking trigger)", () => {
  it("A7: the application's role cannot delete an account, a seminar or a booking", async () => {
    const { accountId, seminarId } = await accountAndSeminar("kept1@example.org");
    const booking = await app
      .insertInto("bookings")
      .values({ seminar_id: seminarId, account_id: accountId, name: "Test Person", cancel_key_hash: key() })
      .returning("id")
      .executeTakeFirstOrThrow();
    await expect(app.deleteFrom("bookings").where("id", "=", booking.id).execute()).rejects.toThrow(/permission denied/);
    await expect(app.deleteFrom("seminars").where("id", "=", seminarId).execute()).rejects.toThrow(/permission denied/);
    await expect(app.deleteFrom("accounts").where("id", "=", accountId).execute()).rejects.toThrow(/permission denied/);
  });

  it("A7: QR-07: a booking is cancelled once, and changes in no other way", async () => {
    const { accountId, seminarId } = await accountAndSeminar("kept2@example.org");
    const booking = await app
      .insertInto("bookings")
      .values({ seminar_id: seminarId, account_id: accountId, name: "Test Person", dietary: "Vegan", cancel_key_hash: key() })
      .returning("id")
      .executeTakeFirstOrThrow();
    await expect(app.updateTable("bookings").set({ dietary: "None" }).where("id", "=", booking.id).execute()).rejects.toThrow(
      /can only be cancelled, once/,
    );
    await app.updateTable("bookings").set({ cancelled_at: sql`now()` }).where("id", "=", booking.id).execute();
    await expect(
      app.updateTable("bookings").set({ cancelled_at: sql`now() + interval '1 day'` }).where("id", "=", booking.id).execute(),
    ).rejects.toThrow(/can only be cancelled, once/);
    await expect(app.updateTable("bookings").set({ cancelled_at: null }).where("id", "=", booking.id).execute()).rejects.toThrow(
      /can only be cancelled, once/,
    );
    const row = await owner.selectFrom("bookings").selectAll().where("id", "=", booking.id).executeTakeFirstOrThrow();
    expect(row.dietary).toBe("Vegan");
    expect(row.cancelled_at).not.toBeNull();
  });

  it("A7: a seminar or account with bookings cannot be deleted, even by the owner (S-04.02.02 #3a)", async () => {
    const { accountId, seminarId } = await accountAndSeminar("kept3@example.org");
    await owner.insertInto("bookings").values({ seminar_id: seminarId, account_id: accountId, name: "T", cancel_key_hash: key() }).execute();
    await expect(owner.deleteFrom("seminars").where("id", "=", seminarId).execute()).rejects.toThrow(/foreign key/);
    await expect(owner.deleteFrom("accounts").where("id", "=", accountId).execute()).rejects.toThrow(/foreign key/);
  });
});

describe("the schema's checks (§5)", () => {
  it("A4: QR-04: one live booking per person and seminar; a cancelled one does not count", async () => {
    const { accountId, seminarId } = await accountAndSeminar("one@example.org");
    const values = { seminar_id: seminarId, account_id: accountId, name: "T" };
    const first = await app.insertInto("bookings").values({ ...values, cancel_key_hash: key() }).returning("id").executeTakeFirstOrThrow();
    await expect(app.insertInto("bookings").values({ ...values, cancel_key_hash: key() }).execute()).rejects.toThrow(
      /bookings_one_live_per_account/,
    );
    await app.updateTable("bookings").set({ cancelled_at: sql`now()` }).where("id", "=", first.id).execute();
    await app.insertInto("bookings").values({ ...values, cancel_key_hash: key() }).execute();
  });

  it("A22: a stored address is lower-case with no trimmed character at either end", async () => {
    for (const email of ["Upper@example.org", " lead@example.org", "trail@example.org\t", "vt@example.org\u000b", ""]) {
      await expect(owner.insertInto("accounts").values({ email, password_hash: hash, name: "T" }).execute()).rejects.toThrow(
        /accounts_email_normalised/,
      );
    }
  });

  it("QR-19: DR-08: only bcrypt hashes of the $2a$ form and cost 12 or more are stored", async () => {
    const bad = ["bergen22", "$2b$12$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234", "$2a$10$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234"];
    for (const password_hash of bad) {
      await expect(owner.insertInto("accounts").values({ email: `h${bad.indexOf(password_hash)}@example.org`, password_hash, name: "T" }).execute()).rejects.toThrow(
        /accounts_password_hash_bcrypt/,
      );
    }
    expect(hash).toMatch(/^\$2a\$12\$/);
  });

  it("QR-05: the stored dietary text is at most 200 characters", async () => {
    const { accountId, seminarId } = await accountAndSeminar("diet@example.org");
    await expect(
      app.insertInto("bookings").values({ seminar_id: seminarId, account_id: accountId, name: "T", dietary: "x".repeat(201), cancel_key_hash: key() }).execute(),
    ).rejects.toThrow(/bookings_dietary_length/);
  });
});
