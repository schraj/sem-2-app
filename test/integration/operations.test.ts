import { randomBytes } from "node:crypto";
import { connect } from "node:net";
import { existsSync, readFileSync } from "node:fs";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { BACK_TO_LIST, BOOKING_NOT_FOUND, DATABASE_NOT_AVAILABLE, NOT_FOUND, UNEXPECTED_ERROR } from "../../app/domain/wording.ts";
import { Browser } from "./client.ts";
import { emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { startFakeRelay, type FakeRelay } from "./relay.ts";
import { freePort, startServer, type RunningServer } from "./server.ts";

// What a failure shows and logs (A15, QR-09, QR-11), the not-found page (S-01.03.06), legacy's old addresses (A18,
// QR-27, DR-13), and the security headers on all of these answers (A11), through the built server.
//
// Two servers share one session secret, so that a browser's cookies and form token from the working one are good on
// the other: `up`, with the database, and `down`, whose database address is a port nothing listens on.

let owner: Database;
let relay: FakeRelay;
let up: RunningServer;
let down: RunningServer;
const secret = randomBytes(32).toString("base64url");

const PASSWORD = "sem-2-w7-right-password";
const ADDRESS = "sem-2-w7-staff@example.org";
let accountId: number;

beforeAll(async () => {
  owner = ownerDb();
  await emptyDatabase(owner);
  const r = await owner
    .insertInto("accounts")
    .values({ email: ADDRESS, password_hash: await teamHash(owner, PASSWORD), name: "Sem Two Staff", active: true })
    .returning("id")
    .executeTakeFirstOrThrow();
  accountId = r.id;
  relay = await startFakeRelay("answers");
  const unreachable = new URL(inject("appUrl"));
  unreachable.port = String(await freePort());
  const common = { SESSION_SECRET: secret, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(relay.port) };
  up = await startServer(common);
  down = await startServer({ ...common, DATABASE_URL: unreachable.toString() });
});
afterAll(async () => {
  await up?.stop();
  await down?.stop();
  await relay?.close();
  await owner?.destroy();
});

/** The JSON lines a server has logged at error level or above since `from` (an offset into its output). */
function errorLines(server: RunningServer, from: number): Record<string, unknown>[] {
  return server
    .output()
    .slice(from)
    .split("\n")
    .filter((l) => l.startsWith("{"))
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .filter((l) => (l.level as number) >= 50);
}

/** Runs `body` while the application's role may not use `privilege` on `table`, and gives it back afterwards. */
async function withoutPrivilege<T>(privilege: "SELECT" | "UPDATE", table: string, body: () => Promise<T>): Promise<T> {
  await sql`REVOKE ${sql.raw(privilege)} ON ${sql.table(table)} FROM seminars_app`.execute(owner);
  try {
    return await body();
  } finally {
    await sql`GRANT ${sql.raw(privilege)} ON ${sql.table(table)} TO seminars_app`.execute(owner);
  }
}

/** Runs `body` while every change to an account row fails with a database error, inside its transaction. */
async function whileAccountChangesFail<T>(body: () => Promise<T>): Promise<T> {
  await sql`CREATE FUNCTION sem2_w7_refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'sem-2-w7 test failure'; END $$`.execute(owner);
  await sql`CREATE TRIGGER sem2_w7_refuse BEFORE UPDATE ON accounts FOR EACH ROW EXECUTE FUNCTION sem2_w7_refuse()`.execute(owner);
  try {
    return await body();
  } finally {
    await sql`DROP TRIGGER sem2_w7_refuse ON accounts`.execute(owner);
    await sql`DROP FUNCTION sem2_w7_refuse()`.execute(owner);
  }
}

const counts = async () => ({
  sessions: Number((await sql<{ n: string }>`SELECT count(*) AS n FROM sessions`.execute(owner)).rows[0]!.n),
  account: await owner.selectFrom("accounts").select(["failed_logins", "last_failed_at", "last_login_at"]).where("id", "=", accountId).executeTakeFirstOrThrow(),
});

const EXPECTED_CSP =
  "default-src 'self';script-src 'none';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';form-action 'self';base-uri 'none'";

// A11: the answers this work adds carry the security headers too (a top-level test, cited by its base name).
it.each([
  ["the health check, healthy", "up", "/healthz"],
  ["the health check, unhealthy", "down", "/healthz"],
  ["the not-found page", "up", "/no-such-page"],
  ["an old address's redirect", "up", "/index.php"],
  ["the old cancel address", "up", "/cancel.php?id=1"],
  ["the database-not-available page", "down", "/"],
  ["the error page", "up", "ERROR"],
])("A11: QR-18: the security headers on operations' answers[%s]", async (_, which, path) => {
  const server = which === "up" ? up : down;
  const get = (p: string) => fetch(`${server.url}${p}`, { redirect: "manual" });
  const res = path === "ERROR" ? await withoutPrivilege("SELECT", "seminars", () => get("/")) : await get(path);
  if (path === "ERROR") expect(res.status).toBe(500);
  expect(res.headers.get("content-security-policy")).toBe(EXPECTED_CSP);
  expect(res.headers.get("x-frame-options")).toBe("DENY");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect(res.headers.get("referrer-policy")).toBe("same-origin");
});

describe("A15: the database not available (QR-11, S-04.05.01)", () => {
  it("A15: QR-11: every page answers 503 with the message on a plain page of the site", async () => {
    for (const path of ["/", "/sign-in", "/sign-in?next=%2F", "/no-such-page"]) {
      const r = await new Browser(down.url).get(path);
      expect(r.status, path).toBe(503);
      expect(r.html, path).toContain(DATABASE_NOT_AVAILABLE);
      expect(r.html, path).toMatch(/<link rel="stylesheet" href="\/assets\/[^"]+\.css"/);
      // Nothing from the database, and no error text.
      expect(r.html, path).not.toContain("<footer>");
      expect(r.html, path).not.toMatch(/ECONNREFUSED|connect|stack/i);
    }
  });

  it("A15: QR-11: a sign-in sent while the database cannot be reached answers 503 and changes nothing", async () => {
    // The browser opened sign-in while the database was there; the post reaches a server that cannot reach it.
    const browser = new Browser(up.url);
    await browser.open("/sign-in");
    const before = await counts();
    const moved = new Browser(down.url);
    for (const [k, v] of browser.cookies) moved.cookies.set(k, v);
    moved.lastToken = browser.lastToken;
    const from = down.output().length;
    const r = await moved.post("/sign-in", { email: ADDRESS, password: "a-wrong-password" });
    expect(r.status).toBe(503);
    expect(r.html).toContain(DATABASE_NOT_AVAILABLE);
    expect(await counts()).toEqual(before);
    const lines = errorLines(down, from);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ msg: "database not available", method: "POST", path: "/sign-in" });
    expect(typeof lines[0]!.time).toBe("number");
  });

  it("A15: QR-09: each request that finds the database unreachable is logged once, with its time, method and path", async () => {
    const from = down.output().length;
    await fetch(`${down.url}/`);
    await fetch(`${down.url}/sign-in?next=%2Fsomewhere`);
    const lines = errorLines(down, from);
    expect(lines.map((l) => `${l.msg} ${l.method} ${l.path}`)).toEqual([
      "database not available GET /",
      "database not available GET /sign-in",
    ]);
    for (const l of lines) expect(typeof l.time).toBe("number");
  });
});

