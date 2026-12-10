# System design: Staff Development Seminars (rewrite)

- **Status:** approved by the operator in the design pull request #122 (review 6251692782); every change since is
  logged in `docs/design-changes.md`.
- **True at:** requirements as published on 2026-12-08 and `docs/criteria-classes.tsv` at commit `5c005a2`; legacy at
  `cd6344d`.
- **How to read it:** §1–§2 say what the design is for; §3 lists the decisions with their records; §4–§10 describe the
  application; §17 states the rules the build must keep; §18 lists what the operator approves (the commitments). The
  domain briefing (`docs/domain-briefing.md`) explains the terms; its glossary is not repeated here.

## 1. Context and constraints

The staff development team runs a small booking site for its seminar programme. Members of staff sign in, see the coming
seminars, book a place (and get a confirmation mail with a cancel link), and cancel by that link. The team works on the
data directly: it creates accounts, resets passwords, adds and changes seminars and reads bookings in the database
(briefing §1, §2.3). The legacy application is 437 lines of PHP 7.4 (571 with its schema, stylesheet and README) on Apache with SQLite (`schraj/seminars-legacy` at
`cd6344d`).

Fixed by the operator (run brief, "The operator's constraints and priorities"); not decisions:

- TypeScript at both ends, React in front, Node behind; PostgreSQL.
- Two standards of the organisation: the shape of a React application (framework mode when the web pages are the only
  client; an API with a single-page application when there is more than one), and domain rules apart from page code (§11).
- Addresses carry no file extension; what an old address gets is stated in DR-13.
- The floor for security, operation and accessibility (QR-12, QR-14 to QR-18, QR-24 to QR-26).
- One default styling approach; legacy's look and images are not reused (DR-14).
- Economy: only what a story, a quality requirement or a statement here asks for; the conventional choice unless said.
- Nothing is deployed; no data is migrated from legacy.

Facts that shape the design:

- One kind of user signs in (a member of staff); visitors see the list; the team works outside the pages
  (briefing §1 "Roles"). There is one client of the server: the web pages.
- The work is four short flows with four kinds of record (account, seminar, booking, setting), about a dozen people
  at a time; nothing here needs scale-out (not based on a measurement: legacy's seed and the briefing's description).
- The rules that matter are few and exact: the deadline (17:00 the day before, site time zone), capacity, one place per
  person, the lockout (5 and 15 minutes), the mail's text, and who may cancel.

## 2. The requirements it answers

The design answers the build scope's stories and quality requirements as classed in `docs/criteria-classes.tsv`
(254 criterion rows and 36 quality-requirement rows after splitting). Only `required` rows bind the new application to
legacy; the design starts from them.

| Class | Criteria | Quality requirements | What the design does with them |
|---|---|---|---|
| `required` | 104 | 12 | Kept exactly; held by statements here and by comparison tests (or new-side tests where no page shows it) |
| `convention` | 117 | 22 | Done the stack's way; held by the floor, the quality requirements and the new application's own tests |
| `gap` | 22 | 1 | Left as legacy has it; backlog items #112–#116, #118–#120; nothing pins them |
| `leave` | 11 | 1 | Legacy's behaviour kept, not compared |

By feature (story ids in `requirements/requirements.md`):

