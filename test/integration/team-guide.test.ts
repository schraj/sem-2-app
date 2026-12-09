import { randomBytes } from "node:crypto";
import { sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { shortDate, todayAt } from "../../app/domain/dates.ts";
import { BOOKING_NOT_FOUND, bookedMailSent, cancelledMessage, footerLine, PAGE_TITLES, pageTitle, signedInAs } from "../../app/domain/wording.ts";
import { Browser, messageText } from "./client.ts";
import { emptyDatabase, ownerDb } from "./db.ts";
import { cancelPathIn, mailsTo, untilMailsTo } from "./mail.ts";
import { startServer, type RunningServer } from "./server.ts";
import { asked, guideTask, guideTasks, TeamSession, used } from "./team-guide.ts";

// The team's guide (docs/team-guide.md, docs/system-design.md §6.4): each statement is read from the guide and run word
// for word as the database's owner, in a session begun with the guide's own start block, and the result is then read
// as a person would: through the pages of the built server, through the mail catcher (Mailpit), or, for what only the
// team reads, through the guide's own queries.

let owner: Database;
let team: TeamSession;
let server: RunningServer;

/** A name no other test or run uses, with this work item's prefix. */
const unique = (what: string) => `sem-2-w8-${what}-${randomBytes(4).toString("hex")}`;
const newAddress = () => `${unique("p")}@example.org`;

/** The site's today (the server reads the real clock), and a date `days` after it. */
const inDays = (days: number) => todayAt(Temporal.Now.instant(), "Europe/London").add({ days });

/** The cells of the list's row whose title is `title`, or null when the list has no such row. */
async function listRow(title: string): Promise<string[] | null> {
  const html = (await new Browser(server.url).get("/")).html;
  for (const row of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const cells = [...row[1]!.matchAll(/<td>([\s\S]*?)<\/td>/g)].map((c) => c[1]!.replace(/<[^>]+>/g, ""));
    if (cells[2] === title) return cells.slice(0, 5);
  }
  return null;
}

/** Signs in through the sign-in page; the browser, and who the frame then says is signed in, as a person reads it. */
async function signedIn(address: string, password: string): Promise<{ browser: Browser; who: string | null }> {
  const browser = new Browser(server.url);
  await browser.signIn(address, password);
  const who = await browser.whoIsSignedIn();
  return { browser, who: who?.replaceAll("&#x27;", "'").replaceAll("&amp;", "&") ?? null };
}

/** Books the seminar through its page as a signed-in browser; the messages the page then shows. */
async function bookThroughPage(browser: Browser, seminar: number, dietary = ""): Promise<string[]> {
  await browser.open(`/seminars/${seminar}/book`);
  const reply = await browser.post(`/seminars/${seminar}/book`, { dietary });
  return messageText(reply.html);
}

/** Creates an account with the guide's statement; its address and name. */
async function createAccount(password: string, more: { name?: string; department?: string } = {}) {
  const account = { email: newAddress(), name: more.name ?? unique("name"), department: more.department ?? "" };
  await team.run("Create an account", { ...account, password });
  return account;
}

/** Adds a seminar with the guide's statement, ten days from today unless told otherwise; its number and title. */
async function addSeminar(values: Partial<Record<"title" | "date" | "start_time" | "room" | "capacity" | "description", string>> = {}) {
  const title = values.title ?? unique("seminar");
  const r = await team.run("Add a seminar", {
    date: inDays(10).toString(),
    start_time: "10:00",
    room: "Room 1",
    capacity: "",
    description: "",
    ...values,
    title,
  });
  return { number: Number(r.rows[0]!.number), title };
}

/** The answers to "Change a seminar" that keep every detail. */
const KEEP = { title: "", date: "", start_time: "", room: "", capacity: "", description: "" };

/** The subjects of the mails sent to exactly this address. */
const subjectsTo = async (address: string) => (await mailsTo(address)).map((m) => m.Subject);

/** Long enough for a mail the server had sent to reach the catcher. */
const settle = () => new Promise((r) => setTimeout(r, 2000));

const setTimezone = (value: string | null) =>
  value === null
    ? sql`DELETE FROM settings WHERE name = 'timezone'`.execute(owner)
    : sql`INSERT INTO settings (name, value) VALUES ('timezone', ${value}) ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value`.execute(owner);

beforeAll(async () => {
  owner = ownerDb();
  await emptyDatabase(owner);
  team = await TeamSession.start();
  // The lockouts here make a few dozen wrong sign-ins from one client: the per-client limit (A12) is not under test.
  server = await startServer({ CLIENT_MAX_FAILURES: "100" });
});
afterAll(async () => {
  await server?.stop();
  await team?.end();
  await owner?.destroy();
});

const DR08_HASH = "crypt(encode(digest(:'password', 'sha256'), 'hex'), gen_salt('bf', 12))";

/** Every way the server can write a statement's text to its log, switched fully on, and the owner role's values. */
const LOG_EVERYTHING = {
  log_statement: "all",
  log_min_duration_statement: "0",
  log_min_error_statement: "debug5",
  log_min_duration_sample: "0",
  log_transaction_sample_rate: "1",
};
const OWNER_LOGGING_OFF = {
  log_statement: "none",
  log_min_duration_statement: "-1",
  log_min_error_statement: "panic",
  log_min_duration_sample: "-1",
  log_transaction_sample_rate: "0",
};

describe("the team's session (AC1)", () => {
  it("DR-08: every session of the owner role starts with statement logging off even when the database logs everything; the owner cannot switch it on; the guide's start block shows it", async () => {
    const admin = new pg.Client({ connectionString: inject("adminUrl") });
    await admin.connect();
    const database = admin.escapeIdentifier(decodeURIComponent(new URL(inject("ownerUrl")).pathname.slice(1)));
    const appSession = new pg.Client({ connectionString: inject("appUrl") });
    try {
      for (const [parameter, value] of Object.entries(LOG_EVERYTHING)) {
        await admin.query(`ALTER DATABASE ${database} SET ${parameter} = ${admin.escapeLiteral(value)}`);
      }
      // The database's settings are in force: the application's role, whose logging is not changed, logs everything.
      await appSession.connect();
      expect((await appSession.query("SHOW log_statement")).rows[0].log_statement).toBe("all");

      const { session, shown } = await TeamSession.begin();
      try {
        expect(shown.logging_off).toBe(true);
        for (const [parameter, value] of Object.entries(OWNER_LOGGING_OFF)) expect(await session.show(parameter), parameter).toBe(value);
        for (const parameter of Object.keys(OWNER_LOGGING_OFF)) {
          await expect(session.query(`SET ${parameter} TO DEFAULT`), parameter).rejects.toThrow(/permission denied to set parameter/);
          await expect(session.query(`ALTER ROLE CURRENT_USER RESET ${parameter}`), parameter).rejects.toThrow(/permission denied to set parameter/);
        }
      } finally {
        await session.end();
      }
    } finally {
      for (const parameter of Object.keys(LOG_EVERYTHING)) await admin.query(`ALTER DATABASE ${database} RESET ${parameter}`);
      await appSession.end();
      await admin.end();
    }
  });

  it("DR-08: the guide's start block shows logging_off false when statement logging is on", async () => {
    // The owner cannot switch its logging on, so a superuser's session on the same database stands in for a server
    // set up without db:setup, and runs the block word for word.
    const url = new URL(inject("adminUrl"));
    url.pathname = new URL(inject("ownerUrl")).pathname;
    const admin = new pg.Client({ connectionString: url.toString() });
    await admin.connect();
    try {
      const block = guideTask("Start of every session").statement;
      const set = (parameter: string, value: string) => admin.query(`SET ${parameter} = ${admin.escapeLiteral(value)}`);
      // First every setting off, as the owner's are: the block shows true. Then each one alone switched on, so that
      // the block's false can come only from the setting under test.
      for (const [parameter, value] of Object.entries(OWNER_LOGGING_OFF)) await set(parameter, value);
      expect((await admin.query(block)).rows[0].logging_off).toBe(true);
      for (const [parameter, value] of Object.entries(LOG_EVERYTHING)) {
        await set(parameter, value);
        expect((await admin.query(block)).rows[0].logging_off, parameter).toBe(false);
        await set(parameter, OWNER_LOGGING_OFF[parameter as keyof typeof OWNER_LOGGING_OFF]);
        expect((await admin.query(block)).rows[0].logging_off, parameter).toBe(true);
      }
    } finally {
      await admin.end();
    }
  });

  it("A2: S-04.03.03 #2: the guide's start block shows times in the timezone setting's zone, or in Europe/London when it is missing or unknown", async () => {
    try {
      for (const [setting, zone] of [
        ["America/New_York", "America/New_York"],
        ["Not/AZone", "Europe/London"],
        [null, "Europe/London"],
      ] as const) {
        await setTimezone(setting);
        const { session, shown } = await TeamSession.begin();
        try {
          expect(shown.time_zone, String(setting)).toBe(zone);
          expect(await session.show("TimeZone")).toBe(zone);
        } finally {
          await session.end();
        }
      }
    } finally {
      await setTimezone("Europe/London");
    }
  });

  it("the guide's questions and statements: each statement uses exactly the answers its questions ask for, and holds no psql command", () => {
    const tasks = guideTasks();
    expect(tasks.size).toBeGreaterThanOrEqual(12);
    for (const [heading, task] of tasks) {
      expect([...used(task)].sort(), heading).toEqual([...asked(task)].sort());
      expect(task.statement, heading).not.toMatch(/^\\/m);
    }
  });

  it("DR-08: the guide's create and reset statements store the password with the one statement DR-08 gives", () => {
    expect(guideTask("Create an account").statement).toContain(DR08_HASH);
    expect(guideTask("Reset a password").statement).toContain(DR08_HASH);
    for (const [heading, task] of guideTasks()) {
      if (heading === "Create an account" || heading === "Reset a password") continue;
      expect(`${task.questions ?? ""}${task.statement}`, heading).not.toMatch(/password/);
    }
  });
});

describe("the team's guide, each statement run word for word as the owner (AC1)", () => {
  it("A3: DR-08: S-04.01.01 #1a, #2, #4, S-04.01.02 #1a: an account created by the guide's statement is active with no wrong passwords, signs in, and its name is shown and copied onto a booking", async () => {
    const account = await createAccount("sem-2-w8 first password", { department: "Finance" });
    const stored = await owner.selectFrom("accounts").selectAll().where("email", "=", account.email).executeTakeFirstOrThrow();
    expect(stored).toMatchObject({ name: account.name, department: "Finance", active: true, failed_logins: 0, last_failed_at: null });
    expect(stored.password_hash).toMatch(/^\$2a\$12\$/);

    const { browser, who } = await signedIn(account.email, "sem-2-w8 first password");
    expect(who).toBe(signedInAs(account.name));
    const seminar = await addSeminar();
    expect(await bookThroughPage(browser, seminar.number)).toEqual([bookedMailSent(account.email)]);
    const booked = await team.run("See who has booked a seminar", { seminar: String(seminar.number) });
    expect(booked.rows).toMatchObject([{ name: account.name, email: account.email, cancelled_at: null }]);
  });

  it("DR-08: S-04.01.01 #2, S-04.01.05 #1a: answers holding quotes and backslashes are stored exactly as typed: the name, and passwords that sign in", async () => {
    const name = `sem-2-w8 O'Brien \\ Back\\slash ${randomBytes(2).toString("hex")}`;
    const password = `it's a \\back\\slash 'quoted' \\n`;
    const account = await createAccount(password, { name, department: "Ma'at \\ Studies" });
    const stored = await owner.selectFrom("accounts").select(["name", "department"]).where("email", "=", account.email).executeTakeFirstOrThrow();
    expect(stored).toEqual({ name, department: "Ma'at \\ Studies" });
    expect((await signedIn(account.email, password)).who).toBe(signedInAs(name));

    const next = `O'Neil\\'s \\\\ new`;
    await team.run("Reset a password", { email: account.email, password: next });
    expect((await signedIn(account.email, password)).who).toBeNull();
    expect((await signedIn(account.email, next)).who).toBe(signedInAs(name));
  });

  it("S-04.01.01 #2: a department left empty is stored as none", async () => {
    const account = await createAccount("sem-2-w8 password");
    const stored = await owner.selectFrom("accounts").select("department").where("email", "=", account.email).executeTakeFirstOrThrow();
    expect(stored.department).toBeNull();
  });

  it("DR-04: an address typed with capitals or spaces at either end is refused, and so is a second account with the same address", async () => {
    const values = { name: "Someone", department: "", password: "sem-2-w8 password" };
    await expect(team.run("Create an account", { ...values, email: `Upper-${newAddress()}` })).rejects.toThrow(/accounts_email_normalised/);
    await expect(team.run("Create an account", { ...values, email: ` ${newAddress()}` })).rejects.toThrow(/accounts_email_normalised/);
    const account = await createAccount("sem-2-w8 password");
    await expect(team.run("Create an account", { ...values, email: account.email })).rejects.toThrow(/accounts_email_unique/);
  });

  it("A8: S-04.01.05 #1a, #2: a password reset by the guide's statement applies at the next sign-in, and a browser already signed in stays signed in", async () => {
    const account = await createAccount("sem-2-w8 old password");
    const before = await signedIn(account.email, "sem-2-w8 old password");
    expect(before.who).toBe(signedInAs(account.name));

    const r = await team.run("Reset a password", { email: account.email, password: "sem-2-w8 new password" });
    expect(r.rowCount).toBe(1);

    expect(await before.browser.whoIsSignedIn()).toBe(signedInAs(account.name));
    expect((await signedIn(account.email, "sem-2-w8 old password")).who).toBeNull();
    expect((await signedIn(account.email, "sem-2-w8 new password")).who).toBe(signedInAs(account.name));
  });

  // The owner's decision on #163 (decision 1, an approved change): the inactive mark now stops the account.
  it("A3: S-04.01.03 #1, #2, S-01.01.07 #1: an account marked inactive by the guide's statement is stored inactive and refused at sign-in; marked active again, it signs in and books", async () => {
    const account = await createAccount("sem-2-w8 password");
    const r = await team.run("Mark an account inactive", { email: account.email });
    expect(r.rowCount).toBe(1);
    const stored = await owner.selectFrom("accounts").select("active").where("email", "=", account.email).executeTakeFirstOrThrow();
    expect(stored.active).toBe(false);
    expect((await signedIn(account.email, "sem-2-w8 password")).who).toBeNull();

    const again = await team.run("Mark an account active again", { email: account.email });
    expect(again.rowCount).toBe(1);
    const { browser, who } = await signedIn(account.email, "sem-2-w8 password");
    expect(who).toBe(signedInAs(account.name));
    const seminar = await addSeminar();
    expect(await bookThroughPage(browser, seminar.number)).toEqual([bookedMailSent(account.email)]);
  });

  it("A3: S-04.01.04 #2: the guide's unlock sets the count of wrong passwords to 0 and lets a locked-out account in at once", async () => {
    const account = await createAccount("sem-2-w8 password");
    for (let i = 0; i < 5; i++) expect((await signedIn(account.email, "wrong")).who).toBeNull();
    // Locked: the right password is refused too.
    expect((await signedIn(account.email, "sem-2-w8 password")).who).toBeNull();

    const r = await team.run("Unlock an account", { email: account.email });
    expect(r.rowCount).toBe(1);
    const stored = await owner.selectFrom("accounts").select("failed_logins").where("email", "=", account.email).executeTakeFirstOrThrow();
    expect(stored.failed_logins).toBe(0);
    expect((await signedIn(account.email, "sem-2-w8 password")).who).toBe(signedInAs(account.name));
  });

  it("S-04.02.01 #1a, #2: a seminar added by the guide's statement shows on the next page load, with 20 places when none is given", async () => {
    const date = inDays(12);
    const plain = await addSeminar({ date: date.toString(), start_time: "13:30", room: "Arts Tower 4.12" });
    expect(await listRow(plain.title)).toEqual([shortDate(date), "13:30", plain.title, "Arts Tower 4.12", "20 left"]);
    const stored = await owner.selectFrom("seminars").select(["capacity", "description"]).where("id", "=", plain.number).executeTakeFirstOrThrow();
    expect(stored).toEqual({ capacity: 20, description: null });

    const small = await addSeminar({ capacity: "4", description: "Bring a case from your own work." });
    expect((await listRow(small.title))?.[4]).toBe("4 left");
    const account = await createAccount("sem-2-w8 password");
    const { browser } = await signedIn(account.email, "sem-2-w8 password");
    expect((await browser.get(`/seminars/${small.number}/book`)).html).toContain("Bring a case from your own work.");
  });

  it("S-04.02.02 #1a: a change made by the guide's statement shows on the next page load, what is left empty is kept, and a wrong number changes nothing", async () => {
    const seminar = await addSeminar({ start_time: "09:30", room: "Room 1" });
    const r = await team.run("Change a seminar", { ...KEEP, seminar: String(seminar.number), room: "Main Hall Room 2", capacity: "16" });
    expect(r.rowCount).toBe(1);
    expect(await listRow(seminar.title)).toEqual([shortDate(inDays(10)), "09:30", seminar.title, "Main Hall Room 2", "16 left"]);

    const newTitle = unique("renamed");
    const date = inDays(20);
    await team.run("Change a seminar", { ...KEEP, seminar: String(seminar.number), title: newTitle, date: date.toString(), start_time: "15:00" });
    expect(await listRow(seminar.title)).toBeNull();
    expect(await listRow(newTitle)).toEqual([shortDate(date), "15:00", newTitle, "Main Hall Room 2", "16 left"]);

    expect((await team.run("Change a seminar", { ...KEEP, seminar: "999999", room: "Nowhere" })).rowCount).toBe(0);
  });

  it("A7: A5: S-04.02.02 #1a, #3a, #4: a removed seminar is not listed, its bookings are kept, and their cancel links answer not found", async () => {
    const seminar = await addSeminar();
    const account = await createAccount("sem-2-w8 password");
    const { browser } = await signedIn(account.email, "sem-2-w8 password");
    expect(await bookThroughPage(browser, seminar.number, "Vegan")).toEqual([bookedMailSent(account.email)]);
    expect(await listRow(seminar.title)).not.toBeNull();

    const r = await team.run("Remove a seminar", { seminar: String(seminar.number) });
    expect(r.rowCount).toBe(1);
    expect(await listRow(seminar.title)).toBeNull();
    const booking = await browser.get(`/seminars/${seminar.number}/book`);
    expect([booking.status, booking.location]).toEqual([302, "/"]);
    const cancel = await cancelPathIn(account.email);
    expect(messageText((await browser.open(cancel)).html)).toEqual([BOOKING_NOT_FOUND]);

    const kept = await team.run("See who has booked a seminar", { seminar: String(seminar.number) });
    expect(kept.rows).toMatchObject([{ name: account.name, email: account.email, dietary: "Vegan", cancelled_at: null }]);
    const listed = await team.run("List the seminars");
    expect(listed.rows.find((s) => s.number === seminar.number)).toMatchObject({ title: seminar.title, places_taken: 1 });
    expect(listed.rows.find((s) => s.number === seminar.number)?.removed_at).toBeInstanceOf(Date);

    // Removing it again, or a seminar that does not exist, changes nothing.
    expect((await team.run("Remove a seminar", { seminar: String(seminar.number) })).rowCount).toBe(0);
    expect((await team.run("Remove a seminar", { seminar: "999999" })).rowCount).toBe(0);
  });

  it("S-04.02.03 #1a, #3: the guide's bookings query gives who booked with their dietary needs, and the cancelled bookings with their moments", async () => {
    const seminar = await addSeminar();
    const people = [await createAccount("sem-2-w8 password"), await createAccount("sem-2-w8 password")];
    const browsers: Browser[] = [];
    for (const [i, person] of people.entries()) {
      const { browser } = await signedIn(person.email, "sem-2-w8 password");
      await bookThroughPage(browser, seminar.number, ["No nuts please", "Gluten free"][i]);
      browsers.push(browser);
    }
    // The first person cancels through the link in their confirmation mail.
    const cancel = await cancelPathIn(people[0]!.email);
    await browsers[0]!.open(cancel);
    const before = Date.now();
    expect(messageText((await browsers[0]!.post(cancel, {})).html)).toEqual([cancelledMessage(seminar.title)]);

    const r = await team.run("See who has booked a seminar", { seminar: String(seminar.number) });
    expect(r.rows.map((b) => [b.name, b.email, b.dietary, b.cancelled_at === null])).toEqual([
      [people[1]!.name, people[1]!.email, "Gluten free", true],
      [people[0]!.name, people[0]!.email, "No nuts please", false],
    ]);
    const cancelledAt = (r.rows[1]!.cancelled_at as Date).getTime();
    expect(Math.abs(cancelledAt - before)).toBeLessThan(60_000);
    expect(r.rows.every((b) => b.booked_at instanceof Date)).toBe(true);
  });

  it("A2: S-04.03.01 #1: a setting changed by the guide's statement shows on the next page load", async () => {
    const siteName = unique("site");
    const contact = newAddress();
    try {
      expect((await team.run("Change a setting", { setting: "site_name", value: siteName })).rowCount).toBe(1);
      expect((await team.run("Change a setting", { setting: "contact_email", value: contact })).rowCount).toBe(1);
      const page = (await new Browser(server.url).get("/")).html;
      expect(page).toContain(`<title>${pageTitle(PAGE_TITLES.list, siteName)}</title>`);
      expect(page).toContain(`<strong>${siteName}</strong>`);
      expect(page).toContain(footerLine(contact));
      const settings = await team.run("See the settings");
      expect(settings.rows).toContainEqual({ name: "site_name", value: siteName });
    } finally {
      await team.run("Change a setting", { setting: "site_name", value: "Staff Development Seminars" });
      await team.run("Change a setting", { setting: "contact_email", value: "staffdev@example.org" });
    }
  });
});

describe("what the team's statements do not do (AC2)", () => {
  it("A6: S-04.01.04 #4a: no mail is sent on a lockout or on the guide's unlock", async () => {
    const account = await createAccount("sem-2-w8 password");
    const { browser } = await signedIn(account.email, "sem-2-w8 password");
    const seminar = await addSeminar();
    await bookThroughPage(browser, seminar.number);
    // The confirmation shows that mail to this address reaches the catcher and is found.
    expect((await untilMailsTo(account.email, 1)).map((m) => m.Subject)).toEqual([`Your place at: ${seminar.title}`]);

    for (let i = 0; i < 6; i++) await signedIn(account.email, "wrong");
    await team.run("Unlock an account", { email: account.email });
    expect((await signedIn(account.email, "sem-2-w8 password")).who).toBe(signedInAs(account.name));
    await settle();
    expect(await subjectsTo(account.email)).toEqual([`Your place at: ${seminar.title}`]);
  });

  it("A6: S-04.02.02 #2: no mail is sent when the guide's statements change or remove a seminar", async () => {
    const seminar = await addSeminar();
    const people = [await createAccount("sem-2-w8 password"), await createAccount("sem-2-w8 password")];
    for (const person of people) {
      const { browser } = await signedIn(person.email, "sem-2-w8 password");
      await bookThroughPage(browser, seminar.number);
      expect((await untilMailsTo(person.email, 1)).map((m) => m.Subject)).toEqual([`Your place at: ${seminar.title}`]);
    }

    await team.run("Change a seminar", { ...KEEP, seminar: String(seminar.number), room: "Another room", date: inDays(11).toString() });
    await team.run("Remove a seminar", { seminar: String(seminar.number) });
    await settle();
    for (const person of people) expect(await subjectsTo(person.email), person.email).toEqual([`Your place at: ${seminar.title}`]);
  });

  it("A7: S-04.01.03 #3a, S-04.02.02 #3a: no statement in the guide deletes or empties a record, and a seminar or account with bookings cannot be deleted", async () => {
    for (const [heading, task] of guideTasks()) expect(task.statement, heading).not.toMatch(/\b(DELETE|TRUNCATE|DROP)\b/i);

    const seminar = await addSeminar();
    const account = await createAccount("sem-2-w8 password");
    const { browser } = await signedIn(account.email, "sem-2-w8 password");
    await bookThroughPage(browser, seminar.number);
    await expect(sql`DELETE FROM seminars WHERE id = ${seminar.number}`.execute(owner)).rejects.toThrow(/foreign key/);
    await expect(sql`DELETE FROM accounts WHERE email = ${account.email}`.execute(owner)).rejects.toThrow(/foreign key/);
  });
});