describe("A15: any other unexpected error (S-04.05.02, QR-09)", () => {
  it("A15: S-04.05.02 #1: a database error after opening answers 500 with the generic error page, logged once", async () => {
    const from = up.output().length;
    const r = await withoutPrivilege("SELECT", "seminars", () => new Browser(up.url).get("/"));
    expect(r.status).toBe(500);
    expect(r.html).toContain(`<h1>${UNEXPECTED_ERROR.title}</h1>`);
    expect(r.html).toContain(UNEXPECTED_ERROR.text);
    expect(r.html).toContain(`<a href="/">${BACK_TO_LIST}</a>`);
    // The frame could be read before the error, so it is shown; the error's text is not.
    expect(r.html).toContain("<footer>");
    expect(r.html).not.toMatch(/permission denied|seminars_app/);
    const lines = errorLines(up, from);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ msg: "request failed", method: "GET", path: "/" });
    expect(typeof lines[0]!.time).toBe("number");
    expect((lines[0]!.error as { message: string }).message).toMatch(/permission denied/);
  });

  it("A15: S-04.05.02 #3: a sign-in whose change fails inside its transaction answers 500 and commits nothing", async () => {
    const browser = new Browser(up.url);
    await browser.open("/sign-in");
    const before = await counts();
    const from = up.output().length;
    const r = await whileAccountChangesFail(() => browser.post("/sign-in", { email: ADDRESS, password: PASSWORD }));
    expect(r.status).toBe(500);
    expect(r.html).toContain(UNEXPECTED_ERROR.text);
    // The wrong-password count taken before the check was not committed, and nobody was signed in.
    expect(await counts()).toEqual(before);
    expect(r.setCookies.some((c) => c.startsWith("session="))).toBe(false);
    const lines = errorLines(up, from);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ msg: "request failed", method: "POST", path: "/sign-in" });
  });

  it("A15: QR-09: no log line carries a password, a session identifier, a form token or a cancel key", async () => {
    const browser = new Browser(up.url);
    const from = up.output().length;
    const signedIn = await browser.signIn(ADDRESS, PASSWORD, "/");
    expect(signedIn.status).toBe(303);
    // Signing in renews the form token (DR-18): the page after it carries the one the posts below need.
    await browser.open("/");
    const sessionId = browser.sessionId()!;
    const sessionCookie = browser.cookies.get("session")!;
    const token = browser.lastToken!;
    const keyInPath = `sem2w7Key${randomBytes(12).toString("hex")}`;
    const keyInReferer = `sem2w7Key${randomBytes(12).toString("hex")}`;
    const otherPassword = `sem-2-w7-${randomBytes(6).toString("hex")}`;
    await withoutPrivilege("SELECT", "settings", async () => {
      // Every page fails while the settings cannot be read: each request below is logged as an error.
      const cookie = [...browser.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      const a = await fetch(`${up.url}/bookings/${keyInPath}/cancel?key=${keyInPath}`, {
        headers: { Cookie: cookie, Referer: `${up.url}/bookings/${keyInReferer}/cancel` },
      });
      expect(a.status).toBe(500);
      const b = await fetch(`${up.url}/BOOKINGS/${keyInPath}/Cancel`, { headers: { Cookie: cookie } });
      expect(b.status).toBe(500);
      // Written so that a plain pattern would miss the key: escaped letters, a doubled slash, an escaped slash, no
      // "/cancel" after it.
      for (const written of [`/%62ookings/${keyInPath}/cancel`, `/bookings//${keyInPath}/cancel`, `/bookings/${keyInPath}%2Fcancel`, `/bookings/${keyInPath}`]) {
        const r = await fetch(`${up.url}${written}`, { headers: { Cookie: cookie } });
        expect(r.status, written).toBe(500);
      }
      const c = await browser.post(`/sign-in?next=${encodeURIComponent(`/bookings/${keyInPath}/cancel`)}`, {
        email: ADDRESS,
        password: otherPassword,
      });
      expect(c.status).toBe(500);
    });
    const logged = up.output().slice(from);
    const lines = errorLines(up, from);
    expect(lines.map((l) => `${l.method} ${l.path}`)).toEqual([
      "GET /bookings/[key]/cancel",
      "GET /BOOKINGS/[key]/Cancel",
      "GET /bookings/[key]/cancel",
      "GET /bookings/[key]/cancel",
      "GET /bookings/[key]/cancel",
      "GET /bookings/[key]",
      "POST /sign-in",
    ]);
    for (const secretText of [PASSWORD, otherPassword, sessionId, sessionCookie, decodeURIComponent(sessionCookie), token, keyInPath, keyInReferer]) {
      expect(logged, "a secret in the log").not.toContain(secretText);
    }
    expect(logged).not.toMatch(/referer|cookie/i);
  });
});

