import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { RouterContextProvider, type ServerBuild } from "react-router";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { inject } from "vitest";
import { readConfig } from "../../app/config.ts";
import { servicesContext } from "../../app/context.ts";
import type { Database } from "../../app/db/index.ts";
import { todayAt } from "../../app/domain/dates.ts";
import { createRequestMiddleware, PAGES_NEEDING_ACCOUNT } from "../../app/middleware.ts";
import { closeServices, createServices, type Services } from "../../app/services/index.ts";
import { Browser, sessionCookie } from "./client.ts";
import { emptyDatabase, ownerDb, teamHash } from "./db.ts";
import { startServer, type RunningServer } from "./server.ts";

// A9 and A10 through the running server and through the request middleware itself (AC4, AC5, AC6).

let owner: Database;
let server: RunningServer;
let build: ServerBuild;
const ANNA = "anna.berg@example.org";
/** The cancel key of the booking the cancel form's checks post to (DR-07's form). */
const CANCEL_KEY = randomBytes(32).toString("base64url");

/** Every stored record, apart from when a session ends (which every request with a session moves on, A10). */
async function snapshot() {
  return {
    accounts: await owner.selectFrom("accounts").selectAll().orderBy("id").execute(),
    sessions: await owner.selectFrom("sessions").select(["id", "data"]).orderBy("id").execute(),
    bookings: await owner.selectFrom("bookings").selectAll().orderBy("id").execute(),
    seminars: await owner.selectFrom("seminars").selectAll().orderBy("id").execute(),
    settings: await owner.selectFrom("settings").selectAll().orderBy("name").execute(),
    limits: await owner.selectFrom("signin_client_limit").selectAll().orderBy("key").execute(),
  };
}

/**
 * For every route with an action: where to post, and form values that would change something were the post accepted.
 * A route with an action that is missing here fails the first test, so a new form cannot go unchecked.
 */
const POSTS: Record<string, { path: string; fields: Record<string, string> }> = {
  "routes/sign-in": { path: "/sign-in", fields: { email: ANNA, password: "bergen22" } },
  "routes/sign-out": { path: "/sign-out", fields: {} },
  // Seminar 1 is open (beforeAll), and Anna Berg holds no place on it until a post is accepted.
  "routes/book": { path: "/seminars/1/book", fields: { dietary: "sem-2-forms" } },
  // Another person's live booking on seminar 1, whose link CANCEL_KEY is (beforeAll); nobody needs an account to cancel.
  "routes/cancel": { path: `/bookings/${CANCEL_KEY}/cancel`, fields: {} },
};

/** The route pattern of every route of the build, written from the root. */
function routePatterns(): Map<string, string> {
  const patterns = new Map<string, string>();
  const of = (id: string): string => {
    const r = build.routes[id]!;
    const parent = r.parentId ? of(r.parentId) : "";
    return r.index ? parent : [parent, r.path ?? ""].filter(Boolean).join("/");
  };
  for (const id of Object.keys(build.routes)) patterns.set(id, `/${of(id)}`.replace(/\/+/g, "/"));
  return patterns;
}

/** An address for a route pattern, with every parameter filled in. */
const addressFor = (pattern: string) => pattern.replace(/:[^/]+/g, "1");

beforeAll(async () => {
  owner = ownerDb();
  const hash = await teamHash(owner, "bergen22");
  await emptyDatabase(owner);
  await owner.insertInto("accounts").values({ email: ANNA, password_hash: hash, name: "Anna Berg" }).execute();
  const inAMonth = todayAt(Temporal.Now.instant(), "Europe/London").add({ days: 30 }).toString();
  await owner.insertInto("seminars").values({ title: "sem-2-forms seminar", seminar_date: inAMonth, start_time: "10:00", room: "Room 1" }).execute();
  const other = await owner.insertInto("accounts").values({ email: "sem-2-forms-other@example.org", password_hash: hash, name: "Other" }).returning("id").executeTakeFirstOrThrow();
  await owner
    .insertInto("bookings")
    .values({ seminar_id: 1, account_id: other.id, name: "Other", dietary: "", cancel_key_hash: createHash("sha256").update(CANCEL_KEY).digest() })
    .execute();
  build = (await import(path.resolve("build/server/index.js"))) as ServerBuild;
  server = await startServer();
});
beforeEach(async () => {
  await owner.deleteFrom("sessions").execute();
  await owner.updateTable("accounts").set({ failed_logins: 0, last_failed_at: null, last_login_at: null }).execute();
});
afterAll(async () => {
  await server?.stop();
  await owner?.destroy();
});

