# Quality requirements

True at legacy commit `cd6344d` of `schraj/seminars-legacy` and requirements as published on 2026-12-08.

What the application guarantees that is not itself a user action: limits, what is kept, behaviour under failure and
under simultaneous use, and the floor for security, operation and accessibility that the run brief sets. Legacy is the
evidence for the first kind, as it is for the stories; each requirement has a class (`docs/criteria-classes.tsv`, rows
whose story column is `QR`), and only the `required` ones bind the new application to what legacy does. The floor items
bind whatever legacy does.

Scope: the build scope (signing in and out, the seminar list, booking with its confirmation mail, cancelling) and the
foundation it needs (configuration, data, failure behaviour). Each requirement says how it was observed and the test
that will hold it; the trace (`docs/trace.md`, later) names the tests themselves. A requirement whose test does not exist
at the end of the run is reported as not met.

Evidence references: `file:line` are in the legacy repository at `cd6344d`; `OBS #n` is an observation of the running
legacy application recorded in the knowledge base (`records/OBS-20261208-legacy-walk.md`); `S-…`, `B-…`, `Q-…` are the
published requirements.

## Limits and values the organisation chose

- **QR-01 Sign-in lockout values.** After 5 wrong passwords for one account, sign-in to that account is refused, even with
  the right password, until 15 minutes have passed since the last wrong password.
  - Class: `required`.
  - Observed: `config.php:12-13`, `login.php:18-26`; OBS #5 (six wrong passwords, then the right one refused).
  - Test: a comparison test on both applications (five wrong passwords, then the right one is refused); a unit test of
    the rule at 14:59 and 15:00 minutes on the new side (legacy cannot be made to wait).
- **QR-02 Booking deadline.** Booking a seminar closes at 17:00 on the day before the seminar's date, local time of the
  site's time zone; a seminar dated today or earlier is closed.
  - Class: `required`.
  - Observed: `config.php:16`, `signup.php:16-17,77-79`; `README.txt:74` ("Bookings close at 5pm the day before"); OBS #13.
  - Test: comparison tests for a past seminar and today's seminar (always closed on both); unit tests of the boundary
    (16:59:59 open, 17:00:00 closed) with a fixed clock, including the clock-change days (B-16, D-03).
