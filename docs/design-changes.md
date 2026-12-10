# Design changes after approval

One entry for every change to `docs/system-design.md` or `docs/decisions/` after the operator's approving review,
written in the same commit as the change. Each entry's heading names the commit by its seven-character id, in backticks, and has the
lines below; the reviewer, not the author, gives the class.

```
### <n>. `<seven-character commit id>`: <what changed>   (written as a level-2 heading)

- **Approved:** "<the approved text, quoted>"
- **Built now:** <what the code does, with file and line>
- **Why, and who found it:** <reason>
- **Sections changed:** <§n, An, DR-nn>
- **Reviewer's class:** `same|stronger|weaker` (PR #<n> review <id>)
```

## 1. `20c4ed1`: the decision records' status lines say approved

- **Approved:** "- **Status:** proposed in the design pull request; not yet reviewed by the operator." (every record,
  DR-01 to DR-16, as approved in #122)
- **Built now:** each record's status line reads "approved by the operator in the design pull request #122 (review
  6251692782)", and its change log says so (`docs/decisions/DR-01-application-shape.md:3` and the same line in each).
- **Why, and who found it:** the operator approved #122 (review 6251692782); the status line is one of the parts of an
  approved record that may change, with an entry in its change log. Found by the builder at the start of the scaffold.
  No decision or summary changed.
- **Sections changed:** DR-01, DR-02, DR-03, DR-04, DR-05, DR-06, DR-07, DR-08, DR-09, DR-10, DR-11, DR-12, DR-13, DR-14,
  DR-15, DR-16 (status lines and change logs only)
- **Reviewer's class:** `same` (PR #123 review 6252062573)

## 2. `e3082ac`: build and local-run details as built (§9, §6.3)

