import { execFileSync } from "node:child_process";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { createPasswordChecker } from "../../app/services/passwords.ts";
import { ownerDb } from "./db.ts";

// The new test seed and the reference data against legacy's setup/reset.php (DR-15, QR-17, S-04.04.02). Legacy's values
// are copied below by hand from the legacy repository at commit cd6344d, not imported from db/test-seed.ts, so that a
// change to the new seed that legacy's does not share fails here. Each script is run as its command, as the owner.

// setup/reset.php:26-32 (with $timezone = 'Europe/London', line 13): the settings.
const LEGACY_SETTINGS = {
  site_name: "Staff Development Seminars",
  contact_email: "staffdev@example.org",
  mail_from: "Staff Development <staffdev@example.org>",
  timezone: "Europe/London",
  waitlist_enabled: "0",
};

// setup/reset.php:36-50: email, password, name, department, active.
const LEGACY_ACCOUNTS: [string, string, string, string, number][] = [
  ["anna.berg@example.org", "bergen22", "Anna Berg", "Finance", 1],
  ["tom.okafor@example.org", "Lagos1984", "Tom Okafor", "Estates", 1],
  ["priya.shah@example.org", "bookworm", "Priya Shah", "Library", 1],
  ["david.mills@example.org", "password1", "David Mills", "IT Services", 1],
  ["helen.cho@example.org", "tulip5", "Helen Cho", "Research Office", 1],
  ["marek.nowak@example.org", "krakow99", "Marek Nowak", "Chemistry", 1],
  ["sarah.jones@example.org", "Spring2019", "Sarah Jones", "Human Resources", 1],
  ["li.wei@example.org", "quantum7", "Li Wei", "Physics", 1],
  ["fiona.grant@example.org", "fgrant01", "Fiona Grant", "Student Services", 1],
  ["jamal.reid@example.org", "reid1966", "Jamal Reid", "History", 1],
  ["ruth.evans@example.org", "evans123", "Ruth Evans", "Admissions", 0],
  ["oliver.brown@example.org", "maps4ever", "Oliver Brown", "Geography", 1],
];

// setup/reset.php:60-70: title, days from today (in Europe/London, lines 13-14 and 56-58), time, room, capacity,
// description.
const LEGACY_SEMINARS: [string, number, string, string, number, string][] = [
  ["Statistics Refresher", 14, "10:00", "Maths Building 1.05", 20, "A gentle run through the basics for anyone who has to read or present figures."],
  ["Writing Grant Proposals", -14, "14:00", "Library Seminar Room", 15, ""],
  ["Ethics in Fieldwork", 7, "13:30", "Arts Tower 4.12", 4, "Small group discussion. Please bring a case from your own work if you have one."],
  ["Introduction to Research Data Management", 0, "09:30", "Library Seminar Room", 25, "Storing, sharing and archiving research data."],
  ["Spreadsheet Basics", -2, "10:00", "IT Training Room", 12, ""],
  ["Presenting with Confidence", 1, "14:00", "Main Hall Room 2", 16, "Practical session, you will give a short talk."],
  ["Copyright for Teaching", 7, "15:00", "Library Seminar Room", 30, "What you can and cannot put on the course pages."],
  ["Open Access Publishing", 30, "11:00", "Library Seminar Room", 25, ""],
];

// setup/reset.php:76-90: seminar id, account id (1-based, in the orders above), dietary, cancelled. Lines 91-95: the
// name is copied from the account; booked 20 days ago, a cancelled one cancelled a day (86400 seconds) after.
const LEGACY_SIGNUPS: [number, number, string, number][] = [
  [5, 2, "", 0],
  [5, 6, "", 1],
  [2, 9, "Vegetarian", 0],
  [3, 1, "", 0],
  [3, 2, "No nuts please", 0],
  [3, 3, "", 0],
  [3, 4, "Vegan", 0],
  [4, 7, "", 0],
  [4, 8, "Gluten free", 0],
  [1, 1, "", 0],
  [1, 5, "", 0],
  [8, 3, "", 0],
];

let owner: Database;
beforeAll(() => {
  owner = ownerDb();
});
afterAll(async () => {
  await owner?.destroy();
});

const emptyAll = () => sql`TRUNCATE bookings, seminars, accounts, sessions, signin_client_limit, settings RESTART IDENTITY`.execute(owner);

/** Runs one of the db/ commands as the owner, as a person would from the shell. */
function command(script: string, env: Record<string, string> = {}): string {
  return execFileSync("node", [script], {
    env: { PATH: process.env.PATH, OWNER_DATABASE_URL: inject("ownerUrl"), ...env },
    encoding: "utf8",
  });
}