describe("A10: every form post carries the token", () => {
  it("A10: every route with an action is listed for the token checks", () => {
    const withAction = Object.entries(build.routes)
      .filter(([, r]) => r?.module.action)
      .map(([id]) => id)
      .sort();
    expect(withAction).toEqual(Object.keys(POSTS).sort());
  });
});

// A10: over every route with an action. Top-level, so its cases are cited by their base name.
it.each(Object.keys(POSTS))("A10: QR-20: a post without its token changes nothing and shows the page again with a fresh token[%s]", async (id) => {
  const { path: where, fields } = POSTS[id]!;
  const b = new Browser(server.url);
  await b.signIn(ANNA, "bergen22");
  await b.open(where === "/sign-out" ? "/" : where);
  const oldToken = b.cookies.get("form_token");
  const before = await snapshot();
  for (const token of [null, "not-the-token", ""]) {
    const r = await b.post(where, fields, { token });
    expect(r.status, `token ${token}`).toBe(303);
    expect(r.location, `token ${token}`).toBe(where);
    expect(r.setCookies.some((c) => c.startsWith("form_token=")), `token ${token}`).toBe(true);
    expect(sessionCookie(r), `token ${token}`).toBeUndefined();
  }
  expect(b.cookies.get("form_token")).not.toBe(oldToken);
  expect(await snapshot()).toEqual(before);
  // The fresh token is accepted, and the same post then changes something: the check is what stopped it.
  await b.open(where === "/sign-out" ? "/" : where);
  const accepted = await b.post(where, fields);
  // A redirect (sign-in, sign-out) or the page with what came of it (booking).
  expect([200, 303]).toContain(accepted.status);
  expect(await snapshot()).not.toEqual(before);
});

it.each(Object.keys(POSTS))("A10: QR-20: a post with no token cookie changes nothing, with or without a token field and an Origin[%s]", async (id) => {
  const { path: where, fields } = POSTS[id]!;
  const b = new Browser(server.url);
  await b.signIn(ANNA, "bergen22");
  await b.open(where === "/sign-out" ? "/" : where);
  const seen = b.lastToken!;
  const before = await snapshot();
  for (const token of [null, seen, "not-the-token"]) {
    for (const origin of [null, server.url]) {
      b.cookies.delete("form_token");
      const r = await b.post(where, fields, { token, origin });
      expect(r.status, `token ${token}, origin ${origin}`).toBe(303);
      expect(sessionCookie(r), `token ${token}, origin ${origin}`).toBeUndefined();
    }
  }
  expect(await snapshot()).toEqual(before);
});

it.each(Object.keys(POSTS))("A10: QR-20: a post with another token cookie's token changes nothing[%s]", async (id) => {
  const { path: where, fields } = POSTS[id]!;
  const victim = new Browser(server.url);
  await victim.signIn(ANNA, "bergen22");
  await victim.open("/");
  const attacker = new Browser(server.url);
  await attacker.open("/sign-in");
  const before = await snapshot();
  const r = await victim.post(where, fields, { token: attacker.lastToken! });
  expect(r.status).toBe(303);
  expect(await snapshot()).toEqual(before);
});

