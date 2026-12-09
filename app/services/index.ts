import { HEALTH_PROBE, type Config } from "../config.ts";
import { createDb, type Database } from "../db/index.ts";
import { createFormTokens, type FormTokens } from "./form-tokens.ts";
import { createHealth, serverProbes, type Health } from "./health.ts";
import { createLogger, type Logger } from "./log.ts";
import { createPasswordChecker, type PasswordChecker } from "./passwords.ts";
import { createRelayTransport } from "./relay.ts";
import { createSessions, type Sessions } from "./sessions.ts";

/** The services, made once when the server starts and shared by every request. */
export type Services = {
  config: Config;
  db: Database;
  log: Logger;
  passwords: PasswordChecker;
  sessions: Sessions;
  formTokens: FormTokens;
  health: Health;
};

export function createServices(config: Config): Services {
  const log = createLogger(config.logLevel);
  const db = createDb(config.databaseUrl);
  // The cookies are Secure when the configured site address is HTTPS, whatever a proxy says (DR-06).
  const cookies = { secret: config.sessionSecret, secure: config.siteUrl.protocol === "https:" };
  return {
    config,
    db,
    log,
    passwords: createPasswordChecker(),
    sessions: createSessions(db, cookies),
    formTokens: createFormTokens(cookies),
    // The probe has a transport of its own, made with the same options as the mail's (app/services/relay.ts).
    health: createHealth(serverProbes(db, createRelayTransport(config.smtp, HEALTH_PROBE.timeLimitMs))),
  };
}

export async function closeServices(s: Services): Promise<void> {
  await s.db.destroy();
}
