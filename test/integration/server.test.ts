import { createServer } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "../../app/db/index.ts";
import { emptyDatabase, ownerDb } from "./db.ts";
import { serverRefuses, startServer, type RunningServer } from "./server.ts";

let owner: Database;
let server: RunningServer;

beforeAll(async () => {
  owner = ownerDb();
  await emptyDatabase(owner);
  server = await startServer();
});
afterAll(async () => {
  await server?.stop();
  await owner?.destroy();
});

async function stylesheetPath(): Promise<string> {
  const html = await (await fetch(`${server.url}/`)).text();
  const m = /href="(\/assets\/[^"]+\.css)"/.exec(html);
  if (!m) throw new Error("no stylesheet link on the list page");
  return m[1]!;
}

const EXPECTED_CSP =
  "default-src 'self';script-src 'none';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';form-action 'self';base-uri 'none'";

// A11: every response carries the security headers (a top-level test, so its cases are cited by their base name).
it.each([
  ["a page", "/"],
  ["the sign-in page", "/sign-in"],
  ["a redirect", "/sign-out"],
  ["a refused post", "POST /sign-out"],
  ["an address with no page", "/no-such-page"],
  ["a framework data address", "/_.data"],
  ["a static file", "STYLESHEET"],
])("A11: QR-18: the security headers[%s]", async (_, path) => {
  const post = path.startsWith("POST ");
  const where = post ? path.slice(5) : path === "STYLESHEET" ? await stylesheetPath() : path;
  const res = await fetch(`${server.url}${where}`, { redirect: "manual", method: post ? "POST" : "GET" });
  expect(res.headers.get("content-security-policy")).toBe(EXPECTED_CSP);
  expect(res.headers.get("x-frame-options")).toBe("DENY");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect(res.headers.get("referrer-policy")).toBe("same-origin");
  // The site address is plain HTTP here: no HSTS and no upgrade.
  expect(res.headers.get("strict-transport-security")).toBeNull();
  expect(res.headers.get("x-powered-by")).toBeNull();
});

describe("A11: pages", () => {
  it("A11: A17: a page sends no script", async () => {
    for (const page of ["/", "/sign-in"]) {
      const html = await (await fetch(`${server.url}${page}`)).text();
      expect(html, page).not.toMatch(/<script/i);
    }
  });
});

describe("A21: the framework's data addresses are closed", () => {
  it("A21: every framework data address answers not found", async () => {
    for (const path of ["/_.data", "/index.data", "/anything.data", "/__manifest", "/__manifest?paths=%2F"]) {
      const res = await fetch(`${server.url}${path}`);
      expect(res.status, path).toBe(404);
      expect(await res.text(), path).toBe("Not found");
    }
  });
});

describe("A2: the team's settings show on the next page", () => {
  it("A2: S-01.03.01 #3, S-04.03.01 #1: the site name and contact address are read for each request", async () => {
    let html = await (await fetch(`${server.url}/`)).text();
    expect(html).toContain("<title>Seminars - Staff Development Seminars</title>");
    expect(html).toContain("Questions about a seminar? Contact staffdev@example.org");
    await owner.updateTable("settings").set({ value: "Another Site" }).where("name", "=", "site_name").execute();
    await owner.deleteFrom("settings").where("name", "=", "contact_email").execute();
    html = await (await fetch(`${server.url}/`)).text();
    expect(html).toContain("<title>Seminars - Another Site</title>");
    expect(html).toContain("Questions about a seminar? Contact</p>");
    await emptyDatabase(owner);
  });
});

describe("A19: the server starts only on a complete, well-formed configuration", () => {
  it("A19: a short session secret stops the server before it listens, naming the setting", async () => {
    const r = await serverRefuses({ SESSION_SECRET: "too-short" });
    expect(r.code).toBe(1);
    expect(r.output).toContain("SESSION_SECRET must be at least 32 characters");
  });
  it("A15: a port another process holds stops the server with an error, not a clean exit that claims it is listening", async () => {
    const holder = createServer();
    await new Promise<void>((resolve) => holder.listen(0, resolve));
    try {
      const port = (holder.address() as { port: number }).port;
      const r = await serverRefuses({ PORT: String(port) });
      expect(r.code).toBe(1);
      expect(r.output).toContain('"code":"EADDRINUSE"');
      expect(r.output).not.toContain('"msg":"listening"');
    } finally {
      await new Promise((resolve) => holder.close(resolve));
    }
  });
  it("A14: APP_ENV=test with a site address that is not loopback stops the server", async () => {
    const r = await serverRefuses({ APP_ENV: "test", SITE_URL: "https://seminars.example.org" });
    expect(r.code).toBe(1);
    expect(r.output).toContain("APP_ENV=test is refused");
  });
});
