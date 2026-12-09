import { pino, type Logger } from "pino";
import type { Config } from "../config.ts";
import { createDb, type Database } from "../db/index.ts";

/** The services, made once when the server starts and shared by every request. */
export type Services = {
  config: Config;
  db: Database;
  log: Logger;
};

export function createServices(config: Config): Services {
  const log = pino({ level: config.logLevel });
  const db = createDb(config.databaseUrl);
  return { config, db, log };
}

export async function closeServices(s: Services): Promise<void> {
  await s.db.destroy();
}
