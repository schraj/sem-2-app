# DR-06 Sessions kept in PostgreSQL

- **Status:** approved by the operator in the design pull request #122 (review 6251692782). Its session lifetime is
  replaced by [DR-18](DR-18-session-lifetime.md) at the operator's request on #163 (decision 9); the rest stands.
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

A signed-in session is a row in a `sessions` table, found by a long random identifier in an HttpOnly, SameSite=Lax cookie
(Secure on HTTPS). The identifier is 256 random bits. Signing in issues a new identifier and deletes the old row;
signing out deletes the row.

## Summary

- **Chosen:** server-side sessions in the database, through React Router's session-storage interface (about 50
  lines, shown in the spike). Sign-out really ends the session (S-01.02.01 #1): a copied cookie stops working.
- **Each request** reads the account behind the session, so an account removed by the team is signed out (B-19) and the
  name shown is the current one.
- **Sessions last** 8 hours from the last request (not based on legacy; `docs/not-carried-over.md`); only signing in
  creates a row (form tokens do not need one, DR-16). Expired rows are deleted regularly.
- **Secure** is set from the configured site address's scheme, so no proxy setting decides it.
- **Rejected:** sessions in process memory (its own documentation says not for production; a restart signs everyone out);
  a signed cookie holding the session (a leaked secret forges any account; sign-out cannot end a copied cookie).

## Read first in the briefing

`docs/domain-briefing.md`: §2.1 steps on signing in and out.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
A random session identifier in a cookie keys a session object held in the Node process's memory by express-session's
default MemoryStore, as PHP keeps file sessions on the web server (`includes/common.php:4`).

#### 2. How it works here
- `src/server/session.ts`: `session({ secret: config.sessionSecret, name: 'sid', resave: false, saveUninitialized: false,
  rolling: true, cookie: { httpOnly: true, sameSite: 'lax', secure: config.siteUrl.startsWith('https:'),
  maxAge: 24 * 60 * 1000 } })` (https://github.com/expressjs/session#options).
- Sign-in: `req.session.regenerate()` then `req.session.accountId = id` (as `login.php:32-33`).
- Every page reads the account by `accountId` from the database, so a renamed or removed account shows at once
  (S-01.01.08 #4, B-19: a missing account signs the session out).
- Sign-out (`POST /sign-out`): `req.session.destroy()`, clear the cookie (S-01.02.01 #1).

#### 3. Requirements it answers
- S-01.02.01 #1 (`required`): signing out ends the session, server-side and at once; a copied cookie is useless after.
- QR-21: HttpOnly, SameSite=Lax, Secure on HTTPS, new identifier at sign-in (`regenerate`).
- S-01.01.08 #1, #2 / Q-06: browser-session cookie with a rolling idle lifetime close to PHP's default 24 minutes
  (`session.gc_maxlifetime` 1440 s, https://www.php.net/manual/en/session.configuration.php); the figure is a choice.
- S-01.01.08 #3 and S-04.01.05 #2 (a changed password does not end a session): as legacy.
- QR-20: a session is where a form token would be kept, if DR-16 adds one.
- No extra table, no extra dependency beyond `express-session`; works in tests with no database for sessions.

#### 4. Costs and risks
- express-session's own documentation: MemoryStore "is purposely not designed for a production environment. It will
  leak memory under most conditions, does not scale past a single process, and is meant for debugging and developing"
  (https://github.com/expressjs/session#sessionoptions). It does not prune expired sessions proactively.
- Every restart or deploy signs everyone out, and a booking form submitted after a restart sends the person to sign in
  (the B-05 path, S-01.01.06 #5).
- One process only: no second instance, no zero-downtime restart; PHP file sessions at least survived an Apache restart.
- Health (QR-12) is unaffected, but a memory leak shows only as the process growing (no test can show it early).
- Tied to Express: a framework with its own session interface would need an adapter.

#### 5. Cost of reversing it later
Low. Swapping the store (e.g. `connect-pg-simple`) is a one-line change in `session.ts` plus a table; the only cost is
signing everyone out once.

#### 6. When it would be the right choice
Development, tests, or a single-instance internal tool where being signed out on every restart is acceptable and the
number of sessions is small and bounded. For a service that is expected to run unattended, a persistent store is the
documented choice.

### Alternative B

#### 1. Option
Server-side sessions in a PostgreSQL table, a random identifier in an HttpOnly cookie, through React Router's
`createSessionStorage` interface; sign-out deletes the row.

#### 2. How it works here
- Migration: `sessions(id text primary key, data jsonb not null, expires_at timestamptz not null)`, index on
  `expires_at`.
- `apps/web/app/session.server.ts`: `createSessionStorage({ cookie, createData, readData, updateData, deleteData })`
  (https://reactrouter.com/explanation/sessions-and-cookies). `createData` makes the id with
  `crypto.randomBytes(32).toString('base64url')` (256 bits); `readData` returns `null` when the row is missing or
  `expires_at < now()`; `updateData` slides `expires_at`; `deleteData` deletes the row.
- Cookie `sid`: `httpOnly: true`, `sameSite: 'lax'`, `secure` when `SITE_URL` is `https:`, `path: '/'`, no `maxAge`
  (ends when the browser closes, as legacy's does, S-01.01.08 #1), signed with `SESSION_SECRET` (DR-09).
- Data held: `accountId`, the form token (DR-16), a flash message. The name is not held; the frame reads the account
  on each request, and a session whose account no longer exists is treated as signed out (B-19).
- Sign-in: destroy the old session row and create a new one (new id, S-01.01.08 #3). Sign-out: a POST form
  (DR-16) → `destroySession` → row deleted, cookie cleared, redirect to `/`.
- Idle limit: a figure set in this record's final form (not based on legacy fact: legacy's is PHP's default,
  about 24 minutes, inferred, Q-06); expired rows deleted by a sweep at start-up and on sign-in.

#### 3. Requirements it answers
- S-01.02.01 #1 (`required`): signing out ends the session on the server; a copied cookie is useless afterwards.
- S-01.01.01 #5 and #1a: sign-in replaces the session with the new account.
- QR-21: HttpOnly, SameSite=Lax, Secure over HTTPS, new identifier at sign-in.
- S-01.01.08 #1-#4 (`convention`): browser-session cookie, an idle limit, new id at sign-in, name read fresh.
- S-04.01.05 #2: the team can end every session of an account with one SQL statement if they ever need to
  (`DELETE FROM sessions WHERE data->>'accountId' = …`) — not required, but possible only with server-side storage.
- DR-16: the form token lives in the session, so it can be checked without trusting the browser.

#### 4. Costs and risks
- One read (and usually one write, to slide expiry) per request; trivial at this scale but it ties every page to the
  database being up (already true: settings are read on every page, S-04.03.01 #2).
- Anonymous visitors who open the sign-in or cancel page need a session to hold the form token: rows for visitors
  who never sign in. The sweep bounds them; a burst of anonymous requests writes rows (a small denial-of-service
  surface, mitigated by the client limit of DR-12 only on sign-in).
- Expiry sweep is our code; a mistake leaves rows growing.
- `SESSION_SECRET` is one more secret to manage (signing is defence in depth; the id alone is unguessable).

#### 5. Cost of reversing it later
Low. The storage is behind React Router's interface; swapping to cookie storage or another store changes one module.
Existing sessions are lost on the switch (people sign in again).

#### 6. When it would be the right choice
When sign-out must really end the session, the server may need to revoke sessions, and a database is already
required on every request. Less suited to a stateless, multi-region deployment without a shared database.

### Alternative C

#### Option
The session is held in a signed cookie (React Router's cookie session storage), carrying only the account id and a
session version; the account is looked up on each request, and a per-account `session_version` is bumped on sign-out
so that every cookie issued before is refused.

#### How it works here
- `app/services/session.ts`: `createCookieSessionStorage({ cookie: { name: '__session', httpOnly: true,
  sameSite: 'lax', secure: <site address is https>, path: '/', secrets: [SESSION_SECRET, …older] } })`
  (https://reactrouter.com/explanation/sessions-and-cookies). The cookie holds `{ accountId, version, issuedAt }`.
- Column `accounts.session_version integer not null default 0`.
- Each request: read the cookie; if present, `SELECT … FROM accounts WHERE id = $1`; the person is signed in only if
  the account exists and `version = session_version`; otherwise the cookie is cleared (B-19: removed account signed out).
- Sign-in: after a right password, a new cookie with the current version (a new session value at each sign-in:
  QR-21, S-01.01.08 #3). Sign-out (a POST, B-07): `session_version = session_version + 1` and the cookie cleared, so a
  copied cookie stops working everywhere.
- Idle end: `issuedAt` is refreshed on use and a session unused longer than the configured time is refused (figure in
  the decision record; Q-06); the cookie has no `Expires`, so it ends with the browser (S-01.01.08 #1).
- Secrets rotate by putting the new one first in `secrets`; old cookies still verify until the old secret is dropped.

#### Requirements it answers
- S-01.02.01 #1 (`required`): signing out ends the session; with the version bump also any copy of the cookie.
- QR-21: HttpOnly, SameSite=Lax, Secure under HTTPS; a new session value at sign-in.
- S-01.03.02 #1a (`required`, "Signed in as <name>"): the name is read from the account on each request
  (S-01.01.08 #4 is `convention`).
- S-04.01.03 #4 (B-19): a session of an account that no longer exists ends instead of giving a server error.
- QR-12, operation: no session table to clean and nothing in memory, so restarts keep people signed in and more than
  one process can serve the site.

#### Costs and risks
- **Signed, not encrypted:** React Router's cookie storage signs the value with HMAC; the content is readable by the
  browser's owner. Here it holds an id and two numbers, nothing secret; encrypting would need another library or a
  hand-written wrapper (not built; the option's title says "encrypted", which React Router does not do).
- Sign-out of one browser signs out every browser of that account (one version per account). A person signed in at
  two desks is signed out at both: a change a user could notice (`docs/not-carried-over.md`).
- One database read per request for the account (needed anyway for the name and the active mark).
- Revoking one session alone is not possible; nor is a list of sessions. Not asked for.
- If DR-01 chose a separate API, React Router's server helpers are used inside Express by adapting the `Cookie`
  header; workable, slightly unusual.
- Losing `SESSION_SECRET` signs everyone out; leaking it lets someone forge a cookie for any account id, so it must
  be in the environment, never in the repository (floor: no unsafe default; the server refuses to start without it).

#### Cost of reversing it later
Low. The session is behind React Router's session storage interface; moving to a database-backed storage changes the
storage factory and adds a table; pages and routes do not change. Everyone is signed out once.

#### When it would be the right choice
When the site should run without a session table or sticky memory, sessions hold almost nothing, and "sign out
everywhere" on sign-out is acceptable.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: express-session MemoryStore

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-01.02.01 #1 (`required`: signing out ends the session) | holds | `destroy()` |
| QR-21 (HttpOnly, SameSite=Lax, Secure on HTTPS, new id at sign-in) | holds only if `trust proxy` is set when TLS ends at a proxy | express-session README: `secure` needs HTTPS as Express sees it. Otherwise the cookie is **never set** and nobody can stay signed in. A sets `secure` from the site URL but does not mention `trust proxy`. |
| S-01.01.08 #1 (`convention`: cookie ends with the browser) | **A's claim is false** | `maxAge: 24*60*1000` with `rolling: true` puts `Expires` on the cookie (express-session README: a non-null `maxAge` sets Expires), so it survives closing the browser for up to 24 minutes. A says its settings match legacy's browser-session cookie. They do not. A `convention` item, so it does not fail, but it belongs in `not-carried-over.md`. |
| Floor: "the application reports unhealthy…" / operation | fails as a production choice | The library's own documentation: "purposely not designed for a production environment … will leak memory". |
| Restart behaviour (S-01.01.06 #5 path, B-05) | fails in practice | Every restart signs everyone out and a submitted booking goes to sign-in. |
| Interaction with DR-01 B | holds only with an adapter | React Router's session interface is the framework's way. express-session would sit outside it and reach loaders through `getLoadContext`. |
| S-01.01.08 #4 / B-19 | holds | Account read per request. |

##### B: PostgreSQL table through React Router's `createSessionStorage`

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-01.02.01 #1 (`required`) | holds | Row deleted; a copied cookie is useless. |
| S-01.01.01 #5 (`convention`), QR-21 "new identifier at sign-in" | **holds only if built** | React Router does not rotate the id: its own login example only `session.set` and commits (sessions-and-cookies docs). B says "destroy the old session row and create a new one". The sign-in action must call `deleteData` through `destroySession` **and** send only the new session's `Set-Cookie`. Sending both `Set-Cookie` headers for the same cookie name depends on header order. The record should state the one-cookie rule. |
| QR-21 HttpOnly/SameSite/Secure | holds; same `trust proxy`-style caveat | Applies to any `secure` cookie behind a proxy. |
| S-01.01.08 #1 (browser-session cookie) | holds | No `maxAge`. |
| QR-20 / DR-16 (token in the session) | holds, at a cost B names | Anonymous visitors to sign-in and cancel pages create rows. A sign-in page GET writing a row is an unauthenticated write amplifier. B's mitigation (DR-12) covers sign-in **submissions** only, not page loads. |
| QR-12 health, operation | holds | No memory growth. Restarts keep people signed in. |
| B-19 / S-04.01.03 #4 | holds | |
| S-04.01.05 #2 (`convention`: changed password does not end a session) | holds | |
| B's claim of a 256-bit id via `crypto.randomBytes(32)` | holds | |
| Expiry sweep is our code | real cost | Could use the `expires` argument React Router passes (docs) and delete on read. |

##### C: signed cookie with account id, version and issuedAt; per-account `session_version`

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Option title says "signed and encrypted" (decisions.tsv) | **false as titled** | React Router signs only (docs). C admits it. The decision table must be corrected. |
| S-01.02.01 #1 (`required`) | holds | Version bump. |
| Sign-out signs out every browser of the account | change a user can notice | `convention`. Must be listed in `not-carried-over.md`, as C says. |
| QR-21 "new identifier at sign-in" | holds in spirit | No server-side identifier exists to fix, and the cookie value changes. The QR's test text ("the identifier changing") must be read as "the cookie value". A small wording strain. |
| Secret compromise | **worse than B** | A leaked `SESSION_SECRET` lets anyone forge a session for **any** account id (C says so). Under B a leaked secret gives nothing without a valid row. A commitment on secrets (brief 5.6: "access, data, secrets") weighs on this. |
| Idle limit with a sliding `issuedAt` | holds only if every response re-issues the cookie | One `Set-Cookie` per response. Acceptable. |
| QR-20 token storage for anonymous visitors | holds well | The token can live in the cookie with no rows written. Better than B on the anonymous-write surface. |
| Stolen cookie before sign-out | same as B | |
| Revoking one session; the team ending sessions (S-04.01.05 #2 is `convention`, not required) | possible only per account | Not asked for. |
| Data-model interaction | adds `accounts.session_version` | None of DR-04's options include it. |
| Fresh read of the account each request (S-01.03.02 #1a `required` name; B-19) | holds | |

##### Findings, DR-06

1. A rests on a store its own authors say not to use in production. Its cookie settings contradict A's claim of a browser-session cookie. Both are reasons it does not stand as a production design.
2. B's "new id at sign-in" is not given by the framework and must be built carefully (one cookie, old row deleted). Its anonymous-session rows are an unmitigated write surface for page loads unless the form token is kept elsewhere (for example a cookie, if DR-16 B is chosen).
3. C trades a table for a secret whose leak is total, and for sign-out-everywhere. It is correct that nothing is encrypted. The decision table's wording must change.
4. All three: a `secure` cookie behind a proxy needs the app to trust the proxy's protocol header. None of the three says so, and getting it wrong locks everyone out on HTTPS.

**Survives the attack:** **B**, provided the sign-in rotation is stated (old row deleted, only the new cookie sent), sessions are created for anonymous visitors only when a form needs a token (or the token is held outside the session table), and proxy trust for `secure` is stated. **C**, provided the owner-visible "sign out everywhere" goes to `not-carried-over.md`, the secret is a commitment with rotation documented, `session_version` is added to the data model, and the title drops "encrypted". **A** does not survive for production (documented as not for production, signs everyone out on restart). It could stand only for tests, which is not the decision asked.

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F8, F10, F21).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
- Status line names DR-18, which replaces this record's session lifetime (`docs/design-changes.md`, entry 8).
