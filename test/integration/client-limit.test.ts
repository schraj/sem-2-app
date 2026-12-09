import { Writable } from "node:stream";
import { sql } from "kysely";
import type pg from "pg";
import { pino } from "pino";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { createDb, createPool, type Database } from "../../app/db/index.ts";
import { signInFromClient } from "../../app/services/accounts.ts";
import { createClientLimit, type ClientLimitFigures } from "../../app/services/client-limit.ts";
import { createPasswordChecker, type PasswordChecker } from "../../app/services/passwords.ts";
import { Browser } from "./client.ts";
import { emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { startServer, type RunningServer } from "./server.ts";

// A12 and A3's order through the sign-in service, against PostgreSQL as the application's role, with small figures
// given to the service directly; then TRUST_PROXY through the running server.

const ANNA = "sem-2-w2-anna@example.org";
const PASSWORD = "bergen22";
/** The per-account figures: legacy's, or high enough that the per-account lockout never acts first. */
const LEGACY = { maxFailures: 5, lockMinutes: 15 };
const UNLOCKED = { maxFailures: 1000, lockMinutes: 15 };
const T0 = Temporal.Instant.from("2026-12-08T10:00:00Z");

let owner: Database;
let pool: pg.Pool;
let app: Database;
let anna: number;
let annaHash: string;
const lines: string[] = [];
const log = pino(
  { level: "info" },
  new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  }),
);

/** A password checker that records how many passwords it checked and how many checks it spent without an account. */
function countingChecker(): PasswordChecker & { checked: number; spent: number } {
  const real = createPasswordChecker();
  const c = {
    checked: 0,
    spent: 0,
    check: (typed: string, hash: string) => {
      c.checked++;
      return real.check(typed, hash);
    },
    spendOneCheck: (typed: string) => {
      c.spent++;
      return real.spendOneCheck(typed);
    },
  };
  return c;
}

const limitOf = (figures: ClientLimitFigures, on: pg.Pool = pool) => createClientLimit(on, figures, log);
const accountRow = () => owner.selectFrom("accounts").selectAll().where("id", "=", anna).executeTakeFirstOrThrow();
const limitRows = () => owner.selectFrom("signin_client_limit").selectAll().orderBy("key").execute();

beforeAll(async () => {
  owner = ownerDb();
  pool = createPool(inject("appUrl"), { max: 20 });
  app = createDb(pool);
  annaHash = await teamHash(owner, PASSWORD);
});
beforeEach(async () => {
  await emptyDatabase(owner);
  anna = (await owner.insertInto("accounts").values({ email: ANNA, password_hash: annaHash, name: "Anna Berg" }).returning("id").executeTakeFirstOrThrow()).id;
  lines.length = 0;
});
afterAll(async () => {
  await app?.destroy();
  await owner?.destroy();
});

