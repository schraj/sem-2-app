import { pino, type Logger } from "pino";
import type { Config } from "../config.ts";
import { createDb, createPool, type Database } from "../db/index.ts";
import { createClientLimit, type ClientLimit } from "./client-limit.ts";
import { createFormTokens, type FormTokens } from "./form-tokens.ts";
import { createMailer, type Mailer } from "./mail.ts";
import { createPasswordChecker, type PasswordChecker } from "./passwords.ts";
import { createSessions, type Sessions } from "./sessions.ts";

/** The services, made once when the server starts and shared by every request. */
export type Services = {
  config: Config;
  db: Database;
  log: Logger;
  passwords: PasswordChecker;
  sessions: Sessions;
  formTokens: FormTokens;
  /** The one mail transport, made from the configuration at start (DR-10). */
  mailer: Mailer;
  /** The per-client limit on failed sign-ins (A12, DR-12). */
  clientLimit: ClientLimit;
};

export function createServices(config: Config): Services {
  const log = pino({ level: config.logLevel });
  // One pool: the query builder and the per-client limit share it, and closing the query builder ends it.
  const pool = createPool(config.databaseUrl);
  const db = createDb(pool);
  // The cookies are Secure when the configured site address is HTTPS, whatever a proxy says (DR-06).
  const cookies = { secret: config.sessionSecret, secure: config.siteUrl.protocol === "https:" };
  return {
    config,
    db,
    log,
    passwords: createPasswordChecker(),
    sessions: createSessions(db, cookies),
    formTokens: createFormTokens(cookies),
    mailer: createMailer(config.smtp, log),
    clientLimit: createClientLimit(
      pool,
      { maxFailures: config.clientMaxFailures, windowSeconds: config.clientWindowMinutes * 60 },
      log,
    ),
  };
}

export async function closeServices(s: Services): Promise<void> {
  s.mailer.close();
  await s.db.destroy();
}
