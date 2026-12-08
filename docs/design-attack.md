# The reviewer's attack on the design

The reviewer (a subagent on the session's model that wrote none of the design) attacked the draft at commit `415acce`
and reported 22 findings (0 critical, 5 high, 8 medium, 9 low). Its full text, with the evidence for each finding, is
the record `records/RD-20261208f-reviewer-attack.md` in the knowledge base. Before it, a separate subagent checked the
draft for consistency (26 findings, all fixed in commit `415acce`; record `RD-20261208d-design-consistency.md`).

| Id | Severity | Finding | What was done | Why / where |
|---|---|---|---|---|
| F1 | high | Simultaneous sign-in attempts get past both the per-account lockout and the per-client limit (the count is read before, and raised after, a slow password check) | adopted | A3: the judgement and the count for one account are one atomic step before any password check; A12: a point is taken first and given back on success; DR-12 |
| F2 | high | The team's statement for a new account hashed differently from what sign-in checks; the check constraint admitted `$2b$`/`$2y$` hashes that pgcrypto misreads | adopted | One statement, given in DR-08 and quoted by §6.4 and the team guide; the constraint admits only `$2a$`; an integration test runs the guide's statement word for word, then signs in |
| F3 | high | The return-address rule still allowed `/\evil.example` and similar | adopted | A9: the address is resolved against the configured site address and followed only when it has the same origin |
| F4 | high | React Router's data addresses serve every loader's whole return value although no page uses them | adopted | New A21 (commitment): a page's data step returns only what the page shows; `*.data` and `/__manifest` answer 404 (§4, DR-01) |
| F5 | high | The test-data guard rested on `NODE_ENV=production` (unset in a shell); the tests could never run the build that ships | adopted | A14, DR-15, §6.3: an explicit `APP_ENV=test` and a loopback site address are both required; the tests run the production build |
| F6 | medium | Passwords reach PostgreSQL's log (a failing team statement; slow sign-in queries) | adopted in part | The application checks passwords itself (`bcryptjs`) and never sends one to SQL (A3, DR-08); the team's statements still pass through SQL, so the team guide turns statement logging off for that session; the remaining risk is listed in §12. Not adopted: a command for the team, which is the open question #121 |
| F7 | medium | bcrypt in the database lets a burst of sign-ins exhaust the connection pool | adopted | Passwords are checked in the application, a limited number at a time (A3, DR-08); §12 risk with an integration test of a burst |
| F8 | medium | A visitor's form token in a 2-hour session: a cancel page left open gets a bare 403 | adopted | DR-16, A10: the token is matched with a signed cookie, no session row; a mismatch shows the page again, changing nothing; `docs/not-carried-over.md` line 7 |
| F9 | medium | The public health check opens a relay connection on every call | adopted | A13: one probe at a time, its result reused for a few seconds |
| F10 | medium | Proxy and address handling: shared address behind a proxy, `trust all` spoofable, IPv6 per address, origin check from `Host`, a wrong sentence in DR-06 | adopted | §6.3 `TRUST_PROXY` is a hop count ("trust all" refused), explained; A12 counts IPv6 by /64; A10 compares the origin with the configured site address; DR-06 corrected |
| F11 | medium | §15's claim that page decisions are cheap was overstated | adopted | §15 rewritten: adding client script is not cheap (a new record and statements); destinations fixed by A4 and A9 excluded; everything that names a page listed |
| F12 | medium | A7's lint could not see raw deletes, cascades or other updates of a booking | adopted | §5: the application's database role has no `DELETE` on the record tables, and a trigger lets a booking change only by its cancellation being set once; A7's check is an integration test as that role |
| F13 | medium | The session and token checks ran inside each action, tested only on the actions that exist | adopted | §4, A9, A10: applied in one place (React Router middleware) to every route; the test enumerates the build's route list |
| F14 | low | A2 was not a commitment although nothing but unit tests holds the deadline to the second | adopted | A2 marked a commitment (§18) |
| F15 | low | A NUL character turns the required refusal into an error page | adopted | New A22: NUL characters are removed where form text is read |
| F16 | low | Three different meanings of "trim" | adopted | A22: one set (legacy's: space, tab, line feed, carriage return, vertical tab), also used by the database's check on addresses |
| F17 | low | Pico's icons are `data:` images, which `img-src 'self'` blocks; the dark scheme was not scanned | adopted | `img-src 'self' data:` (§8, DR-16); Pico's classless build with the light scheme forced (DR-14) |
| F18 | low | Lines missing in `not-carried-over.md` for changes the team will notice | adopted | Lines 11 and 12 (malformed seminar values refused; an account with bookings cannot be deleted) |
| F19 | low | A3–A6 repeated requirements; A1's "once" and A16 had no check that could fail | adopted in part | A3 rewritten around the design rules (atomic count, one check cost, checked in the application); A16 gets a lint ban on platform date formatting. Not adopted: removing the order of refusals from A4, because the order is a rule every booking path must keep (S-02.02.03 #4, S-02.02.05 #3) and no single criterion states the whole order. A1's "once" is audited at the part review (stage 9.2) |
| F20 | low | §5 said `digest()` is not used, DR-08 uses it | adopted | §5 corrected |
| F21 | low | Anonymous page loads wrote session rows without limit | adopted | Settled by F8: forms need no session; only signing in creates a row (DR-06) |
| F22 | low | Table types written by hand; the seed comparison needed the legacy repository in CI | adopted | `kysely-codegen` generates the types (DR-03); the seed test compares with values copied from `setup/reset.php` (§12) |

No finding was rejected or deferred.