describe("A12: the per-client limit (AC1)", () => {
  it("A12: QR-14b: once the limit is reached, a right password from that client is refused with the limit, and no password is checked", async () => {
    const limit = limitOf({ maxFailures: 3, windowSeconds: 900 });
    const c = countingChecker();
    for (let i = 1; i <= 3; i++) {
      const r = await signInFromClient(limit, "192.0.2.1", app, LEGACY, c, { address: ANNA, password: `wrong${i}` }, T0);
      expect(r).toEqual({ signedIn: false, address: ANNA });
    }
    expect(c.checked).toBe(3);
    const r = await signInFromClient(limit, "192.0.2.1", app, LEGACY, c, { address: ` ${ANNA.toUpperCase()} `, password: PASSWORD }, T0);
    expect(r).toEqual({ signedIn: false, address: ANNA, clientLimited: true });
    expect({ checked: c.checked, spent: c.spent }).toEqual({ checked: 3, spent: 0 });
  });

  it("A12: QR-14b: another client is not affected by a client at its limit", async () => {
    const limit = limitOf({ maxFailures: 2, windowSeconds: 900 });
    const passwords = createPasswordChecker();
    for (let i = 0; i < 3; i++) await signInFromClient(limit, "192.0.2.1", app, UNLOCKED, passwords, { address: ANNA, password: "wrong" }, T0);
    const other = await signInFromClient(limit, "192.0.2.2", app, UNLOCKED, passwords, { address: ANNA, password: PASSWORD }, T0);
    expect(other.signedIn).toBe(true);
    const ipv6 = await signInFromClient(limit, "2001:db8:1:2::/64", app, UNLOCKED, passwords, { address: ANNA, password: PASSWORD }, T0);
    expect(ipv6.signedIn).toBe(true);
  });

  it("A12: QR-14b: once the window has passed, the client signs in again", async () => {
    const limit = limitOf({ maxFailures: 2, windowSeconds: 1 });
    const passwords = createPasswordChecker();
    for (let i = 0; i < 2; i++) await signInFromClient(limit, "192.0.2.1", app, UNLOCKED, passwords, { address: ANNA, password: "wrong" }, T0);
    const during = await signInFromClient(limit, "192.0.2.1", app, UNLOCKED, passwords, { address: ANNA, password: PASSWORD }, T0);
    expect(during).toMatchObject({ clientLimited: true });
    await new Promise((r) => setTimeout(r, 1100));
    const after = await signInFromClient(limit, "192.0.2.1", app, UNLOCKED, passwords, { address: ANNA, password: PASSWORD }, T0);
    expect(after.signedIn).toBe(true);
  });
});

describe("A12: A3: the order of the checks (AC2)", () => {
  it("A12: A3: simultaneous wrong attempts from one client: no more passwords are checked than the limit allows", async () => {
    const limit = limitOf({ maxFailures: 5, windowSeconds: 900 });
    const c = countingChecker();
    const results = await Promise.all(
      Array.from({ length: 15 }, (_, i) => signInFromClient(limit, "192.0.2.1", app, UNLOCKED, c, { address: ANNA, password: `wrong${i}` }, T0)),
    );
    expect(results.filter((r) => "clientLimited" in r)).toHaveLength(10);
    expect({ checked: c.checked, spent: c.spent }).toEqual({ checked: 5, spent: 0 });
    expect((await accountRow()).failed_logins).toBe(5);
  });

  it("A12: a run of right sign-ins never reaches the limit: each gives its point back", async () => {
    const limit = limitOf({ maxFailures: 3, windowSeconds: 900 });
    const c = countingChecker();
    for (let i = 0; i < 10; i++) {
      const r = await signInFromClient(limit, "192.0.2.1", app, LEGACY, c, { address: ANNA, password: PASSWORD }, T0);
      expect(r.signedIn, `sign-in ${i + 1}`).toBe(true);
    }
    expect((await limitRows()).map((r) => [r.key, r.points])).toEqual([["signin:192.0.2.1", 0]]);
    // The client still has all of its failures to spend.
    for (let i = 0; i < 3; i++) {
      expect(await signInFromClient(limit, "192.0.2.1", app, UNLOCKED, c, { address: ANNA, password: "wrong" }, T0)).toEqual({ signedIn: false, address: ANNA });
    }
    expect(await signInFromClient(limit, "192.0.2.1", app, UNLOCKED, c, { address: ANNA, password: "wrong" }, T0)).toMatchObject({ clientLimited: true });
  });

  it("A12: S-01.01.05: an attempt with no such account counts against the client", async () => {
    const limit = limitOf({ maxFailures: 2, windowSeconds: 900 });
    const c = countingChecker();
    for (const address of ["sem-2-w2-nobody@example.org", "sem-2-w2-nobody-else@example.org"]) {
      expect(await signInFromClient(limit, "192.0.2.1", app, LEGACY, c, { address, password: PASSWORD }, T0)).toEqual({ signedIn: false, address });
    }
    expect(c.spent).toBe(2);
    expect(await signInFromClient(limit, "192.0.2.1", app, LEGACY, c, { address: ANNA, password: PASSWORD }, T0)).toMatchObject({ clientLimited: true });
    expect({ checked: c.checked, spent: c.spent }).toEqual({ checked: 0, spent: 2 });
  });

  it("A3: A12: a refusal by the client limit leaves the account's count and moments unchanged", async () => {
    await owner.updateTable("accounts").set({ failed_logins: 2, last_failed_at: T0.subtract({ minutes: 3 }).toString() }).where("id", "=", anna).execute();
    const limit = limitOf({ maxFailures: 1, windowSeconds: 900 });
    const passwords = createPasswordChecker();
    await signInFromClient(limit, "192.0.2.1", app, LEGACY, passwords, { address: "sem-2-w2-nobody@example.org", password: "x" }, T0);
    const before = await accountRow();
    for (const password of ["wrong", PASSWORD]) {
      const r = await signInFromClient(limit, "192.0.2.1", app, LEGACY, passwords, { address: ANNA, password }, T0.add({ minutes: 1 }));
      expect(r, password).toMatchObject({ clientLimited: true });
    }
    expect(await accountRow()).toEqual(before);
    expect(before).toMatchObject({ failed_logins: 2, last_login_at: null });
  });

  it("A3: A12: the per-account lockout still acts on its own figures below the client's limit", async () => {
    const limit = limitOf({ maxFailures: 20, windowSeconds: 900 });
    const c = countingChecker();
    for (let i = 0; i < 5; i++) await signInFromClient(limit, "192.0.2.1", app, LEGACY, c, { address: ANNA, password: `wrong${i}` }, T0);
    const r = await signInFromClient(limit, "192.0.2.1", app, LEGACY, c, { address: ANNA, password: PASSWORD }, T0);
    expect(r).toEqual({ signedIn: false, address: ANNA });
    expect({ checked: c.checked, spent: c.spent }).toEqual({ checked: 5, spent: 1 });
  });
});

