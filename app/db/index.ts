import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { DATABASE_CONNECT_TIME_LIMIT_MS } from "../config.ts";
import type { DB } from "./tables.ts";

// Where the connection is made, PostgreSQL's values are turned into the forms the application works with (DR-03):
//   date (OID 1082) stays text ("2026-12-08"): pg would make it a Date at local midnight, which shifts the day in any
//     zone west of the server; the domain reads it as a Temporal.PlainDate (DR-11);
//   bigint (OID 20, what count(*) returns) becomes a number: every count here is far below 2^53.
pg.types.setTypeParser(1082, (v: string) => v);
pg.types.setTypeParser(20, (v: string) => Number(v));

export type Database = Kysely<DB>;

/** A connection pool for `url`, for a service that needs the pool itself (the per-client limit, DR-12). */
export function createPool(url: string, options: { max?: number } = {}): pg.Pool {
  return new pg.Pool({ connectionString: url, max: options.max ?? 10, connectionTimeoutMillis: DATABASE_CONNECT_TIME_LIMIT_MS });
}

/** A query builder over a new pool for `url`, or over `pool`. Close it with `db.destroy()`, which ends the pool. */
export function createDb(urlOrPool: string | pg.Pool, options: { max?: number } = {}): Database {
  const pool = typeof urlOrPool === "string" ? createPool(urlOrPool, options) : urlOrPool;
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
}

// The errors that mean the database cannot be reached at all, as against an error from a query on a working
// connection (A15, QR-11): the network refused or could not find it, the connection attempt timed out, the connection
// was cut, the server said it cannot take connections (SQLSTATE class 08, 57P01-57P03), or it refused to open the
// database for the application (no such database, 3D000; the role or its password refused, class 28).
const UNREACHABLE_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "57P01",
  "57P02",
  "57P03",
  "3D000",
]);
const UNREACHABLE_MESSAGES = [/^timeout exceeded when trying to connect/i, /^Connection terminated/i];

/** True when `error` says the database could not be reached, rather than that a query failed. */
export function isDatabaseUnreachable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && (UNREACHABLE_CODES.has(code) || code.startsWith("08") || code.startsWith("28"))) return true;
  if (UNREACHABLE_MESSAGES.some((m) => m.test(error.message))) return true;
  // A host name with more than one address (localhost: ::1 and 127.0.0.1) fails with every attempt's error.
  if (error instanceof AggregateError) return error.errors.length > 0 && error.errors.every(isDatabaseUnreachable);
  return false;
}
