# DR-09 Configuration: environment variables for the server, the settings table for the team

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

Server settings (database, site address, mail relay, secrets, switches) come from environment variables, checked when the
server starts; the organisation's values (5 wrong passwords, 15 minutes, closing hour 17) are defaults in code that an
environment variable can override; the five legacy settings stay in the database's settings table.

## Summary

- **Chosen:** the usual Node practice. The server refuses to start when a setting is missing or malformed (for example
  a session secret shorter than 32 characters, a site address with a path or without a scheme).
- **The organisation's values** keep legacy's numbers by default (S-04.03.05 #1a) and live in server configuration, as in
  legacy (`config.php`); the briefing's assumption on Q-07.
- **The team's settings** (site name, contact address, sender, time zone, waiting list) stay in the database and take
  effect on the next page (S-04.03.01 #1).
- **A safe example** (`.env.example`) holds no working secret.
- **An unknown time-zone name** falls back to Europe/London with a warning (legacy: the server's zone, UTC in tests).
- **Rejected:** a configuration file edited per installation (secrets in a public repository); everything in the database
  (anyone with write access could change the lockout values, against Q-07's assumption).

## Read first in the briefing

`docs/domain-briefing.md`: §5 Q-07; §1 The main things (settings).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
Server settings and the organisation's fixed values live in `src/config.ts`, edited on each installation; the five
values the team changes without a release stay in a `settings` table read on every request, as legacy has `config.php`
plus `settings` (`config.php:1-18`, `includes/common.php:15-24`, `README.txt:51-66`).

#### 2. How it works here
- `src/config.ts` exports one typed object: `databaseUrl`, `siteUrl` (links in mail), `maxLoginAttempts: 5`,
  `lockoutMinutes: 15`, `signupCloseHour: 17`, `sessionSecret`, mail transport settings, `testRoutes: false`,
  `debug: false`. The repository copy holds safe local defaults; each installation edits its copy.
- `settings(name, value)` holds `site_name`, `contact_email`, `mail_from`, `timezone`, `waitlist_enabled`;
  `src/db/queries/settings.ts` reads them all once per request; a missing one reads as empty text (S-04.03.01 #4).
- `db/reference-data.sql` inserts the five settings with the seed's values and no account (QR-17).

#### 3. Requirements it answers
- S-04.03.05 #1a (`required`): 5, 15 and 17 kept as server configuration, where legacy keeps them; Q-07 assumed "as today".
- S-04.03.01 #1 (`required`, owner's table row 12): site name and contact changed by the team without a release.
- S-04.03.02 #1, #2 and S-04.03.03 #1, #2: sender and zone from settings, Europe/London by default.
- QR-16a / S-04.03.05 #3: the cancel link built from `siteUrl`, never from `Host`.
- QR-16b: `testRoutes` defaults to false in the repository copy.
- Typed: a mistyped key fails the TypeScript build; no parsing of strings for numbers.

#### 4. Costs and risks
- Secrets (database password, session secret, SMTP credentials) sit in a source file; the repository is public. The
  committed copy must hold only placeholders, and each installation carries a locally modified tracked file that the
  next update overwrites or conflicts with. The floor's "no default in the repository is unsafe unless overridden" then
  depends on every placeholder being unusable (a known `sessionSecret` placeholder would be unsafe).
- A built artefact (container image, CI) bakes the file in: changing the site address or relay needs a rebuild, and CI
  cannot set values per job without editing the file. The conventional Node practice is environment variables
  (https://12factor.net/config); this option departs from it, which the economy rule asks the design to justify.
- Two places for configuration (file and table), as legacy; the README must say which value is where.
- Reading settings on every request costs one query per page (cheap here; not measured).
- Health (QR-12) and tests must load a different config object; the file needs an override mechanism anyway, which is
  the environment-variable route in disguise.

#### 5. Cost of reversing it later
Low. Replacing `config.ts`'s literals with validated environment variables changes one module; callers keep the same
typed object.

#### 6. When it would be the right choice
A single, hand-installed server with no container build and no secrets beyond a local socket, run by people used to
editing a PHP-style config file. Not for a public repository with CI-built artefacts.

### Alternative B

#### 1. Option
Server settings in environment variables validated at start-up; the organisation's values (5 wrong passwords,
15 minutes, closing hour 17) as defaults in code that the environment may override; the five legacy settings stay
rows in the `settings` table.

#### 2. How it works here
- `packages/data/src/config.ts`: one schema (zod, a maintained validator) parses `process.env` once at start-up; the
  process exits with the variable's name on any error. Local runs load `.env` with Node's `process.loadEnvFile`.
- Required, no default: `DATABASE_URL`, `SITE_URL` (absolute URL; links in mail, QR-16a), `SESSION_SECRET`,
  `SMTP_HOST`. Optional: `SMTP_PORT` (587), `SMTP_USER`/`SMTP_PASS` (both or neither), `SMTP_SECURE` (off: STARTTLS on
  587), `SMTP_REQUIRE_TLS` (off), `PORT` (3000), `TRUST_PROXY` (off), `LOG_LEVEL` (info).
- Switches, off unless set to `on`: `TEST_ROUTES` (DR-15).
- Organisation's values, defaults in code: `SIGNIN_MAX_FAILED=5`, `SIGNIN_LOCKOUT_MINUTES=15`,
  `BOOKING_CLOSE_HOUR=17` (`config.php:12-16`); the client limit of DR-12 likewise.
- `settings` rows read on every request through `settingsRepo.all()` into the root loader: `site_name`,
  `contact_email`, `mail_from`, `timezone` (default `Europe/London`; an unknown zone falls back to it and is logged),
  `waitlist_enabled` (created by reference data; nothing reads it: waiting list is `gap` #115). A missing row shows
  as empty text (S-04.03.01 #4).
- `reference-data.ts` inserts the five rows with the seed values (S-04.04.02 #1) and nothing else.

#### 3. Requirements it answers
- S-04.03.05 #1a (`required`): 5, 15 and 17 are kept exactly, by default; S-04.03.05 #1b/#2 (`convention`): where
  they live. Q-07 assumption: server configuration, not team settings.
- S-04.03.01 #1 (`required`, owner's table row 12): site name and contact change without a release; read per
  request so a change shows on the next page (S-04.03.01 #2).
- S-04.03.02 #1-#2, S-04.03.03 #1-#2: sender and zone as settings, Europe/London default (QR-06a).
- Floor "no unsafe default": test routes off unless switched on; `SITE_URL` has no default, so a link can never fall
  back to the request's `Host` (QR-16). The process refuses to start rather than run half-configured.
- QR-17: the reference data carries settings, no accounts.

#### 4. Costs and risks
- Overridable business values can drift between servers without anyone deciding it; a start-up log line listing the
  effective values (not secrets) makes drift visible. Whether they should be overridable at all is the owner's
  question (Q-07); defaults-in-code answers "no change" while leaving the door open.
- Two places for configuration (environment and table) that a newcomer must learn; the README lists both.
- One settings query per request (five rows); negligible here.
- A validator dependency (zod) for about fifteen variables; hand-written checks would do, but the economy rule asks
  for the maintained library when one does the job.

#### 5. Cost of reversing it later
Low. All reads go through `config.ts` and `settingsRepo`; moving a value between environment and table is a
migration plus a change in one module.

#### 6. When it would be the right choice
When the organisation's values change rarely and by deliberate release, while a few presentational values must be
changeable by the team without one — legacy's own split (README "Settings table").

### Alternative C

#### Option
Every value the organisation chooses lives in the database settings: the five legacy settings and also the sign-in
limits (5 wrong passwords, 15 minutes) and the booking closing hour (17). Environment variables hold only what differs
by server: connections and secrets.

#### How it works here
- Settings (one typed row, DR-04, or rows): `site_name`, `contact_email`, `mail_from`, `time_zone`,
  `waitlist_enabled`, and new `max_wrong_passwords smallint check (> 0)`, `lockout_minutes smallint check (> 0)`,
  `booking_close_hour smallint check (0..23)`.
- The reference-data script (`npm run db:reference`) inserts them with legacy's values: 5, 15, 17, Europe/London,
  "Staff Development Seminars", staffdev@example.org, "Staff Development <staffdev@example.org>" (S-04.04.02 #1).
- `app/services/settings.ts` reads the settings once per request (cheap: one row) and passes them to the domain; the
  domain's functions take the values as arguments (`isClosed(seminarDate, now, { zone, closeHour })`).
- Environment, validated at start-up (the server refuses to start on a missing one): `DATABASE_URL`, `SITE_URL`,
  `SMTP_HOST`/`PORT`/`USER`/`PASSWORD`, `SESSION_SECRET`, `CANCEL_LINK_SECRET` (DR-07), `TEST_ROUTES` (off by default).
- The booking page's "Sign-up closes at 17:00 the day before." (S-02.02.02 #5) is built from the setting.

#### Requirements it answers
- S-04.03.05 #1a, QR-01, QR-02 (`required`): the values 5, 15 and 17 are kept exactly; the reference data carries them.
- S-04.03.05 #1b (`convention`): where they are kept is the stack's choice; this option chooses the database.
- S-04.03.01 #1 (`required`, owner's table #12): the team changes site values without a release; with this option the
  team can also change the three limits the same way, by the same SQL.
- QR-16a: the site address stays a server setting (environment), so links never come from a request.
- One place to look: every organisational value is in one row a newcomer can read with one query.

#### Costs and risks
- **It goes against the briefing's assumption on Q-07** ("No: server configuration with the same values",
  `docs/domain-briefing.md` section 5) and legacy, which keeps 5, 15, 17 in `config.php:12-16`. Until the owner
  answers Q-07 this moves business values from a reviewed release to an unreviewed SQL update; it should not be chosen
  before that answer.
- A security value (the lockout) becomes changeable by anyone with database write access, with no record of who
  changed it; a release would leave a commit.
- Tests that need another value must write the setting (shared state across parallel tests); values in code can be
  injected per test instead.
- Bad values (a closing hour of 25, a lockout of 0) must be refused by database checks; a missing row stops the site.
- Settings read per request: a change applies at once (S-04.03.01 #2 is `convention`), but every request needs the
  database even for the page frame (it already does for the list).
- Adding a setting needs a migration plus a reference-data change.

#### Cost of reversing it later
Low. Moving the three values back into code or environment is a small change in `settings.ts` and a migration dropping
three columns; the domain functions already take them as arguments.

#### When it would be the right choice
When the owner answers Q-07 "settings the team can change", or the organisation runs several installations that must
differ in these values without separate releases.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: a configuration file in the code (`config.ts`) edited per installation, plus the settings table

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-04.03.05 #1a (`required`: 5, 15, 17) | holds | literal values in `config.ts`, as `config.php:12-16` |
| S-02.02.02 #5 (`required` wording "Sign-up closes at 17:00 the day before.") | holds | built from the value, as `signup.php:88` |
| S-04.03.01 #1 (`required`, owner's table row 12) | holds | the settings table is read on every request |
| S-04.03.02 #1-#2, S-04.03.03 #1-#2, S-04.04.02 #1 (`required`) | holds | five rows from `reference-data.sql` |
| QR-16a, S-04.03.05 #3, S-02.03.03 #1a (`required`: links from the configured address) | holds | `siteUrl`; never `Host`. A committed `localhost` default gives dead links in an install nobody edited, but not attacker-chosen ones |
| Floor: no unsafe default in the repository | **fails** unless start-up refuses placeholder secrets | the committed `sessionSecret` placeholder is a known secret in a public repository; A admits it (§4) |
| GitHub section: no credential in a commit (public repository) | holds only if the edited copy is never committed | a tracked file edited on each installation is exactly what gets committed by accident |
| CI cost / CI tiers: per-job values (DR-15's switch, DR-12's CI figure) | **fails** as written | values per job need a generated file; A itself calls the override "the environment-variable route in disguise" (§4) |
| Economy: conventional choice unless the design says why | **fails** | A cites the convention it departs from (12-factor) and gives no reason that applies here |

##### B: environment variables validated at start-up; 5/15/17 as defaults in code that the environment may override; the five legacy settings in a table

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-04.03.05 #1a (`required`) | holds | defaults are 5, 15, 17. The override is the same capability legacy gives (an edit of the server's config, S-04.03.05 #2, `convention`), so it is not new power. A start-up log line of the values in effect makes drift visible |
| S-04.03.01 #1, #2 | holds | settings read per request |
| QR-16a, S-02.03.03 #1a | holds | `SITE_URL` required, no default, so there is nothing to fall back to `Host` |
| QR-16b (floor: test-only routes off) | holds | `TEST_ROUTES` is off unless set to `on` |
| Floor: no unsafe default | holds only if `SESSION_SECRET` is checked for length and refused when it equals the value in any committed `.env.example`, and that example file sets no switch to `on` | B requires the secret to be present but says nothing about its strength or about the example file |
| QR-15 (floor), through `SMTP_REQUIRE_TLS` default off | holds only on the floor's literal reading | see DR-10 B: opportunistic STARTTLS meets "where the relay offers one" but can be stripped |
| S-04.03.03 #3 (`convention`: an unknown zone) | holds; difference not listed | legacy falls back to the server's zone (UTC in the test copy). B falls back to Europe/London. That is allowed for a `convention` row, but a user could notice it, so it needs a line in `docs/not-carried-over.md`. B gives none |
| Economy: a dependency for validation (zod 4.6.7) | holds | conventional, and the brief prefers a maintained library to hand-written checks |
| `process.loadEnvFile` for local runs | holds | in Node since 20.12/21.7 |

##### C: everything the organisation chooses in the database settings (including 5, 15, 17); environment only for connections and secrets

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-04.03.05 #1a (`required`) | holds at installation; holds only if Q-07 is answered "settings" after it | the reference data carries 5/15/17. Any database writer can then change them without a release. The briefing told the owner the build assumes "No: server configuration with the same values" (`domain-briefing.md` §5, Q-07) |
| Doubt rule (a wrong call on permissions or structure is expensive) | fails | who may change a security value moves from whoever releases to anyone with database write access, with no record (C admits it). That is a permissions question for the owner, not a builder's choice |
| S-04.04.02 #1 (`required`: the five seed settings) | holds | three rows are added; the five stay as they are |
| Parity contract, line 26 ("nothing global to the application") | holds only for unit tests | domain functions take the values as arguments. Any E2E or integration test that needs another value must write the shared row (C admits it) |
| C's own validation claim ("refused by database checks") | holds only with DR-04 C's typed single row | per-key `CHECK (0..23)` cannot be declared on DR-04 B's key/value text rows without triggers, so C's "or rows" does not carry its own guarantee |
| QR-16a, QR-16b | holds | `SITE_URL` and `TEST_ROUTES` come from the environment |
| S-02.02.02 #5 wording | holds only if it is formatted as legacy does | legacy prints `<hour>:00` (`signup.php:88`), so an hour of 9 shows "9:00". A team-changeable hour makes that branch reachable |

##### Findings

- A's whole case rests on "as legacy". But legacy's `config.php` holds no secret (it uses a SQLite file path), and the
  new application needs at least a session secret and SMTP credentials. Each installation would carry a locally edited
  tracked file in a public repository, and CI could not vary values per job. A fails two floor or brief rules and the
  economy rule, and it is cheap to reverse into B, which shows it is B with extra risk.
- B is internally consistent. Its gaps are details the design must state: the session secret's strength, the example
  file, the fallback-zone difference to list, and the TLS default (see DR-10).
- C is technically allowed: S-04.03.05 #1b is `convention`. But it contradicts an assumption the owner was shown, and it
  changes who may alter the lockout. The doubt rule sends that to the owner. Choosing C before Q-07 is answered is
  building on an unconfirmed assumption that gets more expensive with every work item.
- Interaction: B and C both feed DR-12's figures, DR-15's switch and DR-07 C's `CANCEL_LINK_SECRET`. Only C's settings
  depend on DR-04's settings shape.

**Survives the attack:** B, on condition that the secret is checked, the example file is safe, the zone fallback is
listed in `not-carried-over.md`, and the TLS default is decided in DR-10. C, only if the owner answers Q-07 "settings
the team can change", and then with DR-04 C's typed row. A does not survive.

## Change log

- Created with the design pull request.
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