it.each(Object.keys(POSTS))("A10: a post from another origin is refused and changes nothing[%s]", async (id) => {
  const { path: where, fields } = POSTS[id]!;
  const b = new Browser(server.url);
  await b.signIn(ANNA, "bergen22");
  await b.open(where === "/sign-out" ? "/" : where);
  const before = await snapshot();
  for (const origin of ["https://example.com", "null", "http://localhost:1"]) {
    const r = await b.post(where, fields, { origin });
    expect([400, 403], `${origin}`).toContain(r.status);
    expect(sessionCookie(r), origin).toBeUndefined();
  }
  expect(await snapshot()).toEqual(before);
});

describe("A10: no GET changes a stored record", () => {
  it("A10: S-01.02.01 #4: opening /sign-out leads to the list and signs nobody out", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    const before = await snapshot();
    const r = await b.get("/sign-out");
    expect([302, 303]).toContain(r.status);
    expect(r.location).toBe("/");
    expect(await snapshot()).toEqual(before);
    expect(await b.whoIsSignedIn()).toBe("Signed in as Anna Berg");
  });

  it("A10: opening every page, signed in or not, changes no stored record", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    const anonymous = new Browser(server.url);
    const before = await snapshot();
    for (const pattern of routePatterns().values()) {
      await b.get(addressFor(pattern));
      await anonymous.get(addressFor(pattern));
    }
    expect(await snapshot()).toEqual(before);
  });

  it("A10: S-01.01.09 #4: sign-out is a form that posts, not a link", async () => {
    const b = new Browser(server.url);
    await b.signIn(ANNA, "bergen22");
    const { html } = await b.get("/");
    expect(html).toMatch(/<form action="\/sign-out" method="post"><input type="hidden" name="form_token" value="[^"]+"\/><button type="submit">Sign out<\/button><\/form>/);
    expect(html).not.toMatch(/<a [^>]*href="\/sign-out"/);
  });
});

describe("A9: the return address", () => {
  it("A9: QR-22: next=https://example.com/ lands on the list after signing in", async () => {
    const r = await new Browser(server.url).signIn(ANNA, "bergen22", "https://example.com/");
    expect(r.status).toBe(303);
    expect(r.location).toBe("/");
  });
  it("A9: QR-22: an address on another site, with a path this site also has, lands on the list", async () => {
    const r = await new Browser(server.url).signIn(ANNA, "bergen22", "https://example.com/seminars/3/book");
    expect(r.status).toBe(303);
    expect(r.location).toBe("/");
  });

  it("A9: S-01.01.06 #2: after signing in the person lands on the return page, path and query", async () => {
    const r = await new Browser(server.url).signIn(ANNA, "bergen22", "/sign-in?x=1&y=2");
    expect(r.location).toBe("/sign-in?x=1&y=2");
  });

  it("A9: S-01.01.06 #6: an empty return address lands on the list", async () => {
    const b = new Browser(server.url);
    await b.open("/sign-in?next=");
    const r = await b.post("/sign-in?next=", { email: ANNA, password: "bergen22" });
    expect(r.location).toBe("/");
  });

  it("A9: S-01.01.06 #3: the return address is kept across a refused attempt", async () => {
    const b = new Browser(server.url);
    const refused = await b.signIn(ANNA, "wrong", "/sign-in?back=1");
    expect(refused.status).toBe(200);
    // The form posts to the page's own address, query included.
    expect(refused.html).toMatch(/<main><h1>Sign in<\/h1>.*<form method="post">/);
    const r = await b.post("/sign-in?next=%2Fsign-in%3Fback%3D1", { email: ANNA, password: "bergen22" }, { token: /name="form_token" value="([^"]+)"/.exec(refused.html)![1] });
    expect(r.location).toBe("/sign-in?back=1");
  });
});

