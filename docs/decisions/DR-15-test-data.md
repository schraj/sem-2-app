# DR-15 Test data: a seed that mirrors legacy's, and test-only routes switched off by default

- **Status:** approved by the operator in the design pull request #122 (review 6251692782); replaced by
  [DR-17](DR-17-test-data-as-built.md) at the operator's request on #163 (decision 5).
- **Commitment:** yes (the operator approves it)

## Decision

The comparison tests start the new application from a test seed with the same people, seminars and bookings as legacy's
`setup/reset.php`; specs that need more create it through test-only routes, which exist only when a setting switches them
on and which the server refuses to switch on in production.

## Summary

- **Chosen:** legacy's pages create no accounts or seminars, so every comparison test on legacy uses legacy's seed; the
  new application gets the same seed (people, seminars relative to today, bookings), in test copies only (QR-17).
- **Test-only routes** create what a spec needs on the new side (an account, a seminar, a booking with its confirmation
  mail), each carrying the spec's own name prefix. They read nothing a user would read: results come from pages and mails.
- **Guard:** test routes and the test seed need an explicit opt-in (`APP_ENV=test`) and a loopback site address;
  otherwise they are absent or refuse. Tests run the production build. A mistake here would let anyone create an
  account, so this guard is a commitment.
- **Cost:** two seeds to keep alike (legacy's and ours); a check compares them.
- **Rejected:** writing to the database from the test runner (tests would need database credentials and could create
  states the application never reaches).

## Read first in the briefing

`docs/domain-briefing.md`: §7 Preparation (the walkthrough data script, which tests never touch).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
Before a test run, a script empties the test database, applies the migrations and the reference data, and loads a fixed
set of sample people, seminars and bookings with dates relative to today, as `setup/reset.php` does; specs then use only
pages.

#### 2. How it works here
- `scripts/reset-test-db.ts` (`npm run db:reset-test`): refuses to run unless `DATABASE_URL` names a database whose
  name ends in `_test` and `ALLOW_TEST_RESET=1` is set; drops and recreates the schema in one transaction, runs the
  migrations, runs `db/reference-data.sql` (settings only, QR-17), then `db/test-seed.ts`; prints
  "Database reset: <database>".
- `db/test-seed.ts` mirrors the legacy seed (`setup/reset.php:26-95`: same 12 people, 8 seminars at the same day offsets,
  12 bookings, "Ethics in Fieldwork" full) with passwords hashed, plus fixtures the specs need that legacy's seed has
  (each spec that locks or books uses its own seeded account and seminar, never another spec's).
- CI: each new-target shard starts its own PostgreSQL service, runs the reset, starts the app, runs its specs. Locally:
  the same command before `npx playwright test`.
- No test-only route exists in the application.

#### 3. Requirements it answers
- Parity: legacy has no page to create accounts or seminars (S-04.01.01 #1, S-04.02.01 #1), so its specs start from its
  seed (`scripts/reset.sh` of the legacy environment). Loading the same seed on the new side gives both applications the
  same starting data, and the driver reads the same seminars on each without per-side set-up code.
- QR-16b (`convention`, floor: "test-only routes are off unless switched on"): with no test-only route, there is nothing
  to leave on; the strongest form of that floor item.
- QR-17: reference data and test seed are separate files; the reference script creates no account.
- S-04.04.01 #1-#3 and S-04.04.02 (`convention`, test tooling): the reset keeps legacy's shape, guarded by settings
  rather than "command line only".

#### 4. Costs and risks
- Shared seeded state: specs in one shard share the seed. A spec that books, cancels or locks changes what the next
  sees; specs must be written to touch disjoint seeded records, and the seed grows with every spec that needs a new
  state (a seminar with one place left, a locked account). Parallel workers within a shard multiply the conflicts.
- Specs cannot create their own records with a `sem-2-…` prefix on the new side except through pages, and no page
  creates seminars or accounts; per-spec isolation therefore depends on the seed's design.
- States that depend on the clock (16:59 vs 17:00 the day before) cannot be seeded reliably; those rules are held by unit
  tests with a fixed clock (QR-02).
- Dates are relative to the reset day; a run crossing midnight in the site zone shifts "today" (legacy has the same
  property, `README.txt:44-46`).
- A destructive script in the repository: the name and setting guards are the only protection for a live database.

#### 5. Cost of reversing it later
Low to medium. Adding test-only creation routes later leaves specs that rely on seeded records working; converting them
to create their own data is per-spec work.

#### 6. When it would be the right choice
A small suite whose specs need few distinct states, run in fresh databases per shard, against a legacy system that can
only be seeded the same way. That is largely this project's case at its current size.

### Alternative B

#### 1. Option
Test-only HTTP routes (create an account, a seminar, a booking; read nothing back beyond the created record's
identity) that exist only when a setting switches them on, and are off by default.

#### 2. How it works here
- `apps/web/server/testRoutes.ts`, an Express router mounted at `/__test` only when `TEST_ROUTES=on` (DR-09); when
  off it is not mounted, so `/__test/*` is a plain 404 (QR-16b). The server logs a warning at start-up when on, and
  `/healthz` reports the switch.
- `POST /__test/accounts` `{ email, name, password, department?, active?, failedLogins?, lastFailedAt? }` → `201
  { id }`; hashes through `passwords.ts` (DR-08).
- `POST /__test/seminars` `{ title, date, startTime, room, capacity?, description? }` → `201 { id }`; `date` may be
  given relative to today (`"+7"`) so specs need no clock (S-04.04.02's pattern).
- `POST /__test/bookings` `{ seminarId, accountEmail, dietary?, cancelled? }` → `201 { id }`; sends no mail and
  returns no cancel key: a spec that needs a link books through the page and reads the mail, as a user does.
- Every route calls the same services as the pages (`@sem/data`), so data is valid by the same rules.
- Each spec prefixes names and addresses with its own `sem-2-…` prefix; CI starts a fresh database per job.
- The driver for legacy sets up through legacy's pages and seed; the driver for the new side may call these routes
  for setup only. A lint rule forbids GET and any read of a response body other than `id` in driver code.

#### 3. Requirements it answers
- Brief stage 7, "Setting up and reading are different": set-up through a test-only route, reading only as a user.
- Floor "no unsafe default" and QR-16b: off unless switched on; tested by an integration test with the switch off.
- QR-01 / S-01.01.04: an account can be created already at four wrong passwords, so the lockout spec does not need
  many slow sign-ins (still compared on both sides for the required part).
- S-02.02.05, S-02.01.03: a full seminar is made in one call instead of N bookings through the page.
- Keeps specs independent of each other and of seed data the comparison must not change (brief "Rules of conduct").

#### 4. Costs and risks
- Production code contains a route that can create accounts; a wrong `TEST_ROUTES=on` in production would let anyone
  create an account and so sign in — a serious breach of owner's table row 2. Mitigations: off by default, a start-up
  warning, the health report; a further guard (refuse when `SITE_URL` is `https:` on a non-local host) is possible but
  not proposed here.
- Body shapes are a small API to maintain beside the pages; changes to the data model touch them.
- No clock control: deadline tests at 17:00 cannot run end to end; they rest on unit tests (DR-11) and on seminars
  dated today/past, which both sides show.
- The two sides set up differently (routes vs pages/seed); a set-up bug on one side shows as a parity difference to
  investigate, not hidden.

#### 5. Cost of reversing it later
Low. One router and the driver's set-up functions; replacing it with direct database set-up changes only test code.

#### 6. When it would be the right choice
When specs run against a deployed process over HTTP (as parity specs do against legacy), set-up must go through the
application's own rules, and the switch can be guaranteed off in production.

### Alternative C

#### Option
The test runner writes the data a spec needs straight into the new application's database, through the application's
own data layer (the same schema and service functions), in the new target's driver setup actions (`given…`).
The application itself has no test-only route.

#### How it works here
- `e2e/drivers/new/setup.ts` (Node side of Playwright, not the browser) opens a connection with `TEST_DATABASE_URL`
  and imports `app/services/db/schema.ts` and the service functions that write: `givenAccount({ email, name,
  password })` (hashing through `app/services/password.ts`), `givenSeminar({ title, date, capacity, … })`,
  `givenBooking(…)`. Every name carries the spec's unique prefix.
- Setup only writes. The driver reads results only as a user would, through pages and the mail catcher (run brief,
  stage 7); a lint rule on `e2e/` forbids `select`/query calls in driver setup files.
- The legacy target's setup goes through its pages, as the brief requires; the new target's through the data layer.
- The parity skill lists this as the first preference for setup actions: "a script against the target's data store …
  a test-only seeding endpoint (new system only, disabled outside test environments)" second
  (`.claude/skills/parity-e2e/references/parity-contract.md:37`).
- A setup action that fails throws an error starting `setup:` so triage reads it as broken, not a regression (same
  reference).

#### Requirements it answers
- QR-16b (floor: test-only routes off unless switched on): there are no test-only routes at all, so no switch can be
  left on in production and no route exists to attack. The floor holds by absence.
- S-04.04.01 #1-#4 (`convention`, test tooling; #4 reference data without test accounts, QR-17): test data never passes
  through the running application, so the production build contains no seeding code.
- Setup uses the same hashing and the same schema as the application, so a type change breaks the setup at compile
  time instead of at run time.

#### Costs and risks
- **The tests need the database's address and credentials.** In CI the database is a service container of the same
  job (no deployment in this run), so this is cheap; against any environment where only HTTP is reachable the setup
  cannot run. Not a need in this run.
- The run brief's wording for stage 7 is "through a test-only route"; a reviewer may read that as the only allowed
  way for the new side. The skill's ordering supports this option, but the choice should be stated as a decision the
  operator approves.
- Setup bypasses the application's own rules (it can insert a booking that the deadline would refuse); that is the
  point of setup, but it can create states the application could never reach. Setup must go through the service
  functions' validation where one exists.
- Couples `e2e/` to the application's source (imports from `app/`); the e2e package then compiles against the app.
- Caches in the application (none planned; settings are read per request, DR-09) would not see direct writes.

#### Cost of reversing it later
Low. The `given…` functions are the only callers; reimplementing them as HTTP calls to a test-only route changes the
driver's setup file, not the specs.

#### When it would be the right choice
When the tests and the database run in the same job or network, as here, and keeping every test-only path out of the
shipped application is worth a dependency from the tests on the data layer.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

A fact all three alternatives under-weigh. The brief (stage 7) sets up legacy "through its pages", and legacy has no
page that creates an account or a seminar (S-04.01.01 #1a, S-04.02.01 #1a, `README.txt:8-9`). Every spec that runs on
both targets therefore uses **legacy's seed** for accounts and seminars: "Ethics in Fieldwork" at capacity 4, the
seeded accounts, and the day offsets of `setup/reset.php:56-95`. The new target needs that same seed in every
alternative. A's seed is not optional. B's and C's per-spec creation can serve only new-side-only tests, or states the
legacy driver can reach through pages (bookings, cancellations, wrong passwords).

A second fact. Approved change #1 (`differences.md`: cancelling refused from the day after the seminar's date) needs,
on the new side, a live booking on a past seminar **and its cancel link**. That booking cannot be made through the page
(booking is closed). The seed has such bookings (`setup/reset.php:83-88`: seminars at −2 and −14 days), but on the new
side their cancel keys are random (DR-07 B), so the spec cannot know them unless the seed fixes them.

##### A: a reset script reloads the sample data before a run

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief stage 7 (setting up and reading are different) | holds | specs act and read through pages only |
| Parity: the same starting data on both targets | holds | mirrors `setup/reset.php` |
| QR-16b (floor: test-only routes off) | holds by absence; its test must be reworded | the QR's stated test ("a test-only route answers 404 when the switch is off") has nothing to test |
| QR-17 | holds | reference data and test seed are separate files |
| Floor: no unsafe default | holds | the reset refuses unless the database name ends in `_test` and the switch is set |
| Parity contract, lines 25-26 (independent tests; nothing global) | holds only if specs touch disjoint seeded records or run serially | legacy has the same constraint, so the specs must be designed for it anyway |
| Approved change #1 on the new side | holds only if the test seed fixes known cancel keys for seeded bookings | possible, test-only, never in the reference data |

##### B: test-only HTTP routes (accounts, seminars, bookings), off by default

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief stage 7 | holds | the brief names this mechanism |
| QR-16b | holds | an integration test with the switch off |
| S-04.01.01 #1a, owner's table row 2 (`required`: nobody outside the team creates accounts) | holds only while the switch is off in production | a production `TEST_ROUTES=on` lets anyone create an account and sign in. B lists a further guard (refuse when `SITE_URL` is HTTPS on a non-local host) as "possible but not proposed". For a commitment it should be proposed |
| B's claim "every route calls the same services as the pages, so data is valid by the same rules" | **fails** against its own needs | a booking on a past seminar (approved change #1) is refused by the booking rule. The route returns no cancel key by design. So that test cannot be set up end to end and becomes integration-only, which B does not say |
| Parity: equivalent preconditions | holds only with A's seed beside it | see the fact above. B's "a full seminar in one call" exists only on the new side; legacy's full seminar is the seeded one |
| Lint (no GET, no body read other than `id`) | holds | mechanical |
| S-04.04.01 #4 (`convention`) | holds | the reference data stays without accounts |

##### C: the test runner writes through the application's data layer; no test route

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Parity contract, line 37 (order of preference for setup) | holds | quoted correctly: "a script against the target's data store …" comes first |
| Brief stage 7 ("may … through a test-only route") | holds only if the design states it | the brief's "may" permits other means. C itself asks for the operator's approval |
| QR-16b | holds by absence; its test must be reworded | as A |
| QR-17, S-04.04.01 #4 | holds | |
| "Setup goes through the service functions' validation" | **fails** against its own needs | same as B for approved change #1 |
| Coupling | hidden cost | `e2e/` compiles against `app/`, and the CI shard must expose the database to the Playwright process (true in this run) |
| Parity: equivalent preconditions | holds only with A's seed beside it | as B |

##### Findings

- The decision is not A *or* B/C. A legacy-equivalent seed on the new side is required whatever is chosen. The real
  question is what is added for new-side-only states and how.
- B and C each claim that setup respects the application's rules. The one approved change in the build scope needs a
  state those rules forbid. Each must either allow rule-bypassing setup for that case, or move that test to
  integration level and say so.
- B's production risk touches a `required` permission. Its stronger guard should be part of the design, not an option.

**Survives the attack:** A, as the seed every option needs, with fixed cancel keys for seeded bookings and QR-16b's
test reworded. B, only together with A's seed and with the production guard adopted (and stated as a commitment). C,
only together with A's seed, with the stage-7 wording addressed in the decision and QR-16b's test reworded.

## Appendix 3: as built

The summary names routes for an account, a seminar and a booking with its confirmation mail, each with the spec's
prefix. Only one route was needed and only it is built: `/__test/bookings` (`app/test-routes.ts`), which stores a
booking of a seeded account on an offered seminar, with no checks and no mail (`app/services/test-data.ts`). Every
comparison spec on the new side uses the shared seed and its own allocated rows (`e2e/seed.ts`); the route exists to
put a seminar over its capacity, which no page does (B-09). The guard, the summary's commitment, is as approved (A14).

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F5).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
- Appendix 3 added: the one test-only route as built (`docs/design-changes.md`, entry 3).
- Status line: replaced by DR-17 (`docs/design-changes.md`, entry 5).
