import { type Kysely, sql } from "kysely";

// A session's absolute limit (DR-18) counts from when the session was created. Sessions that exist when this runs
// count from now.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE sessions ADD COLUMN created_at timestamptz NOT NULL DEFAULT now()`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE sessions DROP COLUMN created_at`.execute(db);
}