describe("A9: pages that need an account", () => {
  it("A9: every page in the declared list is a route of the application", () => {
    const patterns = new Set(routePatterns().values());
    for (const p of PAGES_NEEDING_ACCOUNT) expect(patterns, p).toContain(p);
  });

  it("A9: every page in the declared list sends a visitor to sign in, by GET and by POST, before any other work", async () => {
    for (const p of PAGES_NEEDING_ACCOUNT) {
      const where = `${addressFor(p)}?q=1`;
      const b = new Browser(server.url);
      const before = await snapshot();
      const g = await b.get(where);
      expect(g.location, p).toBe(`/sign-in?next=${encodeURIComponent(where)}`);
      const s = await b.post(where, {}, { token: null });
      expect(s.location, p).toBe(`/sign-in?next=${encodeURIComponent(where)}`);
      expect(await snapshot()).toEqual(before);
    }
  });

  it("A9: a page not in the list is shown to a visitor", async () => {
    for (const [id, pattern] of routePatterns()) {
      if (PAGES_NEEDING_ACCOUNT.includes(pattern) || id === "root") continue;
      const r = await new Browser(server.url).get(addressFor(pattern));
      expect(r.location ?? "", pattern).not.toMatch(/^\/sign-in\?next=/);
    }
  });
});

describe("A9: the request middleware applies the declared list (a route the test declares)", () => {
  let services: Services;
  let accountId: number;
  const declared = createRequestMiddleware(["/declared/:id"]);

  beforeAll(async () => {
    const config = readConfig({
      DATABASE_URL: inject("appUrl"),
      SITE_URL: "http://localhost:3999",
      SESSION_SECRET: "a-test-secret-of-at-least-32-characters",
      SMTP_HOST: "localhost",
      SMTP_REQUIRE_TLS: "off",
      SMTP_REQUIRE_AUTH: "off",
    });
    services = createServices(config);
    accountId = (await owner.selectFrom("accounts").select("id").where("email", "=", ANNA).executeTakeFirstOrThrow()).id;
  });
  afterAll(async () => {
    await closeServices(services);
  });

  function call(pattern: string, init: RequestInit & { url?: string } = {}) {
    const context = new RouterContextProvider();
    context.set(servicesContext, services);
    const request = new Request(init.url ?? "http://localhost:3999/declared/7?q=1", init);
    const next = vi.fn(async () => new Response("the page"));
    const run = declared({ request, context, pattern, params: {}, url: new URL(request.url) } as never, next);
    return { run: run as Promise<Response>, next };
  }

  it("A9: a declared page without a session is sent to sign in with its path and query, and does no other work", async () => {
    for (const pattern of ["/declared/:id", "declared/:id"]) {
      const { run, next } = call(pattern);
      const r = await run;
      expect(r.status).toBe(303);
      expect(r.headers.get("Location")).toBe("/sign-in?next=%2Fdeclared%2F7%3Fq%3D1");
      expect(next).not.toHaveBeenCalled();
    }
  });

  it("A9: a post to a declared page without a session is sent to sign in before the token is checked", async () => {
    const { run, next } = call("/declared/:id", { method: "POST", body: new URLSearchParams({ x: "1" }) });
    const r = await run;
    expect(r.headers.get("Location")).toBe("/sign-in?next=%2Fdeclared%2F7%3Fq%3D1");
    expect(next).not.toHaveBeenCalled();
  });

  it("A9: a declared page with a live session is shown", async () => {
    const setCookie = await services.sessions.start(accountId, null);
    const { run, next } = call("/declared/:id", { headers: { Cookie: setCookie.split(";")[0]! } });
    expect(await (await run).text()).toBe("the page");
    expect(next).toHaveBeenCalledOnce();
  });

  it("A9: a page that is not declared is shown without a session", async () => {
    const { run, next } = call("/other/:id", { url: "http://localhost:3999/other/7" });
    expect(await (await run).text()).toBe("the page");
    expect(next).toHaveBeenCalledOnce();
  });
});

describe("AC6: nothing offers to create an account or reset a password", () => {
  it("A14: S-01.03.04 #2, #3a: the route list holds no account-creation or password route", () => {
    for (const pattern of routePatterns().values()) {
      expect(pattern).not.toMatch(/regist|sign-?up|account|password|reset|join|create/i);
    }
  });
});