const settingsRows = async () =>
  Object.fromEntries((await owner.selectFrom("settings").select(["name", "value"]).execute()).map((s) => [s.name, s.value]));
const count = async (table: "accounts" | "seminars" | "bookings") =>
  Number((await owner.selectFrom(table).select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirstOrThrow()).n);

describe("DR-15: the new test seed holds legacy's sample data (AC3)", () => {
  it("DR-15: S-04.04.02 #1, #2, #3, #4: the test seed, loaded into an empty database, holds legacy's settings, people, seminars and bookings, row by row", async () => {
    await emptyAll();
    const before = Temporal.Now.instant();
    command("db/test-seed.ts", { APP_ENV: "test", SITE_URL: "http://localhost:3000" });
    const after = Temporal.Now.instant();
    const today = before.toZonedDateTimeISO("Europe/London").toPlainDate();
    // A run across midnight in London would compare against the wrong day: it is not a seed difference.
    expect(after.toZonedDateTimeISO("Europe/London").toPlainDate().equals(today), "the seed was loaded across midnight").toBe(true);

    expect(await settingsRows()).toEqual(LEGACY_SETTINGS);

    const accounts = await owner.selectFrom("accounts").selectAll().orderBy("id").execute();
    expect(accounts.map((a) => [a.email, a.name, a.department, a.active])).toEqual(
      LEGACY_ACCOUNTS.map(([email, , name, department, active]) => [email, name, department, active === 1]),
    );
    // Legacy's sample sign-ins work: each password checks against its stored hash as sign-in checks it.
    const checker = createPasswordChecker();
    for (const [i, [email, password]] of LEGACY_ACCOUNTS.entries()) {
      expect(await checker.check(password, accounts[i]!.password_hash), email).toBe(true);
    }
    expect(accounts.every((a) => a.failed_logins === 0 && a.last_failed_at === null && a.last_login_at === null)).toBe(true);
    // Made 400 days before the load (setup/reset.php:53; an hour either way across a change of the clocks).
    const made = before.subtract({ hours: 400 * 24 }).epochMilliseconds;
    for (const a of accounts) expect(Math.abs(a.created_at.getTime() - made), a.email).toBeLessThan(2 * 3600_000);

    const seminars = await owner.selectFrom("seminars").selectAll().orderBy("id").execute();
    expect(
      seminars.map((s) => [s.title, today.until(Temporal.PlainDate.from(s.seminar_date)).days, s.start_time, s.room, s.capacity, s.description, s.removed_at]),
    ).toEqual(LEGACY_SEMINARS.map(([title, days, time, room, capacity, description]) => [title, days, time, room, capacity, description, null]));

    const bookings = await owner
      .selectFrom("bookings")
      .innerJoin("seminars", "seminars.id", "bookings.seminar_id")
      .innerJoin("accounts", "accounts.id", "bookings.account_id")
      .select(["seminars.title", "accounts.email", "bookings.name", "bookings.dietary", "bookings.created_at", "bookings.cancelled_at"])
      .orderBy("bookings.id")
      .execute();
    expect(bookings.map((b) => [b.title, b.email, b.name, b.dietary, b.cancelled_at !== null])).toEqual(
      LEGACY_SIGNUPS.map(([seminar, account, dietary, cancelled]) => [
        LEGACY_SEMINARS[seminar - 1]![0],
        LEGACY_ACCOUNTS[account - 1]![0],
        LEGACY_ACCOUNTS[account - 1]![2],
        dietary,
        cancelled === 1,
      ]),
    );
    // Booked 20 days before the load (legacy counts the days on the London clock, so an hour either way across a
    // change of the clocks), and cancelled exactly one day later.
    const twentyDaysAgo = before.subtract({ hours: 20 * 24 }).epochMilliseconds;
    for (const b of bookings) {
      expect(Math.abs(b.created_at.getTime() - twentyDaysAgo)).toBeLessThan(2 * 3600_000);
      if (b.cancelled_at) expect(b.cancelled_at.getTime() - b.created_at.getTime()).toBe(86_400_000);
    }
  });

  it("QR-17: A14: S-04.04.02 #1, S-04.03.02 #2: the reference-data script creates legacy's five settings and no account, seminar or booking", async () => {
    await emptyAll();
    const out = command("db/reference-data.ts");
    expect(out).toContain("5 setting(s) added");
    expect(await settingsRows()).toEqual(LEGACY_SETTINGS);
    for (const table of ["accounts", "seminars", "bookings"] as const) expect(await count(table), table).toBe(0);
  });
});
