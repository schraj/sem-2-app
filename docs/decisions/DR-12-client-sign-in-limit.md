# DR-12 A per-client limit on failed sign-ins, kept in PostgreSQL

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

Besides the per-account lockout (5 and 15 minutes), failed sign-ins are counted per client address with rate-limiter-flexible
on PostgreSQL; after 20 failures in 15 minutes from one address, that address's sign-ins are refused until the window
has passed.

## Summary

- **Chosen:** the floor (QR-14b) limits repeated attempts from one client. The count is kept in the database, so it
  survives a restart; only failed attempts count, so a busy office signing in correctly is never held up.
- **A point is taken before the password is checked** and given back on success, so simultaneous attempts cannot pass
  together; IPv6 addresses are counted by /64.
- **Figure:** 20 failures per address per 15 minutes; not based on legacy (which has no such limit); set in configuration.
- **Visible change:** a client over the limit is told "Too many sign-in attempts from this connection. Please try again
  later." instead of legacy's refusal: an `approved-change` (floor) in `docs/differences.md`.
- **Behind a proxy** the address comes from its header only for the number of proxy hops configured (never "trust all").
- **Cost:** staff behind one shared address share the count of failures; old rows are cleared on a timer.
- **Rejected:** no limit, as legacy (fails the floor); a limit kept in memory (lost on restart).

## Read first in the briefing

`docs/domain-briefing.md`: §2.3 the lockout steps; §4 the first sample, row 9 (the lockout values are `required`).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
Sign-in keeps only legacy's per-account lockout (5 wrong passwords, then refused until 15 minutes after the last one:
`config.php:12-13`, `login.php:18-26`); nothing limits attempts per client.

