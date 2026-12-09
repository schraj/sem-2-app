import { type Kysely, sql } from "kysely";

// The schema (docs/system-design.md §5, DR-04). An applied migration is never edited: change the schema with a new one.
//
// The application connects as the role `seminars_app`, which may read, add and change records but not delete them;
// a trigger lets a booking change only by its cancellation moment going from empty to a moment (A7). Migrations and the
// team's statements run as the database's owner. `db/setup.ts` creates both roles.

// The characters legacy's trimming removes (A22): space, tab, line feed, carriage return, vertical tab.
const TRIMMED = sql.lit(" \t\n\r\u000b");

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`.execute(db);

  await sql`
    CREATE TABLE settings (
      name text PRIMARY KEY,
      value text
    )`.execute(db);

  await sql`
    CREATE TABLE accounts (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      email text NOT NULL,
      password_hash text NOT NULL,
      name text NOT NULL,
      department text,
      active boolean NOT NULL DEFAULT true,
      failed_logins integer NOT NULL DEFAULT 0,
      last_failed_at timestamptz,
      last_login_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT accounts_email_unique UNIQUE (email),
      CONSTRAINT accounts_email_normalised CHECK (email = lower(email) AND email = btrim(email, ${TRIMMED}) AND email <> ''),
      CONSTRAINT accounts_password_hash_bcrypt CHECK (password_hash ~ '^\\$2a\\$(1[2-9]|[2-3][0-9])\\$')
    )`.execute(db);

  await sql`
    CREATE TABLE seminars (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      title text NOT NULL,
      description text,
      seminar_date date NOT NULL,
      start_time text,
      room text,
      capacity integer NOT NULL DEFAULT 20 CONSTRAINT seminars_capacity_not_negative CHECK (capacity >= 0),
      removed_at timestamptz
    )`.execute(db);

  await sql`
    CREATE TABLE bookings (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      seminar_id integer NOT NULL REFERENCES seminars (id) ON DELETE RESTRICT,
      account_id integer NOT NULL REFERENCES accounts (id) ON DELETE RESTRICT,
      name text NOT NULL,
      dietary text NOT NULL DEFAULT '' CONSTRAINT bookings_dietary_length CHECK (char_length(dietary) <= 200),
      cancel_key_hash bytea NOT NULL CONSTRAINT bookings_cancel_key_hash_unique UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now(),
      cancelled_at timestamptz
    )`.execute(db);
  await sql`
    CREATE UNIQUE INDEX bookings_one_live_per_account ON bookings (seminar_id, account_id) WHERE cancelled_at IS NULL
  `.execute(db);
  await sql`CREATE INDEX bookings_live_by_seminar ON bookings (seminar_id) WHERE cancelled_at IS NULL`.execute(db);

  // A booking changes only by being cancelled, once (A7).
  await sql`
    CREATE FUNCTION bookings_only_cancel() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF OLD.cancelled_at IS NULL AND NEW.cancelled_at IS NOT NULL
         AND (NEW.id, NEW.seminar_id, NEW.account_id, NEW.name, NEW.dietary, NEW.cancel_key_hash, NEW.created_at)
             IS NOT DISTINCT FROM
             (OLD.id, OLD.seminar_id, OLD.account_id, OLD.name, OLD.dietary, OLD.cancel_key_hash, OLD.created_at)
      THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'a booking can only be cancelled, once' USING ERRCODE = 'check_violation';
    END
    $$`.execute(db);
  await sql`
    CREATE TRIGGER bookings_only_cancel BEFORE UPDATE ON bookings
    FOR EACH ROW EXECUTE FUNCTION bookings_only_cancel()`.execute(db);

  // Sessions (DR-06): created, renewed and ended by the application, so it may delete them.
  await sql`
    CREATE TABLE sessions (
      id text PRIMARY KEY,
      data jsonb NOT NULL,
      expires_at timestamptz NOT NULL
    )`.execute(db);
  await sql`CREATE INDEX sessions_expires_at ON sessions (expires_at)`.execute(db);

  // The per-client sign-in limit's counters (DR-12), in the layout rate-limiter-flexible's PostgreSQL store uses,
  // created here so that the application's role needs no right to create tables.
  await sql`
    CREATE TABLE signin_client_limit (
      key varchar(255) PRIMARY KEY,
      points integer NOT NULL DEFAULT 0,
      expire bigint
    )`.execute(db);

  await sql`GRANT SELECT, INSERT, UPDATE ON settings, accounts, seminars, bookings TO seminars_app`.execute(db);
  await sql`GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, signin_client_limit TO seminars_app`.execute(db);
}

export async function down(): Promise<void> {
  throw new Error("The first migration is not undone: drop the database instead.");
}
