import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { Browser, sessionCookie } from "./client.ts";
import { emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { startServer, type RunningServer } from "./server.ts";

// A8: sessions, through the running server (AC3).

let owner: Database;
let server: RunningServer;
let hash: string;
const ANNA = "anna.berg@example.org";
const TOM = "tom.okafor@example.org";

async function addAccount(email: string, name: string): Promise<number> {
  const r = await owner.insertInto("accounts").values({ email, password_hash: hash, name }).returning("id").executeTakeFirstOrThrow();
  return r.id;
}
const sessionRows = () => owner.selectFrom("sessions").selectAll().execute();

beforeAll(async () => {
  owner = ownerDb();
  hash = await teamHash(owner, "bergen22");
  server = await startServer();
});
beforeEach(async () => {
  await emptyDatabase(owner);
  await addAccount(ANNA, "Anna Berg");
  await addAccount(TOM, "Tom Okafor");
});
afterAll(async () => {
  await server?.stop();
  await owner?.destroy();
});

describe("A8: the session cookie", () => {
  it("A8: QR-21: on an http site address the session cookie is HttpOnly, SameSite=Lax, not Secure, with no expiry", async () => {
    const b = new Browser(server.url);
    const r = await b.signIn(ANNA, "bergen22");
    expect(r.status).toBe(303);
    const c = sessionCookie(r)!;
    expect(c).toMatch(/; HttpOnly/);
    expect(c).toMatch(/; SameSite=Lax/);
    expect(c).toMatch(/; Path=\//);
    expect(c).not.toMatch(/; Secure/);
    expect(c).not.toMatch(/Expires|Max-Age/i);
  });

  it("A8: QR-21: on an https site address the session and token cookies are Secure", async () => {
    const https = await startServer({ SITE_URL: "https://localhost", APP_ENV: undefined });
    try {
      const b = new Browser(https.url, "https://localhost");
      const r = await b.signIn(ANNA, "bergen22");
      expect(r.status).toBe(303);
      expect(sessionCookie(r)).toMatch(/; HttpOnly; Secure; SameSite=Lax$/);
      const first = await new Browser(https.url).get("/sign-in");
      expect(first.setCookies.find((c) => c.startsWith("form_token="))).toMatch(/; Secure/);
    } finally {
      await https.stop();
    }
  });

  it("A8: the session identifier is 256 random bits, kept in the database", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    const id = b.sessionId()!;
    expect(Buffer.from(id, "base64url")).toHaveLength(32);
    expect((await sessionRows()).map((s) => s.id)).toEqual([id]);
  });

  it("A8: QR-21: signing in issues a new identifier and removes the old session", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    const first = b.sessionId();
    await b.signIn(ANNA, "bergen22");
    const second = b.sessionId();
    expect(second).not.toBe(first);
    expect((await sessionRows()).map((s) => s.id)).toEqual([second]);
  });

  it("A8: S-01.01.01 #5: signing in while signed in replaces the session with the account just signed into", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    await b.signIn(TOM, "bergen22");
    expect(await b.whoIsSignedIn()).toBe("Signed in as Tom Okafor");
    expect(await sessionRows()).toHaveLength(1);
  });

  it("A8: S-01.01.03 #5: a refused sign-in does not change who is signed in", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    const id = b.sessionId();
    const r = await b.signIn(TOM, "wrong");
    expect(r.status).toBe(200);
    expect(b.sessionId()).toBe(id);
    expect(await b.whoIsSignedIn()).toBe("Signed in as Anna Berg");
  });

  it("A8: S-01.02.01 #1: signing out removes the session; its cookie, kept and sent again, signs nobody in", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    const copied = b.cookies.get("session")!;
    await b.open("/");
    const out = await b.post("/sign-out", {});
    expect(out.status).toBe(303);
    expect(out.location).toBe("/");
    expect(sessionCookie(out)).toMatch(/^session=; .*Expires=Thu, 01 Jan 1970/);
    expect(await sessionRows()).toEqual([]);
    expect(await b.whoIsSignedIn()).toBeNull();
    const thief = new Browser(server.url);
    thief.cookies.set("session", copied);
    expect(await thief.whoIsSignedIn()).toBeNull();
  });

  it("A8: S-01.02.01 #5: signing out when not signed in leads to the list without an error", async () => {
    const b = new Browser(server.url);
    // A page left open from before: its forms carry the browser's token.
    await b.open("/sign-in");
    const r = await b.post("/sign-out", {});
    expect(r.status).toBe(303);
    expect(r.location).toBe("/");
  });

  it("A8: a session whose account no longer exists is ended", async () => {
    const b = new Browser(server.url);
    await b.signIn(TOM, "bergen22");
    await owner.deleteFrom("accounts").where("email", "=", TOM).execute();
    const r = await b.get("/");
    expect(r.html).not.toContain("Signed in as");
    expect(sessionCookie(r)).toMatch(/^session=; .*Expires=Thu, 01 Jan 1970/);
    expect(await sessionRows()).toEqual([]);
  });

  // An approved change (docs/differences.md row 29): a session of an account marked inactive ends at its next request.
  it("A8: S-01.01.07 #3: a session whose account is marked inactive is ended at its next request", async () => {
    const b = new Browser(server.url);
    await b.signIn(TOM, "bergen22");
    expect((await b.get("/")).html).toContain("Signed in as Tom Okafor");
    await owner.updateTable("accounts").set({ active: false }).where("email", "=", TOM).execute();
    const r = await b.get("/");
    expect(r.html).not.toContain("Signed in as");
    expect(sessionCookie(r)).toMatch(/^session=; .*Expires=Thu, 01 Jan 1970/);
    expect(await sessionRows()).toEqual([]);
    expect((await b.get("/seminars/1/book")).location).toMatch(/^\/sign-in\?next=/);
  });

  it("A8: S-01.01.08 #4: the frame shows the account's current name", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    await owner.updateTable("accounts").set({ name: "Anna Berg-Larsen" }).where("email", "=", ANNA).execute();
    expect(await b.whoIsSignedIn()).toBe("Signed in as Anna Berg-Larsen");
  });

  it("A8: a session past its idle time is not honoured", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    await owner.updateTable("sessions").set({ expires_at: new Date(Date.now() - 1000) }).execute();
    expect(await b.whoIsSignedIn()).toBeNull();
  });

  it("A8: S-01.01.08 #2: each request moves the session's end to its idle time from now (DR-18: 30 minutes by default)", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    await owner.updateTable("sessions").set({ expires_at: new Date(Date.now() + 60_000) }).execute();
    await b.get("/");
    const [row] = await sessionRows();
    const left = row!.expires_at.getTime() - Date.now();
    expect(left).toBeGreaterThan(30 * 60_000 - 60_000);
    expect(left).toBeLessThanOrEqual(30 * 60_000 + 5_000);
  });

  it("A8: DR-18: a request never moves a session's end past its absolute limit from sign-in (8 hours by default)", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    // Signed in 7 hours 50 minutes ago and used a moment ago: ten minutes of the 8 hours are left.
    const created = new Date(Date.now() - (8 * 60 - 10) * 60_000);
    await owner.updateTable("sessions").set({ created_at: created, expires_at: new Date(Date.now() + 60_000) }).execute();
    expect(await b.whoIsSignedIn()).toBe("Signed in as Anna Berg");
    const [row] = await sessionRows();
    expect(row!.expires_at.getTime()).toBe(created.getTime() + 8 * 3600_000);
  });

  it("A8: DR-18: a session past its absolute limit is ended however recently it was used", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    await owner
      .updateTable("sessions")
      .set({ created_at: new Date(Date.now() - 8 * 3600_000 - 1000), expires_at: new Date(Date.now() + 20 * 60_000) })
      .execute();
    expect(await b.whoIsSignedIn()).toBeNull();
    expect(await sessionRows()).toEqual([]);
  });

  it("A8: A19: DR-18: the idle time and the absolute limit are the server's configuration", async () => {
    const configured = await startServer({ SESSION_IDLE_MINUTES: "5", SESSION_MAX_HOURS: "1" });
    try {
      const b = new Browser(configured.url);
      await b.signIn(ANNA, "bergen22");
      const [row] = await sessionRows();
      const left = row!.expires_at.getTime() - Date.now();
      expect(left).toBeGreaterThan(5 * 60_000 - 60_000);
      expect(left).toBeLessThanOrEqual(5 * 60_000 + 5_000);
      await owner.updateTable("sessions").set({ created_at: new Date(Date.now() - 3600_000 - 1000) }).execute();
      expect(await b.whoIsSignedIn()).toBeNull();
    } finally {
      await configured.stop();
    }
  });

  it("A8: S-01.01.08 #2: a browser whose session has ended signs in again and stays signed in", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    // The sign-in page was opened while the session was live, and the session ends before the form is sent.
    await b.open("/sign-in");
    await owner.updateTable("sessions").set({ expires_at: new Date(Date.now() - 1000) }).execute();
    const r = await b.post("/sign-in", { email: ANNA, password: "bergen22" });
    expect(r.status).toBe(303);
    expect(await b.whoIsSignedIn()).toBe("Signed in as Anna Berg");
  });

  it("A10: DR-18: signing in gives the browser a new form token; a form carrying the one from before changes nothing", async () => {
    const b = new Browser(server.url);
    await b.open("/sign-in");
    const before = b.lastToken!;
    const r = await b.post("/sign-in", { email: ANNA, password: "bergen22" });
    expect(r.status).toBe(303);
    expect(r.setCookies.filter((c) => c.startsWith("form_token="))).toHaveLength(1);
    await b.open("/");
    expect(b.lastToken).not.toBe(before);
    const stale = await b.post("/sign-out", {}, { token: before });
    expect(stale.status).toBe(303);
    expect(await b.whoIsSignedIn()).toBe("Signed in as Anna Berg");
  });

  it("A8: expired sessions are deleted when someone signs in", async () => {
    await owner
      .insertInto("sessions")
      .values({ id: "an-old-one", data: JSON.stringify({ accountId: 1 }), expires_at: new Date(Date.now() - 1000) })
      .execute();
    await new Browser(server.url).signIn(ANNA, "bergen22");
    expect((await sessionRows()).map((s) => s.id)).not.toContain("an-old-one");
  });

  it("A8: DR-06: no session row is made before sign-in", async () => {
    const b = new Browser(server.url);
    await b.open("/");
    await b.open("/sign-in");
    await b.post("/sign-in", { email: ANNA, password: "wrong" });
    expect(await sessionRows()).toEqual([]);
  });
});
