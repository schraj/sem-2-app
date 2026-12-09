# DR-04 Data model: legacy's records in PostgreSQL types; seminars are hidden, never deleted

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** yes (the operator approves it)

## Decision

The four kinds of legacy record (account, seminar, booking, setting) are kept with PostgreSQL types and foreign keys. A seminar
that the team removes is marked removed (`removed_at`) instead of deleted, so its bookings are never orphaned or lost.

## Summary

- **Chosen:** legacy's four records, typed: a `date` for the seminar date, free text for its start time (S-04.02.01 #2),
  `timestamptz` for moments, unique addresses without regard to capitals (B-04), a cancel key per booking (DR-07),
  foreign keys; settings stay name/value rows, changed with the same SQL as today (S-04.03.01 #1).
- **Removing a seminar:** the team sets `removed_at` instead of deleting it; the list, the booking page and the cancel
  page then treat it as gone (legacy: "This booking could not be found…", S-04.02.02 #4). A `DELETE` of a seminar with
  bookings is refused by the database, so bookings are never lost (owner's table row 5, S-04.02.02 #3a).
- **Cost:** the team's statement for removing a seminar changes (documented; listed in `docs/not-carried-over.md`);
  every seminar query must leave removed ones out, so that filter lives in one place.
- **Rejected:** legacy's loose types without foreign keys (fails S-04.02.01 #3, #5, QR-06b); refusing deletion with no
  removed mark (the team would delete the bookings to get round it). **Revisit if** #120 brings pages for seminars.

## Read first in the briefing

`docs/domain-briefing.md`: §1 The main things and how they relate; §1 The life of each main record; §4 owner's table rows 5 and 13.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
The PostgreSQL schema copies `setup/schema.sql` table for table and column for column: dates and times as text, instants
as integer Unix seconds, `active` as an integer, no foreign keys and no unique constraints beyond primary keys; removing
a seminar leaves its bookings in place, orphaned.

#### 2. How it works here
- `db/migrations/0001_schema.sql`:
  - `settings(name text primary key, value text)`;
  - `accounts(id bigserial pk, email text not null, password text not null, name text not null, department text,
    active integer default 1, failed_logins integer default 0, last_failed bigint, last_login bigint, created_at bigint)`;
  - `seminars(id bigserial pk, title text not null, description text, seminar_date text not null, start_time text, room
    text, capacity integer not null default 20)`;
  - `signups(id bigserial pk, seminar_id bigint not null, account_id bigint not null, name text, dietary text,
    created_at bigint, cancelled_at bigint)`.
- Same names as legacy (`signups`, `failed_logins`), so the team's README statements (`README.txt:65-74`) work with only
  the client changed (`psql` for `sqlite3`).
- The list compares text: `seminar_date >= $today` with `$today` formatted `YYYY-MM-DD` (`index.php:4-8`).
- Removing a seminar: `DELETE FROM seminars WHERE id = …` succeeds; its `signups` rows stay (S-04.02.02 #3a); their
  cancel link finds no seminar and answers "could not be found" (S-04.02.02 #4, `cancel.php:6-8,24-25`).
- The fixes the requirements demand need columns legacy lacks: a hashed password (QR-19), a cancel key (QR-23b), a
  unique lower-cased address (S-01.01.02 #3, #5); this option adds those and nothing else.

#### 3. Requirements it answers
- S-04.02.02 #3a (`required`, owner's table row 5): bookings are never lost when a seminar is removed; with no foreign key
  nothing can cascade or block.
- QR-07: nothing deletes a booking; S-04.02.03 #3 cancelled bookings kept.
- S-04.01.01 #2, S-04.02.01 #2 (`required`): what is stored for an account and a seminar, field for field, capacity
  default 20.
- Q-15: the team's existing SQL habits carry over with no translation table.

#### 4. Costs and risks
- S-04.02.01 #3 and #5 are classed `convention` ("typed columns are the stack's way"), and QR-06b / S-04.03.03 #4
  `convention` ("instants stored as instants"); text dates and integer seconds go against both.
- Nothing stops a malformed date (`'14/03/2019'`) or a capacity of 0 (S-04.02.01 #3); a malformed date compares as text
  and silently drops off or stays on the list for ever. Date arithmetic (deadline, DR-11) must parse text every time.
- With no foreign keys, a booking can point at a seminar or account that never existed; S-02.02.01 #2, B-19 and
  S-04.02.02 #4 need explicit handling in code for every join.
- Integer `active` (0/1/anything) and loose types invite the same "any other value" ambiguity as `waitlist_enabled`
  (S-04.03.04 #2).
- No index on `signups(seminar_id)`; counts scan the table (harmless at this size; not based on measurement).
- It holds S-04.02.02 #3a only by the absence of a constraint, which a later migration could add by accident; a test
  must pin it.

#### 5. Cost of reversing it later
High once live data exists: changing column types and adding foreign keys needs a data migration that must first clean
every malformed date and every orphan, and every query and the team's own SQL change with it.

#### 6. When it would be the right choice
When the new database must be read and written by the same hand-written SQL as the old one, unchanged, during a period
of running both; or as a straight lift before a later clean-up. Not when data migration is out of scope, as here.

### Alternative B

#### 1. Option
Legacy's four entities with PostgreSQL types: `date` for the seminar date, `text` for the free-text start time,
`timestamptz` for instants, a case-insensitive unique email, a cancel-key column, foreign keys `ON DELETE RESTRICT`
(a seminar or account with bookings cannot be deleted), and the settings kept as key/value rows.

#### 2. How it works here
- `settings(name text primary key, value text not null)` — `site_name`, `contact_email`, `mail_from`, `timezone`,
  `waitlist_enabled` (`setup/schema.sql:1-4`, `setup/reset.php:26-32`).
- `accounts(id bigint generated always as identity primary key, email text not null, password_hash text not null,
  name text not null, department text, active boolean not null default true, failed_logins integer not null default 0,
  last_failed_at timestamptz, last_login_at timestamptz, created_at timestamptz not null default now())` with
  `unique index accounts_email_ci on accounts (lower(email))` (`setup/schema.sql:6-17`).
- `seminars(id bigint identity primary key, title text not null, description text, seminar_date date not null,
  start_time text, room text, capacity integer not null default 20)` (`setup/schema.sql:19-27`).
- `bookings(id bigint identity primary key, seminar_id bigint not null references seminars on delete restrict,
  account_id bigint not null references accounts on delete restrict, name text not null, dietary text not null
  default '' check (char_length(dietary) <= 200), cancel_key text not null unique, created_at timestamptz not null,
  cancelled_at timestamptz)` plus the partial unique index of DR-05. Legacy's `signups` is renamed `bookings`, the
  word the briefing uses (domain briefing §1).
- Sessions (DR-06) and the rate-limit store (DR-12) are separate tables created by migrations.

#### 3. Requirements it answers
- What is stored, kept exactly: account fields (S-04.01.01 #2, S-04.01.02 #1a, #3a; S-01.01.07 #1), seminar fields and
  capacity default 20 (S-04.02.01 #2), booking fields incl. the copied name and dietary text (S-02.02.08 #1,
  S-02.02.07 #4), cancelled bookings kept with their time (S-04.02.03 #3, QR-07).
- `date` makes "today or later" and date order exact comparisons (S-02.01.01 #1, #3a); typed columns are the
  convention of S-04.02.01 #3, #5. `start_time` stays text because it is shown exactly as stored (S-02.01.02 #2).
- `timestamptz` stores instants independent of the zone setting (S-04.03.03 #4, QR-06b).
- `lower(email)` unique fixes B-04 / Q-05 (S-01.01.02 #3, #5; S-04.01.01 #5) and keeps "capitals do not matter"
  (S-01.01.02 #2).
- `cancel_key` serves QR-23 (DR-07); the `check` holds the 200 limit (QR-05a) in the database as well as the domain.
- Owner's table row 5 (S-04.02.02 #3a, `required`): bookings are never lost. RESTRICT guarantees that no deletion can
  lose a booking, by refusing the deletion instead of orphaning or cascading.
- Settings as rows keep "changed without a release" (S-04.03.01 #1, owner's table row 12).

#### 4. Costs and risks
- **RESTRICT changes what the team can do.** Legacy lets the team delete a seminar and leaves its bookings behind
  (`setup/schema.sql:29-37`, no foreign key; S-04.02.02 #3). Here a `DELETE` of a seminar that ever had a booking
  (cancelled ones too) fails. The bookings are kept, as row 5 requires, but "remove a seminar" is no longer possible
  for those seminars; the team must move or rename it, or a later status column (#120) is needed. This touches a
  `required` criterion's wording and must go to the owner as a difference, not be decided here.
- The orphan cancel-link case (S-04.02.02 #4) cannot occur any more; nothing to build, but the criterion becomes moot.
- An account with bookings cannot be deleted either; consistent with S-04.01.03 #3 (nothing deletes accounts) and it
  removes B-19's cause.
- `lower(email)` unique means the team's `INSERT` of a duplicate fails; legacy accepted it (S-04.01.01 #5).
- `capacity` has no check: a zero or negative capacity is stored as legacy does (S-04.02.01 #3); "Full" follows.

#### 5. Cost of reversing it later
Medium for RESTRICT (a migration changes the constraint, but any data shape built on "every booking has a seminar"
— joins, the cancel page — would need review); high for the column types once data exists.

#### 6. When it would be the right choice
When "no booking is ever lost or orphaned" matters more than letting the team delete seminars freely, and the owner
accepts that withdrawing a booked seminar becomes a change rather than a delete.

### Alternative C

#### Option
Legacy's entities with PostgreSQL types (date for the seminar date, text for the free-text start time, timestamptz for
instants, case-insensitive unique email, foreign keys), but seminars are never deleted: a `removed_at` column hides a
removed seminar and its bookings stay attached; the settings are one typed row.

#### How it works here
- `accounts(id bigint identity pk, email text not null, unique index on lower(email), password_hash text not null,
  name text not null, department text, active boolean not null default true, failed_logins integer not null default 0,
  last_failed_at timestamptz, last_login_at timestamptz, created_at timestamptz not null default now())`.
- `seminars(id bigint identity pk, title text not null, description text, seminar_date date not null,
  start_time text, room text, capacity integer not null default 20 check (capacity > 0),
  removed_at timestamptz)`.
- `bookings(id bigint identity pk, seminar_id bigint not null references seminars on delete restrict,
  account_id bigint not null references accounts on delete restrict, name text not null, dietary text not null
  default '', created_at timestamptz not null, cancelled_at timestamptz)` with the partial unique index
  `(seminar_id, account_id) where cancelled_at is null` (DR-05) and a check `char_length(dietary) <= 200`.
- `settings(id smallint primary key check (id = 1), site_name text not null, contact_email text not null,
  mail_from text not null, time_zone text not null, waitlist_enabled boolean not null default false)`: exactly one
  row, created by the reference-data script.
- To remove a seminar the team runs `UPDATE seminars SET removed_at = now() WHERE id = …` (documented for Q-15);
  the list and the booking page filter `removed_at IS NULL`; a cancel link of a booking on a removed seminar answers
  "This booking could not be found, or it has already been cancelled." (S-04.02.02 #4, as legacy infers).
  A `DELETE` is refused by the foreign key while bookings exist.

#### Requirements it answers
- S-04.02.02 #3a (`required`, owner's table #5): bookings are kept when a seminar is removed: they stay attached to a
  seminar row that still exists, so who booked and their dietary needs remain readable (S-04.02.03 #3, QR-07).
- S-04.02.02 #3b (`convention`): referential integrity is the database's way; no orphans.
- QR-07: nothing in the application deletes; the foreign keys make an accidental delete fail.
- S-04.02.01 #2, #3, #5; QR-06b (instants as `timestamptz`); QR-05 (check in characters); S-01.01.02 #3, #5 and B-04
  (unique, case-insensitive email).
- S-04.03.01 #1 (`required`, owner's table #12): the team still changes site name and contact address in the
  database without a release; one typed row gives each setting a type and a NOT NULL, so a missing setting cannot occur
  (S-04.03.01 #4 is `convention`).

#### Costs and risks
- **A new mechanism for the team:** legacy removes by `DELETE` (`setup/schema.sql:19-37` has no keys). The team must
  learn to set `removed_at`; a `DELETE` now fails with a foreign-key error they must understand. Needs the documented
  statements of Q-15.
- Every query of seminars must remember `removed_at IS NULL` (list, booking page, cancel page); one forgotten filter
  shows a removed seminar. A view `live_seminars` or one service function reduces this to one place.
- Removing is not in the build scope (no page, #120): the column exists only for the team's SQL. Economy: it is built
  only because S-04.02.02 #3a asks that bookings survive removal.
- The single-row settings table needs a migration to add a setting, where key/value rows need only an insert; the
  team's SQL changes from `UPDATE settings SET value=… WHERE name='site_name'` to `UPDATE settings SET site_name=…`.
- `waitlist_enabled` is kept as a column with no effect beyond legacy's (S-04.03.04 is `gap`, #115).

#### Cost of reversing it later
Medium: dropping `removed_at` later is one migration, but rows already marked removed must then be deleted or kept,
and the team's documented statements change. Changing the settings row to key/value rows is one migration.

#### When it would be the right choice
When bookings must outlive their seminar (here a `required` criterion) and the team should be able to withdraw a
seminar that already has bookings, which `ON DELETE RESTRICT` alone would forbid.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: legacy tables with SQLite's loose types, no foreign keys

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-04.02.01 #3, #5 (`convention`: typed columns are the stack's way) | **fails** | Text dates. Classed `convention` means "do it the stack's way". |
| QR-06b, S-04.03.03 #4 (`convention`: instants stored as instants) | **fails in form** | Integer seconds are instants in a weak sense. The class asks for the stack's way (`timestamptz`). |
| S-04.02.02 #3a (`required`, owner's row 5: bookings kept on removal) | holds | Only by the absence of a constraint. A says a test must pin it. |
| S-04.02.02 #3b (`convention`: referential integrity is the database's way) | **fails** | No foreign key. |
| S-02.01.01 #1, #3a (`required`: from today, date order) | holds only if every stored date is well-formed `YYYY-MM-DD` | Nothing enforces it (S-04.02.01 #3). A malformed team insert stays on the list forever or never shows. |
| QR-05a (`required`, 200) | holds in code only | No check. |
| S-01.01.02 #3, #5; B-04 (`convention`, fixed) | holds | A adds a unique lower-cased address. |
| QR-07 | holds | |
| Q-15 (team SQL keeps working) | holds in part | `sqlite3` → `psql` is already a change. The table name `signups` is kept. |

##### B: PostgreSQL types, `ON DELETE RESTRICT`, key/value settings

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-04.02.02 #3a (`required`, owner's row 5) | **holds only if the team never deletes bookings to get past the restriction** | `ON DELETE RESTRICT` turns "remove a seminar that has (or ever had) bookings" into an error. The team's only SQL way to withdraw such a seminar is then to delete its bookings first, which destroys exactly what row 5 and QR-07 protect. The guard sits in the wrong place: it moves the loss from the database's choice to a person's. B names the restriction honestly but not this consequence. |
| S-04.02.02 #1a (`required`: the team changes or removes seminars) | **holds only in part** | For a booked seminar, "remove" becomes impossible without data loss or a workaround (moving the date into the past, which removes it from the list but also changes its record). B rightly says this must go to the owner. It is a change to what the team can do with a `required` criterion behind it. |
| S-04.02.02 #4 (`convention`, orphan cancel link) | moot | |
| S-04.02.01 #2 (`required`: fields, capacity default 20) | holds | |
| S-04.02.01 #3, #5; QR-06b; S-04.03.03 #4 | holds | `date`, `timestamptz` |
| S-02.01.02 #2 (`required`: start time shown exactly as stored) | holds | `text` |
| QR-05a | holds twice (domain + check) | |
| S-01.01.02 #3, #5; S-04.01.01 #5 | holds | `lower(email)` unique. **Holds only if** the sign-in lookup compares `lower(email)`. A team insert with surrounding spaces still never matches. A check `email = lower(trim(email))` would close it. |
| S-04.03.01 #1 (`required`, owner's row 12: settings changed without a release) | holds | Rows |
| S-04.01.03 #3 (`required`: nothing deletes an account) | holds; RESTRICT also blocks the team | Consistent. |
| S-04.02.03 #3, QR-07 | holds | |
| Interaction with DR-07 C | conflicts | `cancel_key not null unique` is built in. If DR-07 C were chosen, the column is dead. |
| Interaction with DR-06 C | conflicts | No `session_version` column. |

##### C: PostgreSQL types, `removed_at` on seminars, one typed settings row

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-04.02.02 #3a (`required`, owner's row 5) | holds | Bookings stay attached to a seminar row that exists. |
| S-04.02.02 #1a (`required`: the team removes seminars) | holds | By `UPDATE … SET removed_at`. This is a new mechanism, and it needs Q-15's documented statements. |
| S-04.02.02 #3b (`convention`: referential integrity) | holds | |
| S-04.02.02 #4 (`convention`: removed seminar's cancel link → "could not be found…") | holds only if the cancel lookup also filters `removed_at` | C lists the filter for the list and the booking page; the cancel page is named in "Costs". With the date rule on cancelling (differences #1), a removed future seminar's booking would otherwise still be cancellable. Either is defensible under `convention`, but it must be decided. |
| Economy: "Build only what a story, QR or statement asks for" | holds only if the design ties `removed_at` to S-04.02.02 #3a and #1a | C does. No page is built. |
| S-04.02.01 #3 (`convention`) with `check (capacity > 0)` | holds as `convention`, but removes a lever the team may use | With legacy, a capacity of 0 shows "Full" and stops bookings (S-02.01.03 #3). That is a plausible way for the team to close a seminar. `removed_at` replaces it for removal but not for "closed, still listed". Low cost. Mention in `not-carried-over`. |
| S-04.03.01 #1 (`required`) with one typed row | holds | The team's statement changes (`UPDATE settings SET site_name=…`). Q-15 documentation. |
| S-04.03.01 #4, S-04.03.02 #3 (`convention`: missing setting → empty) | holds | NOT NULL makes "missing" impossible. Allowed under `convention`. |
| S-04.03.04 #2 (`convention`: only '1' is on) | holds | boolean |
| Interaction with DR-09 | holds only if DR-09 does not put further organisation values in the settings | DR-09 C would add columns (5, 15, 17) by migration. Workable. Key/value would avoid migrations. |
| Interaction with DR-07 B | **missing** | C's table lists no `cancel_key` column. If DR-07 B wins, it must be added. The DR-04 record must be written after DR-07 is decided. |
| Q-15 documented team statements; "every query must remember `removed_at IS NULL`" | real risk | C proposes a view or a single service function. A design statement should name the rule. |

##### Findings, DR-04

1. A fails three `convention` criteria outright and holds row 5 only by the absence of a constraint.
2. B's `RESTRICT` protects bookings against the database and exposes them to the person at the keyboard. Under Q-15's assumption (the team works in SQL), the predictable response to a foreign-key error on `DELETE FROM seminars` is `DELETE FROM bookings WHERE seminar_id = …`. That is the loss row 5 was put in the owner's table to prevent. B is honest that the owner must decide. On the doubt rule ("a wrong call on data … is expensive"), B is the riskiest of the three for the one `required` data criterion the decision exists for.
3. C holds row 5 and still lets the team withdraw a seminar. It costs a filter everywhere seminars are read and a new team statement. The cancel page's treatment of removed seminars must be decided explicitly.
4. All three must agree with DR-06 (C adds `session_version`) and DR-07 (B adds `cancel_key`). The data-model record should be the last of the three written.
5. For B and C: unique `lower(email)` does not stop a stored address with surrounding spaces. A check constraint is cheap.

**Survives the attack:** **C**, provided the cancel page's handling of a removed seminar is stated, a single place (view or function) applies `removed_at IS NULL`, and the cancel-key or session-version columns of the chosen DR-06/DR-07 are added. **B** survives only if the owner accepts, as a listed change, that a booked seminar can no longer be removed, and the team's documented SQL says plainly that bookings must not be deleted to get round it. **A** does not survive (fails `convention` criteria S-04.02.01 #3, #5, S-04.02.02 #3b and QR-06b; its reversal cost is high once data exists).

## Change log

- Created with the design pull request.
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