#### 2. How it works here
- In the sign-in action: read the account by its normalised address; if `failed_logins >= 5` and the last wrong
  password was less than 15 minutes ago, refuse with the single message; else compare; on a wrong password increment
  the count and stamp the time; on success reset the count and stamp `last_login` (QR-01, QR-08a, S-01.01.01 #2).
- The count restarts after the 15 minutes (B-02 fix, S-01.01.04 #5); unknown addresses are not counted
  (S-01.01.05 #1).
- No rate-limiting library, no store, no proxy configuration.

#### 3. Requirements it answers
- QR-01, QR-14a, S-01.01.04 #2 (`required`): the organisation's values, exactly as legacy, in both comparison and unit
  tests.
- S-01.01.03 #2 (`required`): the lockout is not revealed; one message for every refusal.
- S-01.01.05 #3b (`leave`): nothing else recorded about attempts.
- Per account, guessing is bounded to 5 tries per 15 minutes, about 480 per day; against a strong password that is a
  real bound (an estimate from the figures, not a measurement).

#### 4. Costs and risks
- **It does not meet the floor.** The run brief requires that "sign-in … limit repeated attempts" beyond what legacy
  does, and QR-14b (`convention`) asks for a per-client limit with an integration test. That test would not exist, so
  QR-14 is reported not met at the end.
- Password spraying (one common password tried against every account) and credential stuffing are unbounded: each
  account allows 4 free tries per 15 minutes, so a client can try 4 × (number of accounts) passwords every 15 minutes
  with no lockout at all (OWASP Authentication Cheat Sheet, "Protect against automated attacks",
  https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).
- The lockout itself is a denial-of-service lever: anyone knowing a colleague's address can lock them out repeatedly;
  a per-client limit would slow that too.
- Seeded passwords in legacy are weak (`password1`, `tulip5`: `setup/reset.php:41-42`); live passwords chosen the same way
  would fall to spraying.
- Leaving the limit to a reverse proxy is not available: nothing is deployed in this run and the repository could not
  test it.

#### 5. Cost of reversing it later
Low. Adding a limiter in front of the sign-in action is contained middleware and one test; nothing else depends on its
absence.

#### 6. When it would be the right choice
Behind an identity provider or gateway that already rate-limits sign-in for the whole organisation, or on a network
reachable only by trusted staff. Neither is given here, and the floor makes the limit a requirement.

### Alternative B

#### 1. Option
`rate-limiter-flexible` with its PostgreSQL store, keyed by the client's address, applied to sign-in submissions.

#### 2. How it works here
- `packages/data/src/signinLimiter.ts`: `new RateLimiterPostgres({ storeClient: pool, tableName: 'rate_limits',
  tableCreated: true, keyPrefix: 'signin', points: SIGNIN_CLIENT_POINTS, duration: SIGNIN_CLIENT_WINDOW,
  blockDuration: SIGNIN_CLIENT_BLOCK })` (https://github.com/animir/node-rate-limiter-flexible/wiki/PostgreSQL).
  The table is created by a Kysely migration (DR-03), not by the library at run time.
- Counting refused attempts only: the sign-in action first calls `limiter.get(ip)`; if blocked, it answers 429 with a
  `Retry-After` header and a page message saying too many attempts were made from this connection and when to try
  again. After a refusal it calls `limiter.consume(ip)`; a success does not consume.
- Figures (defaults in code, DR-09): not based on legacy fact; a proposal for the decision is 20 refused attempts per
  address in 15 minutes, then blocked for 15 minutes — high enough that the per-account rule (5) always acts first for
  one person, low enough to stop spraying passwords across accounts.
- Client address: Express `req.ip`, passed to the action through the load context; `TRUST_PROXY` (DR-09) set to the
  proxy count when the app sits behind one.

#### 3. Requirements it answers
- QR-14b (floor, `convention`): attempts from one client are limited and the person is told.
- QR-14a / QR-01 (`required`): the per-account 5 / 15 rule is separate and unchanged (S-01.01.04 #2); the client
  limit never refuses before the fifth wrong password for one person, so the required behaviour and its parity test
  are untouched.
- S-01.01.05 #2 was legacy's absence of this limit, classed `convention`: replaced by the floor.
- PostgreSQL store: the count survives restarts and is shared by all instances.

#### 4. Costs and risks
- One write per refused attempt; negligible.
- **Tests:** the whole E2E suite signs in from one address (127.0.0.1). Specs that deliberately fail sign-in (lockout,
  refusal wording) add up; the CI configuration must raise the figure, or the suite trips its own limit. A raised
  figure in CI is an override, not the repository default, so the floor's "safe default" stands.
- Misconfigured `TRUST_PROXY`: off behind a proxy → every person shares the proxy's address and one attacker blocks
  everyone; too trusting → an attacker forges `X-Forwarded-For` and is never counted.
- IPv6: one client can hold many addresses in a /64; keying by full address is weaker there. The library has no
  subnet keying built in; masking to /64 would be our code.
- A shared office address (all staff behind one NAT) shares one budget; 20 refusals in 15 minutes from a whole office
  is unlikely but possible. Not based on a measurement.
- Applies to sign-in only: the brief's other floor pages (account creation, password reset/change) do not exist.

#### 5. Cost of reversing it later
Low. One module and one call site; the table can be dropped by a migration.

#### 6. When it would be the right choice
When the application already depends on PostgreSQL, may run as more than one process, and a maintained limiter with
blocking and `Retry-After` support is preferred to hand-written counting.

### Alternative C

#### Option
express-rate-limit 8 with its default in-memory store, keyed by the client's address, on sign-in submissions only.

#### How it works here
- `app/server/rate-limits.ts`: `rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false,
  skipSuccessfulRequests: false, handler })` mounted on `POST /login` only. The figures are set in the decision record
  (20 attempts per 15 minutes per address is proposed; not based on a measured fact).
- The key is `req.ip`; `app.set('trust proxy', <setting>)` must match the deployment (no proxy: `false`; behind one
  reverse proxy: `1`), otherwise every client shares the proxy's address or can forge `X-Forwarded-For`
  (https://express-rate-limit.mintlify.app/guides/troubleshooting-proxy-issues). The library's start-up validation warns
  on a wrong setting.
- The handler answers 429 with the sign-in page and a text message saying too many attempts were made from this
  address and when to try again; it does not reveal whether the account exists.
- The per-account lockout (QR-01: 5 wrong passwords, 15 minutes) is separate and unchanged, in the domain.
- Docs: https://express-rate-limit.mintlify.app/reference/configuration.

#### Requirements it answers
- QR-14b (floor, `convention`): sign-in attempts from one client are limited, and the refusal says so.
- QR-14a / QR-01 (`required`): untouched; the per-account rule stays exactly legacy's values.
- S-01.01.05 #2 (`convention`, rule 5): "a rate limiter is a maintained component", which this is.
- The floor's other three pages (account creation, reset, change) do not exist in the build scope (QR-14 note); if they
  come (#112, #119), the same middleware is mounted on them.

#### Costs and risks
- **Memory only:** counts vanish on restart (an attacker gains a fresh window per restart) and are per process; with
  two processes the limit doubles. Fine for one process, which is what this site runs (no deployment in the run;
  one server in legacy, `README.txt:27-34`).
- A shared address (an office behind one NAT, a proxy) puts all staff behind one counter: 20 wrong attempts by
  others there blocks a person who never typed a wrong password. Not measured; the figure must be generous.
- Parallel test workers on one machine share `127.0.0.1`; tests need the limit raised or a per-test key, which means
  a test-only setting (off by default, floor).
- No shared record across instances; no persistence for audit (QR-08b says nothing else is recorded: `leave`).
- One small, widely used dependency; zero infrastructure.

#### Cost of reversing it later
Low. The store is a constructor option: a PostgreSQL or Redis store can be passed later (`store:`), or the limiter
replaced, without touching routes beyond one line.

#### When it would be the right choice
A single-process application where a restart resetting the counts is acceptable and the per-account lockout is the
main protection; the cheapest way to meet the floor.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: none beyond the per-account lockout

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-14b (floor) | **fails** | no client limit and no test, so the QR is reported not met |
| QR-01, QR-14a, S-01.01.04 #2 | holds | |
| S-01.01.05 #2 | n/a | `convention`, replaced by the floor |

##### B: rate-limiter-flexible with a PostgreSQL store, keyed by client address, counting refused attempts, checked in the sign-in action

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-14b | holds | |
| Bypass through React Router's data requests | holds | the check is in the action, so document POSTs and `.data` POSTs both pass through it (see C) |
| QR-01, S-01.01.04 #2 (`required` 5/15) | holds | 20 refusals is more than 5, and the per-account rule is unchanged |
| S-01.01.03 #1-#2 (`required`: a locked-out person sees "Sorry, that email address and password do not match our records."; one message for every refusal) | changes a user-observable `required` behaviour; listing missing | attempts refused *during* a lockout are not counted per account (S-01.01.04 #3) but are counted per client. A locked-out person who keeps pressing "Sign in" sees the client-limit message instead of the required one after 20 refusals in 15 minutes, a state legacy reaches. The brief: "Where a floor item changes behavior a user can observe, it is an `approved-change` difference". B does not list it |
| S-01.01.03 #2 (lockout not revealed) | holds | the message speaks of the connection, not the account |
| QR-08b, S-01.01.05 #3b (`leave`: nothing else about attempts recorded) | departs more than it must | client addresses and counts are kept in a table. Verified in `RateLimiterPostgres.js`: `clearExpiredByTimeout` has no default, so expired rows are **never deleted** unless it is set. Addresses would be kept indefinitely. The floor justifies a counter, not keeping addresses |
| Library facts | holds | verified: a `pg` Pool is detected without `storeType` (needed only for Knex and the like). With `tableCreated: true` the migration's table must match the library's schema exactly (`key varchar(255) PRIMARY KEY, points integer NOT NULL DEFAULT 0, expire bigint`), which is a coupling on library upgrades |
| Atomicity | minor | B calls `get` then `consume`, which is not atomic, so parallel attempts can overshoot slightly. The library's documented login pattern consumes first |
| Parity contract, line 26 (nothing global) and the E2E suite | holds only if E2E never trips the limit and QR-14's test runs in-process with its own limiter or key | every new-target spec signs in from 127.0.0.1. B mentions the CI override. It does not say that the QR-14 test, if run through the shared server, would block every later sign-in in the shard for 15 minutes |
| IPv6 | weaker | keyed by the full address; B says so |

##### C: express-rate-limit with the in-memory store, keyed by client address, mounted on `POST /login`

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-14b | **fails** as written under DR-01 B | verified in react-router 8.5.3 (`lib/server-runtime/server.js`): client-side form submissions are served at `<path>.data`. A middleware mounted on the exact path `POST /login` (or `/sign-in`) does not see `POST /sign-in.data`, so a script posts there and is never counted. It holds only if mounted inside the React Router request (load context or route middleware) or matched on both forms. C's path `/login` also disagrees with the new addresses in DR-13 B (`/sign-in`) |
| Availability (S-01.01.01 #1a: a member of staff with the right password signs in) | **fails** for a shared address | C sets `skipSuccessfulRequests: false`, so successful sign-ins count. An office behind one NAT with 20 sign-ins in 15 minutes blocks the next person with the right password. C's own risk text ("20 wrong attempts by others") contradicts its configuration |
| Counting only refusals instead | holds only if a refused sign-in answers with status ≥ 400 | express-rate-limit decides "successful" by status < 400 by default. A React Router action that re-renders the form with 200 and an error counts as a success, so the limit would never fire |
| S-01.01.03 #1-#2, approved-change listing | same as B | not listed |
| QR-08b (`leave`) | closer than B | nothing persisted; counts vanish on restart |
| IPv6 | holds | verified: express-rate-limit 8 keys IPv6 by a /56 subnet by default (`ipKeyGenerator(ip, ipv6Subnet = 56)`) |
| The 429 page | hidden cost | the handler runs outside React Router, so "the sign-in page with a message" must be rendered in the site frame with the floor's headers (QR-18) and must pass the scan (QR-24). Either duplicate the page, or pass a flag into the route |
| Single process | holds | as C states |

##### Findings

- Both B and C change what a person sees in a `required` situation (a locked-out person who keeps trying, or a busy
  office). That must be an `approved-change` line, and neither says so.
- C's middleware placement is a real bypass under React Router framework mode, and its counting of successes is a real
  availability risk. Both are fixable, but as written C does not meet the floor.
- B keeps client addresses for ever unless one option is set.

**Survives the attack:** B, if `clearExpiredByTimeout` (or a cleanup) is set, the change to the refusal message is
listed as `approved-change`, and QR-14's test uses its own limiter or key. C, only if the limit runs inside the React
Router request (covering `.data`), counts only refusals with a ≥ 400 status, renders its message through the normal
page, and is listed likewise. A does not survive.

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F1, F10).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
