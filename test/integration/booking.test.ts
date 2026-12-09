import { createHash, randomBytes } from "node:crypto";
import { request as httpRequest } from "node:http";
import { sql } from "kysely";
import { RouterContextProvider } from "react-router";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requestContext, servicesContext, type RequestState } from "../../app/context.ts";
import { createDb, type Database } from "../../app/db/index.ts";
import { todayAt } from "../../app/domain/dates.ts";
import { bookedMailFailed, bookedMailSent } from "../../app/domain/wording.ts";
import { loader } from "../../app/routes/book.tsx";
import { bookAndConfirm, bookPlace, type BookingOutcome } from "../../app/services/bookings.ts";
import type { Services } from "../../app/services/index.ts";
import { readSettings } from "../../app/services/settings.ts";
import { Browser, messageText } from "./client.ts";
import { mailsNaming, rawMail } from "./mail.ts";
import { emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { freePort, startServer, type RunningServer } from "./server.ts";
import { inject } from "vitest";

// Booking a place and its confirmation mail, against PostgreSQL and the mail catcher (Mailpit): the booking service
// as the application's role (A4, A7), the page through the built server (A6, A9, A21), the mail transport (A20) and
// the test-only route (A14).

let owner: Database;
let app: Database;
const PASSWORD = "sem-2-w4-password";
let hash: string;
/** The accounts of this file: address -> id. */
const accounts = new Map<string, number>();

/** A name no other test or run uses; letters and digits only, so the mail catcher's search finds it whole. */
const unique = (what: string) => `sem2w4${what}${randomBytes(5).toString("hex")}`;

/** The site's today (the server reads the real clock), and a date `days` after it. */
const inDays = (days: number) => todayAt(Temporal.Now.instant(), "Europe/London").add({ days }).toString();

async function addAccount(name = "Person"): Promise<{ id: number; address: string; name: string }> {
  const address = `${unique("p")}@example.org`;
  const r = await owner.insertInto("accounts").values({ email: address, password_hash: hash, name }).returning("id").executeTakeFirstOrThrow();
  accounts.set(address, r.id);
  return { id: r.id, address, name };
}

type SeminarValues = { title?: string; seminar_date?: string; start_time?: string; room?: string; capacity?: number; description?: string | null };
async function addSeminar(values: SeminarValues = {}, more: { removed?: boolean } = {}): Promise<{ id: number; title: string }> {
  const title = values.title ?? unique("seminar");
  const r = await owner
    .insertInto("seminars")
    .values({ seminar_date: inDays(7), start_time: "10:00", room: "Room 1", capacity: 20, ...values, title, removed_at: more.removed ? sql`now()` : null })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id: r.id, title };
}

/** `n` live bookings on the seminar, by new accounts. */
async function fill(seminarId: number, n: number, dietary = ""): Promise<void> {
  for (let i = 0; i < n; i++) {
    const a = await addAccount();
    await owner.insertInto("bookings").values({ seminar_id: seminarId, account_id: a.id, name: a.name, dietary, cancel_key_hash: randomBytes(32) }).execute();
  }
}

const allBookings = () => owner.selectFrom("bookings").selectAll().orderBy("id").execute();
const liveOn = async (seminarId: number) =>
  Number((await owner.selectFrom("bookings").select((b) => b.fn.countAll<number>().as("n")).where("seminar_id", "=", seminarId).where("cancelled_at", "is", null).executeTakeFirstOrThrow()).n);

beforeAll(async () => {
  owner = ownerDb();
  // Enough connections for the simultaneous requests to meet in the database.
  app = createDb(inject("appUrl"), { max: 16 });
  hash = await teamHash(owner, PASSWORD);
  await emptyDatabase(owner);
});
afterAll(async () => {
  await app?.destroy();
  await owner?.destroy();
});

const request = (seminarId: number, accountId: number, dietary: unknown = "") => ({ seminarId, accountId, dietary, closeHour: 17, zoneSetting: "Europe/London" });