describe("A15: errors outside the pages", () => {
  it("A15: an address that cannot be decoded answers 400 without the error's text, and nothing of it reaches the output", async () => {
    const key = `sem2w7Key${randomBytes(8).toString("hex")}`;
    const from = up.output().length;
    for (const path of ["/%", `/bookings/${key}%/cancel`, "/assets/%E0%A4%A"]) {
      const res = await fetch(`${up.url}${path}`);
      expect(res.status, path).toBe(400);
      const body = await res.text();
      expect(body, path).toBe("Bad request");
      expect(res.headers.get("content-security-policy"), path).toBe(EXPECTED_CSP);
    }
    const logged = up.output().slice(from);
    expect(logged).not.toContain(key);
    expect(logged).not.toMatch(/URIError|decode/);
  });

  it("A15: a request line that names a whole address instead of a path answers 400, and is not logged as an error", async () => {
    const from = up.output().length;
    const { port } = new URL(up.url);
    for (const target of [`http://localhost:${port}/`, `http://localhost:${port}/sign-in`, "*"]) {
      // fetch always sends a path, so the request line is written by hand.
      const answer = await new Promise<string>((resolve, reject) => {
        const socket = connect(Number(port), "127.0.0.1", () => {
          socket.write(`GET ${target} HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`);
        });
        let text = "";
        socket.on("data", (chunk) => (text += chunk.toString()));
        socket.on("end", () => resolve(text));
        socket.on("error", reject);
      });
      expect(answer.split("\r\n")[0], target).toBe("HTTP/1.1 400 Bad Request");
      expect(answer, target).toMatch(/\r\n\r\nBad request$/);
      expect(answer.toLowerCase(), target).toContain("content-security-policy:");
    }
    expect(errorLines(up, from)).toEqual([]);
  });
});

