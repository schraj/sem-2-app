import { createHash, randomBytes } from "node:crypto";
import { sql } from "kysely";
import { RouterContextProvider } from "react-router";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inject } from "vitest";
import { requestContext, servicesContext, type RequestState } from "../../app/context.ts";
import { createDb, type Database } from "../../app/db/index.ts";
import { todayAt } from "../../app/domain/dates.ts";
import { BOOKING_NOT_FOUND, cancelledMessage, SEMINAR_TAKEN_PLACE } from "../../app/domain/wording.ts";
import { loader } from "../../app/routes/cancel.tsx";
import { cancelBooking, type CancelOutcome } from "../../app/services/cancelling.ts";
import type { Services } from "../../app/services/index.ts";
import { readSettings } from "../../app/services/settings.ts";
import { Browser, messageText } from "./client.ts";
import { cancelPathIn, mailsTo, untilMailsTo } from "./mail.ts";
import { emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { freePort, startServer, type RunningServer } from "./server.ts";

// Cancelling a booking by its link (A5, QR-13, QR-23), against PostgreSQL and the mail catcher (Mailpit): the service as
// the application's role, the page through the built server (A9: no account needed; A10: the form; A15: the log; A21:
// the loader's data).

let owner: Database;
let app: Database;
let server: RunningServer;
const PASSWORD = "sem-2-w6-password";
let hash: string;

/** A name no other test or run uses; letters, digits and dashes only, so the mail catcher's search finds it whole. */
const unique = (what: string) => `sem-2-w6-${what}-${randomBytes(5).toString("hex")}`;

/** The site's today (the server reads the real clock), and a date `days` after it. */
const inDays = (days: number) => todayAt(Temporal.Now.instant(), "Europe/London").add({ days }).toString();

async function addAccount(name = "Person"): Promise<{ id: number; address: string; name: string }> {
  const address = `${unique("p")}@example.org`;
  const r = await owner.insertInto("accounts").values({ email: address, password_hash: hash, name }).returning("id").executeTakeFirstOrThrow();
  return { id: r.id, address, name };
}

async function addSeminar(values: { seminar_date?: string; capacity?: number; start_time?: string } = {}, more: { removed?: boolean } = {}) {
  const title = unique("seminar");
  const r = await owner
    .insertInto("seminars")
    .values({ seminar_date: inDays(7), start_time: "15:00", room: "Room 1", capacity: 20, ...values, title, removed_at: more.removed ? sql`now()` : null })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id: r.id, title };
}

/** A live booking stored as the booking service stores one, with a cancel key of DR-07's form whose hash is kept. */
async function addBooking(seminarId: number, account: { id: number; name: string }, dietary = "") {
  const key = randomBytes(32).toString("base64url");
  const r = await owner
    .insertInto("bookings")
    .values({ seminar_id: seminarId, account_id: account.id, name: account.name, dietary, cancel_key_hash: createHash("sha256").update(key).digest() })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id: r.id, key, path: `/bookings/${key}/cancel` };
}

const allBookings = () => owner.selectFrom("bookings").selectAll().orderBy("id").execute();
const bookingRow = (id: number) => owner.selectFrom("bookings").selectAll().where("id", "=", id).executeTakeFirstOrThrow();
const liveOn = async (seminarId: number) =>
  Number((await owner.selectFrom("bookings").select((b) => b.fn.countAll<number>().as("n")).where("seminar_id", "=", seminarId).where("cancelled_at", "is", null).executeTakeFirstOrThrow()).n);

const offersCancel = (html: string) => /<main>.*<form method="post">.*Yes, cancel my place<\/button><\/form>/.test(html);

beforeAll(async () => {
  owner = ownerDb();
  // Enough connections for the simultaneous confirmations to meet in the database.
  app = createDb(inject("appUrl"), { max: 16 });
  hash = await teamHash(owner, PASSWORD);
  await emptyDatabase(owner);
  server = await startServer();
});
afterAll(async () => {
  await server?.stop();
  await app?.destroy();
  await owner?.destroy();
});