describe("A4: booking, as the application's role", () => {
  it("A4: QR-03: simultaneous bookings for the last place store one, and the seminar never holds more than its capacity", async () => {
    const s = await addSeminar({ capacity: 3 });
    await fill(s.id, 2);
    const people = await Promise.all(Array.from({ length: 10 }, () => addAccount()));
    const outcomes = await Promise.all(people.map((p) => bookPlace(app, request(s.id, p.id))));
    expect(outcomes.filter((o) => o.kind === "booked")).toHaveLength(1);
    expect(outcomes.filter((o) => o.kind === "full")).toHaveLength(9);
    expect(await liveOn(s.id)).toBe(3);
  });

  it("A4: QR-03: many simultaneous bookings on an empty seminar store exactly its capacity", async () => {
    const s = await addSeminar({ capacity: 5 });
    const people = await Promise.all(Array.from({ length: 14 }, () => addAccount()));
    const outcomes = await Promise.all(people.map((p) => bookPlace(app, request(s.id, p.id))));
    expect(outcomes.filter((o) => o.kind === "booked")).toHaveLength(5);
    expect(outcomes.filter((o) => o.kind === "full")).toHaveLength(9);
    expect(await liveOn(s.id)).toBe(5);
  });

  it("A4: QR-04: simultaneous submissions by one account store one booking; the others are told it already has a place", async () => {
    const s = await addSeminar();
    const p = await addAccount();
    const outcomes = await Promise.all(Array.from({ length: 8 }, () => bookPlace(app, request(s.id, p.id))));
    expect(outcomes.filter((o) => o.kind === "booked")).toHaveLength(1);
    expect(outcomes.filter((o) => o.kind === "already-booked")).toHaveLength(7);
    expect(await liveOn(s.id)).toBe(1);
  });

  it("A4: S-02.02.08 #1, #2, S-02.02.07 #2, #3a, #4, QR-05: what is stored: the account, a copy of its name, the dietary text trimmed and cut, the key's hash and the moment", async () => {
    const s = await addSeminar();
    const p = await addAccount("Ruth Evans");
    const moment = Temporal.Instant.from("2026-12-08T10:15:30.123Z");
    const outcome = (await bookPlace(app, request(s.id, p.id, `  \n${"é".repeat(150)}${"🥦".repeat(60)}\t `), () => moment)) as Extract<BookingOutcome, { kind: "booked" }>;
    expect(outcome.kind).toBe("booked");
    const [row] = await owner.selectFrom("bookings").selectAll().where("id", "=", outcome.bookingId).execute();
    expect(row).toMatchObject({ seminar_id: s.id, account_id: p.id, name: "Ruth Evans", cancelled_at: null });
    expect(row!.dietary).toBe("é".repeat(150) + "🥦".repeat(50));
    expect(row!.created_at.toISOString()).toBe("2026-12-08T10:15:30.123Z");
    // DR-07: 256 random bits; only the SHA-256 of the key is stored.
    expect(Buffer.from(outcome.key, "base64url")).toHaveLength(32);
    expect(row!.cancel_key_hash.equals(createHash("sha256").update(outcome.key).digest())).toBe(true);
    expect(JSON.stringify(row)).not.toContain(outcome.key);
    // S-02.02.07 #1: no dietary text is empty text.
    const other = await addAccount();
    const empty = (await bookPlace(app, request(s.id, other.id, null))) as Extract<BookingOutcome, { kind: "booked" }>;
    expect((await owner.selectFrom("bookings").select("dietary").where("id", "=", empty.bookingId).executeTakeFirstOrThrow()).dietary).toBe("");
  });

  it("A4: S-02.03.02 #3: the name is copied at booking: a later change of the account's name leaves the booking's", async () => {
    const s = await addSeminar();
    const p = await addAccount("Before");
    const outcome = (await bookPlace(app, request(s.id, p.id))) as Extract<BookingOutcome, { kind: "booked" }>;
    await owner.updateTable("accounts").set({ name: "After" }).where("id", "=", p.id).execute();
    expect((await owner.selectFrom("bookings").select("name").where("id", "=", outcome.bookingId).executeTakeFirstOrThrow()).name).toBe("Before");
  });

  it("A4: S-02.02.03 #4, S-02.02.04 #1a, S-02.02.05 #1a, #1b, A7: refusals (closed, already booked, full, removed, unknown) change nothing", async () => {
    const open = await addSeminar({ capacity: 2 });
    const holder = await addAccount();
    await bookPlace(app, request(open.id, holder.id));
    await fill(open.id, 1);
    const today = await addSeminar({ seminar_date: inDays(0) });
    const removed = await addSeminar({}, { removed: true });
    const p = await addAccount();
    const before = await allBookings();
    expect((await bookPlace(app, request(today.id, p.id))).kind).toBe("closed");
    expect((await bookPlace(app, request(open.id, holder.id))).kind).toBe("already-booked");
    // At its capacity, not above it: refused (B-09).
    expect(await liveOn(open.id)).toBe(2);
    expect((await bookPlace(app, request(open.id, p.id))).kind).toBe("full");
    expect((await bookPlace(app, request(removed.id, p.id))).kind).toBe("not-offered");
    expect((await bookPlace(app, request(2_000_000_000, p.id))).kind).toBe("not-offered");
    expect(await allBookings()).toEqual(before);
  });

  it("A4: S-02.02.03 #1, #4: the deadline is judged on the moment read after the seminar's lock", async () => {
    const s = await addSeminar({ seminar_date: "2027-01-20" });
    const p = await addAccount();
    // The lock is held elsewhere; the booking waits for it and reads the clock only then.
    let clockRead = false;
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    const other = owner.transaction().execute(async (trx) => {
      await trx.selectFrom("seminars").select("id").where("id", "=", s.id).forUpdate().execute();
      locked();
      await held;
    });
    await isLocked;
    const booking = bookPlace(app, request(s.id, p.id), () => {
      clockRead = true;
      return Temporal.Instant.from("2027-01-19T17:00:00Z");
    });
    await new Promise((r) => setTimeout(r, 300));
    expect(clockRead).toBe(false);
    release();
    await other;
    expect((await booking).kind).toBe("closed");
    expect(clockRead).toBe(true);
    expect((await bookPlace(app, request(s.id, p.id), () => Temporal.Instant.from("2027-01-19T16:59:59Z"))).kind).toBe("booked");
  });

  it("A4: S-02.02.04 #2, #3: a cancelled booking does not count: the account books again, a new booking; the rule is per account", async () => {
    const s = await addSeminar();
    const p = await addAccount("Same Name");
    const twin = await addAccount("Same Name");
    const first = (await bookPlace(app, request(s.id, p.id))) as Extract<BookingOutcome, { kind: "booked" }>;
    expect((await bookPlace(app, request(s.id, twin.id))).kind).toBe("booked");
    await owner.updateTable("bookings").set({ cancelled_at: sql`now()` }).where("id", "=", first.bookingId).execute();
    const again = (await bookPlace(app, request(s.id, p.id))) as Extract<BookingOutcome, { kind: "booked" }>;
    expect(again.kind).toBe("booked");
    expect(again.bookingId).not.toBe(first.bookingId);
    expect(again.key).not.toBe(first.key);
  });
});

