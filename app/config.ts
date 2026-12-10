import { z } from "zod";

// The server's configuration (docs/system-design.md §6.3, DR-09): read from environment variables once, at start,
// and checked. The server refuses to start when a setting is missing or malformed (A19). The organisation's values
// (lockout, closing hour) have legacy's numbers as defaults and come from here only, never from a request or the
// settings table.

const onOff = (dflt: "on" | "off") =>
  z
    .enum(["on", "off"], { error: 'must be "on" or "off"' })
    .default(dflt)
    .transform((v) => v === "on");

const whole = (dflt: number, min: number, max: number) =>
  z.coerce
    .number({ error: "must be a whole number" })
    .int("must be a whole number")
    .min(min, `must be at least ${min}`)
    .max(max, `must be at most ${max}`)
    .default(dflt);

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** True when the address names this machine only. */
export function isLoopback(url: URL): boolean {
  return LOOPBACK_HOSTS.has(url.hostname) || /^127\.\d+\.\d+\.\d+$/.test(url.hostname);
}

const siteUrl = z
  .string({ error: "is required" })
  .transform((s, ctx) => {
    let url: URL;
    try {
      url = new URL(s);
    } catch {
      ctx.addIssue({ code: "custom", message: "must be an absolute address such as https://seminars.example.org" });
      return z.NEVER;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      ctx.addIssue({ code: "custom", message: "must start with http:// or https://" });
      return z.NEVER;
    }
    if (url.pathname !== "/" || url.search !== "" || url.hash !== "" || url.username !== "" || url.password !== "") {
      ctx.addIssue({ code: "custom", message: "must be scheme, host and port only, with no path, query or credentials" });
      return z.NEVER;
    }
    return url;
  });

const schema = z
  .object({
    DATABASE_URL: z.string({ error: "is required" }).min(1, "is required"),
    SITE_URL: siteUrl,
    SESSION_SECRET: z.string({ error: "is required" }).min(32, "must be at least 32 characters"),
    SMTP_HOST: z.string({ error: "is required" }).min(1, "is required"),
    SMTP_PORT: whole(587, 1, 65535),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_REQUIRE_TLS: onOff("on"),
    SMTP_REQUIRE_AUTH: onOff("on"),
    SIGNIN_MAX_FAILURES: whole(5, 1, 1000),
    SIGNIN_LOCK_MINUTES: whole(15, 1, 24 * 60),
    BOOKING_CLOSE_HOUR: whole(17, 0, 23),
    CLIENT_MAX_FAILURES: whole(20, 1, 100000),
    CLIENT_WINDOW_MINUTES: whole(15, 1, 24 * 60),
    // A session's idle time and absolute limit (DR-18): the defaults are the OWASP Session Management Cheat Sheet's
    // upper figures for a low-risk application used through a working day (idle 15-30 minutes, absolute 4-8 hours),
    // within NIST SP 800-63B-4's limits for AAL2 (inactivity at most 1 hour, overall at most 24 hours).
    SESSION_IDLE_MINUTES: whole(30, 1, 24 * 60),
    SESSION_MAX_HOURS: whole(8, 1, 30 * 24),
    TRUST_PROXY: whole(0, 0, 10),
    APP_ENV: z.string().optional(),
    PORT: whole(3000, 1, 65535),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  })
  .superRefine((c, ctx) => {
    if (c.SMTP_REQUIRE_AUTH && (!c.SMTP_USER || !c.SMTP_PASSWORD)) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_USER"],
        message: "SMTP_USER and SMTP_PASSWORD are required while SMTP_REQUIRE_AUTH is on",
      });
    }
    if (c.SESSION_IDLE_MINUTES > c.SESSION_MAX_HOURS * 60) {
      ctx.addIssue({
        code: "custom",
        path: ["SESSION_IDLE_MINUTES"],
        message: "must not be longer than SESSION_MAX_HOURS",
      });
    }
    if (c.APP_ENV === "test" && !isLoopback(c.SITE_URL)) {
      ctx.addIssue({
        code: "custom",
        path: ["APP_ENV"],
        message: "APP_ENV=test is refused unless SITE_URL is a loopback address (localhost, 127.0.0.1, [::1])",
      });
    }
  });

export type Config = {
  databaseUrl: string;
  siteUrl: URL;
  sessionSecret: string;
  smtp: { host: string; port: number; user?: string; password?: string; requireTls: boolean; requireAuth: boolean };
  signinMaxFailures: number;
  signinLockMinutes: number;
  bookingCloseHour: number;
  clientMaxFailures: number;
  clientWindowMinutes: number;
  /** How long a session lasts without a request, and at most from sign-in (DR-18). */
  session: { idleMinutes: number; maxHours: number };
  trustProxy: number;
  testMode: boolean;
  port: number;
  logLevel: string;
};

export class ConfigError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`The server's configuration is not valid:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.problems = problems;
  }
}

/** Reads and checks the configuration from `env`; throws a ConfigError naming every problem. */
export function readConfig(env: Record<string, string | undefined>): Config {
  // An empty variable counts as unset, so that `FOO=` in a file means "use the default".
  const present = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ""));
  const parsed = schema.safeParse(present);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((i) => `${i.path.join(".") || "configuration"} ${i.message}`));
  }
  const c = parsed.data;
  return {
    databaseUrl: c.DATABASE_URL,
    siteUrl: c.SITE_URL,
    sessionSecret: c.SESSION_SECRET,
    smtp: {
      host: c.SMTP_HOST,
      port: c.SMTP_PORT,
      user: c.SMTP_USER,
      password: c.SMTP_PASSWORD,
      requireTls: c.SMTP_REQUIRE_TLS,
      requireAuth: c.SMTP_REQUIRE_AUTH,
    },
    signinMaxFailures: c.SIGNIN_MAX_FAILURES,
    signinLockMinutes: c.SIGNIN_LOCK_MINUTES,
    bookingCloseHour: c.BOOKING_CLOSE_HOUR,
    clientMaxFailures: c.CLIENT_MAX_FAILURES,
    clientWindowMinutes: c.CLIENT_WINDOW_MINUTES,
    session: { idleMinutes: c.SESSION_IDLE_MINUTES, maxHours: c.SESSION_MAX_HOURS },
    trustProxy: c.TRUST_PROXY,
    testMode: c.APP_ENV === "test",
    port: c.PORT,
    logLevel: c.LOG_LEVEL,
  };
}

/**
 * The health check's figures (A13), fixed in the code and never read from a request or the environment: how long each
 * round trip (to the database, to the mail relay) may take before it counts as failed, and how long a probe's result is
 * given to every caller before a new probe runs.
 */
export const HEALTH_PROBE = Object.freeze({ timeLimitMs: 3_000, reuseMs: 5_000 });

/** How long a new database connection may take before the attempt counts as failed (A15: the database not available). */
export const DATABASE_CONNECT_TIME_LIMIT_MS = 5_000;
