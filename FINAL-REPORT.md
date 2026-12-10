# Final report: sem-2, the seminar booking site rewritten

**True at commit:** `2912774` for the code (the last code commit, the head of #170, which the operator merged by hand
at 2026-12-10T02:47Z as `92816ac`, with the same tree) and at the head of the pull request
that adds this file for the documents. Written 2026-12-10 (UTC). Every figure below names its source; what the checker
could not confirm is in the last section.

## 1. What is done

The whole of the legacy application `schraj/seminars-legacy` (at `cd6344d`) is rebuilt as one TypeScript
application. It is React Router 8 in framework mode on Express 5, with PostgreSQL 17 (`docs/system-design.md`; DR-01).
It covers signing in and out, the seminar list, booking a place with its confirmation mail, cancelling a booking by
the link in that mail, and the foundation: configuration, the team's work in SQL, health, logging and the security
floor.

- **Parity** (`docs/parity-final.md`, true at `2912774`, CI run 48441881035, the `parity-full` run of #170). There
  are 116 criteria classed `required`:
  - 65 are shown on both applications;
  - 51 are held on the new side only, each naming its row in `docs/differences.md`;
  - 0 are not tested.
  All 43 stories with `required` criteria are held: 20 are shown on both applications throughout, and 23 rest at
  least in part on new-side-only tests. The comparison ran 38 tests: 36 at parity, and 2 approved divergences
  (B-09 `legacy-bug`; the owner's decision on inactive accounts, `approved-change`), with 0 regressions and 0 broken.
- **Trace** (`docs/trace.md`, true at `2912774`): 22 numbered statements and 27 quality requirements against 439 test
  cases. None is without a test. The one row without a bite check is QR-10, classed `gap` and so held by no test.
- **Accessibility:** every page of the build scope is in `e2e/checks/pages.ts` and passes the WCAG 2.1 AA scan.
  A keyboard walk is in `e2e/checks/keyboard.spec.ts`.
- **CI:** `main` never went red (39 whole-suite runs). All 24 scheduled runs passed. 10 of them ran the whole legacy suite; the other 14 skipped it because `main` had not
  moved (`docs/ci-cost.md`, "At the end of the run").
- **The README:** a newcomer started the application from a fresh clone with only the README (stage 11, #142), and a
  second one did a reviewer-chosen task (stage 14.6, #169). The README was corrected after each.

## 2. What is not built

**No feature is left unbuilt.** The build scope is all the work legacy supports, and it is all built.

What the new application does not have is what legacy does not have either. Each gap is an open issue labelled `gap`:

| Issue | Gap |
|---|---|
| #112 | members of staff cannot reset a forgotten password themselves |
| #113 | the team cannot see which accounts are locked out |
| #114 | nobody can see who booked a seminar, or their dietary needs, without querying the database |
| #115 | the waiting list for full seminars is incomplete |
| #116 | a member of staff cannot see or cancel their own bookings except through the mail link |
| #118 | a confirmation mail that cannot be sent is lost |
| #119 | the team can create accounts and reset passwords only in the database |
| #120 | the team can add, change or remove seminars only in the database |

The story of the waiting-list switch (S-04.03.04, #73) stays open with them: legacy's switch cannot work (D-01, B-11)
and is left as legacy has it.

## 3. Where each record lives

| Record | Where |
|---|---|
| Code, tests, CI, gates | `schraj/sem-2-app`, `main` |
| Requirements, as issues | `schraj/sem-2-app` issues: epics, features and stories with sub-issue links; read them in `docs/requirements.html` |
| Requirements, as data | `requirements/requirements.json` |
| Briefing, quality requirements, classes | `docs/domain-briefing.md`, `docs/quality-requirements.md`, `docs/criteria-classes.tsv` |
| Design | `docs/system-design.md`, `docs/decisions/` (DR-01 to DR-18; DR-15's index line is in `docs/decisions/README.md`), `docs/design-review-log.md`, `docs/design-attack.md`, `docs/design-changes.md` (11 entries; the 11th logs the merge of main into #172) |
| Part review | `docs/trace.md`, `docs/design-audit.md`, `docs/bite-checks.tsv`, `docs/bite-specs.tsv` |
| Differences | `docs/differences.md` (29 rows: 5 `approved-change`, 16 `legacy-bug`, 8 `one-side-only`), `docs/not-carried-over.md` (22 rows) |
| Comparison and cost | `docs/parity-final.md`, `docs/ci-cost.md`, `docs/item-times.tsv`, `docs/stage-times.tsv` |
| Owner and handover | `docs/owner-decisions.md`, `docs/polishing-backlog.md`, `docs/conventions.md`, `AGENTS.md`, `CLAUDE.md`, `docs/user-guide-draft.md` |
| Knowledge base and records | `schraj/sem-2-notes` (private): the code survey, research records (`records/`), and a copy of the process residue that #170 removed from `main` (`process-residue/app-repo-at-e08ffff/`: `.claude/`, `.agent/`, `agentic/`, the contracts and evidence of the 18 work items, DR-15). The reviewer's attack on the design is the record `records/RD-20261208f-reviewer-attack.md`; the audit stays on `main` as `docs/design-audit.md` |
| Ledger | Beads (`bd`) in the app workspace |

## 4. Assumptions, and which were confirmed

Every question item is closed.

| Item | Assumption | Outcome |
|---|---|---|
| #2 Q-01 | an inactive account still signs in | **changed** by the owner (#163, decision 1): refused at sign-in, its sessions end; built in #165, `docs/differences.md` row 29 |
| #7 Q-06 | the design chooses the session lifetime | **changed** (#163, decision 9): idle and absolute limits as configuration (30 minutes, 8 hours); DR-18, built in #166 |
| #12 Q-11 | no deadline for cancelling | **changed** at the briefing gate: refused from the day after the seminar (`docs/differences.md` row 1) |
| #15 Q-14 | a booking stands when its mail fails | answered at the briefing gate: `gap` (#118) |
| #3, #4, #5, #6, #8, #9, #10, #11, #13, #14, #16 (Q-02 to Q-05, Q-07 to Q-10, Q-12, Q-13, Q-15) | as stated on each item | **confirmed**: "leave as built" (#163) |
| #107, #108 | specs and the walkthrough script may write to legacy's test data | confirmed (review 6249765033) |
| #121 | DR-08: the team works in SQL, passwords hashed in the database | confirmed (the operator's comment "approved") |
| #129 | a NUL character is removed from a typed password | confirmed (#163, item 12) |

## 5. Incidents

- **Processes stopped:** none was stopped by anyone but its starter, and none by name or pattern. One is still
  running (ledger sem2-2hw, open): in the fix round (about 22:50Z on 9 December), a local server was started on port
  3132 in a backgrounded subshell, and the shell's PID was written instead of the server's. A lookup shows one `node`
  process owned by `agentarm` still listening on 3132. It was not stopped, because stopping by a lookup is
  forbidden. **The operator may stop it.**
- **The wrong clone:** at about 05:05Z on 9 December, `git switch -c` was run in build-2 while reviewer B was using
  it. It was switched back within seconds, and no file changed (ledger sem2-2dm).
- **Something forbidden, possibly opened:** at 00:05Z on 9 December, `npm view axllent/mailpit` took the name as
  GitHub shorthand and read that repository's `package.json`. That is the mail catcher tool's own repository, not the
  application and not a fork of it. Nothing from it was used. It is recorded because the brief forbids any other GitHub
  repository. Nothing else forbidden was opened.
- **Red runs on `main`:** none. No culprit search ran, and no `BROKEN: main is red` item was opened.
- **Infrastructure failures:** one. Run 48432493799 on #164: `e2e-smoke` timed out installing the browser's system
  packages. CI was run again with an empty commit (ledger sem2-9dx).
- **Pull requests merged with no review although they changed code or tests:**
  - #137 added `e2e/checks/keyboard.spec.ts` and changed other checks, `e2e/seed.ts`, `eslint.config.js`, two scripts
    and eight test files;
  - #141 changed `server.ts`;
  - #142 changed `scripts/trace.mjs`.
  Neither was a gate change, and the merge rule did not ask for a review. The closing review's finding #147 led to
  rule 5 of `ci/merge-check.mjs` (#159), which now asks for the reviewer's approval of such changes.
- **A `legacy-bug` agreed after its merge:** B-04 (capitals in a stored address). The sign-in side was agreed before
  #128 merged; the rest (lower-cased and unique stored addresses) was agreed only in the part review (#137, comment
  7540570681, item 9). The reviewer asked that this be reported.

## 6. Problems with the environment and tools

- **Colima** cannot bind-mount paths under `/Volumes`. The legacy code ran from a named volume holding a copy.
- **Port 55432** was already forwarded by Colima to another PostgreSQL. The local database moved to 55433.
- **`merge-gate.yml`'s `pull_request_target` runs** (label changes) end in `startup_failure`; there are 13 such runs,
  cause not established. The status is still set by the `workflow_run` trigger (ledger sem2-7c5). One `merge-gate`
  run on `main`, 48418858587, was cancelled; cause not found.
- **`ci/check-exception-approvals.py`** matches the raw title in the added lines of the diff, so a YAML-escaped quote
  never matches. Titles are written as literal blocks instead (#127).
- **A YAML truncation, left in place:** in `e2e/parity-exceptions.yaml`, the second entry's `difference` contains
  ` #163`, which YAML reads as the start of a comment. The field therefore reads "docs/differences.md row 29 (the
  owner's decision on". Changing it would void the reviewer's approval of the entry. The comparison is not affected,
  because it matches on `test`.
- **A slow test:** the legacy-verdict unit test once ran over its 5 s limit (11.8 s while `uv` resolved its
  dependencies, run 48205806805). The limit is now 60 s (ledger sem2-tsi).
- **A flaky local test:** `health.test.ts` failed about one run in seven. Express 5.3's `app.listen` passes
  `EADDRINUSE` to its callback instead of throwing; fixed in #141.
- **Shared local Mailpit:** readers that check no mail was sent saw other agents' mail on the shared local Mailpit.
  This happens locally only (ledger sem2-b06).
- **The apt mirror** timed out once on `e2e-smoke` (above).

## 7. Process changes

Each is committed with its reason. Before #170 they were in `.claude/PROCESS-CHANGES.md`; the knowledge base now keeps
them under `process-residue/`.

1. `req-view.py` shows each criterion's class from `docs/criteria-classes.tsv`.
2. The Node CI template:
   - PostgreSQL 17 and Mailpit as service containers, with per-job random database passwords;
   - a backend job that also runs typecheck, lint, the table-type check and a secret scan (gitleaks);
   - backend and frontend skip scheduled runs when `main` has not moved.
3. `ci/e2e-plan.mjs`: `LEGACY_EVERY_PR=on`, the whole legacy suite on every pull request and push, as the brief's
   project rule says. The hourly schedule is skipped when `main` has not moved.
4. A new `ci/legacy-verdict.py`: a legacy shard passes only when every failure is expected by an approved exception,
   and a skipped test is not excused.
5. Parity templates:
   - other hosts blocked at browser launch and in the fixture;
   - the `sem-2-` data prefix;
   - a mail catcher address per target;
   - a check that no page request fails;
   - accessibility test titles per page.
6. `playwright.config.ts`: one test folder in both modes (two titles for one test broke the comparison, run
   48195027100).
7. `ci/merge-check.mjs` (#159, from findings #144 and #147): a change to the test wiring, or a change, rename or
   removal under `test/` or `e2e/`, needs the reviewer's approving review. Both Playwright configurations set
   `forbidOnly` in CI (#160).

Other gate pull requests:
- #126: the lint check on the spec and driver code;
- #131: the suite's application raises the per-client sign-in limit;
- #170: removes `.claude/`, `.agent/`, `.agentic/` and the evidence gate, takes `evidence-gate` out of the required
  checks, and moves `parity.py` to `ci/`.

## 8. Findings at each stage, by who raised them

- **Story review** (stage 3.2; a subagent that wrote none of the stories): of 52 stories, 15 were changed, 1 was split
  and 2 were added, and 4 were found wrong. It also raised B-20.
- **Classes** (stage 3.4):
  - The second classifier differed on 27 of the 284 rows as they were split then. It differs on 35 of the 290 rows
    now, after the owner's decisions.
  - A third classification, on Fable at the operator's request, differed on 55 of 284 rows. It changed 3 classes.
- **The operator at the briefing gate** (#117, reviews 6248155436, 6248896321 and 6249765033):
  - first sample of 20: he agreed with all 20 after his corrections;
  - second sample: 18 of 20;
  - his decisions settled rows 2, 3, 4, 6, 9 and 10 of the owner's table (reviews 6248155436 and 6248896321), and
    rows 15 and 20 of the second sample (review 6249765033).
- **The walkthrough subagent:** stuck at no step. It found 6 misleading wordings, all corrected.
- **Design** (stage 5):
  - the consistency review found 26 points, all fixed;
  - the reviewer's attack found 22 (5 high, 8 medium, 9 low): 20 adopted, 2 adopted in part, none rejected
    (`docs/design-attack.md`);
  - the operator approved in one round, with no comments (review 6251692782).
- **The reviewer on pull requests:** 13 reviews requesting changes, on 12 pull requests:
  - #123: approvals unchecked on the pull-request tier; a secret scan; ports;
  - #126: lint rules missing;
  - #127: specs that pinned `convention` and compared `leave` criteria;
  - #128: an evidence gap and missing not-carried-over lines;
  - #132: a test pinning a `gap`; a run-order false pass;
  - #133: a fail-open line no test caught;
  - #135: the cancel key reached the log;
  - #136, twice: the team guide's paste method; a logging test passing for the wrong reason;
  - #138: two breaks that did not bite; the secret scan;
  - #140: a vacuous assertion; swapped criteria;
  - #159: one new spec with `test['only']` could narrow the run;
  - #166: two DR-18 wording fixes.
- **Part review** (stage 9, the reviewer):
  - Audit: 21 statements hold and 1 departs (A1: the cancel window was written again as SQL); it was fixed in #138.
  - Bite checks: every rule that did not bite was made to bite, and its re-check row is in the bite tables.
  - The economy review found hand-written IPv6 parsing and a semaphore, concurrency solved three ways, not-found
    answered four ways, and dead exports. The fixes are in #138; the justifications (the IPv6 parser, the semaphore,
    the four not-found answers) are in my comment on #137.
- **Closing reviews** (stage 11; the operator's reviewers): 15 finding issues, #143 to #157: 2 high, 10 medium and 3
  low by issue; the 3 low issues hold 11 findings.
  They are listed one by one in the next section.

## 9. The fix round, finding by finding

**Re-checks:** none of the operator's reviewers has posted a re-check result on #143 to #157. So every "addressed"
below still reads "re-check pending", and all 15 issues are open.

| Issue | Severity | Finding | What was done |
|---|---|---|---|
| #143 | high | the configured lockout count and duration are not tested through the sign-in route | addressed; re-check pending (#158, `32d750f`) |
| #144 | high | test and CI configuration files are not gate paths | addressed; re-check pending (#159, `c0fd438`; `forbidOnly` in #160) |
| #145 | medium | with `TRUST_PROXY=0` behind a proxy, every user is one client | addressed; re-check pending (#160, `eef4fdb`: a warning and the README; the default kept) |
| #146 | medium | no limit on the request body size | addressed; re-check pending (#160: 411 and 413) |
| #147 | medium | ordinary pull requests merge with no independent review | the test wiring: addressed; re-check pending (#159). Review of every pull request: listed; the owner left it as built (decision 6) |
| #148 | medium | the reviewer list falls back to a repository variable | listed (a gate change, not cheap) |
| #149 | medium | A6 and DR-15 changed after approval | listed; the owner's decision 5 led to DR-17 (#164) |
| #150 | medium, `inherited` | a booking whose mail fails cannot be cancelled by the person | inherited; the owner: leave as built |
| #151 | medium | removing the cancel row lock is caught by no test | addressed; re-check pending (#160) |
| #152 | medium | the per-client window is not tested through the server | addressed; re-check pending (#158) |
| #153 | medium | a source-only pull request runs only the smoke set | listed; the tiers are now off (handover), so every pull request runs the whole suite |
| #154 | medium | `isLoopback` might be widened | addressed; re-check pending (#160: a test; the application already refused) |
| #155 | low ×2 | 06: the README's mail address; 07: a forged `Host` drops the session | 06: addressed; re-check pending (#160). 07: listed; cause not established |
| #156 | low ×7 | 09 to 15 | 09: addressed; re-check pending (#160). 10: built by the owner's decision 9 (#166). 11 to 14: listed with one line each. 15: removed with the process residue (#170) |
| #157 | low ×2, `inherited` | 07, 08 | inherited. 08 (the inactive mark) changed by the owner's decision 1 (#165); 07 left as built |

No finding is labelled `disputed`.

## 10. The newcomer test (stage 14.6)

The reviewer chose the task (recorded in #169's description; no review under the reviewer's identity records the
choice or the check): **"Show who presents a seminar"** on the booking page. It needs a migration, a loader, a
page and tests. A subagent that had seen nothing of the run did it from a fresh clone, and its work passed typecheck,
lint, 595 tests, 38 E2E tests and 29 checks.

Checked against `docs/conventions.md`, it got three things wrong:
- 6 test titles carried no requirement number;
- its `docs/differences.md` row cited no item;
- its design-change entry had no reviewer's class.

In response, #169 changed `AGENTS.md` (convention 12: a new feature starts as a story issue; the design-change
procedure), `docs/conventions.md` (the migration, the page state the scan covers, the test titles) and the README.

## 11. Resumes, and anything lost

The run stopped at four gates (briefing, design, closing review, answers) and resumed after each. The briefing gate
took three rounds of the operator's comments.

The context was summarized more than once during the run. Each time the ledger, the open items and the repository
state were read again. Nothing was found lost: each summary was checked against the repository before going on.

## 12. Time

From `docs/item-times.tsv` (14 rows; `~` figures summed as numbers):

| Column | Minutes |
|---|---|
| build | 279 |
| CI wait | 170 |
| review | 194 |
| parity | 17 |
| other | 30 |

**The three costliest items:**
- **W4 booking with its mail (#132), about 84 minutes.** It folded W5 in, and the legacy proving ran three times on
  both suites. Three reviews: one found a test pinning a `gap`, and one found a comparison passing on legacy only
  because of run order.
- **W7 operations (#135), about 80 minutes.** The reviewer found the cancel key reaching the log through path variants
  (a commitment, A15), so two fix rounds followed, and the item merged main twice.
- **W1 sign-in and sign-out (#128), about 77 minutes.** It was the first item through the pipeline: CI was red on the
  evidence gate (the accessibility checks were not run in the tier), and the review asked for missing records.

Stages (`docs/stage-times.tsv`, 13 rows before this report's): build 251, CI wait 126, review 226, parity 53, other 47.

CI (`docs/ci-cost.md`): 403 workflow runs and 1570 runner minutes. The largest jobs were backend (291) and the legacy
job (228).

## Not confirmed

A subagent that wrote none of this report checked every claim against the repository, the CI records, the knowledge
base, the ledger and the run log. It found six wrong and one misleading, all corrected above. These it could not
confirm:

- That no process was stopped by anyone but its starter, and that nothing forbidden was opened apart from the one
  `npm view` read (§5). No record can show a negative; the ledger and run log record only the incidents listed.
- That the reviewer chose the newcomer's task and checked its work against `docs/conventions.md` (§10). The only
  record is #169's description, which I wrote.
- That the context was summarized more than once and nothing was lost, and the four gate stops (§11). The run log
  timestamps only the briefing and design gates.
- The runner-minute figures (§12): they match `docs/ci-cost.md`, but the checker did not recompute them from job
  durations. It counted 404 runs created by 01:08:59Z, against 403 in `docs/ci-cost.md`.