- **QR-03 Capacity.** A seminar never holds more live (not cancelled) bookings than its capacity.
  - Class: (a) a full seminar refuses another booking: `required`; (b) its holding under simultaneous bookings, and refusing at capacity rather than capacity + 1 (defects B-12, B-09): `convention`.
  - Observed: legacy intends this (`index.php:23` shows "Full" at taken ≥ capacity; `signup.php:34` refuses with "Sorry,
    this seminar is full.") but accepts one booking more than the capacity (B-09, OBS #18).
  - Test: a comparison test (a full seminar refuses another booking); an integration test that many simultaneous bookings
    on a seminar with one place left store exactly one.
- **QR-04 One place per person.** A member of staff never holds two live bookings on one seminar, also when the same
  booking is submitted twice at once.
  - Class: (a) one live booking per person per seminar: `required`; (b) its holding under simultaneous submissions (B-12): `convention`.
  - Observed: `signup.php:23-27`; OBS #16. Simultaneous submissions are not guarded in legacy (B-12).
  - Test: a comparison test (a second booking is refused with "You already have a place on this seminar."); an
    integration test of two simultaneous submissions.
- **QR-05 Dietary text limit.** The dietary needs text is stored trimmed, and at most 200 characters of it.
  - Class: (a) trimmed, at most 200: `required`; (b) counted in characters, never splitting one (B-14): `convention`.
  - Observed: `signup.php:20-21` (200 bytes, B-14).
  - Test: unit test of the limit (200 characters kept, the 201st dropped, a multi-byte character never split). No page
    shows the stored text, so no comparison is possible.
- **QR-06 Time zone.** "Today", the booking deadline and every date shown are taken in the site's time zone, Europe/London
  unless configured otherwise; instants (sign-ins, bookings, cancellations) are stored as instants.
  - Class: (a) dates and the deadline in the site time zone, Europe/London by default: `required`; (b) instants stored as instants: `convention`.
  - Observed: `includes/common.php:26`, `setup/reset.php:13,31`; `cross-cutting/configuration.md` in the knowledge base.
  - Test: unit tests of the date rules with the zone set and the server clock in UTC; the comparison tests of the list
    (today's seminar is listed) run with the server in UTC.

## What is kept

- **QR-07 Bookings are never deleted.** Cancelling marks the booking cancelled with the time; the record (seminar,
  account, the name copied at booking, dietary text, time made) is kept. Nothing in the application deletes an account,
  a seminar or a booking.
  - Class: `required`.
  - Observed: `cancel.php:12-13`, `signup.php:46-47`, `README.txt:82`; whole-repository search for `DELETE` (none outside
    the seed script).
  - Test: an integration test that a cancelled booking still exists with its fields and cancellation time.
- **QR-08 What is kept about sign-ins.** Each account keeps the time of its last successful sign-in and the count and time
  of its wrong passwords; nothing else about sign-in attempts is recorded by the application itself.
  - Class: (a) the last successful sign-in time is kept: `required`; (b) nothing else about attempts is recorded: `leave`.
  - Observed: `login.php:23-31`; S-01.01.05.
  - Test: integration test of the sign-in service (fields set as stated).
- **QR-09 Errors are logged.** An unexpected error, and a confirmation mail that could not be sent, is written to the
  application's log with the time and what failed; no password or session secret is logged. (Legacy writes no log of
  its own: S-04.05.02.)
  - Class: `convention`.
  - Test: unit test of the mail-failure path and of the error handler with a captured logger.

## Behaviour under failure

- **QR-10 A failed confirmation mail does not undo the booking.** When the mail cannot be sent, the booking stands and
  the person is told it is booked.
  - Class: `gap` — the owner's decision at the briefing gate on S-02.03.04 (PR #117, review 6248155436): left as legacy
    has it, with the backlog item #118 (an outbox that retries and tells someone).
  - Observed: `signup.php:61-63` (result of `mail()` ignored); S-02.03.04; Q-14.
  - Test: none may pin it, because the fix is expected (#118). What does hold here is QR-09 (the failure is logged) and
    the truthful message of B-13, both tested.
- **QR-11 Database not available.** When the database cannot be reached, a page answers with the message "Database not
  available. Please try again later." and changes nothing.
  - Class: `convention` (the owner's mark on S-04.05.01 #1a at the briefing gate, PR #117): the new application answers
    with an error page in the stack's usual way, changes nothing, and is not compared with legacy.
  - Observed: `includes/common.php:10-13`; S-04.05.01.
  - Test: new side only (a test cannot stop legacy's database through its pages): integration test with the database
    stopped.
- **QR-12 Health.** The application reports itself unhealthy when it cannot reach its database or its mail relay. (Floor.)
  - Class: `convention`.
  - Legacy has no such check (S-04.05.02).
  - Test: integration test of the health endpoint with each dependency down.

## Simultaneous use

QR-03 and QR-04 cover the two rules a race can break. Cancelling twice at once cancels once (QR-13).

- **QR-13 Cancelling is idempotent.** A booking is cancelled at most once; a second cancellation, simultaneous or later,
  changes nothing and shows "This booking could not be found, or it has already been cancelled."
  - Class: (a) a second cancellation changes nothing and shows the message: `required`; (b) its holding under simultaneous cancellations: `convention`.
  - Observed: `cancel.php:11-15,24-25`; OBS #22.
  - Test: a comparison test (cancel twice); an integration test of two simultaneous cancellations.

## Security floor

- **QR-14 Sign-in limits repeated attempts.** Repeated wrong passwords for one account are limited as QR-01 says; in
  addition, sign-in attempts from one client are limited (the figure is set in the design). (Floor; only sign-in exists
  of the four pages the floor names: there is no account creation, password reset or password change in the build scope.)
  - Class: (a) the per-account limit of QR-01: `required`; (b) the per-client limit: `convention`.
  - Legacy: per-account limit only (S-01.01.05).
  - Test: integration test that the client limit refuses further attempts and says so.
- **QR-15 Mail is sent over an encrypted, authenticated connection when the relay offers one.** (Floor.)
  - Class: `convention`.
  - Legacy: PHP `mail()` through the local sendmail (`README.txt:30-31`).
  - Test: unit test of the mail transport configuration (STARTTLS required when offered, credentials used when given).
- **QR-16 No unsafe default.** Test-only routes are off unless switched on by a setting; links in mail are built from the
  configured site address, never from a request's `Host` header. (Floor.)
  - Class: (a) links built from the configured site address: `required`; (b) test-only routes off by default: `convention`.
  - Legacy builds the cancel link from `site_url` in `config.php:10` (`signup.php:57`): already safe on links.
  - Test: integration tests that a test-only route answers 404 when the switch is off, and that a mail sent from a
    request with a forged `Host` carries the configured address.
- **QR-17 Reference data without test accounts.** The script that creates the required reference data (the settings)
  creates no account. Sample people and seminars exist only in the test seed. (Floor.)
  - Class: `convention`.
  - Legacy: the only set-up script loads sample accounts with known passwords (`setup/reset.php:37-54`, Q-03).
  - Test: integration test that after the reference-data script the account table is empty.
- **QR-18 Security headers.** Every response carries a content security policy, forbids framing, and forbids content
  sniffing. (Floor.)
  - Class: `convention`.
  - Legacy sends none (OBS #8).
  - Test: integration test of the headers on each page and on an error page.
- **QR-19 Passwords are stored hashed** with a slow, salted password hash, and compared as text (no loose comparison).
  - Class: `convention`.
  - Legacy: clear text, loose `==` (B-03).
  - Test: unit tests of the hash and of the comparison ("1e3" does not match "1000").
- **QR-20 Forms are protected against submission from another site**, and signing out is not triggered by following a
  link from another site.
  - Class: `convention`.
  - Legacy: no token on any form; sign-out by GET (B-07).
  - Test: integration test, over every route that accepts a form, that a submission without its form token changes
    nothing (wording changed at the design: the token is matched with a signed cookie, DR-16).
- **QR-21 The session cookie is HttpOnly, SameSite=Lax, and Secure when the site is served over HTTPS;** a new session
  identifier is issued at sign-in.
  - Class: `convention`.
  - Legacy: none of the three attributes (OBS #8); new identifier at sign-in (`login.php:32`).
  - Test: integration test of the cookie attributes and of the identifier changing at sign-in.
- **QR-22 After sign-in the person is sent only to a page of this application.**
  - Class: `convention`.
  - Legacy follows any `next`, also another site (B-01, OBS #7).
  - Test: unit test of the return-address rule; integration test that `next=https://example.com/` lands on the list.
- **QR-23 A booking's cancel link cannot be derived from another booking's.** Whoever holds the link may cancel without
  signing in, as in legacy; the link carries a secret key, not a sequence number.
  - Class: (a) whoever holds the link may cancel without signing in: `required`; (b) the link cannot be derived from another (B-10): `convention`.
  - Legacy: sequential id (B-10, OBS #19-21); Q-08.
  - Test: unit test that the key has at least 128 bits from a cryptographic source; comparison tests of cancelling by
    the link (run on both).

## Operation and accessibility floor

- **QR-24 Accessibility.** Every page of the build scope passes an automated scan at WCAG 2.1 AA, and every control can
  be reached and used from the keyboard. (Floor.)
  - Class: `convention`.
  - Test: the shipped `e2e/checks/accessibility.spec.ts` over every page in `e2e/checks/pages.ts`; a keyboard-only
    walk of the booking and cancelling flows.
- **QR-25 Colour is never the only signal.** Where legacy uses colour to mean something (error, success, "Full"), the new
  page says it in text. (Appearance rule of the run brief.)
  - Class: `convention`.
  - Legacy: messages in red/green boxes (`style.css:12-14`); the words themselves already say it (S-01.03.05).
  - Test: E2E check that error and success messages carry a text label and an ARIA role.
- **QR-26 No stylesheet or image request fails** on any page of the build scope. (Appearance rule.)
  - Class: `convention`.
  - Test: E2E check that records every stylesheet and image response on each page and fails on any status ≥ 400 or
    failed request.
- **QR-27 Old addresses.** A request to a legacy address (`/index.php`, `/login.php`, `/logout.php`, `/signup.php?id=…`,
  `/cancel.php?id=…`) gets an answer the design states; no address of the new application carries a file extension.
  (Approved change; see `docs/differences.md`.)
  - Class: `convention`.
  - Test: integration tests of each old address.