- **Approved:** §9: "one npm package (Node 26, TypeScript 7). `npm run build` (`react-router build`), `npm start` (`node
  server.js` serving the build)"; "the gates are the skill's, installed unchanged. The template's change of database and
  mail catcher is listed under \"Process changes\""; "`compose.yaml` and CI create both" (the database roles). §6.3
  listed only the server's variables.
- **Built now:** TypeScript 6.0.3 (`package.json`); `npm start` runs `node server.ts` (`package.json`, `server.ts:1`);
  `npm run db:setup` (`db/setup.ts`) creates the two roles and the database from `ADMIN_DATABASE_URL`,
  `OWNER_DATABASE_URL` and `DATABASE_URL`, used by the README's local run and by CI (`.github/workflows/ci.yml`, job
  `backend`; `ci/start-app.sh`); the commands in `db/` connect with `OWNER_DATABASE_URL` (`db/owner.ts`); the legacy job
  judges each shard with `ci/legacy-verdict.py`. The library list now also names `@react-router/node`, `react-dom`,
  `@react-router/dev` and `vite`, which the approved choice of React Router's framework mode (DR-01) brings with it.
- **Why, and who found it:** found by the builder while scaffolding. typescript-eslint 8 supports TypeScript up to 6.0
  only, because TypeScript 7 has no JavaScript interface for tools (the package holds the native compiler and a version
  file); TypeScript 6.0 has the Temporal types DR-11 needs (`lib.esnext.temporal.d.ts`), so DR-11 holds. Node 26 runs
  `server.ts` as written, so no separate compile step is needed. Colima on this machine cannot mount the working area
  into a container, so a database start-up script inside `compose.yaml` was replaced by a command that works the same
  everywhere. The legacy verdict is needed because specs of fixed defects and approved changes fail on legacy by design
  (the parity contract), while the brief asks that every legacy shard report success. No statement and no decision
  changed.
- **Sections changed:** §9, §6.3
- **Reviewer's class:** `same` (PR #123 review 6252062573)

## 3. `0babffd`: the document as built: status line, §5, §6.1, A6, DR-15 and DR-10 appendices

- **Approved:** status line: "proposed for the design gate; not yet approved." §5: the per-client limit's table
  "created by rate-limiter-flexible's PostgreSQL store under a name the migration fixes (DR-12)". §6.1: the cancel row
  shows "the confirmation question, or the not-found message"; a row "`/assets/…`, `/pico.min.css`"; a row "test only:
  `/__test/accounts`, `/__test/seminars`, `/__test/bookings` … create test data"; no row for other addresses. A6: "For
  each stored booking exactly one attempt is made to send one mail". DR-15's summary: test-only routes create "an
  account, a seminar, a booking with its confirmation mail, each carrying the spec's own name prefix". DR-10's summary:
  "a time limit of 10 seconds is set".
- **Built now:** the first migration creates the per-client table and the store is told it exists
  (`db/migrations/0001_schema.ts:93-100`, `app/services/client-limit.ts:33-34`). The stylesheet is served from
  `/assets/` under a hashed name (`app/root.tsx:8-10`). The cancel page also shows the date-passed message
  (`app/routes/cancel.tsx`, A5). Other addresses get the not-found page with 404 (`app/routes.ts:12`,
  `app/routes/not-found.tsx`); a request line that is not a path, or cannot be decoded, gets 400 (`server.ts`). One
  test-only route, `/__test/bookings`, stores a booking with no checks and no mail (`app/test-routes.ts:18-34`,
  `app/services/test-data.ts:12-51`); A6 now says such a booking sends no mail. The relay's 10 seconds apply to each
  step (`app/services/mail.ts:27-29`); DR-10 and DR-15 gain an appendix saying so, their decisions and summaries unchanged.
- **Why, and who found it:** the part review's audit, by the reviewer (PR #137, comment 7540570681, items 3, 5, 6 and
  10). The document had not followed what was built; the guard on the test routes (A14, a commitment) is unchanged, and
  fewer test routes leave less to guard.
- **Sections changed:** §5, §6.1, A6, DR-15, DR-10 (status line, appendices and change logs)
- **Reviewer's class:** `same` (PR #139 review 6254642154)

## 4. `320e853`: the document as built: §8 headers, §12 statement logging, DR-08 appendix

- **Approved:** §8, Headers: "CSP (`default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self' data:;
  frame-ancestors 'none'; form-action 'self'; base-uri 'none'`), `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: same-origin`; HSTS and upgrade only on HTTPS". §12: "`docs/team-guide.md` turns statement logging
  off for the team's session; the team's practice is the only check". DR-08, appendix 1: "The team must be told to
  avoid this; nothing enforces it."
- **Built now:** the CSP also has `object-src 'none'`, and the other headers helmet sets are stated one by one
  (`server.ts:46-77`). The database setup switches every statement-logging setting off for the owner role
  (`db/setup.ts:44-57`), and a test checks it (`test/integration/team-guide.test.ts`, the DR-08 test of the team's
  session). DR-08 gains an appendix saying so; its decision and summary are unchanged.
- **Why, and who found it:** the part review's audit, by the reviewer (PR #137, comment 7540570681, items 4 and 5). Both
  add protection that the approved text did not ask for.
- **Sections changed:** §8, §12, DR-08 (appendix and change log)
- **Reviewer's class:** `stronger` (PR #139 review 6254642154)

## 5. `368f728`, `3482bd3`: DR-17 replaces DR-15 (the seed and the one test-only booking route)

- **Approved:** DR-15's summary: "Test-only routes create what a spec needs on the new side (an account, a seminar, a
  booking with its confirmation mail), each carrying the spec's own name prefix." §18: "DR-15 Seed and test routes never
  in production | access: nobody creates accounts through the site".
- **Built now:** one route, `POST /__test/bookings` (`app/test-routes.ts:18-34`), stores a booking of a seeded account
  on an offered seminar with no checks and no mail (`app/services/test-data.ts`), mounted only in test mode
  (`server.ts`, A14). DR-17 records this as the decision; DR-15's status line names its replacement; the decisions
  table, §6.1, A6 and §18 name DR-17. DR-17's status is "not reviewed by the operator".
- **Why, and who found it:** the closing review (#149, review-claude-05) found that an appendix had been added where a
  changed decision needs a new record; the operator asked for DR-17 on #163 (decision 5) and accepted A6's sentence.
- **Sections changed:** DR-15 (status line, change log), DR-17 (new), the decisions table, §6.1, A6, §18
- **Reviewer's class:** `same` (PR #164 review 6271230792)

## 6. `c33e91f`: an account marked inactive is refused at sign-in, and its sessions end (A3, A8)

- **Approved:** A3: "The order: the per-client limit (A12); no such account: refused; … The account's active mark is
  not read." A8: "a session whose account no longer exists is ended."
- **Built now:** sign-in refuses an account marked inactive as it refuses an unknown address, with no password checked
  against it and its count unchanged (`app/services/accounts.ts`, `signIn`). `findAccount` returns no account for
  an inactive one, so the request middleware ends its session at the next request (`app/services/accounts.ts`,
  `app/middleware.ts:76-82`). A3 and A8 say so; the requirements table, the data-model diagram and the assumptions
  list follow.
- **Why, and who found it:** the owner's answer on #163 (decision 1, an approved change, `docs/differences.md` row 29),
  on Q-01 (#2) and the closing review's review-claude-08 (#157).
- **Sections changed:** A3, A8, §2 (the requirements table), §5 (the data model), the assumptions list
- **Reviewer's class:** `stronger` (PR #165 review 6271220011)

## 7. `4be568c`: the merge of main into #164, joining entries 5 and 6

- **Approved:** as entries 5 and 6 quote them; this merge adds no wording of its own.
- **Built now:** `docs/system-design.md` holds both changes: DR-17 in the decisions table, §6.1, A6 and §18 (entry 5),
  and the inactive account in A3, A8, §2, §5 and the assumptions list (entry 6). Git joined them without a conflict in
  that file; the only conflict, in this log, kept both entries.
- **Why, and who found it:** the branch had to be brought up to date with `main` after #165 merged; the design-change
  check counts a merge that takes changes from both sides of one design file as a change of its own.
- **Sections changed:** A3, A6, A8, §2, §5, §6.1, §18, the decisions table, the assumptions list
- **Reviewer's class:** `same` (PR #164 review 6271333772)

## 8. `126fc32`, `523ddc8`, `ca201e7`: a session's idle time and absolute limit as configuration; a new form token at sign-in (DR-18)

- **Approved:** A8: "A session expires after its idle time (DR-06)." DR-06's summary: "Sessions last 8 hours from the
  last request". A10: "a missing or wrong token changes nothing and shows the page again with a fresh token." §5:
  "`sessions (id text PK, data jsonb, expires_at timestamptz)` (DR-06)".
- **Built now:** a session ends after `SESSION_IDLE_MINUTES` without a request (default 30) and at the latest
  `SESSION_MAX_HOURS` after it was created (default 8); a request moves its end on, never past that limit
  (`app/services/sessions.ts`, `readData`; `app/config.ts`). Migration 0002 adds `sessions.created_at`. Signing in sends
  a new form token cookie with the new session (`app/routes/sign-in.tsx`, `action`). A cookie the page sets wins over
  the request checks' cleared one (`app/middleware.ts`, `addCookies`), so a sign-in from a browser whose session ended
  after the sign-in page was opened signs in. DR-18 (new, not reviewed by the operator) records the decision and the
  defaults' sources; DR-06's status line names it; A8, A10, §5, §6.3, §8, the decisions table, §18 and the assumptions
  list follow.
- **Why, and who found it:** the owner's answer on #163 (decision 9), on Q-06 (#7): "an idle time and an absolute limit,
  both server configuration, with best-practice defaults and the source of the defaults named. Renew the form token at
  sign-in."
- **Sections changed:** A8, A10, §5, §6.3, §8, §16, §18, the decisions table, DR-06 (status line, change log), DR-18 (new)
- **Reviewer's class:** `stronger` (PR #166 review 6271412390)

## 9. `02fcaf1`: DR-15 leaves `docs/decisions/`, with an index line

- **Approved:** DR-15 as a file in `docs/decisions/`; §3's row 7: "[DR-17](…), replacing [DR-15](decisions/DR-15-test-data.md)".
- **Built now:** DR-15, replaced by DR-17 (entry 5), is removed from `docs/decisions/` at the handover, as superseded
  records are. `docs/decisions/README.md` indexes every record and says where DR-15 can still be read
  (`git show e08ffff:docs/decisions/DR-15-test-data.md`). §3's row 7 and DR-17's Replaces line and appendix point to the
  index. No decision, summary or statement changes.
- **Why, and who found it:** the handover's removal of process residue, which includes superseded decision records with
  an index line kept for each.
- **Sections changed:** §3 (the decisions table), DR-15 (removed), DR-17 (Replaces line, appendix, change log), the index of decision records (new)
- **Reviewer's class:** `same` (PR #170 review 6271825227)

## 10. `20e5879`: the assumptions the owner confirmed, and #121 answered

- **Approved:** §16 listed each assumption with its question item; §18's DR-08 row read "access, secrets (#121 open)".
- **Built now:** each assumption the owner left as built on #163 says "confirmed by the owner on #163 (left as built)";
  the two he changed were already struck through (Q-01, Q-06). §18 says #121 was answered (it closed on 8 December).
  No statement, decision or commitment changes.
- **Why, and who found it:** the answers round; the stale "#121 open" was found by the subagent that gathered the facts
  for the final report.
- **Sections changed:** §16, §18
- **Reviewer's class:** `same` (PR #172 review 6272089037)

## 11. `8af764a`: the merge of main into #172, after #170 was squashed into `92816ac`

- **Approved:** the design as entries 9 and 10 leave it.
- **Built now:** the same. #170 merged as one squashed commit, `92816ac`, whose tree is the tree of `2912774`, the head
  this branch was built on, so the merge brings in no change to the design (`git diff 8af764a^1 8af764a` is empty).
  The check counts it because the squash's commit is new to this branch.
- **Why, and who found it:** the operator merged #170 by hand as a squash; `ci/design-change-check.mjs` named the merge.
- **Sections changed:** DR-15 (removed by entry 9), §16, §18 (entry 10); nothing beyond them
- **Reviewer's class:** `same` (PR #172 review 6272936935)