/** Runs the booking page's loader as a request would, with the services and settings of the database. */
async function runLoader(id: string, account: { id: number; name: string }) {
  const context = new RouterContextProvider();
  context.set(servicesContext, { db: app, config: { bookingCloseHour: 17 } } as unknown as Services);
  context.set(requestContext, { now: Temporal.Instant.from("2026-12-08T12:00:00Z"), settings: await readSettings(app), account, formToken: "tok" } as RequestState);
  return loader({ context, request: new Request(`http://localhost/seminars/${id}/book`), params: { id } } as unknown as Parameters<typeof loader>[0]);
}

describe("A21: the booking page's loader", () => {
  it("A21: S-02.02.02: the loader gives only what the page shows: no capacity, count, other bookings or dietary text", async () => {
    const s = await addSeminar({ title: "T", seminar_date: "2026-12-22", start_time: "15:00", room: "R", capacity: 4, description: "Line 1\nLine 2" });
    await fill(s.id, 1, "Secret dietary");
    const data = await runLoader(String(s.id), { id: 1, name: "Anna Berg" });
    expect(data).toEqual({
      title: "T",
      when: "Tuesday 22 December 2026 at 15:00, R",
      description: "Line 1\nLine 2",
      bookingFor: "Anna Berg",
      open: true,
      deadline: "Sign-up closes at 17:00 the day before.",
      formToken: "tok",
    });
    expect(JSON.stringify(data)).not.toMatch(/Secret dietary|Person/);
  });

  it("A2: QR-02: QR-06: S-02.02.03 #1, S-04.03.03 #1: the loader says closed from 17:00 on the day before, in the site's zone", async () => {
    const s = await addSeminar({ seminar_date: "2026-12-09" });
    // 12:00 UTC on 8 December is before 17:00 in London: open; in Tokyo it is 21:00: closed.
    expect((await runLoader(String(s.id), { id: 1, name: "A" })).open).toBe(true);
    await owner.updateTable("settings").set({ value: "Asia/Tokyo" }).where("name", "=", "timezone").execute();
    try {
      expect((await runLoader(String(s.id), { id: 1, name: "A" })).open).toBe(false);
    } finally {
      await owner.updateTable("settings").set({ value: "Europe/London" }).where("name", "=", "timezone").execute();
    }
  });
});

