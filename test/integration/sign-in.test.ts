import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { signIn } from "../../app/services/accounts.ts";
import { createPasswordChecker, type PasswordChecker } from "../../app/services/passwords.ts";
import { Browser } from "./client.ts";
import { appDb, emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { startServer, type RunningServer } from "./server.ts";

// A3 through the sign-in service, against PostgreSQL, as the application's role. Accounts are made with the team's
// statement (DR-08).

let owner: Database;
let app: Database;
const limits = { maxFailures: 5, lockMinutes: 15 };

/** A password checker that records which hashes it checked and how many checks it spent without one. */
function countingChecker(): PasswordChecker & { checked: string[]; spent: number } {
  const real = createPasswordChecker();
  const c = {
    checked: [] as string[],
    spent: 0,
    check: (typed: string, hash: string) => {
      c.checked.push(hash);
      return real.check(typed, hash);
    },
    spendOneCheck: (typed: string) => {
      c.spent++;
      return real.spendOneCheck(typed);
    },
  };
  return c;
}

let hashes: Record<string, string>;
async function addAccount(email: string, password: string, more: { active?: boolean } = {}): Promise<number> {
  hashes[password] ??= await teamHash(owner, password);
  const r = await owner
    .insertInto("accounts")
    .values({ email, password_hash: hashes[password]!, name: `Name of ${email}`, active: more.active ?? true })
    .returning("id")
    .executeTakeFirstOrThrow();
  return r.id;
}
const accountRow = (id: number) =>
  owner.selectFrom("accounts").selectAll().where("id", "=", id).executeTakeFirstOrThrow();

const at = (iso: string) => Temporal.Instant.from(iso);
const T0 = at("2026-12-08T10:00:00Z");

beforeAll(async () => {
  owner = ownerDb();
  app = appDb();
  hashes = {};
});
beforeEach(async () => {
  await emptyDatabase(owner);
});
afterAll(async () => {
  await app?.destroy();
  await owner?.destroy();
});

describe("A3: signing in (AC1)", () => {
  it("A3: QR-08a: S-01.01.05 #3a, S-04.01.02 #3a: the right address and password sign in, set the count to 0 and record the sign-in moment", async () => {
    const id = await addAccount("anna.berg@example.org", "bergen22");
    await owner.updateTable("accounts").set({ failed_logins: 3, last_failed_at: T0.subtract({ minutes: 2 }).toString() }).where("id", "=", id).execute();
    const r = await signIn(app, limits, createPasswordChecker(), { address: "anna.berg@example.org", password: "bergen22" }, T0);
    expect(r).toEqual({ signedIn: true, account: { id, name: "Name of anna.berg@example.org" } });
    const row = await accountRow(id);
    expect(row.failed_logins).toBe(0);
    expect(row.last_login_at?.toISOString()).toBe("2026-12-08T10:00:00.000Z");
    // The moment of the last wrong password is kept as it was.
    expect(row.last_failed_at?.toISOString()).toBe("2026-12-08T09:58:00.000Z");
  });

  it("A3: A22: S-01.01.02 #1, #2: the typed address is trimmed and lower-cased before it is looked up", async () => {
    await addAccount("priya.shah@example.org", "bookworm");
    for (const typed of ["   priya.shah@example.org  ", "Priya.Shah@EXAMPLE.org", "\tPRIYA.SHAH@example.org\n"]) {
      const r = await signIn(app, limits, createPasswordChecker(), { address: typed, password: "bookworm" }, T0);
      expect(r.signedIn, typed).toBe(true);
    }
  });

  it("A3: S-01.01.01 #3: the password must match every character: capitals and spaces count", async () => {
    const id = await addAccount("jamal.reid@example.org", "reid1966");
    for (const wrong of ["REID1966", "Reid1966", " reid1966", "reid1966 ", "reid196"]) {
      const r = await signIn(app, limits, createPasswordChecker(), { address: "jamal.reid@example.org", password: wrong }, T0);
      expect(r, wrong).toEqual({ signedIn: false, address: "jamal.reid@example.org" });
    }
    expect((await accountRow(id)).failed_logins).toBe(5);
  });

  it("A3: QR-19: '1e3' does not sign in to an account whose password is '1000'", async () => {
    await addAccount("numbers@example.org", "1000");
    const passwords = createPasswordChecker();
    expect((await signIn(app, limits, passwords, { address: "numbers@example.org", password: "1e3" }, T0)).signedIn).toBe(false);
    expect((await signIn(app, limits, passwords, { address: "numbers@example.org", password: "1000" }, T0)).signedIn).toBe(true);
  });

  // The owner's decision on #163 (decision 1, an approved change): an inactive account is refused at sign-in.
  it("A3: S-01.01.07 #2: an account marked inactive is refused like an unknown address: no password checked against it, one check spent, its count unchanged", async () => {
    const id = await addAccount("ruth.evans@example.org", "evans123", { active: false });
    const before = await accountRow(id);
    const c = countingChecker();
    const r = await signIn(app, limits, c, { address: "ruth.evans@example.org", password: "evans123" }, T0);
    expect(r).toEqual({ signedIn: false, address: "ruth.evans@example.org" });
    expect(c.checked).toEqual([]);
    expect(c.spent).toBe(1);
    expect(await accountRow(id)).toEqual(before);
    await owner.updateTable("accounts").set({ active: true }).where("id", "=", id).execute();
    expect((await signIn(app, limits, c, { address: "ruth.evans@example.org", password: "evans123" }, T0)).signedIn).toBe(true);
  });

  it("A3: A22: a NUL in the typed address or password gives an answer, not an error", async () => {
    await addAccount("anna.berg@example.org", "bergen22");
    const passwords = createPasswordChecker();
    expect((await signIn(app, limits, passwords, { address: "anna.berg@exa\u0000mple.org", password: "bergen22" }, T0)).signedIn).toBe(true);
    expect((await signIn(app, limits, passwords, { address: "\u0000", password: "\u0000" }, T0)).signedIn).toBe(false);
  });
});

describe("A3: refusals and the lockout (AC2)", () => {
  it("A3: an unknown address is refused at the cost of one check, and changes no account", async () => {
    const id = await addAccount("anna.berg@example.org", "bergen22");
    const before = await accountRow(id);
    const c = countingChecker();
    const r = await signIn(app, limits, c, { address: "  Nobody@example.org ", password: "bergen22" }, T0);
    expect(r).toEqual({ signedIn: false, address: "nobody@example.org" });
    expect({ checked: c.checked.length, spent: c.spent }).toEqual({ checked: 0, spent: 1 });
    expect(await accountRow(id)).toEqual(before);
  });

  it("A3: S-01.01.05 #3a: a wrong password is refused at the cost of one check, counted, with its moment recorded", async () => {
    const id = await addAccount("anna.berg@example.org", "bergen22");
    const c = countingChecker();
    const r = await signIn(app, limits, c, { address: "anna.berg@example.org", password: "bergen23" }, T0);
    expect(r.signedIn).toBe(false);
    expect({ checked: c.checked.length, spent: c.spent }).toEqual({ checked: 1, spent: 0 });
    const row = await accountRow(id);
    expect(row.failed_logins).toBe(1);
    expect(row.last_failed_at?.toISOString()).toBe("2026-12-08T10:00:00.000Z");
    expect(row.last_login_at).toBeNull();
  });

  it("A3: QR-01: QR-14a: the fifth wrong password locks the account; the right password is then refused unchecked, and not counted", async () => {
    const id = await addAccount("oliver.brown@example.org", "maps4ever");
    const c = countingChecker();
    for (let i = 1; i <= 5; i++) {
      await signIn(app, limits, c, { address: "oliver.brown@example.org", password: `wrong${i}` }, T0.add({ seconds: i }));
    }
    expect(c.checked).toHaveLength(5);
    const r = await signIn(app, limits, c, { address: "oliver.brown@example.org", password: "maps4ever" }, T0.add({ minutes: 14, seconds: 59 }));
    expect(r.signedIn).toBe(false);
    expect({ checked: c.checked.length, spent: c.spent }).toEqual({ checked: 5, spent: 1 });
    const row = await accountRow(id);
    expect(row.failed_logins).toBe(5);
    expect(row.last_failed_at?.toISOString()).toBe("2026-12-08T10:00:05.000Z");
  });

  it("A3: QR-01: S-04.01.04 #1: 15 minutes after the last wrong password the right password signs in again", async () => {
    await addAccount("marek.nowak@example.org", "krakow99");
    const passwords = createPasswordChecker();
    for (let i = 1; i <= 5; i++) await signIn(app, limits, passwords, { address: "marek.nowak@example.org", password: `x${i}` }, T0);
    const late = await signIn(app, limits, passwords, { address: "marek.nowak@example.org", password: "krakow99" }, T0.add({ minutes: 15 }));
    expect(late.signedIn).toBe(true);
  });

  it("A3: a wrong password older than the window starts the count again at 1", async () => {
    const id = await addAccount("helen.cho@example.org", "tulip5");
    await owner.updateTable("accounts").set({ failed_logins: 5, last_failed_at: T0.subtract({ minutes: 15 }).toString() }).where("id", "=", id).execute();
    await signIn(app, limits, createPasswordChecker(), { address: "helen.cho@example.org", password: "wrong" }, T0);
    expect((await accountRow(id)).failed_logins).toBe(1);
  });

  it("A3: the configured figures decide the lockout", async () => {
    await addAccount("li.wei@example.org", "quantum7");
    const passwords = createPasswordChecker();
    const strict = { maxFailures: 2, lockMinutes: 1 };
    for (const p of ["a", "b"]) await signIn(app, strict, passwords, { address: "li.wei@example.org", password: p }, T0);
    expect((await signIn(app, strict, passwords, { address: "li.wei@example.org", password: "quantum7" }, T0.add({ seconds: 59 }))).signedIn).toBe(false);
    expect((await signIn(app, strict, passwords, { address: "li.wei@example.org", password: "quantum7" }, T0.add({ minutes: 1 }))).signedIn).toBe(true);
  });

  it("A3: a wrong password counted while a right one is being checked is kept: the attempts are judged one after another", async () => {
    const id = await addAccount("pair@example.org", "right-one");
    const real = createPasswordChecker();
    let inner: Promise<unknown> | null = null;
    // While the right password is being checked, a wrong one arrives and is counted.
    const checker: PasswordChecker = {
      check: async (typed, hash) => {
        if (typed === "right-one" && inner === null) {
          inner = signIn(app, limits, real, { address: "pair@example.org", password: "wrong-one" }, T0.add({ seconds: 1 }));
          await inner;
        }
        return real.check(typed, hash);
      },
      spendOneCheck: real.spendOneCheck,
    };
    const result = await signIn(app, limits, checker, { address: "pair@example.org", password: "right-one" }, T0);
    expect(result.signedIn).toBe(true);
    const row = await accountRow(id);
    expect(row.failed_logins).toBe(1);
    expect(row.last_failed_at).not.toBeNull();
  });

  it("A3: simultaneous wrong passwords on one account: the count equals the attempts and none past the limit is checked", async () => {
    const id = await addAccount("sarah.jones@example.org", "Spring2019");
    const c = countingChecker();
    await Promise.all(
      Array.from({ length: 9 }, (_, i) => signIn(app, limits, c, { address: "sarah.jones@example.org", password: `wrong${i}` }, T0)),
    );
    expect((await accountRow(id)).failed_logins).toBe(5);
    expect(c.checked).toHaveLength(5);
    expect(c.spent).toBe(4);

    const id2 = await addAccount("fiona.grant@example.org", "fgrant01");
    const c2 = countingChecker();
    await Promise.all(
      Array.from({ length: 4 }, (_, i) => signIn(app, limits, c2, { address: "fiona.grant@example.org", password: `wrong${i}` }, T0)),
    );
    expect((await accountRow(id2)).failed_logins).toBe(4);
    expect(c2.checked).toHaveLength(4);
  });

  it("A3: QR-08b: a sign-in records nothing but the account's counters and moments", async () => {
    await addAccount("anna.berg@example.org", "bergen22");
    const tables = async () =>
      (await sql<{ t: string; n: number }>`
        SELECT 'bookings' AS t, count(*) AS n FROM bookings UNION ALL SELECT 'seminars', count(*) FROM seminars
        UNION ALL SELECT 'settings', count(*) FROM settings UNION ALL SELECT 'sessions', count(*) FROM sessions
        UNION ALL SELECT 'signin_client_limit', count(*) FROM signin_client_limit ORDER BY 1`.execute(owner)).rows;
    const before = await tables();
    const passwords = createPasswordChecker();
    await signIn(app, limits, passwords, { address: "anna.berg@example.org", password: "x" }, T0);
    await signIn(app, limits, passwords, { address: "nobody@example.org", password: "x" }, T0);
    await signIn(app, limits, passwords, { address: "anna.berg@example.org", password: "bergen22" }, T0);
    expect(await tables()).toEqual(before);
  });
});

// The figures above are given to the service directly. These start the server with figures other than the defaults,
// so that only the configured values, carried by the sign-in page to the rule, give the answers expected.
describe("A3: QR-01: the configured lockout figures, through the sign-in page", () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer({ SIGNIN_MAX_FAILURES: "3", SIGNIN_LOCK_MINUTES: "7", CLIENT_MAX_FAILURES: "1000" });
  });
  afterAll(async () => {
    await server?.stop();
  });

  const signInThroughPage = (address: string, password: string) => new Browser(server.url).signIn(address, password);
  /** Puts the account's last wrong password this many seconds in the past. */
  const lastWrongSecondsAgo = (id: number, seconds: number) =>
    owner
      .updateTable("accounts")
      .set({ last_failed_at: sql<string>`now() - make_interval(secs => ${seconds})` })
      .where("id", "=", id)
      .execute();

  it("A3: QR-01: S-01.01.04 #2: with SIGNIN_MAX_FAILURES 3, two wrong passwords do not lock and the third does", async () => {
    await addAccount("sem-2-fix-two@example.org", "right-pass");
    for (let i = 0; i < 2; i++) expect((await signInThroughPage("sem-2-fix-two@example.org", "wrong")).status).toBe(200);
    expect((await signInThroughPage("sem-2-fix-two@example.org", "right-pass")).status).toBe(303);

    const id = await addAccount("sem-2-fix-three@example.org", "right-pass");
    for (let i = 0; i < 3; i++) expect((await signInThroughPage("sem-2-fix-three@example.org", "wrong")).status).toBe(200);
    const locked = await signInThroughPage("sem-2-fix-three@example.org", "right-pass");
    expect(locked.status).toBe(200);
    expect(locked.location).toBeNull();
    expect((await accountRow(id)).failed_logins).toBe(3);
  });

  it("A3: QR-01: S-01.01.04 #2: with SIGNIN_LOCK_MINUTES 7, the account is locked until 7 minutes after the last wrong password", async () => {
    const id = await addAccount("sem-2-fix-window@example.org", "right-pass");
    for (let i = 0; i < 3; i++) await signInThroughPage("sem-2-fix-window@example.org", "wrong");
    await lastWrongSecondsAgo(id, 7 * 60 - 20);
    expect((await signInThroughPage("sem-2-fix-window@example.org", "right-pass")).status).toBe(200);
    await lastWrongSecondsAgo(id, 7 * 60 + 20);
    expect((await signInThroughPage("sem-2-fix-window@example.org", "right-pass")).status).toBe(303);
  });
});
