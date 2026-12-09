import { randomBytes } from "node:crypto";
import { sql } from "kysely";
import { RouterContextProvider } from "react-router";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requestContext, servicesContext, type RequestState } from "../../app/context.ts";
import type { Database } from "../../app/db/index.ts";
import { todayAt } from "../../app/domain/dates.ts";
import { loader } from "../../app/routes/list.tsx";
import type { Services } from "../../app/services/index.ts";
import { comingSeminars } from "../../app/services/seminars.ts";
import { readSettings } from "../../app/services/settings.ts";
import { appDb, emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { startServer, type RunningServer } from "./server.ts";

// The seminar list against PostgreSQL, read as the application's role: the service (A7, S-02.01.01, S-02.01.03), the
// list's loader (A2, A21), and the page through the built server.

let owner: Database;
let app: Database;
let accountIds: number[];

const TODAY = Temporal.PlainDate.from("2026-12-08");
const dateIn = (days: number) => TODAY.add({ days }).toString();

type SeminarValues = { title: string; seminar_date: string; start_time?: string | null; room?: string | null; capacity?: number; description?: string | null };
async function addSeminar(values: SeminarValues, more: { removed?: boolean } = {}): Promise<number> {
  const r = await owner
    .insertInto("seminars")
    .values({ start_time: "10:00", room: "Room 1", ...values, removed_at: more.removed ? sql`now()` : null })
    .returning("id")
    .executeTakeFirstOrThrow();
  return r.id;
}
/** `live` live bookings and `cancelled` cancelled ones on the seminar, each by a different account. */
async function book(seminarId: number, live: number, cancelled = 0): Promise<void> {
  for (let i = 0; i < live + cancelled; i++) {
    await owner
      .insertInto("bookings")
      .values({
        seminar_id: seminarId,
        account_id: accountIds[i]!,
        name: `Person ${i}`,
        cancel_key_hash: randomBytes(32),
        cancelled_at: i < live ? null : sql`now()`,
      })
      .execute();
  }
}

beforeAll(async () => {
  owner = ownerDb();
  app = appDb();
});
beforeEach(async () => {
  await emptyDatabase(owner);
  const hash = await teamHash(owner, "not-used");
  accountIds = [];
  for (let i = 0; i < 6; i++) {
    const r = await owner
      .insertInto("accounts")
      .values({ email: `person${i}@example.org`, password_hash: hash, name: `Person ${i}` })
      .returning("id")
      .executeTakeFirstOrThrow();
    accountIds.push(r.id);
  }
});
afterAll(async () => {
  await app?.destroy();
  await owner?.destroy();
});

describe("A7: the coming seminars", () => {
  it("S-02.01.01 #1, #2: seminars dated today or later are listed, today's included; yesterday's are not", async () => {
    await addSeminar({ title: "Yesterday", seminar_date: dateIn(-1) });
    await addSeminar({ title: "Long ago", seminar_date: dateIn(-400) });
    await addSeminar({ title: "Today", seminar_date: dateIn(0) });
    await addSeminar({ title: "Tomorrow", seminar_date: dateIn(1) });
    await addSeminar({ title: "Next year", seminar_date: dateIn(365) });
    expect((await comingSeminars(app, TODAY)).map((s) => s.title)).toEqual(["Today", "Tomorrow", "Next year"]);
  });

  it("A7: a seminar marked removed is not listed", async () => {
    await addSeminar({ title: "Offered", seminar_date: dateIn(3) });
    await addSeminar({ title: "Removed", seminar_date: dateIn(3) }, { removed: true });
    await addSeminar({ title: "Removed today", seminar_date: dateIn(0) }, { removed: true });
    expect((await comingSeminars(app, TODAY)).map((s) => s.title)).toEqual(["Offered"]);
  });

  it("S-02.01.01 #3a, #3b: by date, then by title compared by character code; the start time plays no part", async () => {
    await addSeminar({ title: "zebra", seminar_date: dateIn(2), start_time: "08:00" });
    await addSeminar({ title: "art", seminar_date: dateIn(1), start_time: "16:00" });
    await addSeminar({ title: "Zoology", seminar_date: dateIn(1), start_time: "17:00" });
    await addSeminar({ title: "Économie", seminar_date: dateIn(1), start_time: "09:00" });
    await addSeminar({ title: "zoo", seminar_date: dateIn(1), start_time: "08:00" });
    await addSeminar({ title: "Art", seminar_date: dateIn(1), start_time: "18:00" });
    await addSeminar({ title: "Earlier", seminar_date: dateIn(0), start_time: "23:00" });
    // Every capital before every small letter; an accented letter after "z".
    expect((await comingSeminars(app, TODAY)).map((s) => s.title)).toEqual(["Earlier", "Art", "Zoology", "art", "zoo", "Économie", "zebra"]);
  });

  it("S-02.01.01 #5: with no seminar dated today or later the list is empty", async () => {
    await addSeminar({ title: "Yesterday", seminar_date: dateIn(-1) });
    expect(await comingSeminars(app, TODAY)).toEqual([]);
  });

  it("S-02.01.02 #2: the details are read as stored, missing text as empty", async () => {
    const id = await addSeminar({ title: "T", seminar_date: dateIn(5), start_time: "half past nine", room: null, capacity: 12 });
    expect(await comingSeminars(app, TODAY)).toEqual([
      { id, title: "T", date: Temporal.PlainDate.from(dateIn(5)), startTime: "half past nine", room: "", capacity: 12, taken: 0 },
    ]);
  });
});

describe("S-02.01.03: places taken", () => {
  it("S-02.01.03 #1: only bookings that are not cancelled take a place", async () => {
    const id = await addSeminar({ title: "T", seminar_date: dateIn(1), capacity: 10 });
    await book(id, 2, 3);
    expect((await comingSeminars(app, TODAY))[0]).toMatchObject({ capacity: 10, taken: 2 });
  });

  it("S-02.01.03 #4a: a cancelled booking stops counting at once", async () => {
    const id = await addSeminar({ title: "T", seminar_date: dateIn(1), capacity: 10 });
    await book(id, 2);
    await owner.updateTable("bookings").set({ cancelled_at: sql`now()` }).where("account_id", "=", accountIds[0]!).execute();
    expect((await comingSeminars(app, TODAY))[0]!.taken).toBe(1);
  });

  it("S-02.01.03 #1: a seminar's places taken count only its own bookings", async () => {
    const a = await addSeminar({ title: "A", seminar_date: dateIn(1) });
    const b = await addSeminar({ title: "B", seminar_date: dateIn(1) });
    await book(a, 3);
    await book(b, 1);
    expect((await comingSeminars(app, TODAY)).map((s) => [s.title, s.taken])).toEqual([
      ["A", 3],
      ["B", 1],
    ]);
  });
});

/** Runs the list's loader as a request at `now` would, with the services and the settings of the database. */
async function runLoader(now: Temporal.Instant) {
  const context = new RouterContextProvider();
  context.set(servicesContext, { db: app } as Services);
  context.set(requestContext, { now, settings: await readSettings(app) } as RequestState);
  return loader({ context, request: new Request("http://localhost/"), params: {} } as unknown as Parameters<typeof loader>[0]);
}

describe("A21, A2: the list's loader", () => {
  it("A21: S-02.01.02 #3: the loader gives each seminar's shown date, time, title, room and places, and its number for the link; no description, capacity or count", async () => {
    const id = await addSeminar({ title: "T", seminar_date: "2026-12-22", start_time: "09:30", room: "R", capacity: 4, description: "Not on the list." });
    await book(id, 1);
    const data = await runLoader(Temporal.Instant.from("2026-12-08T12:00:00Z"));
    expect(data).toEqual({ seminars: [{ id, date: "Tue 22 Dec 2026", time: "09:30", title: "T", room: "R", places: "3 left", full: false }] });
    expect(JSON.stringify(data)).not.toContain("Not on the list.");
  });

  it("A1: S-02.01.03 #3: at the capacity and above it the loader says Full, never a negative number", async () => {
    const at = await addSeminar({ title: "At", seminar_date: dateIn(1), capacity: 2 });
    const over = await addSeminar({ title: "Over", seminar_date: dateIn(1), capacity: 2 });
    const none = await addSeminar({ title: "Zero", seminar_date: dateIn(1), capacity: 0 });
    await book(at, 2);
    await book(over, 3);
    const data = await runLoader(Temporal.Instant.from("2026-12-08T12:00:00Z"));
    expect(data.seminars.map((s) => [s.id, s.places, s.full])).toEqual([
      [at, "Full", true],
      [over, "Full", true],
      [none, "Full", true],
    ]);
  });

  it("A2: QR-06: S-02.01.01 #1: today is taken in the zone of the timezone setting", async () => {
    await addSeminar({ title: "14 July", seminar_date: "2026-07-14" });
    await addSeminar({ title: "15 July", seminar_date: "2026-07-15" });
    // 23:30 UTC on 14 July is 00:30 on 15 July in London.
    const late = Temporal.Instant.from("2026-07-14T23:30:00Z");
    expect((await runLoader(late)).seminars.map((s) => s.title)).toEqual(["15 July"]);
    await owner.updateTable("settings").set({ value: "UTC" }).where("name", "=", "timezone").execute();
    expect((await runLoader(late)).seminars.map((s) => s.title)).toEqual(["14 July", "15 July"]);
    // A setting that names no zone, or none at all, means Europe/London.
    await owner.updateTable("settings").set({ value: "Nowhere/Special" }).where("name", "=", "timezone").execute();
    expect((await runLoader(late)).seminars.map((s) => s.title)).toEqual(["15 July"]);
    await owner.deleteFrom("settings").where("name", "=", "timezone").execute();
    expect((await runLoader(late)).seminars.map((s) => s.title)).toEqual(["15 July"]);
  });
});

describe("the list page, through the server", () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer();
  });
  afterAll(async () => {
    await server?.stop();
  });

  it("S-02.01.01 #4, S-02.01.02 #3: the page needs no sign-in, lists the seminars from today on, and shows no description", async () => {
    // The server reads the real clock; dates are set around the site's today.
    const today = todayAt(Temporal.Now.instant(), "Europe/London");
    await owner.insertInto("seminars").values([
      { title: "Shown today", seminar_date: today.toString(), start_time: "09:30", room: "Room A", description: "Secret description" },
      { title: "Gone yesterday", seminar_date: today.subtract({ days: 1 }).toString() },
    ]).execute();
    await addSeminar({ title: "Removed one", seminar_date: today.toString() }, { removed: true });
    const res = await fetch(`${server.url}/`, { redirect: "manual" });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("<td>Shown today</td>");
    expect(html).not.toContain("Gone yesterday");
    expect(html).not.toContain("Removed one");
    expect(html).not.toContain("Secret description");
  });

  it("A2: QR-06: DR-09: a timezone setting that names no zone is logged once as a warning, and Europe/London is used", async () => {
    const before = await owner.selectFrom("settings").select("value").where("name", "=", "timezone").executeTakeFirst();
    const from = server.output().length;
    try {
      await owner.updateTable("settings").set({ value: "Nowhere/Special" }).where("name", "=", "timezone").execute();
      for (let i = 0; i < 3; i++) expect((await fetch(`${server.url}/`)).status).toBe(200);
      const warnings = server
        .output()
        .slice(from)
        .split("\n")
        .filter((line) => line.includes('"level":40'));
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain('"timezone":"Nowhere/Special"');
      expect(warnings[0]).toContain('"used":"Europe/London"');
    } finally {
      await owner.updateTable("settings").set({ value: before?.value ?? "Europe/London" }).where("name", "=", "timezone").execute();
    }
    // A zone the setting names is not warned about.
    const after = server.output().length;
    expect((await fetch(`${server.url}/`)).status).toBe(200);
    expect(server.output().slice(after)).not.toContain('"level":40');
  });

  it("S-02.01.01 #5: with no seminars the page says so", async () => {
    const html = await (await fetch(`${server.url}/`)).text();
    expect(html).toContain("<p>There are no seminars planned at the moment.</p>");
    expect(html).not.toContain("<table");
  });
});