describe("A5: opening the link", () => {
  it("A5: S-03.01.01 #1, #2, S-03.01.02 #1, #2: opening the link needs no account and changes nothing, signed out and signed in as someone else; it asks the question with the booked name", async () => {
    const s = await addSeminar({ seminar_date: "2027-03-04", start_time: "13:30" });
    const person = await addAccount("Helen Cho");
    const booking = await addBooking(s.id, person, "No nuts");
    // The name is the one copied onto the booking: a later change of the account's name is not shown.
    await owner.updateTable("accounts").set({ name: "Helen Cho-Smith" }).where("id", "=", person.id).execute();
    const other = await addAccount("Tom Okafor");
    const signedIn = new Browser(server.url);
    await signedIn.signIn(other.address, PASSWORD);
    const before = await allBookings();
    for (const [who, b] of [["signed out", new Browser(server.url)], ["someone else", signedIn]] as const) {
      for (let i = 0; i < 2; i++) {
        const r = await b.get(booking.path);
        expect(r.status, who).toBe(200);
        expect(r.html, who).toContain(`<p>Cancel the place for Helen Cho at ${s.title} on Thursday 4 March 2027 at 13:30?</p>`);
        expect(offersCancel(r.html), who).toBe(true);
        expect(messageText(r.html), who).toEqual([]);
        expect(r.html, who).toContain("<title>Cancel - Staff Development Seminars</title>");
        expect(r.html, who).toContain("<h1>Cancel a place</h1>");
        // A21: nothing of the booking but what the question says: no dietary text, address or account.
        expect(r.html, who).not.toContain("No nuts");
        expect(r.html, who).not.toContain(person.address);
        expect(r.html, who).not.toContain("Helen Cho-Smith");
      }
    }
    expect(await allBookings()).toEqual(before);
  });
});

/** Runs the cancel page's loader as a request would. */
async function runLoader(key: string, now = Temporal.Now.instant()) {
  const context = new RouterContextProvider();
  context.set(servicesContext, { db: app } as unknown as Services);
  context.set(requestContext, { now, settings: await readSettings(app), account: null, formToken: "tok" } as unknown as RequestState);
  return loader({ context, request: new Request(`http://localhost/bookings/${key}/cancel`), params: { key } } as unknown as Parameters<typeof loader>[0]);
}

describe("A21: the cancel page's loader", () => {
  it("A21: S-03.01.02 #1, #2: the loader gives only the question and the form token: no dietary text, address, account or booking number", async () => {
    const s = await addSeminar({ seminar_date: "2027-03-04", start_time: "13:30" });
    const person = await addAccount("Helen Cho");
    const booking = await addBooking(s.id, person, "Secret dietary");
    const data = await runLoader(booking.key, Temporal.Instant.from("2027-03-01T12:00:00Z"));
    expect(data).toEqual({ kind: "question", question: `Cancel the place for Helen Cho at ${s.title} on Thursday 4 March 2027 at 13:30?`, formToken: "tok" });
    expect(JSON.stringify(data)).not.toMatch(/Secret dietary|example\.org|"id"|seminar_id|account/);
    expect(await runLoader("nothing")).toEqual({ kind: "not-found" });
  });
});

