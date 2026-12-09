# DR-10 The confirmation mail is sent by SMTP after the booking is stored

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

After the booking's transaction has committed, the booking request sends the confirmation mail through the configured SMTP
relay with nodemailer. If sending fails, the booking stands, the failure is logged, and the page says that the mail could
not be sent. Encryption is required by default.

## Summary

- **Chosen:** one mail per booking, sent once, in the request (S-02.03.01 #1). Nothing is queued or retried: the owner
  classed a retrying outbox as `gap` (#118).
- **Truthful page** (defect B-13): when sending fails, the page says the place is booked and the mail could not be sent.
- **Encryption and sign-in to the relay** (floor, QR-15): STARTTLS is required unless a setting switches it off (the test
  mail catcher offers none); credentials are used when given and required unless switched off.
- **Cost:** the person waits for the relay (a time limit of 10 seconds is set); a crash between storing and sending
  loses the mail, as in legacy (#118).
- **Rejected:** the local sendmail program, as legacy (no encryption, no truthful failure); an outbox with retries
  (builds #118 unasked, and retries can send a mail twice, against "exactly one").
- **Revisit if** #118 is approved.

## Read first in the briefing

`docs/domain-briefing.md`: §2.1 the booking and mail steps; §4 owner's table row 9; defect B-13.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
After the booking is stored, the application hands the confirmation to the local `sendmail` program through nodemailer's
sendmail transport and does not look at the result, as legacy's `mail()` (`signup.php:59-63`, `README.txt:30-31`).

#### 2. How it works here
- `src/mail/send.ts`: `nodemailer.createTransport({ sendmail: true, newline: 'unix', path: config.sendmailPath })`
  (https://nodemailer.com/transports/sendmail/); `sendConfirmation(booking)` builds From (`mail_from` setting), To,
  Subject `Your place at: <title>` and the plain-text body of S-02.03.02, and calls `sendMail(...).catch(() => {})`.
- The booking page always says "Thank you, your place is booked. A confirmation has been sent to <address>."
- Local and CI: the mail catcher's sendmail shim (Mailpit ships a `sendmail` command that delivers to itself,
  https://mailpit.axllent.org/docs/install/sendmail/) installed in the application's container.

#### 3. Requirements it answers
- S-02.03.01 #1-#3, #5 and S-02.03.02 #1-#4 (`required`): the same message, to the same person, from the same sender, at
  the same moment; nodemailer encodes the non-ASCII subject (B-17) by itself.
- S-02.03.01 #4 (`leave`): plain text.
- S-02.03.04 #1 and #3b, QR-10 (`gap`, owner's table row 9): the booking stands when sending fails and nothing retries,
  exactly as legacy.
- No SMTP credentials in the application; the machine's mail system owns the relay.

#### 4. Costs and risks
- **S-02.03.04 #2 (B-13, `convention` fix) is not met**: ignoring the result means the page claims a mail was sent when it
  was not, which the briefing told the owner would be fixed.
- **QR-09 is not met** (a failed mail is not logged) and **QR-12 is not met** (with no relay connection there is nothing
  to check; the floor requires reporting unhealthy when the mail relay cannot be reached).
- **QR-15 (floor) cannot be shown**: whether mail leaves over an encrypted, authenticated connection depends on the MTA's
  configuration outside the repository; no test in the repository can hold it.
- A Node runtime image has no `sendmail`; every environment (developer machine, CI runner, server) needs an MTA or a
  shim installed and configured, a hidden dependency (legacy's README states the same requirement).
- Spawning a process per mail; sendmail queues locally, so failures surface later in a mailbox no one reads.

#### 5. Cost of reversing it later
Low. Switching nodemailer to its SMTP transport is a change in `src/mail/send.ts` and configuration; checking the result
and logging are a few lines.

#### 6. When it would be the right choice
On a managed server that already runs a well-configured MTA relaying over TLS, where the application must not hold mail
credentials and losing an occasional confirmation is acceptable. Not when the floor asks the application itself to
check its relay and use TLS.

### Alternative B

#### 1. Option
SMTP through nodemailer, sent in the booking request after the booking's transaction has committed; a failure is
logged and the page says the mail could not be sent; STARTTLS is used when the relay offers it (and can be required),
credentials when given.

#### 2. How it works here
- `packages/data/src/mail/transport.ts`: `nodemailer.createTransport({ host, port, secure: SMTP_SECURE,
  requireTLS: SMTP_REQUIRE_TLS, auth: user ? { user, pass } : undefined, connectionTimeout: 10_000,
  greetingTimeout: 10_000, socketTimeout: 15_000 })`. With `secure: false` nodemailer upgrades with STARTTLS when the
  server advertises it; `requireTLS` refuses to send if it does not (https://nodemailer.com/smtp/). Certificates are
  verified (default `rejectUnauthorized`).
- `bookPlace` (DR-05) commits, then calls `sendConfirmation(booking)`: `from` = `mail_from` setting, `to` = account
  email, `subject` = `Your place at: <title>`, `text` = the body from `@sem/domain` `mail.ts`; no `html`. Nodemailer
  encodes a non-ASCII subject (B-17) and sends UTF-8.
- Result `{ booked: true, mailSent: boolean }`. On failure: `logger.error({ bookingId, err: code })` with no address
  or link in the log (QR-09); the page says the place is booked and that the confirmation could not be sent (wording
  set in the design; B-13 fix).
- After success the action redirects (post/redirect/get) to the booking page with a flash message, so a reload does
  not re-submit.
- `/healthz` calls `transport.verify()` (cached for 30 s) for QR-12.

#### 3. Requirements it answers
- S-02.03.01 #1-#3, #5 (`required`): exactly one mail, to the account, from `mail_from`, with legacy's subject; none
  on a refusal (the send follows only a committed booking).
- S-02.03.02 #1-#4 (`required`): body text built in the domain package, unit-tested and compared on both sides through
  the mail catchers.
- S-02.03.01 #4 (`leave`): plain text only.
- QR-15 (floor): encrypted when offered, authenticated when credentials are given; `SMTP_REQUIRE_TLS=on` in production
  makes it strict.
- QR-10 / S-02.03.04 #1 (`gap`, #118): the booking stands when sending fails — sending after commit gives exactly
  legacy's outcome; no retry (#118 left open).
- S-02.03.04 #2 (`convention`, B-13), #3a (QR-09): truthful page, logged failure.
- QR-16a: the cancel link from `SITE_URL` (DR-07).

#### 4. Costs and risks
- The person waits for the SMTP exchange (typically under a second; up to the timeouts, ~35 s worst case, if the relay
  hangs). A slow relay makes booking feel slow.
- A crash between commit and send loses the mail silently (no outbox); accepted by the owner as `gap` #118.
- Opportunistic STARTTLS without `requireTLS` can be stripped by an active attacker on the path; the floor's wording
  ("where the relay offers one") is met, but production should set `SMTP_REQUIRE_TLS=on`.
- The test mail catcher usually offers no TLS: CI runs with `SMTP_REQUIRE_TLS` off, so the strict path is held only by
  a unit test of the transport options.
- `verify()` on health opens an SMTP connection; cached to avoid hammering the relay.

#### 5. Cost of reversing it later
Low. One function sends; adding an outbox table and a worker (#118) replaces the call with an insert in the same
transaction, without touching pages or rules.

#### 6. When it would be the right choice
When one mail per booking is sent to a relay on the same network, volumes are small, and the owner accepts that a
failed mail is reported rather than retried (#118) — the decision recorded at the briefing gate.

### Alternative C

#### Option
A transactional outbox: the booking and its confirmation mail are written in one transaction; the mail is then sent by
the application (first attempt at once, after the commit) and an in-process worker sends what is still unsent.
The owner classed retrying as `gap` (#118), so retries stay switched off until he approves #118.

#### How it works here
- Table `outbox_mails(id, booking_id references bookings, to_address, from_header, subject, body, created_at,
  attempts integer default 0, last_error text, sent_at timestamptz)`.
- `bookings.book(…)` inserts the booking and the mail row in the same transaction (the mail text from
  `app/domain/mail-text.ts`, the link from `SITE_URL`). After commit, the request awaits one send through nodemailer
  SMTP (`requireTLS` when the relay offers STARTTLS, auth when credentials are given: QR-15), marks `sent_at` or
  records `last_error` and logs it (QR-09).
- The page shows "Thank you, your place is booked. A confirmation has been sent to <address>." only when that attempt
  succeeded; otherwise it says the place is booked and the mail could not be sent (B-13).
- `app/services/outbox-worker.ts`: a timer in the server process picks unsent rows (`FOR UPDATE SKIP LOCKED`) and
  retries with back-off. Setting `MAIL_RETRIES=0` (the default until #118 is approved) makes it do nothing, so behaviour
  matches the owner's `gap` class; turning it on is the fix #118 asks for.

#### Requirements it answers
- S-02.03.01 #1, #5 (`required`): exactly one mail row per booking, none for a refusal (the row exists only if the
  booking committed).
- S-02.03.04 #1 is `gap` (left as legacy: the booking stands) — the booking stands here too.
- S-02.03.04 #2 (B-13), #3a, QR-09: the failure is recorded in the row and in the log, and the page is truthful.
- QR-12: the health check can report the relay and also the count of unsent mails.
- #118 (backlog): the outbox is exactly what that item describes ("an outbox that retries and tells someone").

#### Costs and risks
- **It builds a `gap` fix before the owner approves it.** The run brief: a `gap` is left as legacy has it, and a
  behaviour legacy does not have is a regression until approved. With retries switched off nothing a user sees
  differs, but the table, worker and switch are built for a story no criterion of the build scope asks for (economy
  rule). This is the option's main weakness.
- The truthful message needs the first attempt inside the request, so the outbox does not shorten the page's wait.
- An in-process worker stops with the process; with more than one process, rows need `SKIP LOCKED`; a retry after a
  send that succeeded but was not recorded (crash between send and update) sends twice — at-least-once delivery.
- Mail bodies (names, addresses) are kept in the database: personal data kept longer than legacy, which keeps none;
  a retention rule would be needed.
- More tests: the worker, the back-off, the switch, the at-least-once case.

#### Cost of reversing it later
Medium. Removing it is a table drop and moving the send into the request; keeping it and switching retries on is a
setting. The data kept in the table must be handled if it is dropped.

#### When it would be the right choice
Once the owner approves #118 (mail must not be lost), or when the relay is known to be unreliable.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: the local sendmail program, its result ignored

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-02.03.01 #1-#3, #5; S-02.03.02 #1-#4 (`required`) | holds only if a sendmail binary or shim is installed everywhere | a Node image has none. The legacy test copy uses Mailpit through PHP's `sendmail_path` (`knowledge/cross-cutting/configuration.md:48`) |
| S-02.03.04 #2 (B-13, `convention`; promised in the briefing's table of fixes) | **fails** | the result is ignored, so the page still claims the mail was sent |
| QR-09 (failed mail logged) | **fails** | nothing to log |
| QR-12 (floor: unhealthy when the relay is unreachable) | **fails** | the application has no relay to probe |
| QR-15 (floor: encrypted, authenticated) | **fails** (cannot be shown) | the MTA's configuration is outside the repository, so no test can exist and the QR is reported not met |
| QR-10, S-02.03.04 #1 and #3b (`gap`) | holds | left as legacy |
| B-17 (encoded subject) | holds | nodemailer encodes non-ASCII headers |

##### B: SMTP through nodemailer, after the booking's transaction commits; failure logged and reported on the page; STARTTLS when offered

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-02.03.01 #1 ("exactly one mail"), #5 (none on a refusal) | holds | the send follows only a committed booking. "Exactly one" also rests on DR-05's guard against double submission |
| S-02.03.01 #2, #3; #4 (`leave`: plain text) | holds | `text` only, no `html` |
| S-02.03.02 #1-#4 (`required` body, line by line) | holds only if the mail reader normalises line endings and transfer encoding the same way for both targets | nodemailer sends CRLF and may choose quoted-printable. Legacy hands `\n` text to a sendmail shim (`signup.php:51-58`). Mailpit decodes both, but a driver reading raw source would see a difference that is format, not meaning |
| S-02.03.03 #1a, QR-16a | holds | link from `SITE_URL` |
| S-02.03.04 #1, QR-10 (`gap`: the booking stands) | holds, with a trap for the tests | the brief says no test may pin a `gap`. A B-13 test that asserts "your place is booked" after a failed send pins the gap. It must assert only that the page does not claim a sent mail, plus QR-09's log line |
| S-02.03.04 #2 (B-13) | holds; listing missing | in the failure case the `required` wording of S-02.02.08 #4 changes. That is a `legacy-bug` entry in `docs/differences.md` with a reviewer's agreement, and only the new side can test it (legacy's relay cannot be stopped from its pages). B does not say either |
| S-02.03.04 #3b (`gap`: no retry) | holds | no retry |
| QR-09 | holds | log line without address or link |
| QR-12 | holds | `transport.verify()` connects and authenticates. The 30 s cache is reasonable, and the configured `connectionTimeout` bounds the check |
| QR-15 (floor), encryption | holds only on the literal reading | nodemailer upgrades with STARTTLS when the server advertises it if `secure: false`, and `requireTLS` refuses plain sending (nodemailer SMTP docs; B states this correctly). But B's **default** is `SMTP_REQUIRE_TLS` off, and the brief says "no default in the repository is unsafe unless overridden". A stripped STARTTLS silently sends in clear. The safer default is on in the repository and off as CI's override, since Mailpit offers no TLS by default |
| QR-15 (floor), authentication | holds only if credentials are configured | "authenticated where the relay offers one": with no `SMTP_USER`, mail goes unauthenticated even to a relay that offers AUTH. Requiring `SMTP_USER` unless authentication is explicitly switched off would make the default safe |
| Timeouts | holds | B sets 10/10/15 s against nodemailer's defaults of 2 min, 30 s and 10 min. The worst case of about 35 s is the price of sending in the request |

##### C: transactional outbox with an in-process worker; retries off until #118

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-02.03.01 #1 (`required`: exactly one mail) | holds with retries off; **fails** with retries on | C states delivery is at least once (a crash between send and update sends twice). C's claim that "turning it on is the fix #118 asks for" is therefore false: turning it on breaks a `required` criterion unless sending is made idempotent |
| S-02.03.04 #1, #3b (`gap`) | holds with `MAIL_RETRIES=0` | |
| Brief: a `gap` is left as legacy has it; a feature legacy lacks is a regression until approved; economy rule | **fails** | the table, worker and switch are built for #118, which no criterion of the build scope asks for. C admits this |
| QR-09, B-13, QR-12 | holds | |
| QR-15 | holds, but C misstates the library | C says "`requireTLS` when the relay offers STARTTLS". In nodemailer, `requireTLS` forces STARTTLS and fails when it is *not* offered; upgrading when offered is the default without it |
| Secrets and personal data | hidden cost | every stored body holds the cancel link, which is a bearer credential (QR-23a/b), plus the name and address. Anyone who can read the database can cancel any booking. Under DR-07 C ("nothing stored") the outbox defeats the point of signed links. C mentions retention but not the credential |

##### Findings

- A fails three floor or quality requirements and one promised fix. It survives only on a host whose MTA the
  application is not responsible for, and the floor rules that out.
- B meets everything if three things change. The TLS and authentication defaults must be safe in the repository and
  relaxed by CI. The B-13 test must not pin the `gap`. The B-13 wording change must be listed as `legacy-bug`.
- C builds an unapproved `gap` fix. Its "switch it on later" story breaks S-02.03.01 #1 and keeps bearer links at rest.

**Survives the attack:** B, with `SMTP_REQUIRE_TLS` on by default (CI overrides it), credentials required unless
explicitly switched off, the B-13 test asserting only the truthful-message part, and B-13 listed in
`docs/differences.md`. A and C do not survive. C would become a candidate only after #118 is approved, and then only
with an idempotent send.

## Appendix 3: as built

The summary's "time limit of 10 seconds" is set on each step of the relay conversation: connecting, the greeting, and
each wait for the relay to answer (`app/services/mail.ts`). A relay that answers slowly at every step can hold the
booking request longer than 10 seconds in all. An overall limit was not added: the page could then say "not sent" for
a mail the relay accepted, against the truthful page (B-13).

## Change log

- Created with the design pull request.
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
- Appendix 3 added: the time limit applies per step (`docs/design-changes.md`, entry 3).