| Feature | Stories | The `required` core |
|---|---|---|
| F-01.01 Sign in | S-01.01.01–09 | address matched trimmed and without capitals; the one refusal message; 5 wrong passwords lock for 15 minutes; last sign-in and wrong-password count kept; an inactive account is refused (approved change, #163) |
| F-01.02 Sign out | S-01.02.01 | sign-out ends the session |
| F-01.03 Page frame | S-01.03.01–06 | site name, "Signed in as <name>", contact line and forgotten-password line from the settings |
| F-02.01 Seminar list | S-02.01.01–03 | seminars from today in the site zone, ordered by date then title, date and time formats, "<n> left" / "Full" |
| F-02.02 Book a place | S-02.02.01–08 | sign-in needed; the deadline (17:00 the day before); one place per person; capacity; dietary text trimmed, at most 200; what a booking records; the messages |
| F-02.03 Confirmation mail | S-02.03.01–04 | one mail to the account's address, from the configured sender, with the subject and body as legacy writes them; a link built from the configured site address |
| F-03.01 Cancel | S-03.01.01–05 | whoever holds the link may cancel without signing in; confirm first; kept with its time; the messages; refused from the day after the seminar's date (approved change, `docs/differences.md` #1) |
| F-04.01–F-04.05 The team's work and settings | S-04.01.01–S-04.05.03 | only the team creates accounts, resets passwords, manages seminars and reads bookings; what is stored for each; settings in the database; the organisation's values (5, 15, 17); bookings never deleted |

Quality requirements: QR-01 to QR-27 (`docs/quality-requirements.md`); the `required` ones are QR-01, QR-02, QR-03a,
QR-04a, QR-05a, QR-06a, QR-07, QR-08a, QR-13a, QR-14a, QR-16a, QR-23a.

The owner's decisions at the briefing gate that shape the design (PR #117): the team's database-only work stays outside
the pages (`gap` for the pages, `required` that nobody else can do it); a failed confirmation mail is not retried
(`gap`, #118: no queue is built); cancelling is refused from the day after the seminar's date.

## 3. Decisions

Every decision that would be costly to reverse, ranked first by the cost of reversing it and then by how unsure it is.
Each record (`docs/decisions/`) holds the decision, a summary a non-specialist can judge, the briefing sections to read,
and as appendices the three alternatives (written separately, one of them always "as legacy does") and the attack on
them. **Commitment** marks the decisions the operator approves (§18); the rest are the builder's choices.

| Rank | Record | Decision | Cost of reversal | How unsure | Commitment |
|---|---|---|---|---|---|
| 1 | [DR-01](decisions/DR-01-application-shape.md) | React Router 8 framework mode on Express; server-rendered documents, no client script | high | low | yes |
| 2 | [DR-04](decisions/DR-04-data-model.md) | Legacy's records in PostgreSQL types; seminars marked removed, never deleted | high | medium | yes |
| 3 | [DR-08](decisions/DR-08-accounts-and-passwords.md) | The team keeps managing accounts in SQL; PostgreSQL hashes passwords (bcrypt) | high once accounts exist | medium (#121) | yes |
| 4 | [DR-07](decisions/DR-07-cancel-link.md) | The cancel link carries a 256-bit random key, stored hashed | high once mails are sent | low | yes |
| 5 | [DR-03](decisions/DR-03-database-access.md) | Kysely and its migrator | high | low | no |
| 6 | [DR-02](decisions/DR-02-domain-rules.md) | Domain rules in `app/domain`, kept apart by lint rules | medium | low | no |
| 7 | [DR-17](decisions/DR-17-test-data-as-built.md), replacing DR-15 (removed; [index](decisions/README.md)) | A test seed mirroring legacy's; one test-only booking route, off by default (DR-17 not reviewed by the operator) | medium | medium | yes |
| 8 | [DR-06](decisions/DR-06-sessions.md) | Sessions in PostgreSQL | medium | low | no |
| 9 | [DR-09](decisions/DR-09-configuration.md) | Environment variables for the server; the settings table for the team | medium | low | no |
| 10 | [DR-12](decisions/DR-12-client-sign-in-limit.md) | Per-client limit on failed sign-ins in PostgreSQL | low | medium (the figure) | no |
| 11 | [DR-16](decisions/DR-16-request-protections.md) | Explicit security headers, `script-src 'none'`, form tokens in the session | low | low | no |
| 12 | [DR-10](decisions/DR-10-confirmation-mail.md) | SMTP after commit, no retry, TLS required by default | low | low | no |
| 13 | [DR-05](decisions/DR-05-booking-concurrency.md) | Lock the seminar row for each booking | low | low | no |
| 14 | [DR-13](decisions/DR-13-old-addresses.md) | Redirect old page addresses; old record addresses get the list or not-found | low | low | no |
| 15 | [DR-11](decisions/DR-11-dates-and-time-zone.md) | Temporal, a clock passed in, fixed English names | low | low | no |
| 16 | [DR-14](decisions/DR-14-appearance.md) | Pico CSS, unthemed | low | low | no |
| 17 | [DR-18](decisions/DR-18-session-lifetime.md) | A session's idle time and absolute limit as configuration; a new form token at sign-in (replaces DR-06's lifetime; not reviewed by the operator) | low | low | yes |

What each decision protects for a user or the owner is held by the statements in §17, several of which are commitments
even where the decision itself is the builder's choice (for example DR-05's rule is A4).

## 4. Parts and boundaries

One repository, one Node package, one server process, one PostgreSQL database, one SMTP relay.

```mermaid
flowchart LR
  B[Browser: HTML pages, no script] -->|GET / POST| S[server.ts: Express + helmet]
  S --> R[app/routes: React Router route modules]
  R --> SV[app/services: transactions, queries, mail]
  R --> D[app/domain: rules, wording, dates]
  SV --> D
  SV --> PG[(PostgreSQL)]
  SV --> M[SMTP relay]
  T[The team: psql] --> PG
```

| Part | Holds | May use | Must not |
|---|---|---|---|
| `server.ts` | Express: security headers, static files, proxy trust, the old addresses (DR-13), the health check, closing React Router's data addresses (`*.data`, `/__manifest`: 404, A21), the React Router handler; React Router middleware applies A9 and A10 to every route in one place | `app/services` (health), configuration | hold a rule of the business |
| `app/routes/` | One module per page: its loader (read), action (write), and React component | `app/services`, `app/domain`, `app/ui` | query the database or send mail directly |
| `app/ui/` | The page frame (site name, "Signed in as", footer) and shared page parts | `app/domain` (formatting) | read data |
| `app/services/` | Use cases in transactions: sign in, book, cancel, list; sessions; settings; mail; the per-client limit | `app/domain`, `app/db`, the mail transport | render pages |
| `app/domain/` | The rules and the words: deadline, capacity, one place, lockout, cancel window, address and dietary normalising, date wording, the mail's text, the return-address rule | the standard library and Temporal types only; the current instant is a parameter | import anything else, read the clock, do I/O (lint, A1) |
| `app/db/` | The Kysely instance, table types, type parsers | `pg`, `kysely` | contain rules |
| `app/config.ts` | Reads and checks environment variables once at start | `zod` | be read by `app/domain` (values are passed in) |
| `db/migrations/` | The schema, in numbered Kysely migrations | Kysely | be edited once merged |
| `db/reference-data.ts` | Creates the five settings (and nothing else) | `app/db` | create accounts (QR-17) |
| `db/test-seed.ts` | The legacy-equivalent seed, for test copies only | `app/db` | run without the test opt-in (A14) |
| `e2e/` | The comparison suite and the checks of the new application | Playwright | read the database |
| `test/` | Unit and integration tests (Vitest) | everything | — |

A route that needs a rule calls the domain or a service; two routes never hold their own copies of a rule (A1).

## 5. Data model

PostgreSQL 17. All moments are `timestamptz`; calendar dates are `date`, read as text and turned into Temporal
`PlainDate` (DR-11); counts are parsed as numbers where the connection is made (DR-03).

```mermaid
erDiagram
  accounts ||--o{ bookings : "makes"
  seminars ||--o{ bookings : "has"
  accounts {
    int id PK
    text email UK
    text password_hash "bcrypt of the SHA-256 of the password, cost >= 12 (CHECK)"
    text name
    text department
    boolean active "default true; false refuses sign-in and ends its sessions (A3, A8)"
    int failed_logins "default 0"
    timestamptz last_failed_at
    timestamptz last_login_at
    timestamptz created_at "default now()"
  }
  seminars {
    int id PK
    text title
    text description
    date seminar_date
    text start_time "free text, shown as written"
    text room
    int capacity "default 20"
    timestamptz removed_at "null = offered"
  }
  bookings {
    int id PK
    int seminar_id FK "ON DELETE RESTRICT"
    int account_id FK "ON DELETE RESTRICT"
    text name "copied at booking"
    text dietary "trimmed, <= 200 characters"
    bytea cancel_key_hash UK "SHA-256 of the key"
    timestamptz created_at
    timestamptz cancelled_at "null = live"
  }
  settings {
    text name PK
    text value
  }
```

Also: `sessions (id text PK, data jsonb, expires_at timestamptz, created_at timestamptz)` (DR-06, DR-18) and the per-client limit's table, created by
the first migration; rate-limiter-flexible's PostgreSQL store is told that the table exists and does not create it (DR-12).

Constraints and why:

| Constraint | Holds |
|---|---|
| `accounts.email` unique, with a `CHECK` that it is lower-case and has none of the trimmed characters (A22) at either end | one account per address without regard to capitals (B-04, Q-05); the team's typed address is stored as sign-in compares it |
| `accounts.password_hash` `CHECK` matches `^\$2a\$(1[2-9]|[2-3][0-9])\$` (pgcrypto reads only `$2a$`; other bcrypt prefixes would be read as a different hash) | only bcrypt hashes of cost 12 or more are stored (DR-08, QR-19); the password is first reduced to its SHA-256 in hexadecimal, so every character of it counts (bcrypt alone reads 72 bytes; S-01.01.01 #3) |
| `seminars.title`, `seminar_date`, `capacity` not null; `capacity >= 0`; default 20 | S-04.02.01 #2, #3 |
| unique index on `bookings (seminar_id, account_id) WHERE cancelled_at IS NULL`, named `bookings_one_live_per_account` | one live booking per person and seminar (QR-04, A4) |
| foreign keys `ON DELETE RESTRICT` | a seminar or account with bookings cannot be deleted; bookings are never orphaned (S-04.02.02 #3a, QR-07) |
| `bookings.dietary` `CHECK (char_length(dietary) <= 200)` | QR-05; a guard only: the service trims and cuts the text before storing it, so a person is never refused for it (S-02.02.07 #3a) |
| extension `pgcrypto` (migration 1) | the team's statements hash passwords with `crypt()` and `digest()` (DR-08); the application computes the cancel-key hash itself |
| the application connects as a role with `SELECT`, `INSERT`, `UPDATE` on the record tables and no `DELETE`; a trigger lets a booking change only by `cancelled_at` going from empty to a moment | A7: records are kept, and a cancellation is set once, whatever code is added later |

The life of a booking: made (live, counts as a place) → cancelled (`cancelled_at` set once, still kept). A seminar:
offered → removed (`removed_at` set by the team). An account: created by the team → locked while the count is 5 or more
and the last wrong password is less than 15 minutes old → unlocked by time or by the team setting the count to 0
(S-04.01.04 #2). The table and column names follow PostgreSQL usage (`bookings` for legacy's `signups`, `last_failed_at`
for `last_failed`, `last_login_at` for `last_login`); `failed_logins` keeps its name, so the README's unlocking
statement still reads the same. The team's statements are in `docs/team-guide.md` (§6.4).

The settings rows, created by the reference-data script with legacy's values (S-04.04.02 #1): `site_name` "Staff
Development Seminars", `contact_email` "staffdev@example.org", `mail_from` "Staff Development <staffdev@example.org>",
`timezone` "Europe/London", `waitlist_enabled` "0" (kept, read by nothing: the waiting list is `gap`, #115; legacy with
the switch on fails with an error, `signup.php:35-38`; the new application refuses as full whatever the switch says,
`docs/not-carried-over.md`).

## 6. Interfaces

### 6.1 Pages and addresses

No address carries a file extension (approved change, `docs/differences.md`). All pages are whole HTML documents;
every change is a `POST` form to the page's own address.

| Address | Sign-in | GET shows | POST does | Stories |
|---|---|---|---|---|
| `/` | no | the seminar list | — | S-02.01.01–03 |
| `/sign-in?next=<path>` | no | the sign-in form, the forgotten-password line | signs in; to `next` if it is a path of this application, else `/` (A9) | S-01.01.01–07, S-01.03.04 |
| `/sign-out` | — | redirects to `/` | ends the session, then `/` | S-01.02.01 |
| `/seminars/<number>/book` | yes | the seminar and the booking form, or why booking is closed | books (A4) and sends the mail (A6) | S-02.02.01–08, S-02.03 |
| `/bookings/<key>/cancel` | no | the confirmation question; the not-found message; or, once the seminar's date has passed, the date-passed message | cancels (A5) | S-03.01.01–05 |
| `/healthz` | no | `200 ok` or `503` naming the failing dependency; one probe at a time, its result reused for a few seconds (A13) | — | QR-12 |
| `/assets/…` | no | static files from the build, the stylesheet among them under a name carrying its content hash | — | QR-26 |
| test only: `/__test/bookings` | no | — | stores a booking of a seeded account on an offered seminar, unless the account already holds one there; no checks and no mail (the suite's way to put a seminar over its capacity, which no page does); absent unless switched on (A14) | DR-17 |
| `/index.php`, `/login.php`, `/logout.php`, `/signup.php`, `/cancel.php` | — | as DR-13 | as DR-13 | QR-27 |
| any other address | — | the not-found page, status 404 | — | S-01.03.06 |

A request whose address is not a path of this site (an absolute address or `*` on the request line) or cannot be
decoded answers 400 "Bad request" before any page is reached (A15).

A seminar number that does not name an offered seminar sends the booking page to `/` (as legacy, `signup.php:7-9`).
The page title is "<page> - <site name>" (S-01.03.01). Every page carries the frame: the site name linking to the list,
"Signed in as <name>" with a Sign out button or a Sign in link, and the contact line (S-01.03.01–03).

The texts the requirements fix (`required`), word for word, are kept in `app/domain/wording.ts` beside the new text the
approved changes add:

| Situation | Text |
|---|---|
| sign-in refused (any reason) | "Sorry, that email address and password do not match our records." |
| client limit reached (approved change, DR-12) | "Too many sign-in attempts from this connection. Please try again later." |
| already booked | "You already have a place on this seminar." |
| full | "Sorry, this seminar is full." |
| closed | "Sign-up for this seminar has closed." |
| booked, mail sent | "Thank you, your place is booked. A confirmation has been sent to <address>." |
| booked, mail failed (B-13) | "Thank you, your place is booked. We could not send the confirmation mail to <address>." |
| cancel question | "Cancel the place for <name> at <title> on <full date> at <start time>?" with the button "Yes, cancel my place" |
| cancelled | "Your place at <title> has been cancelled. Thank you for letting us know." |
| unknown, cancelled or removed booking | "This booking could not be found, or it has already been cancelled." |
| seminar date passed (approved change, #12) | "This seminar has already taken place, so the place can no longer be cancelled." |
| no seminars | "There are no seminars planned at the moment." |
| places on the list | "<n> left", or "Full" when the places taken are equal to or more than the capacity |
| booking page, who books | "Name: <name>" |
| booking page, dietary field label | "Dietary needs (optional)" |
| booking page, while open | "Sign-up closes at <hour>:00 the day before." (the configured hour, written without a leading zero as legacy writes it, `signup.php:88`) |
| sign-in page | "Forgotten your password? Please email <contact address>." |
| every page's footer | "Questions about a seminar? Contact <contact address>" |

### 6.2 The confirmation mail

Plain text, UTF-8, one recipient (the account's address), sender from the `mail_from` setting, subject "Your place at:
<title>" (encoded for non-ASCII, B-17), the body line for line as legacy writes it (S-02.03.02 #1), except that the cancel
line is `<SITE_URL>/bookings/<key>/cancel` (B-10, B-15). Sent by nodemailer over SMTP (DR-10).

### 6.3 Configuration (environment variables, checked at start; `.env.example`)

| Variable | Meaning | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection | required |
| `SITE_URL` | the site's address: scheme, host and port, no path (the server refuses one with a path); links in mail and the Secure cookie follow it | required |
| `SESSION_SECRET` | signs the session cookie; at least 32 characters | required |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | the mail relay | host required |
| `SMTP_REQUIRE_TLS`, `SMTP_REQUIRE_AUTH` | refuse a relay without STARTTLS / without credentials | `on`, `on` |
| `SIGNIN_MAX_FAILURES`, `SIGNIN_LOCK_MINUTES`, `BOOKING_CLOSE_HOUR` | the organisation's values | 5, 15, 17 |
| `CLIENT_MAX_FAILURES`, `CLIENT_WINDOW_MINUTES` | the per-client limit (DR-12) | 20, 15 |
| `SESSION_IDLE_MINUTES`, `SESSION_MAX_HOURS` | a session's idle time and absolute limit (DR-18); the idle time may not be longer | 30, 8 |
| `TRUST_PROXY` | how many proxy hops in front of the server to believe for the client's address (a number; "trust all" is refused). Behind a proxy it must be set, or every client shares the proxy's address for the per-client limit | 0 |
| `APP_ENV` | `test` enables the test-only routes and the test seed, and is refused unless `SITE_URL` is a loopback address; any other value or none: they are absent (A14). The test suite runs the production build with `APP_ENV=test` | unset |
| `PORT`, `LOG_LEVEL` | | 3000, `info` |

The commands in `db/` are not the server and connect as the database's owner: `OWNER_DATABASE_URL`; `npm run db:setup`
also takes `ADMIN_DATABASE_URL`, a superuser's address, to create the roles and the database.

### 6.4 The team's work (the database)

`docs/team-guide.md` gives the statements for what the team does outside the pages (S-04.01.01, S-04.01.03–05,
S-04.02.01–03, S-04.03.01): create an account (the password typed through `\prompt` and stored as
`crypt(encode(digest(:'pw', 'sha256'), 'hex'), gen_salt('bf', 12))`, the one statement DR-08 gives, which an
integration test runs word for word before signing in with it), reset a password, mark an account inactive, unlock (`failed_logins = 0`), add and change a seminar, remove one
(`removed_at = now()`), read who booked and their dietary needs, change a setting. It replaces legacy's README section.
No page or command does these (owner's decision, #119, #120, #114).

## 7. Appearance

One default styling approach on every page: Pico CSS 2 with its default theme (DR-14), served from the application's
own address. Legacy's look (`style.css`) and images are not reused; the new look is one `approved-change` in
`docs/differences.md`. Where legacy uses colour to mean something (red and green message boxes, "Full"), the page says
it in words with a role (A17, QR-25). A check fails when any stylesheet or image request on a page fails (QR-26).

## 8. Security

| Concern | How | Statement / record |
|---|---|---|
| Who may book | a session; every booking page checks it | A8, A9 |
| Who may cancel | whoever holds the 256-bit key from the mail; keys stored hashed | A5, DR-07 |
| Who may manage accounts, seminars, settings, read bookings | only the team, in the database; no page exposes them | DR-08, §6.4, A14 |
| Passwords | bcrypt `$2a$` cost ≥ 12 over the SHA-256, enforced by the database; checked in the application, never sent to SQL by it; a few checks at a time; equal-time refusals | A3, DR-08 |
| Guessing | per-account lockout (5, 15 minutes) and per-client limit (20 failures, 15 minutes) | A3, A12 |
| Sessions | random, server-side, rotated at sign-in, ended at sign-out, after the idle time and at the absolute limit; cookie HttpOnly / SameSite=Lax / Secure on HTTPS | A8, DR-18 |
| Forms from other sites | a token on every form matched with a signed token cookie, checked in one place for every post; React Router's origin check against `SITE_URL` | A10 |
| Headers | CSP (`default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy: same-origin`, `Origin-Agent-Cluster`, DNS prefetch off, `X-Download-Options: noopen`, `X-Permitted-Cross-Domain-Policies: none`; HSTS and upgrade only on HTTPS | A11, DR-16 |
| Links | from `SITE_URL` only; the return address limited to this application | A6, A9 |
| Secrets | from the environment only; never in the repository or the log | A15, A19 |
| Test-only routes, test seed | absent unless `APP_ENV=test` on a loopback site address | A14 |
| Data addresses of the framework | closed (404); a loader returns only what its page shows | A21 |
| Mail | STARTTLS and credentials required unless switched off | A20 |

## 9. Build, CI and local run

- **Repository:** one npm package (Node 26, TypeScript 6.0: typescript-eslint needs the compiler's JavaScript interface,
  which TypeScript 7 does not have; 6.0 has the same Temporal types). `npm run build` (`react-router build`), `npm start`
  (`node server.ts`, which Node runs as written, serving the build), `npm run db:setup`, `npm run db:migrate`,
  `npm run db:reference-data`, `npm run db:test-seed`.
- **Local run:** `compose.yaml` starts PostgreSQL 17 and Mailpit (a mail catcher); the README gives the commands, and a
  newcomer signs in with a seeded test account (the test seed: the legacy sample people).
- **CI** (GitHub Actions, the `ci-pipeline` skill's Node template, changed for this application): PostgreSQL and Mailpit
  as service containers instead of SQL Server and smtp4dev; the job named `backend` runs typecheck, lint and the unit and
  integration tests (Vitest, JUnit) against PostgreSQL; the job named `frontend` builds the application and runs the
  route-rendering tests; `e2e-full` shards (or the pull-request tier with `E2E_TIERS` on) start the **built** server
  with `ci/start-app.sh` (its own database per shard) and run the suite; the legacy job starts legacy with
  `schraj/seminars-legacy-env@v1` and runs the whole comparison suite on every pull request and push to `main` (run brief,
  "Scope"), each shard judged by `ci/legacy-verdict.py` (a legacy failure passes only where an approved exception expects
  it); the gates are the skill's, installed unchanged. The template's changes (database and mail catcher, the legacy job's
  timing and verdict) are listed under "Process changes".
- **Libraries** (the economy rule: each is named here, or it is not used): `react-router` and `@react-router/express`,
  `@react-router/node`, `express`, `react`, `react-dom` (DR-01); `kysely`, `pg` (DR-03); `helmet` (DR-16); `rate-limiter-flexible` (DR-12); `nodemailer`
  (DR-10); `zod` (checking the configuration, DR-09); `pino` (the log, A15); `@picocss/pico` (DR-14); `bcryptjs` (checking
  passwords, DR-08). For development and tests: `@react-router/dev` and `vite` (the build, DR-01), `kysely-codegen` (table types, DR-03), `vitest`, `@playwright/test`,
  `@axe-core/playwright`, `eslint` with `typescript-eslint`. Dates use the built-in Temporal API (DR-11); `node:crypto`
  makes keys and tokens.
- **Database roles:** an owner role runs migrations and the team's statements; the application connects as a role
  without `DELETE` on the record tables (§5); `npm run db:setup` creates both and the database, through a superuser's
  address, locally and in CI alike.
- **Migrations** run once, before the server starts (`ci/start-app.sh`, and by hand in any other environment); an
  applied migration is never edited.

## 10. Test strategy, and what parity cannot cover

| Level | Tool | What it holds |
|---|---|---|
| Unit | Vitest | the domain: every rule at its edges (deadline at 16:59:59 and 17:00:00 on clock-change days, lockout at the window's edge, capacity, cancel window), wording, date forms, normalising, the return-address rule, the configuration checker |
| Integration | Vitest, real PostgreSQL and Mailpit | services and route actions through the request handler: transactions and simultaneous requests, what is stored, headers, tokens, sessions, failure (database down, relay down), health, test-route guard, logs |
| Lint | ESLint; the e2e lint of `parity-e2e` | the domain's boundary and purity (A1); no platform date formatting in `app/` (A16); spec and driver rules |
| Database | the application's role and the booking trigger | A7, shown by an integration test run as that role |
| Comparison (parity) | Playwright, `parity-e2e` | every `required` criterion a page or mail can show, run on legacy and on the new application |
| Checks of the new application | Playwright | accessibility scan (WCAG 2.1 AA) and keyboard use, no failed stylesheet or image request, headers on every page |

What parity cannot cover, and what holds it instead:

- Time boundaries and waits (the deadline to the second, the 15-minute window, clock-change days): unit tests with a set
  clock; legacy cannot be made to wait.
- What is stored but shown by no page (last sign-in, department, wrong-password count, the copied name, dietary text,
  cancelled bookings kept): integration tests on the new side (`one-side-only` where `required`).
- Simultaneous requests, the database or relay failing, the team's SQL (unlocking by setting the count to 0): integration
  tests on the new side.
- The approved changes (cancel window, client limit, addresses, look) and the fixed defects: new-side tests; their
  comparison results are exceptions approved by the reviewer.

## 11. Fit with the organisation's standards

1. **Shape:** the web pages are the only client (one role signs in; the team works in the database; no other system
   reads the data), so the application is React Router in framework mode (DR-01). An API with a single-page application
   would be the shape only for a second client; none is in scope or in the backlog.
2. **Domain rules apart from page code:** the rules are in `app/domain`, used by every page that needs them, with no
   page code, I/O or clock (A1, DR-02); a lint rule holds the boundary.

## 12. Risks

| Risk | What would show it early |
|---|---|
| React Router 8 changes fast (the spike found three differences from v7) | the scaffold's first spec on the built server; a pinned version with renovation by pull request |
| A form post refused when the referrer or origin policy is wrong (the spike's trap) | an E2E check that every form works, run on the built server |
| `pg` turns `date` into a shifted JavaScript date, or counts into strings | unit tests of the type parsers; the list's "<n> left" in parity |
| The comparison suite and the per-client limit: many sign-ins from one address | CI sets the limit high for E2E; the limit's own test uses its own setting |
| Seeds relative to "today" cross midnight in the site zone during a run | specs compute dates from the site's today at set-up; a failure near midnight is investigated, not retried |
| pgcrypto missing on a managed PostgreSQL | migration 1 fails at once on such a server |
| The two seeds (legacy's and ours) drift | a test compares the new seed with legacy's values copied into the test from `setup/reset.php` |
| The operator answers #121 the other way | a new record replaces DR-08 before any account exists |
| A password typed by the team reaches the database's log (a failing statement) | the database setup switches every statement-logging setting off for the team's role, so a failing statement is not logged with its text; `docs/team-guide.md` also turns it off for the session, and a test checks that every session of that role starts with it off even on a server set to log everything |
| Many sign-ins at once tie up the server (password checks are slow on purpose) | the cap on simultaneous checks; an integration test of a burst |

## 13. Spikes

| Spike | Question | Limit | Result |
|---|---|---|---|
| `spike/rr8-framework-csp` (built, never merged) | Can React Router 8 framework mode on Express meet a strict CSP with a nonce, PostgreSQL sessions, form tokens, forms with and without script, and Temporal dates? | 2 hours | Yes on all six (about 6 minutes); found the referrer-policy trap, the `pg` date trap, and the anonymous-session cost; it changed DR-03, DR-06, DR-11 and DR-16. Its result is `spike/RESULT.md` on that branch. |

No other decision needs one: the rest were settled on paper and by the attack.

## 14. What is deferred or not built

Built: the whole build scope (signing in and out, the list, booking with its mail, cancelling) and its foundation.
Nothing of the build scope is left unbuilt by intention. Not built, as the owner's classes say (`gap`, left as legacy
has it): pages or commands for the team (#119, #120), a view of bookings and dietary needs (#114), of locked accounts
(#113), password reset by the person (#112), "my bookings" (#116), the waiting list (#115), retrying a failed mail
(#118). Not done: migrating legacy's data; deploying.

## 15. Which decisions about pages are cheap to change later, and why

**Cheap**, because a page is a thin route module over services and domain rules (A1), the session and token checks run
in one place for every route (A9, A10), and the comparison specs talk to a driver:

- the look (one stylesheet, DR-14) and the layout of any page;
- the wording of anything not `required`;
- where a page leads after an action, except where a statement fixes it (A9: back to the same booking after sign-in;
  A4: an unknown or removed seminar leads to the list);
- page addresses other than the cancel link, together with what names them: the driver, the page list of the
  accessibility check (`e2e/checks/pages.ts`), the old-address answers (DR-13) and the walkthrough script.

A changed page then changes its route module and the driver, not the rules and not the specs.

**Not cheap:** adding client script (a new record replacing DR-01, statements A11, A17 and A21 rewritten, a nonce
policy instead of `script-src 'none'`, and every form tested with and without script, as the spike showed); the cancel
link's form once mails carrying it are sent (DR-07); what is stored (DR-04); the session and token mechanism every form
relies on (A8, A10).

## 16. Assumptions

| Assumption | Question |
|---|---|
| The team keeps managing accounts and passwords in the database; PostgreSQL hashes passwords. This departs from the assumption the briefing stated on Q-04 and from the wording of owner's-table row 2 ("a command on the server"), because the owner then classed any page or command for the team as `gap` (#119) | #121 (and Q-04, #5); confirmed by the owner on #163 (left as built) |
| The lockout values and closing hour stay server configuration | Q-07, #8; confirmed by the owner on #163 (left as built) |
| ~~A session lasts 8 hours from the last request~~ Answered on #163 (decision 9): an idle time and an absolute limit, both configuration (DR-18) | Q-06, #7 |
| Each account has its own address, compared without capitals; the team's existing data complies | Q-05, #6; confirmed by the owner on #163 (left as built) |
| A new live database gets the settings only; sample people exist only in test copies | Q-03, #4; confirmed by the owner on #163 (left as built) |
| The team adds seminars and reads bookings by SQL, with the statements documented | Q-15, #16; confirmed by the owner on #163 (left as built) |
| Whoever holds the link may cancel without signing in | Q-08, #9; confirmed by the owner on #163 (left as built) |
| ~~The inactive mark has no effect~~ Answered by the owner (#163, decision 1): an inactive account is refused at sign-in | Q-01, #2 (closed) |
| A locked-out person is not told so | Q-02, #3; confirmed by the owner on #163 (left as built) |
| Seminars on one day are listed by title | Q-12, #13; confirmed by the owner on #163 (left as built) |
| No mail on cancelling | Q-13, #14; confirmed by the owner on #163 (left as built) |
| Dietary needs are read only in the database | Q-10, #11; confirmed by the owner on #163 (left as built) |
| No waiting list | Q-09, #10; confirmed by the owner on #163 (left as built) |

## 17. Numbered statements

The rules the build keeps everywhere. Each names what it protects and the kind of check that will hold it; the trace
(`docs/trace.md`, stage 9) names the tests. **Commitment** marks those the operator approves. Figures are set in the
decision records and only referred to here.

**A1. The rules live in one place.** Every rule of the business a page applies (the booking deadline, capacity and
"Full", one place per person, the sign-in lockout, the cancel window, the normalising of the typed address and of the
dietary text, the return-address rule, the date wording, the confirmation mail's text) is defined once, in the domain
layer, and every page and service that applies it calls that definition. Domain code performs no input or output,
imports nothing but domain code and the standard library, and never reads the current time; the time is a parameter.
— Protects: the organisation's standard 2; S-02.01.03 and S-02.02.05 agreeing (B-09). — Check: lint (each rule shown to
fail on a fixture), unit.

**A2. One moment, one zone, current settings** (commitment). A request reads the current instant once and passes it to every rule it
applies (a booking reads it after taking the seminar's lock, A4). Every calendar date the site works out (today, the
deadline, the last day a booking can be cancelled, dates shown) is taken in the time zone of the `timezone` setting,
or Europe/London when the setting is missing or names no zone. The settings are read from the database for each
request, so a change shows on the next page. — Protects: QR-06, S-04.03.01 #1, S-04.03.03 #1, #2. — Check: unit,
integration.

**A3. Signing in** (commitment). An attempt is judged on the account whose stored address equals the typed address
normalised as A22 says. For one account, the judgement and the count of wrong passwords are one atomic step taken
before any password is checked, so simultaneous attempts are judged one after another and no more passwords are checked
within a window than the configured limit allows. The order: the per-client limit (A12); no such account, or one marked inactive: refused, with no password checked
against it and its count unchanged;
locked (the count at the limit or more and the last wrong password within the window): refused without checking the
password; otherwise the password, every character of it, is checked against the stored hash: wrong raises the count
(restarting from one when the last wrong password is older than the window) and refuses; right sets the count to 0,
records the sign-in and signs the person in. Passwords are checked by the application, a limited number at a time,
and never sent to the database. Every refusal other than the client limit looks the same and costs one password check,
so neither the words nor the time tell which case applied. — Protects:
S-01.01.01–05, S-01.01.07, QR-01, QR-08, QR-19; B-02, B-03, B-04 fixed. — Check: unit (the rule at the window's edges),
integration (simultaneous attempts on one account: the count equals the attempts and none past the limit is checked),
parity.

**A4. Booking** (commitment). A booking is stored only inside one transaction that first locks the seminar's row and
then finds, in this order: the seminar is offered (not removed) — else the person is sent to the list; booking is open
at that moment (before the configured hour on the day before the seminar's date, A2) — else "closed" and nothing else
is said; the account has no live booking on it — else "already booked"; the live bookings are fewer than the capacity —
else "full". Only then is the booking inserted, for the account of the session (never one named by the form), with a copy of
its name, the dietary text trimmed and then cut to the limit without telling the person, and the moment. These hold for any number of simultaneous requests: a seminar never holds more live bookings than its capacity
and an account never holds two live bookings on one seminar (the database backs the second). — Protects: S-02.02.03,
S-02.02.04, S-02.02.05, S-02.02.07, S-02.02.08, QR-02–QR-05; B-09, B-12 fixed. — Check: unit (rules), integration
(simultaneous requests), parity.

**A5. Cancelling** (commitment). Whoever holds a booking's link may cancel it without signing in. Opening the link
changes no booking. The booking is cancelled only by the confirming form, and only when the key names a live booking of a
seminar that is not removed and the site's date (A2) is not later than the seminar's date; then its cancellation moment
is set, once, and nothing else changes and no mail is sent. Every other case changes no booking and shows, on opening and on
confirming alike, the not-found message when the key is unknown, the booking cancelled or the seminar removed, and
otherwise the date-passed message; two simultaneous confirmations cancel once. — Protects: S-03.01.01–05, QR-13, QR-23; approved change #12. —
Check: unit (the window), integration, parity.

**A6. The confirmation mail** (commitment). For each stored booking exactly one attempt is made to send one mail, to the
booking account's address, only after the booking's transaction has committed; none for a refused booking. It is the
only mail the application sends: nothing is sent on cancelling, on a lockout or for any change the team makes. Its text
is produced by the domain from the stored booking, seminar and settings. Every absolute link the application writes is
built from the configured site address, never from anything in the request. A booking stored by the test-only route (A14,
DR-17) is setup, not a booking made by a person: no mail is sent for it. When sending fails, the failure is logged
and the page does not say that the mail was sent (what becomes of the booking then is `gap`, #118, and no test pins
it). — Protects: S-02.03.01–03, S-03.01.03 #3, S-04.01.04 #4, S-04.02.02 #2, QR-16a; B-13 fixed. — Check: unit (text),
integration (forged `Host`; a failing relay, asserting only the log and the page's words), parity (mail contents).

**A7. Records are kept** (commitment). No code path of the application deletes an account, a seminar or a booking, or
updates a booking other than setting its cancellation moment. A seminar marked removed is treated as absent by every
page (list, booking, cancel), through one shared definition of "offered". — Protects: QR-07, S-04.02.02 #3a, S-04.02.03
#3. — Check: the database role and trigger of §5, shown by an integration test run as the application's role (a delete
and a second cancellation both fail); integration.

**A8. Sessions** (commitment). The session identifier is random, of the size DR-06 sets, kept server-side, and carried in
a cookie that scripts cannot read, that the browser does not send with requests or form posts made by another site
(it does send it when a person follows a link from elsewhere, such as the mail), and that is Secure when the site
address is HTTPS. Signing in issues a new identifier and removes the old session; signing out (a form) removes the session; a
session whose account no longer exists or is marked inactive is ended at its next request. A session ends after its
idle time without a request, and at the latest its absolute limit after it was created, however active; both are the
server's configuration (DR-18), and a request never moves a session's end past that limit. — Protects: S-01.01.07 #3,
S-01.01.08, S-01.02.01 #1, QR-21; B-06, B-19 fixed. — Check: integration.

**A9. Pages that need an account** (commitment). Every request to a page that needs an account, reading or writing,
checks for a live session before any other work, the form-token check of A10 included; without one, the person is sent
to sign in with that page's path as the return address, so that after signing in they are back on the same page (the
booking of the same seminar; a booking posted after the session ended is not made, and the page is shown again). A return address is followed
only when, resolved against the configured site address, it has that address's origin; the person is then sent to the
resolved path and query, otherwise to the list. Which pages need an account is declared in one place and applied to
every request there. — Protects:
S-02.02.01 #1a, S-01.01.06, QR-22; B-01, B-05 fixed. — Check: unit (the address rule), integration, parity.

**A10. Changes only by protected forms** (commitment). No `GET` request changes stored records (creating, renewing or
expiring a session apart). Every request that changes data is a form `POST`; after the session check of A9, one check
applied to every post compares the form's token with the signed token cookie in constant time; a missing or wrong token
changes nothing and shows the page again with a fresh token. Signing in gives the browser a new token, so a token from
before sign-in changes nothing after it (DR-18). A post whose `Origin` is not the configured site address's
origin is refused. — Protects: QR-20; B-07 fixed. — Check: integration, over every route of the build's route list
(a new route without the check fails the test).

**A11. Security headers.** Every response (pages, redirects, errors, static files, the health check) carries the
content security policy, framing and no-sniffing headers and the referrer policy of DR-16, with no script allowed to
run. — Protects: QR-18. — Check: integration, E2E check over every page.

**A12. The per-client limit.** Failed sign-ins are counted per client (the address resolved through the configured number
of proxy hops; an IPv6 address by its /64 network). A point is taken before any password is checked and given back when
the sign-in succeeds, so only failures count and simultaneous attempts cannot pass together; once the configured number
is reached within the window, sign-ins from that client are refused with the limit's message until the window passes. — Protects: QR-14b (floor); approved change (DR-12). — Check: integration.

**A13. Health** (commitment). The health check reports healthy only when a real round trip to the database and to the
mail relay, each within a time limit, has succeeded within the last few seconds (the figure is set in the code's
configuration, not by a request); at most one probe runs at a time, so calling the check often cannot load the relay;
it names which dependency failed and nothing more. — Protects: QR-12. —
Check: integration (each dependency down).

**A14. Test data never reaches production** (commitment). The test-only routes and the test seed need an explicit
opt-in and a loopback site address; without both, the routes do not exist and the seed refuses to run. The routes
create data and return nothing a user would read. The reference-data script creates the settings and nothing else.
The tests run the same production build that ships. —
Protects: QR-16b, QR-17, S-01.03.04 #3a, S-04.01.01 #1a. — Check: integration.

**A15. Failure and the log** (commitment). An unexpected error answers with the generic error page and an error status
(the database's absence distinguished, QR-11), commits nothing it had not committed, and is logged with its time and
request; no log line carries a password, a session identifier, a form token, a cancel key (neither in a logged path nor
in a logged `Referer`) or a full mail body. — Protects: QR-09,
QR-11. — Check: integration (captured logger), unit.

**A16. One date writer.** Every date a page or mail shows is written by one shared writer in the domain, from fixed
English day and month names, never from the platform's locale data, in the two forms the requirements give (the list's
short form and the full form). — Protects: S-02.01.02 #1a, S-02.02.02 #1a, S-02.03.02 #2,
S-03.01.02 #1. — Check: lint (no platform date formatting in the application), unit, parity.

**A17. Plain documents.** Pages send no script, so every control is a native link or form control, and messages are
rendered by one shared component that gives them words and a role; the page frame is one shared layout. — Protects:
QR-24, QR-25. — Check: the
accessibility scan, a keyboard E2E check.

**A18. Old addresses in one place.** The answers to legacy's addresses (DR-13) are given by one handler in front of
the pages, and no page's address carries a file extension. — Protects:
QR-27. — Check: integration.

**A19. Configuration is checked, secrets are not stored** (commitment). The server starts only when every required setting is
present and well-formed (DR-09); the repository holds no working secret; the organisation's values (DR-09) come from
configuration only, never from a request or the settings table. — Protects: S-04.03.05 #1a, the floor's "no unsafe
default". — Check: unit (the checker), a repository scan in CI.

**A20. Mail is sent encrypted.** The mail transport refuses a relay that does not offer encryption, and one that does
not accept the configured credentials, unless a setting explicitly allows it. — Protects: QR-15. — Check: unit (the
transport's configuration), integration against a relay without TLS.

**A21. A page gives out only what it shows** (commitment). What a page's data step returns is only what that page shows
to that person; the framework's data addresses, which no page uses while pages send no script, answer not found. —
Protects: S-04.02.03 #1a (nobody outside the team sees who booked or their dietary needs), S-03.01.02 #1, #2. — Check:
integration (the data addresses are closed; the cancel page's data holds no dietary text, address or account).

**A22. Typed text is read one way.** Text from a form is read by one shared rule: NUL characters removed, then the
characters legacy's trimming removes (space, tab, line feed, carriage return, vertical tab) removed from both ends where
a requirement says the text is trimmed; the database's checks on stored addresses use the same set. — Protects:
S-01.01.02 #1, S-02.02.07 #2, S-01.01.03 #1 (a NUL gives the refusal, not an error page). — Check: unit, integration.

## 18. Commitments

What the operator approves: the statements and decisions that protect something for a user or the owner (access, data,
secrets, availability, behaviour a user sees). Everything else is the builder's choice, recorded so a newcomer can
follow it; a change to a commitment after approval goes through `docs/design-changes.md` and, if weaker, back to the
operator.

| Commitment | Protects |
|---|---|
| DR-01 Framework mode, server-rendered documents | the organisation's standard 1 |
| DR-04 Records kept, seminars marked removed, foreign keys | data: bookings never lost |
| DR-07 Random cancel key, stored hashed | access: only the link's holder cancels |
| DR-08 The team in SQL, bcrypt in the database | access, secrets (#121 answered) |
| DR-17 Seed and the test route never in production (replaces DR-15; not reviewed by the operator) | access: nobody creates records through the site |
| A3 Signing in | access; the required lockout and message |
| A4 Booking | data; the required refusals, capacity and one place |
| A5 Cancelling | access and data; the approved cancel window |
| A6 The confirmation mail | what is sent; links from the configured address |
| A7 Records are kept | data |
| A2 One moment, one zone | the required deadline and dates (QR-02, QR-06), which no comparison can hold to the second |
| A8 Sessions | access |
| DR-18 A session's idle time and absolute limit (not reviewed by the operator) | access: how long a session left open, or a copied cookie, stays usable |
| A9 Pages that need an account | access; the return to the booking (B-05) and no open redirect |
| A10 Changes only by protected forms | access |
| A13 Health | availability |
| A14 Test data never reaches production | access |
| A15 Failure and the log | secrets; behaviour under failure |
| A19 Configuration checked, no secret stored | secrets; no unsafe default |
| A21 A page gives out only what it shows | data: who booked and dietary needs |

Not marked, and why: A16 and A17 serve `required` wording and dates that the comparison tests hold directly, and
A11, A12 and A20 implement floor items that their quality requirements and checks hold whatever the design says; marking
them would protect nothing more. A1, A18 and A22 are structure, the builder's choice.