describe("A5: confirming", () => {
  it("A1: A5: QR-07: S-03.01.03 #1, #2, S-03.01.05 #1: confirming on the seminar's own date sets the cancellation moment once and changes nothing else", async () => {
    const s = await addSeminar({ seminar_date: inDays(0) });
    const person = await addAccount();
    const booking = await addBooking(s.id, person, "Vegetarian");
    const others = await allBookings();
    const before = await bookingRow(booking.id);
    const b = new Browser(server.url);
    await b.open(booking.path);
    const t0 = Date.now();
    const r = await b.post(booking.path, {});
    const t1 = Date.now();
    expect(r.status).toBe(200);
    expect(messageText(r.html)).toEqual([cancelledMessage(s.title)]);
    expect(offersCancel(r.html)).toBe(false);
    const after = await bookingRow(booking.id);
    expect({ ...after, cancelled_at: null }).toEqual(before);
    expect(after.cancelled_at).not.toBeNull();
    expect(after.cancelled_at!.getTime()).toBeGreaterThanOrEqual(t0 - 1000);
    expect(after.cancelled_at!.getTime()).toBeLessThanOrEqual(t1 + 1000);
    // Every other booking is as it was.
    expect((await allBookings()).filter((x) => x.id !== booking.id)).toEqual(others.filter((x) => x.id !== booking.id));
    // Confirming again (the form opened earlier, posted again): not found, and the moment stays.
    const again = await b.post(booking.path, {});
    expect(messageText(again.html)).toEqual([BOOKING_NOT_FOUND]);
    expect(await bookingRow(booking.id)).toEqual(after);
  });

  it("A5: QR-13: simultaneous confirmations of one booking cancel it once; the others find nothing to cancel", async () => {
    const s = await addSeminar();
    const person = await addAccount();
    const booking = await addBooking(s.id, person);
    const now = Temporal.Now.instant();
    const outcomes = await Promise.all(Array.from({ length: 12 }, () => cancelBooking(app, booking.key, now, "Europe/London")));
    expect(outcomes.filter((o) => o.kind === "cancelled")).toHaveLength(1);
    expect(outcomes.filter((o) => o.kind === "not-found")).toHaveLength(11);
    // The moment read in the request (stored to the microsecond, read back to the millisecond).
    expect(Math.abs((await bookingRow(booking.id)).cancelled_at!.getTime() - now.epochMilliseconds)).toBeLessThanOrEqual(1);
  });

  // Review finding #151: the test above passes without the lock when the confirmations happen not to overlap. Here they
  // always do: the booking's row is held while two confirmations start, and let go only once both are waiting for it.
  it("A5: QR-13: two confirmations that meet while the booking is held: one cancels, the other then finds nothing to cancel", async () => {
    const s = await addSeminar();
    const person = await addAccount();
    const booking = await addBooking(s.id, person);
    const now = Temporal.Now.instant();
    const waiting = async () => Number((await sql<{ n: string }>`SELECT count(*) AS n FROM pg_locks WHERE NOT granted`.execute(owner)).rows[0]!.n);
    let outcomes: Promise<CancelOutcome[]> | undefined;
    await owner.transaction().execute(async (trx) => {
      await trx.selectFrom("bookings").select("id").where("id", "=", booking.id).forUpdate().execute();
      outcomes = Promise.all([cancelBooking(app, booking.key, now, "Europe/London"), cancelBooking(app, booking.key, now, "Europe/London")]);
      for (let i = 0; (await waiting()) < 2; i++) {
        if (i === 100) throw new Error("the two confirmations did not both wait for the booking's row");
        await new Promise((r) => setTimeout(r, 20));
      }
    });
    expect((await outcomes!).map((o) => o.kind).sort()).toEqual(["cancelled", "not-found"]);
  });

  it("A5: QR-13: simultaneous confirmations through the page: one says cancelled, the others not found", async () => {
    const s = await addSeminar();
    const person = await addAccount();
    const booking = await addBooking(s.id, person);
    const b = new Browser(server.url);
    await b.open(booking.path);
    const replies = await Promise.all(Array.from({ length: 6 }, () => b.post(booking.path, {})));
    const said = replies.flatMap((r) => messageText(r.html));
    expect(said.filter((m) => m === cancelledMessage(s.title))).toHaveLength(1);
    expect(said.filter((m) => m === BOOKING_NOT_FOUND)).toHaveLength(5);
    expect(await liveOn(s.id)).toBe(0);
  });

  it("A5: S-03.01.03 #4a, #5, S-02.01.03 #4a, S-02.02.04 #2: the place stops counting at once: the list shows it free, and the person can book again", async () => {
    const s = await addSeminar({ capacity: 2 });
    const person = await addAccount();
    const booking = await addBooking(s.id, person);
    const row = (html: string) => new RegExp(`<td>${s.title}</td><td>[^<]*</td><td>([^<]*)</td>`).exec(html)?.[1];
    const b = new Browser(server.url);
    expect(row((await b.get("/")).html)).toBe("1 left");
    await b.open(booking.path);
    await b.post(booking.path, {});
    expect(row((await b.get("/")).html)).toBe("2 left");
    expect(await liveOn(s.id)).toBe(0);
    // The same account books the seminar again (S-02.02.04 #2).
    await b.signIn(person.address, PASSWORD);
    await b.open(`/seminars/${s.id}/book`);
    const booked = await b.post(`/seminars/${s.id}/book`, { dietary: "" });
    expect(messageText(booked.html)[0]).toMatch(/^Thank you, your place is booked\./);
    expect(await liveOn(s.id)).toBe(1);
  });
});