// ---- Through the server, with the mail catcher ----

/** Signs in as the account, opens the seminar's booking page and books with this dietary text. */
async function bookThroughPage(server: RunningServer, address: string, seminarId: number, dietary = "") {
  const b = new Browser(server.url);
  await b.signIn(address, PASSWORD);
  await b.open(`/seminars/${seminarId}/book`);
  return { browser: b, reply: await b.post(`/seminars/${seminarId}/book`, { dietary }) };
}


describe("the booking page and its mail, through the server", () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer();
  });
  afterAll(async () => {
    await server?.stop();
  });

  it("A6: S-02.03.01 #1, #2, #3, #4, S-02.03.02 #1-#4, S-02.02.08 #4, S-04.03.02 #1: one plain-text mail to the account, from mail_from, with the body and a cancel link whose key's hash is stored", async () => {
    const s = await addSeminar({ seminar_date: "2027-03-04", start_time: "13:30", room: "Arts Tower 4.12" });
    const p = await addAccount("Helen Cho");
    const { reply } = await bookThroughPage(server, p.address, s.id, "No nuts");
    expect(reply.status).toBe(200);
    expect(messageText(reply.html)).toEqual([bookedMailSent(p.address)]);
    const mails = await mailsNaming(s.title);
    expect(mails).toHaveLength(1);
    const mail = mails[0]!;
    expect(mail.To.map((t) => t.Address)).toEqual([p.address]);
    expect(mail.From).toMatchObject({ Name: "Staff Development", Address: "staffdev@example.org" });
    expect(mail.Subject).toBe(`Your place at: ${s.title}`);
    expect(mail.HTML).toBe("");
    const lines = mail.Text.replace(/\r\n/g, "\n").split("\n");
    expect(lines.slice(0, 9)).toEqual([
      "Dear Helen Cho,",
      "",
      "Thank you for signing up. Your place is booked:",
      "",
      `  ${s.title}`,
      "  Thursday 4 March 2027 at 13:30",
      "  Arts Tower 4.12",
      "",
      "If you can no longer come, please cancel so that someone else can have the place:",
    ]);
    expect(lines.slice(10, 12)).toEqual(["", "Staff Development"]);
    const link = new RegExp(`^${server.url}/bookings/([A-Za-z0-9_-]{43})/cancel$`).exec(lines[9]!);
    expect(link, lines[9]).not.toBeNull();
    const stored = await owner.selectFrom("bookings").select("cancel_key_hash").where("seminar_id", "=", s.id).executeTakeFirstOrThrow();
    expect(stored.cancel_key_hash.equals(createHash("sha256").update(link![1]!).digest())).toBe(true);
    expect(await rawMail(mail.ID)).toMatch(/^Content-Type: text\/plain; charset=utf-8/im);
  });

  it("A19: QR-01: QR-02: the organisation's values come from the configuration only: rows in the settings table that name them change nothing", async () => {
    const names = ["booking_close_hour", "BOOKING_CLOSE_HOUR", "close_hour", "closeHour", "bookingCloseHour", "signin_lock_minutes", "signin_max_failures", "lockout_minutes", "max_failed_logins", "client_window_minutes", "client_max_failures"];
    // A site zone in which it is now between 10:00 and 11:00, so that the configured closing hour (17) and a row's
    // (9) give different answers for a seminar tomorrow: the configuration says open, the row would say closed.
    const utcHour = Temporal.Now.instant().toZonedDateTimeISO("UTC").hour;
    let offset = (((10 - utcHour) % 24) + 24) % 24;
    if (offset > 14) offset -= 24;
    const zone = offset === 0 ? "Etc/GMT" : offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${-offset}`;
    const zoneBefore = await owner.selectFrom("settings").select("value").where("name", "=", "timezone").executeTakeFirstOrThrow();
    await owner.updateTable("settings").set({ value: zone }).where("name", "=", "timezone").execute();
    await owner.insertInto("settings").values(names.map((name) => ({ name, value: "9" }))).execute();
    try {
      expect(Temporal.Now.instant().toZonedDateTimeISO(zone).hour).toBe(10);
      // The team's snapshot holds its four settings and nothing else.
      expect(Object.keys(await readSettings(app)).sort()).toEqual(["contactEmail", "mailFrom", "siteName", "timezone"]);
      const s = await addSeminar({ seminar_date: todayAt(Temporal.Now.instant(), zone).add({ days: 1 }).toString() });
      const p = await addAccount();
      const b = new Browser(server.url);
      await b.signIn(p.address, PASSWORD);
      const page = await b.open(`/seminars/${s.id}/book`);
      expect(page.html).toContain("Sign-up closes at 17:00 the day before.");
      // The booking itself is decided by the configured hour: it is stored.
      const reply = await b.post(`/seminars/${s.id}/book`, { dietary: "" });
      expect(messageText(reply.html)).toEqual([bookedMailSent(p.address)]);
      expect(await liveOn(s.id)).toBe(1);
    } finally {
      await owner.deleteFrom("settings").where("name", "in", names).execute();
      await owner.updateTable("settings").set({ value: zoneBefore.value }).where("name", "=", "timezone").execute();
    }
  });

  it("A6: S-02.03.01 #4 (B-17): a subject with characters outside ASCII is encoded in the header and reads as typed", async () => {
    const word = unique("cafe");
    const s = await addSeminar({ title: `Café ☕ ${word}` });
    const p = await addAccount();
    await bookThroughPage(server, p.address, s.id);
    const [mail] = await mailsNaming(word);
    expect(mail!.Subject).toBe(`Your place at: Café ☕ ${word}`);
    const subjectHeader = /^Subject:.*(?:\r?\n[ \t].*)*/m.exec(await rawMail(mail!.ID))![0];
    expect(subjectHeader).toMatch(/=\?UTF-8\?/i);
    expect([...subjectHeader].every((c) => c.charCodeAt(0) < 128)).toBe(true);
  });

  it("A6: QR-16a, S-02.03.03 #1a, S-04.03.05 #3: a forged Host or X-Forwarded-Host does not reach the link", async () => {
    const s = await addSeminar();
    const p = await addAccount();
    const b = new Browser(server.url);
    await b.signIn(p.address, PASSWORD);
    await b.open(`/seminars/${s.id}/book`);
    const url = new URL(`/seminars/${s.id}/book`, server.url);
    const status = await new Promise<number>((resolve, reject) => {
      const body = new URLSearchParams({ dietary: "", form_token: b.lastToken! }).toString();
      const req = httpRequest(
        {
          host: url.hostname,
          port: url.port,
          path: url.pathname,
          method: "POST",
          headers: {
            Host: "evil.example.org",
            "X-Forwarded-Host": "evil.example.org",
            "X-Forwarded-Proto": "https",
            Origin: server.url,
            Cookie: [...b.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
            "Content-Type": "application/x-www-form-urlencoded",
            "Content-Length": Buffer.byteLength(body),
          },
        },
        (res) => {
          res.resume();
          res.on("end", () => resolve(res.statusCode ?? 0));
        },
      );
      req.on("error", reject);
      req.end(body);
    });
    expect(status).toBe(200);
    const [mail] = await mailsNaming(s.title);
    expect(mail!.Text).toContain(`${server.url}/bookings/`);
    expect(mail!.Text).not.toContain("evil.example.org");
  });

  it("A6: S-02.03.01 #5: no mail for a refused booking (already booked, full, closed)", async () => {
    const full = await addSeminar({ capacity: 1 });
    await fill(full.id, 1);
    const closed = await addSeminar({ seminar_date: inDays(0) });
    const mine = await addSeminar();
    const p = await addAccount();
    await bookPlace(app, request(mine.id, p.id));
    const a = await bookThroughPage(server, p.address, full.id);
    expect(messageText(a.reply.html)).toEqual(["Sorry, this seminar is full."]);
    const b = await bookThroughPage(server, p.address, mine.id);
    expect(messageText(b.reply.html)).toEqual(["You already have a place on this seminar."]);
    const c = await bookThroughPage(server, p.address, closed.id);
    expect(messageText(c.reply.html)).toEqual(["Sign-up for this seminar has closed."]);
    for (const s of [full, mine, closed]) expect(await mailsNaming(s.title, 1500), s.title).toEqual([]);
  });

  it("A9: S-02.02.01 #1a, #1b: a visitor is sent to sign in, and comes back to the booking of that seminar", async () => {
    const s = await addSeminar();
    const p = await addAccount();
    const b = new Browser(server.url);
    const asked = await b.get(`/seminars/${s.id}/book`);
    expect(asked.status).toBe(303);
    expect(asked.location).toBe(`/sign-in?next=${encodeURIComponent(`/seminars/${s.id}/book`)}`);
    const signedIn = await b.signIn(p.address, PASSWORD, `/seminars/${s.id}/book`);
    expect(signedIn.location).toBe(`/seminars/${s.id}/book`);
    const page = await b.get(signedIn.location!);
    expect(page.status).toBe(200);
    expect(page.html).toContain(`<h1>${s.title}</h1>`);
    expect(page.html).toContain("<title>Sign up - Staff Development Seminars</title>");
  });

  it("A9: S-02.02.01 #4 (B-05): a booking posted after the session ended is not made; after signing in the person is back on that seminar's page", async () => {
    const s = await addSeminar();
    const p = await addAccount();
    const b = new Browser(server.url);
    await b.signIn(p.address, PASSWORD);
    await b.open(`/seminars/${s.id}/book`);
    await owner.deleteFrom("sessions").execute();
    const r = await b.post(`/seminars/${s.id}/book`, { dietary: "lost" });
    expect(r.status).toBe(303);
    expect(r.location).toBe(`/sign-in?next=${encodeURIComponent(`/seminars/${s.id}/book`)}`);
    expect(await liveOn(s.id)).toBe(0);
    expect((await b.signIn(p.address, PASSWORD, `/seminars/${s.id}/book`)).location).toBe(`/seminars/${s.id}/book`);
  });

  it("A7: S-02.02.01 #2, #5: a number that names no offered seminar (unknown, removed, not a number) leads to the list, by GET and by POST", async () => {
    const removed = await addSeminar({}, { removed: true });
    const p = await addAccount();
    const b = new Browser(server.url);
    await b.signIn(p.address, PASSWORD);
    for (const id of ["2000000000", String(removed.id), `${removed.id}abc`, "0", "99999999999", "-1"]) {
      const g = await b.get(`/seminars/${id}/book`);
      expect([g.status, g.location], id).toEqual([302, "/"]);
    }
    await b.open("/");
    const post = await b.post(`/seminars/${removed.id}/book`, { dietary: "" });
    expect([post.status, post.location]).toEqual([302, "/"]);
    expect(await liveOn(removed.id)).toBe(0);
  });
});

describe("A6, A15, A20: when the relay fails or is not safe", () => {
  it("A6: the mail is sent only after the booking is committed: when it is sent, another connection already sees the booking", async () => {
    const s = await addSeminar();
    const p = await addAccount("Ruth Evans");
    const seenAtSend: number[] = [];
    const services = {
      db: app,
      config: { bookingCloseHour: 17, siteUrl: new URL("http://localhost:3000") },
      mailer: {
        async send() {
          // The owner's connection is not the booking's: it sees only what is committed.
          seenAtSend.push(await liveOn(s.id));
          return true;
        },
        close() {},
      },
    } as unknown as Pick<Services, "db" | "mailer" | "config">;
    const settings = { siteName: "", contactEmail: "", mailFrom: "Staff Development <staffdev@example.org>", timezone: "Europe/London" };
    const r = await bookAndConfirm(services, { seminarId: s.id, accountId: p.id, dietary: "" }, settings);
    expect(r).toMatchObject({ kind: "booked", mailSent: true });
    expect(seenAtSend).toEqual([1]);
  });

  it("A6: QR-09, S-02.03.04 #2, #3a (B-13): a failing relay: the page says the mail was not sent, and the failure is logged without the mail", async () => {
    const closedPort = await freePort();
    const server = await startServer({ SMTP_PORT: String(closedPort) });
    try {
      const s = await addSeminar();
      const p = await addAccount("Tom Okafor");
      const { reply } = await bookThroughPage(server, p.address, s.id);
      expect(messageText(reply.html)).toEqual([bookedMailFailed(p.address)]);
      expect(reply.html).not.toContain("A confirmation has been sent");
      // Whether the booking stands when its mail failed is a gap (S-02.03.04 #1, QR-10, #118): no test pins it.
      const lines = server.output().split("\n").filter((l) => l.includes("the confirmation mail could not be sent"));
      expect(lines).toHaveLength(1);
      expect(JSON.parse(lines[0]!)).toMatchObject({ level: 50, bookingId: expect.any(Number), seminarId: s.id, error: { code: expect.any(String) } });
      // A15: no mail text and no key in the log.
      expect(server.output()).not.toMatch(/\/bookings\/|Dear |Thank you for signing up/);
    } finally {
      await server.stop();
    }
  });

  it("A20: QR-15: a relay without STARTTLS is refused while TLS is required: no mail, and the page says so", async () => {
    const server = await startServer({ SMTP_REQUIRE_TLS: "on", SMTP_REQUIRE_AUTH: "off" });
    try {
      const s = await addSeminar();
      const p = await addAccount();
      const { reply } = await bookThroughPage(server, p.address, s.id);
      expect(messageText(reply.html)).toEqual([bookedMailFailed(p.address)]);
      expect(await mailsNaming(s.title, 1500)).toEqual([]);
      expect(server.output()).toContain("the confirmation mail could not be sent");
    } finally {
      await server.stop();
    }
  });

  it("A20: QR-15: a relay that does not take the credentials is refused while sign-in to the relay is required", async () => {
    const server = await startServer({ SMTP_REQUIRE_TLS: "off", SMTP_REQUIRE_AUTH: "on", SMTP_USER: "sem-2-w4", SMTP_PASSWORD: "not-a-secret" });
    try {
      const s = await addSeminar();
      const p = await addAccount();
      const { reply } = await bookThroughPage(server, p.address, s.id);
      expect(messageText(reply.html)).toEqual([bookedMailFailed(p.address)]);
      expect(await mailsNaming(s.title, 1500)).toEqual([]);
      // The password is not logged (A15).
      expect(server.output()).not.toContain("not-a-secret");
    } finally {
      await server.stop();
    }
  });
});

describe("A14: the test-only route that stores bookings", () => {
  beforeEach(async () => {
    await owner.deleteFrom("sessions").execute();
  });

  it("A14: QR-16b: without APP_ENV=test the route does not exist and stores nothing", async () => {
    const server = await startServer({ APP_ENV: undefined });
    try {
      const s = await addSeminar();
      const p = await addAccount();
      // The route answers exactly as an address that names no page does.
      const send = (path: string, method: string) =>
        fetch(`${server.url}${path}`, {
          method,
          headers: method === "POST" ? { "Content-Type": "application/json" } : {},
          body: method === "POST" ? JSON.stringify({ seminarTitle: s.title, accountAddress: p.address }) : undefined,
          redirect: "manual",
        });
      for (const method of ["POST", "GET"]) {
        const res = await send("/__test/bookings", method);
        const nowhere = await send("/__test-no-such-route", method);
        expect(res.status, method).toBe(nowhere.status);
        expect(res.headers.get("Location"), method).toBe(nowhere.headers.get("Location")?.replace("/__test-no-such-route", "/__test/bookings") ?? null);
      }
      expect((await send("/__test/bookings", "GET")).status).toBe(404);
      expect(await liveOn(s.id)).toBe(0);
      expect(server.output()).not.toContain("test-only routes");
    } finally {
      await server.stop();
    }
  });

  it("A14: DR-15: with APP_ENV=test the route stores a live booking past the capacity, sends no mail and answers with no body", async () => {
    const server = await startServer({ APP_ENV: "test" });
    try {
      const s = await addSeminar({ capacity: 1 });
      await fill(s.id, 1);
      const p = await addAccount("Helen Cho");
      const post = (body: unknown) =>
        fetch(`${server.url}/__test/bookings`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const first = await post({ seminarTitle: s.title, accountAddress: p.address.toUpperCase() });
      expect(first.status).toBe(201);
      expect(await first.text()).toBe("");
      const again = await post({ seminarTitle: s.title, accountAddress: p.address });
      expect(again.status).toBe(200);
      expect(await again.text()).toBe("");
      expect(await liveOn(s.id)).toBe(2);
      const row = await owner.selectFrom("bookings").selectAll().where("account_id", "=", p.id).executeTakeFirstOrThrow();
      expect(row).toMatchObject({ seminar_id: s.id, name: "Helen Cho", dietary: "", cancelled_at: null });
      expect(row.cancel_key_hash).toHaveLength(32);
      expect((await post({ seminarTitle: unique("none"), accountAddress: p.address })).status).toBe(422);
      expect((await post({ seminarTitle: s.title })).status).toBe(422);
      expect(await mailsNaming(s.title, 1500)).toEqual([]);
    } finally {
      await server.stop();
    }
  });
});

// The closing hour is 17 in every other test here, the default; these start the server with another, so that only
// the configured value, carried by the booking page to the rule, gives the answer expected.
describe("A19: QR-02: the configured closing hour, through the booking page", () => {
  /** A fixed-offset zone in which it is now between 10:00 and 11:00. */
  function zoneAtTen(): string {
    const utcHour = Temporal.Now.instant().toZonedDateTimeISO("UTC").hour;
    let offset = (((10 - utcHour) % 24) + 24) % 24;
    if (offset > 14) offset -= 24;
    return offset === 0 ? "Etc/GMT" : offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${-offset}`;
  }

  it("A19: QR-02: S-02.02.03 #1, #4: with BOOKING_CLOSE_HOUR 10, a seminar tomorrow is closed at 10:00 today; with 11 it is still open", async () => {
    const zone = zoneAtTen();
    const zoneBefore = await owner.selectFrom("settings").select("value").where("name", "=", "timezone").executeTakeFirstOrThrow();
    await owner.updateTable("settings").set({ value: zone }).where("name", "=", "timezone").execute();
    try {
      expect(Temporal.Now.instant().toZonedDateTimeISO(zone).hour).toBe(10);
      const tomorrow = todayAt(Temporal.Now.instant(), zone).add({ days: 1 }).toString();
      for (const [hour, open] of [["10", false], ["11", true]] as const) {
        const server = await startServer({ BOOKING_CLOSE_HOUR: hour });
        try {
          const s = await addSeminar({ seminar_date: tomorrow });
          const p = await addAccount();
          const b = new Browser(server.url);
          await b.signIn(p.address, PASSWORD);
          const page = await b.open(`/seminars/${s.id}/book`);
          // Open, the page names the configured hour; closed, it says so instead of offering the form.
          expect(messageText(page.html)).toEqual(open ? [] : ["Sign-up for this seminar has closed."]);
          if (open) expect(page.html).toContain(`Sign-up closes at ${hour}:00 the day before.`);
          const reply = await b.post(`/seminars/${s.id}/book`, { dietary: "" });
          expect(messageText(reply.html)).toEqual(open ? [bookedMailSent(p.address)] : ["Sign-up for this seminar has closed."]);
          expect(await liveOn(s.id)).toBe(open ? 1 : 0);
        } finally {
          await server.stop();
        }
      }
    } finally {
      await owner.updateTable("settings").set({ value: zoneBefore.value }).where("name", "=", "timezone").execute();
    }
  });
});
