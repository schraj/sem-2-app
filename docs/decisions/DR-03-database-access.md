# DR-03 Database access: Kysely and its migrator

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

The application reads and writes PostgreSQL through Kysely, a typed SQL query builder over `pg`, and changes the schema
only through numbered Kysely migrations, run once by a command before the server starts.

## Summary

- **Chosen:** Kysely 0.29 on `pg`. Queries read like SQL and are checked by the compiler against the table types;
  migrations are TypeScript files with SQL-shaped steps, applied in order and recorded in the database.
- **Conditions from the attack:** PostgreSQL returns counts and big integers as text, so one place parses them into
  numbers; `date` columns are read as text (the spike showed `pg` shifts them by the server's zone). Both are set where
  the connection is made.
- **Cost:** the table types are generated from the migrated schema (`kysely-codegen`), so they cannot drift; Kysely is
  before version 1.
- **Rejected:** hand-written SQL with our own migration runner (economy: a maintained runner exists); Drizzle (its
  migrator applies out-of-order migrations silently, a real risk with parallel work items).
- **Revisit if** Kysely stops being maintained.

## Read first in the briefing

`docs/domain-briefing.md`: §1 The main things.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
Queries are hand-written, parameterised SQL strings run through node-postgres (`pg`); the schema is a numbered series of
plain `.sql` files applied in order by a short runner in the repository, as legacy runs `setup/schema.sql`.

#### 2. How it works here
- `src/db/pool.ts`: one `pg.Pool` from the configured connection string; `query<T>(sql, params)` returns typed rows
  (the row type is declared by hand beside each query).
- `src/db/queries/*.ts`: one file per record (`accounts.ts`, `seminars.ts`, `bookings.ts`, `settings.ts`), each a set of
  named functions wrapping one SQL statement, e.g. `SELECT … FROM seminars WHERE seminar_date >= $1 ORDER BY seminar_date,
  title` (S-02.01.01 #1, #3a/#3b; legacy `index.php:6-9`).
- `db/migrations/0001_schema.sql`, `0002_….sql`; `scripts/migrate.ts` (about 60 lines): takes a PostgreSQL advisory lock,
  creates `schema_migrations(version, applied_at)` if missing, applies each unapplied file in its own transaction,
  records it. `npm run db:migrate` locally and in CI.
- Transactions: `withTransaction(async (client) => …)` in `src/db/pool.ts` (BEGIN/COMMIT/ROLLBACK), used where DR-05
  needs one.

#### 3. Requirements it answers
- Q-15 / S-04.02.01 #1a, S-04.02.03 #1a: the team adds seminars and reads bookings by SQL (owner's table rows 4 and 6;
  `README.txt:68-74`). Migrations and queries in the same language they use make the schema readable to them; the
  migration files are the documented table definitions they write against.
- Every SQL feature PostgreSQL offers is available directly: `SELECT … FOR UPDATE`, partial unique indexes, `ON CONFLICT`
  (whatever DR-05 decides for QR-03b, QR-04b, QR-13b), `citext` or `lower()` indexes for addresses (S-01.01.02 #3).
- Parameterised statements throughout; legacy interpolates today's date into SQL (`index.php:8`), which this removes.
- QR-11 / QR-12: `pg` reports connection failure as an error the error handler and health check can catch.
- Economy: one dependency (`pg`, https://node-postgres.com/); nothing generated.

#### 4. Costs and risks
- No compile-time check that a query matches the schema: a renamed column is found by tests, not by `tsc`. Row types are
  written by hand and can lie (e.g. `pg` returns `bigint` and `numeric` as strings by default, https://node-postgres.com/features/types).
- The migration runner is hand-written; maintained runners exist (node-pg-migrate, postgrator). The brief's economy rule
  asks for the conventional choice unless the design says why not; "it is 60 lines" is the reason, and it must then be
  tested (ordering, a failed file rolls back, concurrent start-ups) like any gate.
- SQL strings are easy to build by concatenation by mistake; a lint rule or review must forbid template literals with
  interpolated values in `query()` calls.
- Down-migrations are not provided; a bad migration is fixed forward.

#### 5. Cost of reversing it later
Low to medium. Plain SQL files can be adopted by most migration tools as their baseline; the query functions are the only
callers of the database, so replacing them with a query builder is contained to `src/db/`, with the integration tests
unchanged.

#### 6. When it would be the right choice
A small schema (four tables here), queries few and stable, a team that reads SQL, and a wish for the fewest
dependencies; especially when the operators of the data already work in SQL, as this organisation's team does.

### Alternative B

#### 1. Option
Kysely 0.29 (a typed SQL query builder over `pg`) with Kysely's own `Migrator`; migrations written in TypeScript as
SQL-shaped steps.

#### 2. How it works here
- `packages/data/src/db.ts`: `new Kysely<Database>({ dialect: new PostgresDialect({ pool }) })`; `Database` is a
  hand-written interface of the tables (DR-04) in `schema.ts`, kept in step with the migrations by a test that
  compares it with `information_schema` (or generated by `kysely-codegen`; either is a choice for the build).
- `pg` type parsers: `date` (OID 1082) returned as the text `YYYY-MM-DD`, not a JavaScript `Date` (which would be
  shifted by the server's zone), and turned into `Temporal.PlainDate` at the repository edge (DR-11).
- Queries read like the SQL they emit, e.g. the list:
  `db.selectFrom('seminars as s').select([...]).select(eb => eb.selectFrom('bookings').whereRef(...)
  .where('cancelled_at','is',null).select(eb.fn.countAll().as('taken'))).where('s.seminar_date','>=',today)
  .orderBy('s.seminar_date').orderBy('s.title')`; booking uses `.forUpdate()` inside `db.transaction()` (DR-05).
- `packages/data/migrations/0001_initial.ts` … each exports `up(db)` (and `down` where safe) using
  `db.schema.createTable(...)` or the `sql\`…\`` template for what the builder lacks (partial unique index predicate,
  check constraints). `npm run db:migrate` runs `Migrator` with `FileMigrationProvider`; the app refuses to start if
  migrations are pending.
- `packages/data/reference-data.ts` inserts the five settings rows only (QR-17); `seed-test.ts` loads test data.

#### 3. Requirements it answers
- What is stored for accounts, seminars and bookings (S-04.01.01 #2, S-04.02.01 #2, S-02.02.08 #1) is typed end to
  end: a missing column or wrong type fails the build, not the page.
- The list rules (S-02.01.01 #1, #3a; S-02.01.03 #1) are expressed in one readable query; "today" is a parameter
  computed in the site zone (QR-06a), never `CURRENT_DATE`.
- Concurrency (QR-03b, QR-04b, QR-13b): `forUpdate()`, transactions and `onConflict` are first-class in Kysely.
- Q-15 assumption (the team keeps working in SQL): the tables are plain, named as the team would write them, with no
  ORM-managed columns; migrations read as SQL, so the documented statements for the team match the schema.
- Parameterised queries throughout; the legacy list builds SQL by string (`index.php:8`) — not exploitable there,
  but Kysely removes the pattern.

#### 4. Costs and risks
- No relations or entity objects: joins are written by hand (few here: list count, cancel page join).
- The `Database` interface can drift from the migrations unless generated or tested; that test is extra work.
- Kysely is pre-1.0 (0.29); minor versions have carried breaking changes. It has one main maintainer group; not
  measured here.
- Migrations in TypeScript need the build tool to run them in production (`tsx` or compiled JS).
- Kysely's migrator records runs in `kysely_migration` tables; the team must not edit them.

#### 5. Cost of reversing it later
Medium. Queries live only in `packages/data` repositories (DR-02), about ten of them; replacing the builder rewrites
that package, not pages or rules. The applied migrations stay valid SQL history whatever tool follows.

#### 6. When it would be the right choice
When the queries are few and SQL-shaped (counts, a row lock, a partial index), the team reads SQL, and type safety is
wanted without an ORM's model layer — this application. Less suited to a large domain with many relations and
aggregate loading.

### Alternative C

#### Option
Drizzle ORM (0.45) over node-postgres, with drizzle-kit (0.31): the schema is declared once in TypeScript, migrations
are generated from it as SQL files, and queries are typed from the same declaration.

#### How it works here
- `app/services/db/schema.ts`: `pgTable` declarations for `accounts`, `seminars`, `bookings`, `settings` (DR-04), with
  `references()` for foreign keys, `check()` constraints and the partial unique index on live bookings
  (``uniqueIndex('one_live_booking').on(t.seminarId, t.accountId).where(sql`cancelled_at is null`)``).
- `npm run db:generate` (`drizzle-kit generate`) writes `drizzle/NNNN_<name>.sql` plus `drizzle/meta/_journal.json`;
  the SQL is committed and reviewed like code. An applied migration is never edited; a change is a new one.
- `npm run db:migrate` (start-up of the server and CI) calls `migrate(db, { migrationsFolder: 'drizzle' })` from
  `drizzle-orm/node-postgres/migrator`, which records applied files in `__drizzle_migrations`.
- Queries in `app/services/*.ts` use the query builder, e.g.
  `db.select({ taken: count() }).from(bookings).where(and(eq(bookings.seminarId, id), isNull(bookings.cancelledAt)))`;
  transactions with `db.transaction(fn, { isolationLevel: 'serializable' })` (DR-05).
- Reference data (the settings row, QR-17) is a separate script, not a migration; the test seed is another.
- Docs: https://orm.drizzle.team/docs/migrations, https://orm.drizzle.team/docs/indexes-constraints,
  https://orm.drizzle.team/docs/transactions.

#### Requirements it answers
- QR-03, QR-04, QR-13 (simultaneous use): transactions with an isolation level, and the partial unique index, are
  declared in the schema and generated into SQL, so the guard exists in every database built from migrations.
- QR-07 (nothing deleted): the schema declares no `ON DELETE CASCADE`; a reviewer sees it in one file.
- S-04.02.01 #2 (what is stored for a seminar, capacity default 20) becomes `capacity: integer().notNull().default(20)`
  with a check `capacity > 0`, and the generated SQL shows it.
- Q-15 (the team adds seminars by SQL): the generated SQL files are plain PostgreSQL the team can read to learn the
  tables; the column names are chosen in `schema.ts` as snake_case.
- Economy rule: one declaration gives types, migrations and queries; no hand-kept mapping between them.

#### Costs and risks
- Pre-1.0 (0.45, 0.31): minor versions have changed APIs and the migration folder format before; an upgrade can need
  work on the migrations folder (not verified for the next release; based on the 0.x status only).
- Generated migrations can be wrong for a rename (drizzle-kit asks interactively whether a column was renamed or
  dropped and added); a reviewer must read every generated SQL file. Generation is interactive in that case, awkward
  in CI.
- Some PostgreSQL features need hand work: `citext` needs a `customType`, or the unique email rule is an index on
  `lower(email)`; anything drizzle-kit cannot express goes into a custom migration
  (`drizzle-kit generate --custom`), so there are two ways to write a migration.
- Errors come from `pg` (SQLSTATE codes such as 23505, 40001) wrapped in Drizzle's error; mapping them to the
  required wording ("You already have a place on this seminar.") is hand-written either way.
- The ORM's relational query API is a second way to read data beside the SQL-like builder; the conventions must pick
  one (the run brief: "solve the same problem the same way everywhere").

#### Cost of reversing it later
Medium. The generated SQL migrations remain valid PostgreSQL and can be kept as they are under another runner; the
queries (about a dozen in this scope) would be rewritten.

#### When it would be the right choice
When the team wants one source of truth for schema and types, the schema changes through ordinary additive steps, and
reviewers are willing to read each generated SQL file before it is applied.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: hand-written SQL with `pg`, numbered `.sql` files, home-made runner

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Economy: conventional choice / no hand-written replacement for a maintained library | holds only if the design argues it | The runner (lock, ordering, per-file transaction) is about 60 lines that node-pg-migrate, postgrator or Kysely's migrator already provide. A must test it like a gate, as A says. |
| Q-15 assumption (team works in SQL; S-04.02.01 #1a, S-04.02.03 #1a `required` permissions) | holds | Migrations read as the team's language. |
| QR-03b/QR-04b/QR-13b need `FOR UPDATE`, partial unique index, `ON CONFLICT` | holds | |
| S-02.01.03 #2 ("<n> left", `required`) and #3 ("Full" at taken ≥ capacity) | holds only if `count(*)` is cast or a type parser is set | `pg` returns int8 as a string. A names this for `bigint`/`numeric` but not for the counts its own list query returns. `capacity - taken` works by coercion. `taken >= capacity` compares string with number. Both happen to work in JS, but `taken + 1` concatenates. A trap for every count. |
| Type safety of row shapes | fails at compile time | A says so. Integration tests only. |
| SQL injection | holds only if a lint rule forbids interpolated template strings in `query()` | A says so. |

##### B: Kysely 0.29 with its Migrator

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Library facts (`forUpdate`, `transaction`, `onConflict`, `sql` template, `Migrator` + `FileMigrationProvider`) | hold | kysely 0.29.9. The migrator takes `pg_advisory_lock` and refuses out-of-order migrations unless `allowUnorderedMigrations`. Both protect start-up and branch merges and are worth stating. |
| S-02.01.03 #2/#3 counts | **holds only if** `count(*)` is cast in SQL (`::int`) or a type parser for OID 20 is set | B's example `eb.fn.countAll().as('taken')`. `countAll<number>()` is a type assertion only (`function-module.d.ts:356`). At run time the value is a string. The same applies to `bigint` identity ids (DR-04 B), which `pg` returns as strings while the hand-written `Database` interface may say `number`. B handles the DATE parser (OID 1082) carefully but misses OID 20. |
| QR-06a / S-02.01.01 #1 (`required`: "today" in the site zone) | holds | "today" is a parameter, never `CURRENT_DATE`. Good. |
| B's cost "migrations in TypeScript need `tsx` or compiled JS in production" | overstated | Node 26 runs `.ts` with erasable syntax directly (checked). |
| `Database` interface drift | holds only if generated or tested | B says so. kysely-codegen against a migrated database is the conventional route. |
| Pre-1.0 | real | 0.30 is in beta (`npm view kysely dist-tags`). |

##### C: Drizzle ORM 0.45 + drizzle-kit 0.31

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Library facts (partial unique index `.where`, `check`, `references`, `transaction(fn, { isolationLevel })`, `count()` as number, DATE/TIMESTAMPTZ as strings) | hold | `aggregate.js:5`, `session.js:20-35`. |
| Migrations applied at **server start-up** (C's design) | **holds only for one process and strictly ordered history** | Drizzle's `migrate()` (`pg-core/dialect.js:44-69`) compares each file's `folderMillis` with the **last** applied `created_at` only, takes **no lock**, and applies newer files in one transaction. Suppose two branches each generate a migration (stage 8 has parallel work items) and the one with the older timestamp merges second. It is **silently never applied** on any database that has already applied the newer one. C does not mention it. Kysely refuses the same situation loudly. It matters to QR-03/04 (C's "the guard exists in every database built from migrations" holds only for databases built from scratch) and to the CI job that migrates the shared database. |
| Generated migrations; renames interactive | real cost | C says so. In CI `drizzle-kit generate` cannot answer prompts, so a "schema changed but no migration" check needs `drizzle-kit check` or a diff step. |
| Two ways to write a migration (generated + `--custom` for citext or `lower()` index, `CREATE EXTENSION`) | real | C says so. It contradicts "one declaration gives types, migrations and queries" for exactly the features DR-04 and DR-05 need. |
| "Solve the same problem the same way" | holds only if the relational query API is forbidden by convention | C says so. |
| Pre-1.0 with 1.0 in beta | real | `npm view drizzle-orm dist-tags` shows many `1.0.0-beta` tags. A 1.0 upgrade changes the migration folder format (`drizzle-kit up`). Reversal cost would be paid soon after the run. |
| Q-15 (team reads SQL) | holds | Generated SQL is committed. |

##### Findings, DR-03

1. A and B share a hidden trap the writers did not see (B) or saw only in part (A): PostgreSQL `count(*)` and `bigint` come back from `pg` as strings. The `required` "<n> left" and "Full" texts are computed from them. A design statement or a single type-parser setting is needed. Drizzle avoids it.
2. C's migrator has two properties that matter more here than its pre-1.0 status: silent skipping of out-of-order migrations, and no lock. Both are mitigable: one migration per pull request with a CI check that timestamps increase, and migrations run as one step before start rather than by each process. But C must say so, because the brief's parallel work items make out-of-order merges likely.
3. A's runner is a hand-written replacement for maintained libraries. Defensible only with the tests A lists.
4. Reversal costs as stated are fair. Applied SQL history survives under every option.

**Survives the attack:** **B**, with a statement that int8 values (counts, ids) are parsed or cast to numbers in one place. **C**, with migrations run once before start (not per process) and a CI check that migration timestamps increase. **A**, only if the design justifies the hand-written runner against the economy rule and adds the same int8 handling and the no-interpolation lint. That weighs against it, because maintained runners are a conventional choice.

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F22).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