// ---- No mail on cancelling ----

describe("A6: no mail on cancelling", () => {
  it("A6: S-03.01.03 #3: cancelling by the mail's link sends no mail to the person", async () => {
    const s = await addSeminar();
    const person = await addAccount("Ruth Evans");
    const b = new Browser(server.url);
    await b.signIn(person.address, PASSWORD);
    await b.open(`/seminars/${s.id}/book`);
    await b.post(`/seminars/${s.id}/book`, { dietary: "" });
    expect(await untilMailsTo(person.address, 1)).toHaveLength(1);
    // The link is the one the confirmation mail gives.
    const path = await cancelPathIn(person.address);
    await b.open(path);
    const r = await b.post(path, {});
    expect(messageText(r.html)).toEqual([cancelledMessage(s.title)]);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await mailsTo(person.address)).toHaveLength(1);
  });
});

// ---- Every other case, by GET and by POST alike ----

type Case = { path: string; message: string; seminarId: number };
/** Each case's booking, made fresh for the case. */
const CASES: Record<string, () => Promise<Case>> = {
  unknown: async () => {
    const s = await addSeminar();
    return { path: `/bookings/${randomBytes(32).toString("base64url")}/cancel`, message: BOOKING_NOT_FOUND, seminarId: s.id };
  },
  // S-03.01.04 #4 (convention): a key with something after it, or before it, is not that key.
  malformed: async () => {
    const s = await addSeminar();
    const b = await addBooking(s.id, await addAccount());
    return { path: `/bookings/${b.key}abc/cancel`, message: BOOKING_NOT_FOUND, seminarId: s.id };
  },
  "malformed, short": async () => {
    const s = await addSeminar();
    await addBooking(s.id, await addAccount());
    return { path: "/bookings/1/cancel", message: BOOKING_NOT_FOUND, seminarId: s.id };
  },
  "malformed, leading space": async () => {
    const s = await addSeminar();
    const b = await addBooking(s.id, await addAccount());
    return { path: `/bookings/%20${b.key}/cancel`, message: BOOKING_NOT_FOUND, seminarId: s.id };
  },
  "already cancelled": async () => {
    const s = await addSeminar();
    const b = await addBooking(s.id, await addAccount());
    await owner.updateTable("bookings").set({ cancelled_at: sql`now()` }).where("id", "=", b.id).execute();
    return { path: b.path, message: BOOKING_NOT_FOUND, seminarId: s.id };
  },
  "seminar removed": async () => {
    const s = await addSeminar({}, { removed: true });
    const b = await addBooking(s.id, await addAccount());
    return { path: b.path, message: BOOKING_NOT_FOUND, seminarId: s.id };
  },
  "date passed": async () => {
    const s = await addSeminar({ seminar_date: inDays(-1) });
    const b = await addBooking(s.id, await addAccount());
    return { path: b.path, message: SEMINAR_TAKEN_PLACE, seminarId: s.id };
  },
  "date passed long ago": async () => {
    const s = await addSeminar({ seminar_date: inDays(-400) });
    const b = await addBooking(s.id, await addAccount());
    return { path: b.path, message: SEMINAR_TAKEN_PLACE, seminarId: s.id };
  },
};

