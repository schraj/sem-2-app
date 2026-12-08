import { test as base, expect, type Page } from "@playwright/test";
import pg from "pg";

const DB = process.env.DATABASE_URL ?? "postgres://spike:spike@localhost:55433/spike";

async function sessionRowCount(id?: string) {
  const c = new pg.Client(DB);
  await c.connect();
  try {
    const r = id
      ? await c.query("select count(*)::int n from sessions where id = $1", [id])
      : await c.query("select count(*)::int n from sessions");
    return r.rows[0].n as number;
  } finally {
    await c.end();
  }
}

/** Collects CSP violations (DOM event + console) and every console error; the test fails on any. */
const test = base.extend<{ csp: { violations: string[]; consoleErrors: string[] } }>({
  csp: async ({ page }, use) => {
    const violations: string[] = [];
    const consoleErrors: string[] = [];
    await page.exposeFunction("__reportCsp", (v: string) => violations.push(v));
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) =>
        (window as any).__reportCsp(`${e.violatedDirective} blocked ${e.blockedURI}`),
      );
    });
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text());
      if (/Content.Security.Policy/i.test(m.text())) violations.push(m.text());
    });
    page.on("pageerror", (e) => consoleErrors.push(String(e)));
    // Fail if the page tries any host other than localhost.
    page.on("request", (r) => {
      const h = new URL(r.url()).hostname;
      if (h !== "localhost") consoleErrors.push(`external request ${r.url()}`);
    });
    await use({ violations, consoleErrors });
    expect(violations, "CSP violations").toEqual([]);
    expect(consoleErrors, "console errors").toEqual([]);
  },
});

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("anna.berg@example.org");
  await page.getByLabel("Password").fill("bergen22");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Seminars" })).toBeVisible();
}

async function sessionId(page: Page) {
  const c = (await page.context().cookies()).find((c) => c.name === "__session");
  expect(c, "session cookie").toBeTruthy();
  expect(c!.httpOnly).toBe(true);
  expect(c!.sameSite).toBe("Lax");
  // Signed cookie value: "<base64 JSON of id>.<signature>"
  const raw = decodeURIComponent(c!.value);
  return JSON.parse(Buffer.from(raw.slice(0, raw.lastIndexOf(".")), "base64").toString()) as string;
}

for (const js of [true, false]) {
  test.describe(`JavaScript ${js ? "on" : "off"}`, () => {
    test.use({ javaScriptEnabled: js });

    test("sign in, read seminars, book, sign out, no CSP violation", async ({ page, csp }) => {
      const dataRequests: string[] = [];
      page.on("request", (r) => {
        if (new URL(r.url()).pathname.endsWith(".data")) dataRequests.push(`${r.method()} ${r.url()}`);
      });

      const res = await page.goto("/login");
      const policy = res!.headers()["content-security-policy"];
      expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/);
      expect(policy).not.toContain("unsafe-inline");
      expect(policy).toMatch(/style-src 'self'(;|$)/);

      await signIn(page);
      const id = await sessionId(page);
      expect(await sessionRowCount(id)).toBe(1);

      if (js) await expect(page.locator("main")).toHaveAttribute("data-hydrated", "yes");
      else await expect(page.locator("main")).toHaveAttribute("data-hydrated", "no");

      // Kysely read + Temporal formatting in Europe/London
      await expect(page.getByTestId("date-1")).toHaveText("Sunday, 29 March 2026");
      await expect(page.getByTestId("created-1")).toHaveText("1 Jul 2026, 01:30 BST");
      await expect(page.getByTestId("created-2")).toHaveText("31 Dec 2026, 23:30 GMT");

      const before = Number(await page.getByTestId("booked-1").textContent());
      await page.getByRole("button", { name: "Book sem-2-spike Clock change seminar" }).click();
      await expect(page.getByRole("status")).toHaveText("Booked seminar 1.");
      await expect(page.getByTestId("booked-1")).toHaveText(String(before + 1));

      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      expect(await sessionRowCount(id), "session row deleted on sign-out").toBe(0);

      // With JS the forms went through React Router's fetch (.data) path; without, plain posts.
      if (js) expect(dataRequests.some((r) => r.startsWith("POST"))).toBe(true);
      else expect(dataRequests).toEqual([]);
      console.log(`JS ${js ? "on" : "off"} data requests:`, dataRequests);
    });
  });
}

test("a POST without the CSRF token is refused with 403 (document and data requests)", async ({ page, csp }) => {
  await signIn(page);
  const req = page.context().request; // carries the session cookie
  const noToken = await req.post("/?index", { form: { seminarId: "1" }, maxRedirects: 0 });
  expect(noToken.status()).toBe(403);
  const badToken = await req.post("/?index", { form: { seminarId: "1", csrf: "x".repeat(43) }, maxRedirects: 0 });
  expect(badToken.status()).toBe(403);
  const dataNoToken = await req.post("/_.data?index", { form: { seminarId: "1" }, maxRedirects: 0 });
  expect(dataNoToken.status()).toBe(403);
  const logoutNoToken = await req.post("/logout", { form: {}, maxRedirects: 0 });
  expect(logoutNoToken.status()).toBe(403);
  const loginNoToken = await page.context().browser()!.newContext().then((c) =>
    c.request.post("http://localhost:3100/login", { form: { email: "a", password: "b" }, maxRedirects: 0 }),
  );
  expect(loginNoToken.status()).toBe(403);
});

test("the CSP check bites: an inline script without the nonce is reported", async ({ browser }) => {
  const page = await browser.newPage();
  const seen: string[] = [];
  page.on("console", (m) => { if (/Content.Security.Policy/i.test(m.text())) seen.push(m.text()); });
  await page.goto("/login");
  await page.evaluate(() => {
    const s = document.createElement("script");
    s.textContent = "window.__ran = true";
    document.body.append(s);
  });
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__ran)).toBeUndefined();
  await page.close();
});
