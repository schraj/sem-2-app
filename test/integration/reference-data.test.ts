import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { createReferenceData } from "../../db/reference-data.ts";
import { ownerDb } from "./db.ts";

// What the reference data creates on an empty database, compared with legacy's values, is held by
// test/integration/seed.test.ts (QR-17), which runs the command itself; this file holds what a second run does.

let owner: Database;
beforeAll(() => {
  owner = ownerDb();
});
afterAll(async () => {
  await owner.destroy();
});

describe("A14 / QR-17: the reference data creates the settings and nothing else", () => {
  it("S-04.04.02 #1: a setting the team changed keeps its value", async () => {
    await sql`TRUNCATE bookings, seminars, accounts, sessions, signin_client_limit, settings RESTART IDENTITY`.execute(owner);
    expect(await createReferenceData(owner)).toBe(5);
    await owner.updateTable("settings").set({ value: "Another name" }).where("name", "=", "site_name").execute();
    expect(await createReferenceData(owner)).toBe(0);
    const row = await owner.selectFrom("settings").select("value").where("name", "=", "site_name").executeTakeFirstOrThrow();
    expect(row.value).toBe("Another name");
  });
});
