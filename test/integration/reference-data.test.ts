import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { createReferenceData, REFERENCE_SETTINGS } from "../../db/reference-data.ts";
import { loadTestSeed, SEED_ACCOUNTS, SEED_BOOKINGS, SEED_SEMINARS } from "../../db/test-seed.ts";
import { ownerDb } from "./db.ts";

let owner: Database;
beforeAll(() => {
  owner = ownerDb();
});
afterAll(async () => {
  await owner.destroy();
});

describe("A14 / QR-17: the reference data creates the settings and nothing else", () => {
  it("QR-17: on an empty database it creates the five settings and no account, seminar or booking", async () => {
    await sql`TRUNCATE bookings, seminars, accounts, sessions, signin_client_limit, settings RESTART IDENTITY`.execute(owner);
    expect(await createReferenceData(owner)).toBe(5);
    const settings = await owner.selectFrom("settings").selectAll().orderBy("name").execute();
    expect(Object.fromEntries(settings.map((s) => [s.name, s.value]))).toEqual(REFERENCE_SETTINGS);
    for (const table of ["accounts", "seminars", "bookings"] as const) {
      const { n } = await owner.selectFrom(table).select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirstOrThrow();
      expect(n, table).toBe(0);
    }
  });

  it("S-04.04.02 #1: a setting the team changed keeps its value", async () => {
    await owner.updateTable("settings").set({ value: "Another name" }).where("name", "=", "site_name").execute();
    expect(await createReferenceData(owner)).toBe(0);
    const row = await owner.selectFrom("settings").select("value").where("name", "=", "site_name").executeTakeFirstOrThrow();
    expect(row.value).toBe("Another name");
  });
});

describe("DR-15: the test seed mirrors legacy's sample data", () => {
  it("DR-15: loads legacy's people, seminars around today and bookings", async () => {
    const now = Temporal.Instant.from("2026-12-08T12:00:00Z");
    await loadTestSeed(owner, now);
    const accounts = await owner.selectFrom("accounts").select(["email", "name", "active", "password_hash"]).orderBy("id").execute();
    expect(accounts.map((a) => a.email)).toEqual(SEED_ACCOUNTS.map((a) => a[0]));
    expect(accounts.find((a) => a.email === "ruth.evans@example.org")?.active).toBe(false);
    expect(accounts.every((a) => /^\$2a\$12\$/.test(a.password_hash))).toBe(true);
    const seminars = await owner.selectFrom("seminars").select(["title", "seminar_date"]).orderBy("id").execute();
    expect(seminars).toHaveLength(SEED_SEMINARS.length);
    expect(seminars[0]).toEqual({ title: "Statistics Refresher", seminar_date: "2026-12-22" });
    expect(seminars[3]).toEqual({ title: "Introduction to Research Data Management", seminar_date: "2026-12-08" });
    const bookings = await owner.selectFrom("bookings").select(["name", "cancelled_at"]).orderBy("id").execute();
    expect(bookings).toHaveLength(SEED_BOOKINGS.length);
    expect(bookings.filter((b) => b.cancelled_at !== null)).toHaveLength(1);
    expect(bookings[1]?.name).toBe("Marek Nowak");
  });
});
