import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { DB } from "./tables.ts";

// Where the connection is made, PostgreSQL's values are turned into the forms the application works with (DR-03):
//   date (OID 1082) stays text ("2026-12-08"): pg would make it a Date at local midnight, which shifts the day in any
//     zone west of the server; the domain reads it as a Temporal.PlainDate (DR-11);
//   bigint (OID 20, what count(*) returns) becomes a number: every count here is far below 2^53.
pg.types.setTypeParser(1082, (v: string) => v);
pg.types.setTypeParser(20, (v: string) => Number(v));

export type Database = Kysely<DB>;

/** A connection pool and query builder for `url`. Close it with `db.destroy()`. */
export function createDb(url: string, options: { max?: number } = {}): Database {
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url, max: options.max ?? 10 }) }),
  });
}
