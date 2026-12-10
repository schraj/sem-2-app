import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "../../app/config.ts";

const valid = {
  DATABASE_URL: "postgres://seminars_app:x@localhost:5432/seminars",
  SITE_URL: "https://seminars.example.org",
  SESSION_SECRET: "s".repeat(32), // a test value, not a secret
  SMTP_HOST: "relay.example.org",
  SMTP_USER: "user",
  SMTP_PASSWORD: "secret",
};

function problems(env: Record<string, string | undefined>): string[] {
  try {
    readConfig(env);
    return [];
  } catch (e) {
    if (e instanceof ConfigError) return e.problems;
    throw e;
  }
}

describe("A19: the configuration is checked at start", () => {
  it("A19: QR-01: S-04.03.05 #1a: a complete configuration is read, with the organisation's values as defaults (DR-09)", () => {
    const c = readConfig(valid);
    expect(c.signinMaxFailures).toBe(5);
    expect(c.signinLockMinutes).toBe(15);
    expect(c.bookingCloseHour).toBe(17);
    expect(c.clientMaxFailures).toBe(20);
    expect(c.clientWindowMinutes).toBe(15);
    expect(c.trustProxy).toBe(0);
    expect(c.port).toBe(3000);
    expect(c.testMode).toBe(false);
    expect(c.siteUrl.origin).toBe("https://seminars.example.org");
  });

  it("A19: every missing required setting is named", () => {
    const p = problems({});
    for (const name of ["DATABASE_URL", "SITE_URL", "SESSION_SECRET", "SMTP_HOST"]) {
      expect(p.some((x) => x.startsWith(name))).toBe(true);
    }
  });

  it("A19: a session secret shorter than 32 characters is refused", () => {
    expect(problems({ ...valid, SESSION_SECRET: "short" })).toEqual(["SESSION_SECRET must be at least 32 characters"]);
  });

  it.each([
    ["with a path", "https://seminars.example.org/app"],
    ["with a query", "https://seminars.example.org/?x=1"],
    ["without a scheme", "seminars.example.org"],
    ["with another scheme", "ftp://seminars.example.org"],
    ["with credentials", "https://a:b@seminars.example.org"],
  ])("A19: a site address %s is refused", (_, url) => {
    expect(problems({ ...valid, SITE_URL: url })).toHaveLength(1);
  });

  it("A20: the relay's encryption and sign-in are required unless switched off", () => {
    expect(readConfig(valid).smtp).toMatchObject({ requireTls: true, requireAuth: true });
    expect(problems({ ...valid, SMTP_USER: undefined, SMTP_PASSWORD: undefined })).toEqual([
      "SMTP_USER SMTP_USER and SMTP_PASSWORD are required while SMTP_REQUIRE_AUTH is on",
    ]);
    const off = readConfig({ ...valid, SMTP_USER: "", SMTP_PASSWORD: "", SMTP_REQUIRE_AUTH: "off", SMTP_REQUIRE_TLS: "off" });
    expect(off.smtp).toMatchObject({ requireTls: false, requireAuth: false });
    expect(problems({ ...valid, SMTP_REQUIRE_TLS: "no" })).toHaveLength(1);
  });

  it("A14: APP_ENV=test is refused unless the site address is a loopback address", () => {
    expect(problems({ ...valid, APP_ENV: "test" })).toHaveLength(1);
    for (const site of ["http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000"]) {
      expect(readConfig({ ...valid, APP_ENV: "test", SITE_URL: site }).testMode).toBe(true);
    }
    expect(readConfig({ ...valid, APP_ENV: "production" }).testMode).toBe(false);
  });

  // Review finding #154: names that only look like this machine are not loopback addresses, and test mode is refused on
  // each of them.
  it("A14: QR-16b: APP_ENV=test is refused on a site address that only looks like this machine's", () => {
    for (const site of [
      "http://127.evil.example",
      "http://127.0.0.1.evil.example",
      "http://evil.localhost",
      "http://localhost.evil.example",
      "http://0.0.0.0:3000",
      "http://[::]:3000",
      "http://128.0.0.1",
    ]) {
      expect(problems({ ...valid, APP_ENV: "test", SITE_URL: site }), site).toHaveLength(1);
    }
  });

  // Review finding #156 (review-claude-09): the README says to copy .env.example to .env; a copy must not switch the
  // test-only routes on (QR-16: no unsafe default unless overridden).
  it("A14: QR-16b: the example settings do not switch on test mode", () => {
    const example = Object.fromEntries(
      readFileSync(".env.example", "utf8")
        .split("\n")
        .filter((l) => /^[A-Z_]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
    );
    expect(example.APP_ENV).toBeUndefined();
    expect(readConfig({ ...example, SESSION_SECRET: "x".repeat(32) }).testMode).toBe(false);
  });

  it("A19: the proxy setting is a hop count; trusting every proxy is refused", () => {
    expect(readConfig({ ...valid, TRUST_PROXY: "1" }).trustProxy).toBe(1);
    expect(problems({ ...valid, TRUST_PROXY: "true" })).toHaveLength(1);
    expect(problems({ ...valid, TRUST_PROXY: "-1" })).toHaveLength(1);
  });

  it("A19: the organisation's values can be set, and malformed ones are refused", () => {
    expect(readConfig({ ...valid, SIGNIN_MAX_FAILURES: "3", BOOKING_CLOSE_HOUR: "9" })).toMatchObject({
      signinMaxFailures: 3,
      bookingCloseHour: 9,
    });
    expect(problems({ ...valid, BOOKING_CLOSE_HOUR: "24" })).toHaveLength(1);
    expect(problems({ ...valid, SIGNIN_MAX_FAILURES: "five" })).toHaveLength(1);
  });

  it("A19: DR-18: a session's idle time and absolute limit default to 30 minutes and 8 hours, and can be set", () => {
    expect(readConfig(valid).session).toEqual({ idleMinutes: 30, maxHours: 8 });
    expect(readConfig({ ...valid, SESSION_IDLE_MINUTES: "15", SESSION_MAX_HOURS: "4" }).session).toEqual({ idleMinutes: 15, maxHours: 4 });
    expect(problems({ ...valid, SESSION_IDLE_MINUTES: "0" })).toHaveLength(1);
    expect(problems({ ...valid, SESSION_MAX_HOURS: "half a day" })).toHaveLength(1);
    expect(problems({ ...valid, SESSION_MAX_HOURS: "721" })).toHaveLength(1);
  });

  it("A19: DR-18: an idle time longer than the absolute limit is refused", () => {
    expect(problems({ ...valid, SESSION_IDLE_MINUTES: "61", SESSION_MAX_HOURS: "1" })).toEqual([
      "SESSION_IDLE_MINUTES must not be longer than SESSION_MAX_HOURS",
    ]);
    expect(readConfig({ ...valid, SESSION_IDLE_MINUTES: "60", SESSION_MAX_HOURS: "1" }).session.idleMinutes).toBe(60);
  });

  it("A19: an empty variable means the default", () => {
    expect(readConfig({ ...valid, PORT: "" }).port).toBe(3000);
  });
});