describe("A12: A15: where the count is kept, and what is logged (AC4)", () => {
  it("A12: DR-12: the count is kept in PostgreSQL: a new limiter over the same database sees it", async () => {
    const figures = { maxFailures: 2, windowSeconds: 900 };
    const passwords = createPasswordChecker();
    for (let i = 0; i < 2; i++) await signInFromClient(limitOf(figures), "192.0.2.1", app, UNLOCKED, passwords, { address: ANNA, password: "wrong" }, T0);
    const second = createPool(inject("appUrl"), { max: 2 });
    try {
      const r = await signInFromClient(limitOf(figures, second), "192.0.2.1", app, UNLOCKED, passwords, { address: ANNA, password: PASSWORD }, T0);
      expect(r).toMatchObject({ clientLimited: true });
    } finally {
      await second.end();
    }
  });

  describe("the clearing", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("A12: DR-12: a timer clears the rows whose window ended more than an hour before, and keeps the rest", async () => {
      const now = Date.now();
      const minutes = (m: number) => now + m * 60_000;
      await owner
        .insertInto("signin_client_limit")
        .values([
          { key: "signin:ended-two-hours-ago", points: 20, expire: minutes(-120) },
          { key: "signin:ended-ten-minutes-ago", points: 20, expire: minutes(-10) },
          { key: "signin:live", points: 3, expire: minutes(10) },
        ])
        .execute();
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const own = createPool(inject("appUrl"), { max: 1 });
      try {
        limitOf({ maxFailures: 20, windowSeconds: 900 }, own);
        // Nothing is cleared before the timer runs.
        expect((await limitRows()).map((r) => r.key)).toHaveLength(3);
        vi.advanceTimersByTime(5 * 60_000);
        const started = performance.now();
        let keys: string[] = [];
        while (performance.now() - started < 5000) {
          keys = (await limitRows()).map((r) => r.key);
          if (keys.length < 3) break;
          await new Promise((r) => setImmediate(r));
        }
        expect(keys).toEqual(["signin:ended-ten-minutes-ago", "signin:live"]);
      } finally {
        vi.useRealTimers();
        await own.end();
      }
    });
  });

  it("A15: A12: QR-08b: a refusal by the limit writes no log line", async () => {
    const limit = limitOf({ maxFailures: 1, windowSeconds: 900 });
    const passwords = createPasswordChecker();
    await signInFromClient(limit, "192.0.2.77", app, LEGACY, passwords, { address: ANNA, password: "first-wrong" }, T0);
    const r = await signInFromClient(limit, "192.0.2.77", app, LEGACY, passwords, { address: ANNA, password: "a-secret-password" }, T0);
    expect(r).toMatchObject({ clientLimited: true });
    expect(lines).toEqual([]);
  });

  it("A15: A12: a point that cannot be given back after a sign-in is logged as an error, without the client, and the sign-in goes on", async () => {
    const own = createPool(inject("appUrl"), { max: 1 });
    const limit = limitOf({ maxFailures: 5, windowSeconds: 900 }, own);
    expect(await limit.take("192.0.2.78")).toBe(true);
    await own.end();
    await expect(limit.giveBack("192.0.2.78")).resolves.toBeUndefined();
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: 50 });
    expect(lines[0]).not.toContain("192.0.2.78");
  });
});

