import { sql } from "kysely";
import { inject } from "vitest";
import { createDb, type Database } from "../../app/db/index.ts";
import { createReferenceData } from "../../db/reference-data.ts";

/** A connection as the database's owner (what db/ commands use). */
export const ownerDb = (): Database => createDb(inject("ownerUrl"), { max: 2 });
/** A connection as the application's role (what the server uses). */
export const appDb = (): Database => createDb(inject("appUrl"), { max: 4 });

/** Empties every table and puts back the reference data. */
export async function emptyDatabase(owner: Database): Promise<void> {
  await sql`TRUNCATE bookings, seminars, accounts, sessions, signin_client_limit, settings RESTART IDENTITY`.execute(owner);
  await createReferenceData(owner);
}

/** A bcrypt hash of cost 12 in the `$2a$` form the schema accepts, made by the team's statement (DR-08). */
export async function teamHash(owner: Database, password: string): Promise<string> {
  const r = await sql<{ h: string }>`SELECT crypt(encode(digest(${password}, 'sha256'), 'hex'), gen_salt('bf', 12)) AS h`.execute(owner);
  return r.rows[0]!.h;
}