describe("S-01.03.06: addresses that name no page", () => {
  it("S-01.03.06 #1: an address that names no page answers 404 with the site's not-found page, in the frame", async () => {
    for (const path of ["/no-such-page", "/seminars", "/sign-in/more", "/a/b/c?x=1"]) {
      const r = await new Browser(up.url).get(path);
      expect(r.status, path).toBe(404);
      expect(r.html, path).toContain(`<h1>${NOT_FOUND.title}</h1>`);
      expect(r.html, path).toContain(NOT_FOUND.text);
      expect(r.html, path).toContain(`<a href="/">${BACK_TO_LIST}</a>`);
      expect(r.html, path).toContain("<title>Not found - Staff Development Seminars</title>");
      expect(r.html, path).toMatch(/<header>.*<a href="\/"><strong>Staff Development Seminars<\/strong><\/a>/s);
      expect(r.html, path).toContain("Questions about a seminar? Contact staffdev@example.org");
    }
  });

  it("S-01.03.06 #1: a form sent to an address that names no page gets the not-found words, and is not logged as an error", async () => {
    const browser = new Browser(up.url);
    await browser.open("/sign-in"); // for a form token
    const from = up.output().length;
    const r = await browser.post("/no-such-page", { anything: "x" });
    // React Router's answer to a form sent where no page takes one: 405, with the not-found words.
    expect(r.status).toBe(405);
    expect(r.html).toContain(NOT_FOUND.text);
    expect(errorLines(up, from)).toEqual([]);
  });

  it("S-01.03.06 #1: the not-found page shows who is signed in", async () => {
    const browser = new Browser(up.url);
    await browser.signIn(ADDRESS, PASSWORD);
    const r = await browser.get("/no-such-page");
    expect(r.status).toBe(404);
    expect(r.html).toContain("Signed in as Sem Two Staff");
  });

  it("S-01.03.06 #5: the root address shows the list", async () => {
    const r = await new Browser(up.url).get("/");
    expect(r.status).toBe(200);
    expect(r.html).toContain("<h1>Upcoming seminars</h1>");
  });
});

// B-20: none of the repository's files is served, whatever its kind: only the build's client files are.
it.each([
  "/README.md",
  "/package.json",
  "/package-lock.json",
  "/server.ts",
  "/.env",
  "/.env.example",
  "/db/migrations/0001_schema.ts",
  "/app/config.ts",
  "/app/routes.ts",
  "/tsconfig.json",
  "/build/server/index.js",
  "/server/index.js",
  "/.git/config",
  "/assets/../package.json",
  "/%2e%2e/package.json",
])("S-01.03.06 #3: a file of the repository is not served[%s]", async (path) => {
  const res = await fetch(`${up.url}${path}`, { redirect: "manual" });
  const body = await res.text();
  expect(res.status).toBe(404);
  expect(res.headers.get("content-type")).toMatch(/^text\/html/);
  expect(body).toContain(NOT_FOUND.text);
  const file = path.replace(/^\/(assets\/\.\.\/|%2e%2e\/)?/, "");
  if (existsSync(file)) {
    const firstLine = readFileSync(file, "utf8").split("\n").find((l) => l.trim().length > 8);
    if (firstLine) expect(body).not.toContain(firstLine.trim());
  }
});