/** Takes the application role's rights on the limit's table away for the length of `body`, so that the store fails. */
async function withFailingStore(body: () => Promise<void>): Promise<void> {
  await sql`REVOKE ALL ON signin_client_limit FROM seminars_app`.execute(owner);
  try {
    await body();
  } finally {
    await sql`GRANT SELECT, INSERT, UPDATE, DELETE ON signin_client_limit TO seminars_app`.execute(owner);
  }
}

describe("A12: a store that fails is never taken as a pass", () => {
  it("A12: A3: with the limit's store failing, a sign-in with the right password fails with an error: no password is checked and the account is unchanged", async () => {
    const before = await accountRow();
    const checker = countingChecker();
    await withFailingStore(async () => {
      await expect(
        signInFromClient(limitOf({ maxFailures: 20, windowSeconds: 900 }), "192.0.2.90", app, LEGACY, checker, { address: ANNA, password: PASSWORD }, T0),
      ).rejects.toThrow();
    });
    expect(checker.checked).toBe(0);
    expect(checker.spent).toBe(0);
    expect(await accountRow()).toEqual(before);
  });

  it("A12: A15: with the limit's store failing, the sign-in page answers with the generic error page and signs nobody in", async () => {
    const server = await startServer({});
    try {
      await withFailingStore(async () => {
        const r = await new Browser(server.url, server.url).signIn(ANNA, PASSWORD);
        expect(r.status).toBe(500);
        expect(r.html).toContain("Something went wrong");
        expect(r.location).toBeNull();
      });
      expect((await accountRow()).last_login_at).toBeNull();
    } finally {
      await server.stop();
    }
  });
});

