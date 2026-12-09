# DR-08 The team keeps managing accounts in the database; PostgreSQL hashes passwords

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** yes (the operator approves it)

## Decision

Accounts are created and passwords reset by the team in the database, as in legacy; the password is hashed there by
PostgreSQL's pgcrypto (bcrypt `$2a$`, cost 12 or more, which the database enforces, over the password's SHA-256 so that
every character counts). The application checks a typed password itself, with a bcrypt library, never sending it to
the database, and limits how many checks run at once. No page or command is built for the team (#119).

## Summary

- **Chosen:** the owner classed a page or command for the team as `gap` (#119): leave it as legacy has it. The team
  keeps writing SQL; the password goes through `crypt(encode(digest(…, 'sha256'), 'hex'), gen_salt('bf', 12))`, so it
  is stored hashed (QR-19, B-03) and every character counts (bcrypt alone reads 72 bytes; S-01.01.01 #3).
- **Sign-in** checks the password in the application (`bcryptjs`, a few at a time), never in the database; an unknown
  address still costs one check, so the answer takes as long either way.
- **Cost:** the team types passwords into SQL (`\prompt` keeps them from the shell history; `docs/team-guide.md` keeps
  them from the database log). Departs from the briefing's Q-04 assumption ("a command"), made before the `gap` call.
- **Rejected:** a command-line tool hashing with argon2id or scrypt (the fix of #119, unasked). #121 asks the operator to
  confirm; under the other answer a new record replaces this one. **Revisit if** #119 is approved.

## Read first in the briefing

`docs/domain-briefing.md`: §2.3 Staff development team; §4 owner's table rows 2 and 3; defect B-03.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
The staff development team creates accounts and resets passwords by SQL statements against the database, as today; the
statement hashes the password inside PostgreSQL with pgcrypto, `crypt('<password>', gen_salt('bf', 12))` (bcrypt), and
the application verifies against that hash.

#### 2. How it works here
- Migration: `CREATE EXTENSION IF NOT EXISTS pgcrypto;` (a trusted extension since PostgreSQL 13, so the database owner
  can create it: https://www.postgresql.org/docs/current/pgcrypto.html).
- `accounts.password_hash text not null`; a check constraint `password_hash LIKE '$2a$%'` refuses a clear-text insert.
- `docs/team-sql.md` gives the statements, e.g.
  `INSERT INTO accounts (email, password_hash, name, department) VALUES (lower(trim('x@example.org')),
  crypt('…', gen_salt('bf', 12)), 'Name', 'Dept');`
  `UPDATE accounts SET password_hash = crypt('…', gen_salt('bf', 12)) WHERE email = '…';`
  `UPDATE accounts SET failed_logins = 0 WHERE email = '…';` (unlock, S-04.01.04 #2).
- Sign-in verifies in SQL: `SELECT id … WHERE email = $1 AND password_hash = crypt($2, password_hash)`, or in Node with
  a bcrypt library reading the same `$2a$` format; either compares as text (B-03 fixed).
- The test seed and the walkthrough script use the same `crypt()` call.

#### 3. Requirements it answers
- S-01.03.04 #3a, S-04.01.01 #1a, S-04.01.05 #1a (`required`, owner's table rows 2-3): only the team creates accounts
  and resets passwords; nothing in the site lets anyone else. #1b / #3b remain `gap` (#119) as decided.
- S-04.01.04 #2 (`required`, row 11): the team unlocks at once by setting the count to 0, exactly as `README.txt:80-81`.
- QR-19: a slow, salted hash; bcrypt is acceptable where Argon2id is not used (OWASP Password Storage Cheat Sheet,
  https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html, work factor 10 or more).
- Q-04 / Q-15: the team's way of working does not change; no tool to build, ship or teach.

#### 4. Costs and risks
- The clear-text password travels in the SQL text: it can land in `psql` history, in the server log if a statement fails
  or `log_statement` is on, and in any SQL tool's history. The team must be told to avoid this; nothing enforces it.
- Verifying in SQL sends each typed password to the database as a parameter (not logged by default, but on the wire to
  the database; TLS to the database then matters).
- pgcrypto's bcrypt default cost is 6 if `gen_salt('bf')` is written without a count (pgcrypto docs, table of
  `gen_salt` algorithms); a team member who omits `, 12` gets a weak hash. The check constraint cannot see the cost.
- bcrypt reads at most 72 bytes of the password (pgcrypto docs); OWASP ranks Argon2id first.
- The team needs write access to the live database for routine work, with the risk that brings (S-04.01.03 #3 "nothing
  deletes an account" holds only as long as they do not).
- Email normalising (trim, lower case, unique) relies on the team's statement plus a unique index on `lower(email)`.

#### 5. Cost of reversing it later
Low. Hashes in `$2a$` format can be verified by any bcrypt library, so a command-line tool or a team page (#119) can be
added later without re-hashing; the SQL route can be retired by withdrawing database access.

#### 6. When it would be the right choice
When the team is fluent in SQL, already has database access, account changes are rare, and building a tool is not
wanted yet; a reasonable bridge until #119 is built.

### Alternative B

#### 1. Option
A command-line tool in the repository (create account, set password, mark inactive, unlock) that hashes with
argon2id; the team runs it on the server.

#### 2. How it works here
- `packages/data/src/cli/team.ts`, run as `npm run team -- <command>` (or `node dist/cli/team.js` on the server):
  - `create-account --email <e> --name <n> [--department <d>]`: prompts twice for the password without echo (never
    an argument, so it is not in shell history); stores `lower(trim(email))`; fails on a duplicate (DR-04).
  - `set-password --email <e>`: prompts; replaces the hash; also sets `failed_logins = 0`.
  - `mark-inactive --email <e>` / `mark-active`: flips `active` (which, as legacy, nothing reads: S-01.01.07 #2).
  - `unlock --email <e>`: `failed_logins = 0` (S-04.01.04 #2).
- Hashing: `argon2` 0.45 (`argon2.hash(pw, { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 })`, the
  OWASP minimum, https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html); verify with
  `argon2.verify`, which compares the exact text (B-03 fix). One module `passwords.ts` used by sign-in, the tool
  and the test seed.
- Node 26 also exposes `crypto.argon2` (checked: `typeof require('crypto').argon2 === 'function'` on v26.13.0);
  its stability level was not checked, so the maintained package is named here.
- Uses the same `DATABASE_URL` as the application (DR-09); the reference-data script creates no accounts (QR-17).

#### 3. Requirements it answers
- Owner's table rows 2-3: only the team creates accounts and resets passwords (S-01.03.04 #3a, S-04.01.01 #1a,
  S-04.01.05 #1a); nothing in the web application can, so the `required` part holds. The owner called the means
  `convention`: with hashed passwords a plain SQL insert no longer works (Q-04), so some tool is needed.
- QR-19, S-04.01.01 #3, S-01.01.01 #3, #4: slow salted hash; exact comparison.
- S-04.01.01 #2: an account starts active, count 0.
- S-04.01.04 #2 and S-04.01.03 #1: unlock and the inactive mark, available without SQL.

#### 4. Costs and risks
- **Scope:** `gap` items #119 (no page or command for the team) say the missing functionality is left as legacy has
  it. A create/set-password command is the minimum hashing forces; `mark-inactive` and `unlock` are not forced (plain
  SQL still does both, README "Notes") and are therefore beyond the economy rule unless the owner wants them. The
  reviewer should weigh dropping them.
- The team needs shell access to the server and Node there; today they need only database access (README).
- `argon2` is a native module: prebuilt binaries for common platforms, otherwise a compiler at install.
- 19 MiB per hash: a burst of sign-ins costs memory; the client limit (DR-12) bounds it.
- A CLI is untested by users; it needs its own integration tests.

#### 5. Cost of reversing it later
Low for the tool (a team page, #119, can call the same functions); medium for the hash: changing algorithm means
re-hashing at next sign-in (argon2's encoded string carries its parameters, so parameters can rise gradually).

#### 6. When it would be the right choice
When the team is few, technical, already works on the server, and a web page for account work is not yet wanted
(#119 open) — as the briefing's assumption on Q-04 states.

### Alternative C

#### Option
A command-line tool in the repository that the team runs on the server (create account, set password, mark inactive,
unlock), hashing with scrypt from `node:crypto`, so no native module is installed.

#### How it works here
- `app/cli/accounts.ts`, run as `npm run accounts -- <command>`:
  `create --email --name [--department]` (prompts twice for the password, hidden; or `--generate` prints a random
  one once), `set-password --email`, `set-active --email --yes|--no`, `unlock --email` (sets `failed_logins = 0`).
  It uses the same services as the site (`app/services/accounts.ts`) and the same email rule (lower-cased, unique:
  DR-04).
- `app/services/password.ts`: `hash(pw)` = `crypto.scrypt(pw.normalize('NFC'), salt16, 64, { N: 2**17, r: 8, p: 1,
  maxmem: 256 MiB })`, stored as `scrypt$17$8$1$<salt b64>$<hash b64>`; `verify` parses the parameters from the
  stored string, recomputes and compares with `crypto.timingSafeEqual`. The parameters follow OWASP's minimum for
  scrypt (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). The cost is in
  the string, so raising it later re-hashes at the next sign-in.
- The reference-data script creates no account (QR-17); sample accounts exist only in the test seed, which uses the
  same `hash`.

#### Requirements it answers
- S-01.03.04 #3a, S-04.01.01 #1a, S-04.01.05 #1a (`required`, owner's table #2, #3): only the team creates accounts
  and resets passwords; the site has no page for either. The tool is the means (owner's table #2: "a command on the
  server instead of an SQL INSERT (the means is `convention`)").
- S-04.01.04 #2 (`required`, owner's table #11): the team unlocks at once (`unlock`, or the same SQL as today).
- QR-19, S-01.01.01 #4 (B-03): stored with a slow, salted hash; compared exactly as text.
- S-04.01.01 #2, #4: what is stored for an account, including the name copied onto bookings.
- The gap items stay gaps: no page for the team (#119), no self-service reset (#112).

#### Costs and risks
- **No native dependency:** scrypt is in Node's standard library, so no compiler or prebuilt binary is needed on the
  server or in CI. But Node 26 also ships `crypto.argon2` (present in v26.13.0 on this machine; its stability level
  is not checked here), so "no native dependency" no longer separates scrypt from argon2id; OWASP lists argon2id first
  and scrypt second.
- Memory: N=2^17, r=8 uses 128 MiB per hash (128·N·r bytes); `maxmem` must be raised above Node's 32 MiB default.
  Simultaneous sign-ins multiply it; the per-client limit (DR-12) and a small concurrency cap keep it bounded.
  Not measured on the target server.
- Hand-written: the stored-string format and its parsing (about 40 lines, unit-tested); a library would give a
  standard PHC string.
- The team needs shell access to the server and Node to run the tool; today they need only an SQL client. A step
  for the team the briefing must describe.
- Passwords typed on a command line can end up in shell history; the tool therefore prompts and never takes the
  password as an argument.

#### Cost of reversing it later
Low. The algorithm is named in each stored hash; a new algorithm verifies old hashes and re-hashes at sign-in. The tool
keeps its commands whatever the hash.

#### When it would be the right choice
When the server or build cannot take a native module and the Node in use lacks a stable built-in argon2id; or when a
standard-library-only dependency policy matters more than OWASP's first preference.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: team keeps using SQL; bcrypt in PostgreSQL via pgcrypto

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-01.03.04 #3a, S-04.01.01 #1a, S-04.01.05 #1a (`required`, owner's rows 2-3: only the team) | holds | |
| **S-01.03.04 #3b, S-04.01.01 #1b, S-04.01.05 #1b, S-01.03.04 #4 (`gap`, #119: "no page or command for the team")** | **holds, and only A does** | `gap` means "Leave it as legacy has it and open a backlog item" (run brief). Legacy has it as direct database work. The owner's decision split row 2 into `required` (who) and `gap`, and the `gap` part's own reason reads "no page **or command** for the team to create accounts: missing page (#119)". A is the only option that meets QR-19 without building the functionality the owner placed in the backlog. B and C assume hashing forces a tool (B: "the minimum hashing forces"). A shows it does not. |
| Briefing §5 assumption on Q-04 ("a command the team runs on the server; no page") and owner's table row 2 text ("the team uses a command on the server … the means is `convention`") | departs from the stated assumption | The assumption is recorded, not decided. The owner's later split made the missing command a `gap`. The two texts now pull in different directions. This is a question for the operator, not settled by any writer. |
| QR-19 (slow salted hash; exact compare) | holds only if the cost factor is always given | `gen_salt('bf')` defaults to 6 (pgcrypto docs), below OWASP's bcrypt minimum of 10. A's check constraint `LIKE '$2a$%'` cannot see the cost. Better: `password_hash ~ '^\$2a\$1[0-9]\$'`, or a SQL function `team_set_password(email, pw)` that fixes the cost. |
| QR-19 alongside future algorithm change | cost | The check constraint pins bcrypt. Moving to argon2id later means relaxing it. |
| Password exposure | real | Clear text in SQL text → `psql` history, server log on a failing statement (`log_min_error_statement` default `error`). A says so. A server-side SQL function does not remove it. |
| bcrypt 72-byte limit | real but minor | Same for all bcrypt. |
| S-04.04.01 #4, QR-17 (reference data creates no accounts) | holds | |
| S-04.01.04 #2 (`required`, row 11: unlock by setting the count to 0) | holds | Unchanged. |
| S-04.01.01 #2 (`required`: starts active, count 0) | holds | Defaults. |
| S-01.01.02 #1, #2 (`required`: sign-in trims and lower-cases what is typed) | holds | Sign-in side. A relies on the team's `lower(trim())` for storage; a check constraint would close it. |
| Economy | holds | Nothing built. |

##### B: CLI tool with argon2id (npm `argon2`)

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Rows 2-3 `required` (only the team) | holds | |
| **`gap` #119 (no page or command for the team)** | **fails the `gap` rule unless the owner says otherwise** | A command for the team is the functionality #119 asks for. B concedes `mark-inactive` and `unlock` are beyond economy, but treats `create`/`set-password` as forced. DR-08 A shows they are not. |
| QR-19 | holds | OWASP's argon2id minimum (19 MiB, t=2, p=1). |
| B's choice of the native npm `argon2` package "because `crypto.argon2`'s stability was not checked" | **weakened** | Checked: `crypto.argon2` was added in v24.7.0. The v26 docs give it no Stability line of its own (the module is Stable), and it runs on v26.13.0 with no experimental warning. The native module adds a compiler or prebuilt-binary dependency for no gain. The brief's "do not hand-write what a maintained library does" is met by the standard library. Encoding the PHC string is a small hand-written step either way (Node returns raw bytes). |
| `set-password` also sets `failed_logins = 0` | a behaviour change | In legacy, a changed password leaves a lockout in place (S-04.01.04: only a successful sign-in or the team's reset of the count clears it). Harmless and arguably helpful, but not asked for. A `not-carried-over` line if kept. |
| The team needs shell and Node on the server, as well as database access (Q-15 keeps SQL for seminars) | cost | Two access paths. |
| Memory: 19 MiB per verification | holds only with a bound on concurrent verifications | DR-12's per-client limit does not bound many clients. |
| S-04.01.04 #2 (`required` unlock by count 0) | holds | SQL still works. |

##### C: CLI tool with scrypt from `node:crypto`

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Rows 2-3 `required` | holds | |
| `gap` #119 | **fails the `gap` rule**, as for B | |
| QR-19 | holds | OWASP's scrypt parameters (N=2^17, r=8, p=1). |
| Memory 128 MiB per hash | **a real availability risk** | 128·N·r = 128 MiB, as C computes. Five sign-ins at once from different clients take 640 MiB. DR-12's per-client limit does not bound simultaneous clients. Sign-in is the unauthenticated entry point (QR-14 floor). C names "a small concurrency cap" but does not make it part of the option. Without it, the floor's "reports unhealthy … " and plain availability are at risk from a handful of requests. |
| `maxmem` above the 32 MiB default | holds | C sets 256 MiB. |
| C's case "no native dependency" | does not separate it | C says so itself. `crypto.argon2` is built in and not experimental in v26 (checked), so argon2id with no native module is available. OWASP ranks argon2id first and its memory cost is a sixth of C's. |
| Hand-written stored format and parser (about 40 lines) | economy cost | A PHC string is a standard format; Node gives raw bytes either way. |
| `--generate` prints a password once | holds | Printed to a terminal; acceptable. |
| S-04.01.01 #2, #4; QR-17 | holds | |

##### Findings, DR-08

1. The central point none of B or C considered: the owner made the team's missing page or command a `gap` (#119), and the `gap` rule says to leave it as legacy has it. A meets QR-19 inside the database and changes nothing for the team, so it is the only option consistent with that decision. Against it stand the briefing's own Q-04 assumption ("a command on the server") and the owner's row 2 text. The two owner-facing texts disagree, so this should be put to the operator as a `question`, not decided by taste. If the operator wants a command, B and C become admissible and #119 must be updated to say what remains `gap`.
2. On hashing: the fact both B and C left unchecked is now checked. `crypto.argon2` is built in and stable in Node 26. That removes B's reason for a native package and C's reason for scrypt. Whatever the means of account creation, argon2id via `node:crypto` dominates both hashes. Under A, bcrypt is fixed by pgcrypto, and verification in Node needs a bcrypt library or SQL `crypt()`.
3. C's 128 MiB per hash is an availability risk at the unauthenticated sign-in. It must carry a concurrency cap.
4. A's weak points are fixable inside the option: a fixed cost factor (SQL function, or a check on the cost digits) and a check on `email = lower(trim(email))`.

**Survives the attack:** **A**, if the operator confirms that #119's `gap` means the team keeps working by SQL, with a cost factor of at least 10 enforced by the database (a function or check) and the clear-text-in-SQL exposure documented for the team. **B**, only if the operator confirms that a command is wanted despite #119, it drops the commands nobody forced (`mark-inactive`, `unlock`) and the count reset in `set-password` unless asked, and it uses `node:crypto` argon2id instead of the native package. **C**, only under the same operator confirmation and with a cap on concurrent hashes. Even then it is dominated by B with `node:crypto` argon2id (lower memory, OWASP's first choice, no native module either).

## Appendix 3: as built

Appendix 1's risk that a password typed by the team reaches the server's log is now closed by the database as well as
by practice: the setup (`db/setup.ts`) sets every statement-logging setting off for the owner role, the role the team
works as, and the guide (`docs/team-guide.md`) turns it off for the session too. The decision and its summary are
unchanged.

## Change log

- Created with the design pull request.
- Revised after the reviewer's attack (docs/design-attack.md, F2, F6, F7).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
- Appendix 3 added: statement logging is off for the team's role (`docs/design-changes.md`, entry 4).
