# Conventions

One line per pattern a newcomer must follow. It names a file to copy from, the check that enforces the pattern (or "not
enforced"), and the statement or decision record behind it. The statements are `A1`–`A22` in `docs/system-design.md`
§17. `docs/trace.md` lists every test that carries each number.

True at commit: see the commit that last changed this file (`git log -1 -- docs/conventions.md`).

## Where code goes

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| A business rule (deadline, capacity, the cancel window, lockout, places left) is a pure function in `app/domain/`. It imports only other domain files, does no input or output, never reads the clock, and takes the moment as a parameter | `app/domain/booking.ts` | lint (`eslint.config.js`, `domainRules`); `test/unit/lint-rules.test.ts` | A1, DR-02 |
| Work that reads or writes the database or sends mail is a function in `app/services/`, taking the database (or `Services`) as its first argument; a change of several rows is one transaction | `app/services/bookings.ts` (`bookPlace`) | not enforced (review) | A1, A4, DR-03 |
| A page is a route module in `app/routes/`, listed in `app/routes.ts`. It is thin: a `loader` that reads, an `action` that changes, a component that shows. It calls services and domain rules, and holds no rule of its own | `app/routes/book.tsx` | not enforced (review); A21's route tests check what each loader returns | A1, DR-01 |
| No address carries a file extension; legacy's old addresses are answered in one place | `app/old-addresses.ts` | `test/integration/server.test.ts` ("A18: QR-27: no route in app/routes.ts has a segment with a file extension") | A18, DR-13 |
| A schema change is a new file in `db/migrations/`, numbered after the last. An applied migration is never edited. After a change, `npm run db:types` regenerates `app/db/tables.ts`, and §5 of the design (the data model) is updated, with its design-change entry | `db/migrations/0002_session_created_at.ts` | CI's `db:types:check` (the types match the migrated database); never editing an applied migration is not enforced | DR-03, DR-04 |
| Nothing deletes an account, a seminar or a booking; a seminar is marked `removed_at`, a booking `cancelled_at` | `app/services/cancelling.ts` | the database: the application's role has no `DELETE`, and a trigger lets a booking change only its cancellation moment (`test/integration/records-kept.test.ts`) | A7, DR-04 |

## How a request gets its data

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| A loader or action takes the services from `servicesContext`, and the request's moment, settings, account, session and form token from `requestContext`, which the request middleware sets once. Never call `Temporal.Now`, read settings, or find the account in a route | `app/routes/book.tsx` (`loader`) | not enforced in routes (review); the domain lint forbids the clock in `app/domain/` | A2, A9 |
| A loader returns only what its page shows: no ids, counts or fields the page does not display | `app/routes/cancel.tsx` (`loader`) | `test/routes/*.test.tsx` ("A21: … the loader gives only what the page shows …") | A21 |
| A page that needs an account is added to `PAGES_NEEDING_ACCOUNT` in `app/middleware.ts`, by its route pattern; the middleware sends a visitor to sign in before the page runs | `app/middleware.ts` | `test/integration/forms.test.ts` ("A9: every page in the declared list is a route of the application"; "… sends a visitor to sign in, by GET and by POST, before any other work") | A9 |
| Typed text is read through the one shared rule (NUL removed, trimmed as legacy trims, cut by characters) | `app/domain/typed-text.ts` | `test/unit/typed-text.test.ts`; not enforced that every route uses it (review) | A22 |
| Configuration is read once at start by `readConfig` and checked; a new setting is added to the schema in `app/config.ts`, to `.env.example`, and to §6.3 of the design | `app/config.ts` (`SESSION_IDLE_MINUTES`) | `test/unit/config.test.ts`; `test/unit/repository-secrets.test.ts` (no secret in a tracked file) | A19, DR-09 |

## Pages and forms

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| Every form posts through `PostForm`, which carries the form token; nothing changes on a `GET` | `app/routes/sign-in.tsx` | `test/integration/forms.test.ts` ("A10: every route with an action is listed for the token checks"; "A10: opening every page, signed in or not, changes no stored record") | A10, DR-16 |
| Pages send no script: every control is a native link, button or form field | `app/ui/Frame.tsx` | the content security policy (`script-src 'none'`), `test/integration/server.test.ts` (A11); the accessibility check `e2e/checks/accessibility.spec.ts` | A11, A17, DR-01 |
| Every word a person reads is a constant or a function in `app/domain/wording.ts`; required wording is kept letter for letter | `app/domain/wording.ts` | `test/unit/wording.test.ts`; the parity suite for `required` wording | A16, A17 |
| A message is shown through `Message` (`error` is an alert, `success` a status), each starting with its word ("Error:", "Success:"), never shown by colour alone | `app/ui/Message.tsx` | `test/routes/sign-in.test.tsx`, `book.test.tsx`, `cancel.test.tsx` ("A17: QR-25: …") | A17 |
| Every date shown is written by the domain's one date writer, from fixed English names | `app/domain/dates.ts` | lint (`dateWritingRules`: no `toLocale…String`, no `Intl.DateTimeFormat` in `app/`) | A16, DR-11 |
| One stylesheet (Pico CSS, unthemed); no colour or class of a page's own | `app/root.tsx` | `test/routes/frame.test.tsx` ("A17: the page uses no colour or class of its own"); `e2e/checks/page-requests.spec.ts` (no stylesheet or image request fails) | DR-14 |
| A new page is added to `e2e/checks/pages.ts` in the pull request that builds it. A new state of an existing page (a line shown only for some records) is scanned only if the data the check uses holds such a record: say in the pull request when it does not | `e2e/checks/pages.ts` | the accessibility check scans every listed page at WCAG 2.1 AA; a page left off the list, or a state the data lacks, is not enforced | QR-24 |

## Errors, the log, mail

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| An expected refusal is returned as data with its status (`data({...}, { status })`) and shown on the page. An unexpected error is thrown and reaches the root `ErrorBoundary`, which shows the generic page; the database not available answers 503 with its message | `app/root.tsx` (`ErrorBoundary`), `app/middleware.ts` | `test/integration/operations.test.ts` ("A15: …") | A15 |
| The log is the one pino logger in `Services`; a request is logged by method and path only, and no line carries a password, session id, form token or cancel key | `app/services/log.ts` | `test/integration/operations.test.ts` ("A15: QR-09: no log line carries …"), `test/unit/log.test.ts` | A15 |
| Mail goes through `services.mailer.send` after the booking's transaction commits: one attempt, logged when it fails, never retried. Links in mail are built from `SITE_URL`, never from the request | `app/services/bookings.ts` (`bookAndConfirm`) | `test/unit/confirmation-mail.test.ts`, `test/integration/booking.test.ts` ("A6: …") | A6, A20, DR-10 |

## Tests

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| A test's title starts with the statement or requirement numbers it holds (`A8: S-01.01.08 #2: …`, `QR-26: …`); the trace is generated from these. A new feature first gets its story (`AGENTS.md`, convention 12), so its tests have numbers to carry | `test/integration/sessions.test.ts` | `node scripts/trace.mjs` (a statement without a test shows as such in `docs/trace.md`) | §17 |
| Unit tests (`test/unit`) for domain rules and pure helpers; integration tests (`test/integration`) through the built server and a real PostgreSQL and Mailpit; route tests (`test/routes`) render a route module; E2E specs (`e2e/specs`) drive a browser | each folder | `vitest.config.ts` projects; `playwright.config.ts` | §10 of the design |
| An integration test creates what it asserts on and empties the database before each test | `test/integration/sessions.test.ts` (`beforeEach`) | not enforced (review) | — |
| An E2E spec talks only to the driver, one `describe` per story titled `[<story id>] <title>`, one test per criterion; the driver does what a user does and reads what a user reads | `e2e/specs/sign-out.spec.ts`, `e2e/drivers/new.ts` | the suite's lint (`e2e/lint/README.md`, rules E2E-1 to E2E-9), tested by `test/unit/e2e-lint.test.ts` | the parity contract |
| No retries, no fixed waits, no focused or skipped tests | — | the suite's lint (E2E-1, E2E-5, E2E-9); `forbidOnly` in CI | — |
| A behaviour that differs from legacy on purpose has a line in `docs/differences.md`, and, when a spec shows it, an entry in `e2e/parity-exceptions.yaml` approved by a reviewer | `e2e/parity-exceptions.yaml` | `ci/check-exception-approvals.py` in the parity job | — |

## Naming

| Pattern | Copy from | Enforced by | Record |
|---|---|---|---|
| Files are kebab-case (`form-tokens.ts`); React components PascalCase (`PostForm.tsx`); database columns snake_case, read as they are (no camel-case mapping) | `app/services/`, `app/ui/` | not enforced | DR-03 |
| A service module exports `createX` for a stateful service wired in `app/services/index.ts`, and plain functions for use cases | `app/services/sessions.ts`, `app/services/bookings.ts` | not enforced | — |