// Top-level, so its cases are cited by their base name.
it.each(Object.keys(CASES))("A5: S-03.01.04 #1, #2, #3, S-03.01.05 #2: every other case changes nothing and shows its message, on opening and on confirming alike[%s]", async (name) => {
  const c = await CASES[name]!();
  const before = await allBookings();
  const b = new Browser(server.url);
  const opened = await b.open(c.path);
  expect(opened.status).toBe(200);
  expect(messageText(opened.html)).toEqual([c.message]);
  expect(offersCancel(opened.html)).toBe(false);
  expect(opened.html).toContain("<h1>Cancel a place</h1>");
  // A form opened earlier, posted now: a token the browser holds (the sign-in page's form carries it).
  await b.open("/sign-in");
  const confirmed = await b.post(c.path, {});
  expect(confirmed.status).toBe(200);
  expect(messageText(confirmed.html)).toEqual([c.message]);
  expect(await allBookings()).toEqual(before);
});

describe("A10: the cancel form", () => {
  it("A10: QR-20: S-03.01.01 #5: a confirmation without its form token, or from another origin, cancels nothing", async () => {
    const s = await addSeminar();
    const booking = await addBooking(s.id, await addAccount());
    const b = new Browser(server.url);
    await b.open(booking.path);
    for (const token of [null, "", "not-the-token"]) {
      const r = await b.post(booking.path, {}, { token });
      expect([r.status, r.location], `token ${token}`).toEqual([303, booking.path]);
    }
    await b.open(booking.path);
    const foreign = await b.post(booking.path, {}, { origin: "https://example.com" });
    expect([400, 403]).toContain(foreign.status);
    expect(await liveOn(s.id)).toBe(1);
  });
});

describe("A15: the key is not logged", () => {
  it("A15: QR-09: opening, confirming, a refused post and a cancelled link put no key in the server's output", async () => {
    const s = await addSeminar();
    const booking = await addBooking(s.id, await addAccount());
    const b = new Browser(server.url);
    await b.open(booking.path);
    await b.post(booking.path, {}, { token: null });
    await b.open(booking.path);
    await b.post(booking.path, {});
    await b.get(booking.path);
    await b.get(`/bookings/${booking.key}/cancel.data`);
    expect(server.output()).not.toContain(booking.key);
  });

  it("A15: QR-11: when the database cannot be reached, the link answers with an error page and the key is not in the server's output", async () => {
    const closed = await freePort();
    const down = await startServer({ DATABASE_URL: `postgres://nobody:nothing@127.0.0.1:${closed}/none`, LOG_LEVEL: "debug" });
    try {
      const key = randomBytes(32).toString("base64url");
      const r = await fetch(`${down.url}/bookings/${key}/cancel`, { redirect: "manual" });
      expect(r.status).toBeGreaterThanOrEqual(500);
      const p = await fetch(`${down.url}/bookings/${key}/cancel`, {
        method: "POST",
        redirect: "manual",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: down.url },
        body: "form_token=x",
      });
      // Without a session the token check comes before any read: refused, or the error page.
      expect([303, 500, 503]).toContain(p.status);
      // The failure is logged (so the output was there to look in), without the key.
      expect(down.output()).toMatch(/ECONNREFUSED|connect/);
      expect(down.output()).not.toContain(key);
    } finally {
      await down.stop();
    }
  });
});
