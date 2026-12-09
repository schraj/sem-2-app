# Design audit: the numbered statements against the code

True at commit: 344d7f0 (`main` at 6da49e2 plus PR #137, which changes no application code)

## Method

The reviewer read every file under `app/`, `server.ts`, `db/` (the migration, setup, owner, reference-data and test-seed
commands) and the CI start script. Each statement A1–A22 of `docs/system-design.md` §17 was read clause by clause, and
for each clause the reviewer looked for the code path that would break it: a page whose data step returns more than it
shows, a `GET` that writes, a rule written outside `app/domain`, a date written without the shared writer, a setting or
moment read outside the per-request snapshot, a log line that could carry a secret, a deletion anywhere. The verdicts
come from the code, not from test titles. The reviewer also ran the built server (`ci/start-app.sh`, port 3211) and
probed it with requests: the framework data addresses and their variants, repository files, an absolute-form request
line, a post without an `Origin`, `PUT` and `OPTIONS`, an address that cannot be decoded, and a forged `Host` against
the static-file redirect. `npm run typecheck`, `npm run lint` and `npm test` passed: 40 files and 548 tests. One rule was
broken on a scratch branch that was never pushed: A1, described below.

## Verdicts

| Statement | Verdict | Where | Notes |
|---|---|---|---|
| A1 The rules live in one place | `departs` | `app/services/cancelling.ts:65-77` | The cancel window, "live" and "offered" are written again as SQL conditions of the cancelling `UPDATE`. The domain's `judgeCancelling` only picks the message. See below. |
| A2 One moment, one zone, current settings (commitment) | `holds` | `app/middleware.ts:112-118`; `app/services/bookings.ts:95,107` | One instant per request, and the settings are read for each request. Booking reads a second instant after the lock, which the statement allows. The zone falls back to Europe/London (`app/domain/dates.ts:11-18`). DR-09's "with a warning" is not built; that departs from a decision record, not from A2 (findings S1). |
| A3 Signing in (commitment) | `holds` | `app/services/accounts.ts:32-106`; `app/domain/sign-in.ts` | The client limit comes first. The row is locked and the count taken before the password is checked. Unknown and locked attempts each spend one check. Checks run at most 4 at once, and no password goes to SQL. The active mark is not read. |
| A4 Booking (commitment) | `holds` | `app/services/bookings.ts:92-158` | The seminar row is locked (`FOR UPDATE`, only offered seminars), then the clock is read, then the checks run in order through the domain. The insert takes the session's account, the copied name, the dietary text and the moment. The unique index is recognised by its name. |
| A5 Cancelling (commitment) | `holds` | `app/services/cancelling.ts`; `app/routes/cancel.tsx` | Opening reads only. Confirming is one conditional `UPDATE` that sets `cancelled_at` once, so two confirmations cancel once. Not-found is judged before date-passed. No mail is sent. The rule holds today only because the domain copy and the SQL copy agree (A1). |
| A6 The confirmation mail (commitment) | `holds` | `app/services/bookings.ts:171-195`; `app/services/mail.ts:53-75` | One send after the commit, none on a refusal, and `sendMail` appears nowhere else. The text comes from the domain. The link is built from `config.siteUrl.origin`, and every redirect the server writes is a relative path (probed with a forged `Host`). One exception: in test mode, `/__test/bookings` stores a booking with no mail (`app/services/test-data.ts:16-51`). See findings S2. |
| A7 Records are kept (commitment) | `holds` | `db/migrations/0001_schema.ts:66-82,102-103` | The application's role has no `DELETE` on the record tables, and a trigger allows a booking to change only by being cancelled once. The only `DELETE` calls are on `sessions` (`app/services/sessions.ts:40,63`). The only code that empties the record tables is the test seed's `TRUNCATE` (`db/test-seed.ts:73`), which runs as the owner behind A14's guard. "Offered" is defined once (`app/services/seminars.ts:9`). |
| A8 Sessions (commitment) | `holds` | `app/services/sessions.ts`; `app/middleware.ts:70-79` | 256-bit identifier, HttpOnly, SameSite=Lax, Secure from `SITE_URL`. Sign-in destroys the previous session. Sign-out is a form. A session whose account is gone is ended. Idle time is 8 hours, renewed on each request. |
| A9 Pages that need an account (commitment) | `holds` | `app/middleware.ts:18,81-86`; `app/domain/return-address.ts` | The check matches the route's pattern, not the address, so case or slash variants of the address cannot bypass it. The session check comes before the token check. The return address is resolved against `SITE_URL`, and paths starting `//` or `/\` are refused. |
| A10 Changes only by protected forms (commitment) | `holds` | `app/middleware.ts:88-105`; `app/ui/PostForm.tsx` | Every method other than GET and HEAD goes through the token check, compared in constant time, after a check of any `Origin` it carries. Writes on a `GET` only renew or expire a session. A post without an `Origin` goes on to the token check, as DR-16 intends. The JSON test routes skip the check, but they exist only in test mode. |
| A11 Security headers | `holds` | `server.ts:47-78` | Seen on a 500 from outside React Router, on 404 data addresses, on static files and on pages. The headers go beyond DR-16 (`object-src 'none'`, COOP, CORP and others): stronger. |
| A12 The per-client limit | `holds` | `app/services/client-limit.ts`; `app/domain/client-key.ts`; `server.ts:44,125` | A point is taken before anything else and given back on success. The window is fixed. IPv6 addresses count by /64. The address is resolved through `TRUST_PROXY` hops. |
| A13 Health (commitment) | `holds` | `app/services/health.ts`; `app/config.ts:150` | Real round trips (`SELECT 1`, `verify()`), each with a time limit. The figures are in code. One probe at a time, with its result reused for a few seconds. Only the failing dependency is named. Minor: a probe given up at the limit keeps running until the transport's own timeouts end it (findings N7). |
| A14 Test data never reaches production (commitment) | `holds` | `app/config.ts:79-85`; `server.ts:110-113`; `db/test-seed.ts:13-23`; `db/reference-data.ts` | Both the opt-in and a loopback address are needed. The reference data is settings only. CI runs the production build. |
| A15 Failure and the log (commitment) | `holds` | `app/services/log.ts`; `app/entry.server.tsx:24-30`; `server.ts:135-141`; `app/middleware.ts:45-49` | Log lines carry the method and a path with any cancel key removed. Errors give their type, code, message and stack with keys removed. No password, token or session identifier reaches SQL text or a log line. The mail failure line carries the booking and seminar numbers only. See S7: an absolute-form request line gives a 500 and an error line (no secret in it). |
| A16 One date writer | `holds` | `app/domain/dates.ts:46-53` | Every date shown goes through `shortDate` or `fullDate`. No `toLocale*` or `Intl.DateTimeFormat` in `app/`. |
| A17 Plain documents | `holds` | `app/root.tsx:27-38`; `app/ui/Message.tsx`; `app/ui/Frame.tsx` | The served HTML has no `<script>` (checked on the running server). Every message goes through `Message`. The frame is one layout. |
| A18 Old addresses in one place | `holds` | `app/old-addresses.ts`; `server.ts:97-103`; `app/routes/not-found.tsx` | One handler in front of the pages. The old cancel address goes on to the not-found page, which uses the handler's flag. No route has an extension. |
| A19 Configuration checked, no secret stored (commitment) | `holds` | `app/config.ts`; `.github/workflows/ci.yml:71-76` | A zod schema. The organisation's values come from the environment only. gitleaks scans the history. |
| A20 Mail is sent encrypted | `holds` | `app/services/mail.ts:19-36`; `app/config.ts:72-78` | `requireTLS` and `forceAuth` are on by default, and credentials are required while `SMTP_REQUIRE_AUTH` is on. Port 465 uses TLS from the start. |
| A21 A page gives out only what it shows (commitment) | `holds` | `server.ts:81-87`; loaders in `app/routes/*` | `.data` and `/__manifest` answer 404. Percent-encoded and trailing-slash variants are not served as data either. Loaders return only page fields. The booking loader also returns `deadline` and `open` while closed, and the root loader returns the browser's own form token to visitors; neither is private (N10). No hydration data is written into the HTML. |
| A22 Typed text is read one way | `holds` | `app/domain/typed-text.ts`; `db/migrations/0001_schema.ts:10,34` | The address, password and dietary text all go through `readTyped`. The database's address check uses the same character set. |

## Details

### A1 departs: the cancel window is defined twice

`judgeCancelling` and `cancellingOpen` (`app/domain/cancelling.ts:17-37`) are the domain's definition of which booking
can be cancelled: live, its seminar offered, and the site's date not later than the seminar's. `cancelBooking`
(`app/services/cancelling.ts:65-77`) does not call that definition to decide. It writes the same three conditions again
as SQL: `cancelled_at IS NULL`, `offered`, and `seminar_date >= cancellableFrom(...)`. Only the cut-off date comes from
the domain; the comparison and the other two conditions are copies. The domain's judgement is used afterwards, to choose
the message when nothing was updated, with a retry in case the two disagree (`:83-87`).

Shown on a scratch branch, never pushed: `cancellingOpen` was changed to refuse on the seminar's own date (`>= 0` to
`> 0`). `test/integration/cancelling.test.ts` still passed all 18 tests, including "confirming on the seminar's own
date sets the cancellation moment". So the booking is still cancelled even though the domain rule now forbids it. The
rule that decides is the SQL copy. That is the duplication A1 forbids, and A5, a commitment, depends on the two copies
staying the same.

Fix: decide in the domain, once. In one transaction, select the booking with its seminar by the key's hash `FOR UPDATE`,
apply `judgeCancelling(…, now, zone)`, and if it says `cancellable`, update that booking by id. This is how DR-05 handles
booking. The row lock keeps "two confirmations cancel once": the second waits, then reads the booking as cancelled and
answers not found. The retry branch is no longer needed. Add an integration test that fails if the service and the
domain disagree, for example one that sets the clock so the domain answers `date-passed` and checks that nothing is
cancelled.

## Cannot tell

None.