// A18, QR-27, DR-13: legacy's addresses, signed in and not.
it.each([
  ["/index.php, signed out", "/index.php", false, 301, "/"],
  ["/index.php, signed in", "/index.php", true, 301, "/"],
  ["/login.php, signed out", "/login.php", false, 301, "/sign-in"],
  ["/login.php, signed in", "/login.php", true, 301, "/sign-in"],
  ["/signup.php?id=2, signed out", "/signup.php?id=2", false, 302, "/"],
  ["/signup.php?id=2, signed in", "/signup.php?id=2", true, 302, "/"],
  ["/signup.php, signed in", "/signup.php", true, 302, "/"],
  ["/logout.php, signed out", "/logout.php", false, 302, "/"],
  ["/logout.php, signed in", "/logout.php", true, 302, "/"],
  ["/cancel.php?id=13, signed out", "/cancel.php?id=13", false, 404, null],
  ["/cancel.php?id=13, signed in", "/cancel.php?id=13", true, 404, null],
  ["/cancel.php, signed out", "/cancel.php", false, 404, null],
])("A18: QR-27: legacy's address is answered as DR-13 says[%s]", async (_, path, signedIn, status, location) => {
  const browser = new Browser(up.url);
  if (signedIn) expect((await browser.signIn(ADDRESS, PASSWORD)).status).toBe(303);
  const r = await browser.get(path);
  expect(r.status).toBe(status);
  expect(r.location).toBe(location);
  if (status === 404) {
    expect(r.html).toContain(BOOKING_NOT_FOUND);
    expect(r.html).toContain("<title>Cancel - Staff Development Seminars</title>");
    expect(r.html).toContain(`<a href="/">${BACK_TO_LIST}</a>`);
    expect(r.html).toContain("Questions about a seminar? Contact staffdev@example.org");
  }
  // No old address signs anyone out (B-07).
  expect(await browser.whoIsSignedIn()).toBe(signedIn ? "Signed in as Sem Two Staff" : null);
});

describe("A18: legacy's addresses (DR-13)", () => {
  it("A18: a next given to the old sign-in is passed on only when it is a path of this application", async () => {
    const cases: [string, string][] = [
      ["/login.php?next=%2Fsignup.php%3Fid%3D3", "/sign-in?next=%2Fsignup.php%3Fid%3D3"],
      ["/login.php?next=%2Fsign-in", "/sign-in?next=%2Fsign-in"],
      ["/login.php?next=%2F", "/sign-in"],
      ["/login.php?next=", "/sign-in"],
      ["/login.php?next=https%3A%2F%2Fevil.example%2F", "/sign-in"],
      ["/login.php?next=%2F%2Fevil.example%2Fx", "/sign-in"],
      ["/login.php?next=%2F%5Cevil.example", "/sign-in"],
      ["/login.php?next=javascript%3Aalert(1)", "/sign-in"],
    ];
    for (const [old, expected] of cases) {
      const r = await fetch(`${up.url}${old}`, { redirect: "manual" });
      expect(r.status, old).toBe(301);
      expect(r.headers.get("location"), old).toBe(expected);
    }
  });

  it("A18: the old sign-in's next brings the person back after signing in, through the old address's own answer", async () => {
    const browser = new Browser(up.url);
    const r = await browser.signIn(ADDRESS, PASSWORD, "/signup.php?id=3");
    expect(r.location).toBe("/signup.php?id=3");
    expect((await browser.get(r.location!)).location).toBe("/");
  });

  it("A18: a form sent to an old address does not reach a page that changes something", async () => {
    const browser = new Browser(up.url);
    await browser.signIn(ADDRESS, PASSWORD);
    await browser.open("/");
    for (const path of ["/logout.php", "/login.php", "/cancel.php?id=1", "/signup.php?id=1"]) {
      const r = await browser.post(path, { email: ADDRESS, password: PASSWORD, id: "1" });
      expect(r.status, path).toBe(405);
      expect(r.html, path).toContain(NOT_FOUND.text);
    }
    expect(await browser.whoIsSignedIn()).toBe("Signed in as Sem Two Staff");
  });

  it("A18: any other address with a file extension is not found", async () => {
    for (const path of ["/foo.php", "/setup/reset.php", "/includes/common.php", "/config.php", "/style.css", "/README.txt", "/setup/schema.sql", "/index.html", "/default.aspx", "/INDEX.PHP"]) {
      const r = await fetch(`${up.url}${path}`, { redirect: "manual" });
      expect(r.status, path).toBe(404);
      expect(await r.text(), path).toContain(NOT_FOUND.text);
    }
  });
});