describe("A12: the client through the configured proxy hops (AC3)", () => {
  let server: RunningServer;
  afterEach(async () => {
    await server?.stop();
  });

  const LIMIT_WORDS = "Too many sign-in attempts from this connection. Please try again later.";
  const REFUSED_WORDS = "Sorry, that email address and password do not match our records.";

  it("A12: TRUST_PROXY 0: a forged X-Forwarded-For does not change the client", async () => {
    server = await startServer({ CLIENT_MAX_FAILURES: "2", TRUST_PROXY: "0" });
    for (const forged of ["198.51.100.1", "198.51.100.2"]) {
      const r = await new Browser(server.url, server.url, { "X-Forwarded-For": forged }).signIn(ANNA, "wrong");
      expect(r.html).toContain(REFUSED_WORDS);
    }
    const r = await new Browser(server.url, server.url, { "X-Forwarded-For": "198.51.100.3" }).signIn(ANNA, PASSWORD);
    expect(r.status).toBe(429);
    expect(r.html).toContain(LIMIT_WORDS);
    expect(r.html).not.toContain(REFUSED_WORDS);
    expect(r.location).toBeNull();
  });

  // Review finding #145: behind a proxy left at TRUST_PROXY 0, every person shares the proxy's address for the limit.
  // The server says so in its log, once, the first time a request comes through a proxy.
  it("A12: TRUST_PROXY 0: a request that came through a proxy makes the server warn once that the setting is 0", async () => {
    server = await startServer({ TRUST_PROXY: "0" });
    const warning = "TRUST_PROXY is 0";
    await new Browser(server.url).get("/sign-in");
    expect(server.output()).not.toContain(warning);
    for (let i = 0; i < 3; i++) await new Browser(server.url, server.url, { "X-Forwarded-For": "198.51.100.7" }).get("/sign-in");
    await new Promise((r) => setTimeout(r, 200));
    expect(server.output().split(warning)).toHaveLength(2);
  });

  it("A12: TRUST_PROXY 1: no warning about the setting", async () => {
    server = await startServer({ TRUST_PROXY: "1" });
    await new Browser(server.url, server.url, { "X-Forwarded-For": "198.51.100.7" }).get("/sign-in");
    await new Promise((r) => setTimeout(r, 200));
    expect(server.output()).not.toContain("TRUST_PROXY is 0");
  });

  it("A12: TRUST_PROXY 1: the address the one trusted proxy gives, the last in X-Forwarded-For, is the client", async () => {
    server = await startServer({ CLIENT_MAX_FAILURES: "2", TRUST_PROXY: "1" });
    // The client forged the first address; the proxy appended the address it saw.
    const via = (seen: string) => new Browser(server.url, server.url, { "X-Forwarded-For": `203.0.113.99, ${seen}` });
    for (let i = 0; i < 2; i++) expect((await via("198.51.100.1").signIn(ANNA, "wrong")).html).toContain(REFUSED_WORDS);
    const limited = await via("198.51.100.1").signIn(ANNA, PASSWORD);
    expect(limited.html).toContain(LIMIT_WORDS);
    const other = await via("198.51.100.2").signIn(ANNA, PASSWORD);
    expect(other.status).toBe(303);
    expect((await limitRows()).map((r) => [r.key, r.points])).toEqual([
      ["signin:198.51.100.1", 3],
      ["signin:198.51.100.2", 0],
    ]);
  });
});

// The figures in the service tests above are given to the limit directly; this starts the server with figures other
// than the defaults, so that only the configured values, carried to the limit when the server starts, give the answer.
describe("A12: QR-14: the configured per-client figures, through the sign-in page", () => {
  let server: RunningServer;
  afterEach(async () => {
    await server?.stop();
  });

  it("A12: QR-14: with CLIENT_MAX_FAILURES 2 and CLIENT_WINDOW_MINUTES 7, the third attempt is refused and the window ends 7 minutes after the first", async () => {
    server = await startServer({ CLIENT_MAX_FAILURES: "2", CLIENT_WINDOW_MINUTES: "7" });
    const first = Date.now();
    for (let i = 0; i < 2; i++) expect((await new Browser(server.url).signIn(ANNA, "wrong")).status).toBe(200);
    expect((await new Browser(server.url).signIn(ANNA, PASSWORD)).status).toBe(429);
    const rows = await limitRows();
    expect(rows).toHaveLength(1);
    const windowMs = Number(rows[0]!.expire) - first;
    expect(windowMs).toBeGreaterThan(7 * 60_000 - 10_000);
    expect(windowMs).toBeLessThanOrEqual(7 * 60_000 + 1_000);
    // When the window has ended the client may try again.
    await owner.updateTable("signin_client_limit").set({ expire: Date.now() - 1_000 }).execute();
    expect((await new Browser(server.url).signIn(ANNA, PASSWORD)).status).toBe(303);
  });
});
