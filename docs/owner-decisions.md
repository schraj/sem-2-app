# Decisions for the owner

What the owner should decide, in one ranked list. It draws on:
- the open `question` items;
- the `req:question` items that bear on the build scope;
- the owner's-table items not yet answered (`docs/domain-briefing.md` §4);
- the closing reviews' `inherited` findings, and those not fixed in the fix round;
- the changes to commitments since the design was approved, which the operator asked for on #149.

No finding was `disputed`, and no `design-change` item is open.

Each entry gives the question in one sentence, what was built, and what the other answer would cost. The first ten are
**marked as worth your time**: a wrong answer there touches access, data, what is sent, or how the repository is
governed, and grows dearer with each change built on it. The rest can wait, or a default you would accept was chosen.
Answer on the item named, or on the `answers-round` issue.

True at commit: 6581f0a (main, after the fix round) for the list; the answers section at the commit that adds it.

## The owner's answers (#163, 9 December 2026)

The owner answered every item on #163. What was done with each:

| # | Answer | What was done |
|---|---|---|
| 1 | Refuse an inactive account at sign-in, and end any session it already has at its next request; an approved change | Built in #165: A3 and A8 changed (`docs/design-changes.md` entry 6, classed `stronger` by the reviewer); `docs/differences.md` row 29; the parity exception for the one spec legacy fails; the team guide says how to mark an account active again. Q-01 (#2) closed |
| 2–4 | Leave as built | Nothing changed; items closed |
| 5 | A6's added sentence accepted; write DR-17 to replace DR-15, status "not reviewed by the operator" | DR-17 written in #164 (entry 5, classed `same`); DR-15's status line names it |
| 6 | No change in this run | Nothing changed |
| 7, 8 | Leave as built | Nothing changed; items closed |
| 9 | An idle time and an absolute limit, both server configuration, with best-practice defaults and their source named; the form token renewed at sign-in; a new decision record "not reviewed by the operator"; list the change to A8 | Built in #166: DR-18 (defaults 30 minutes idle and 8 hours absolute, from the OWASP Session Management Cheat Sheet, within NIST SP 800-63B-4 AAL2); entry 8, classed `stronger`. The change to A8 is listed below. Q-06 (#7) closed |
| 10–23 | Leave as built | Nothing changed; items closed |

**The change to A8, for the operator** (a commitment; `docs/design-changes.md` entries 6 and 8):
- Approved: "a session whose account no longer exists is ended. A session expires after its idle time (DR-06)."
- Now: "a session whose account no longer exists or is marked inactive is ended at its next request. A session ends
  after its idle time without a request, and at the latest its absolute limit after it was created, however active;
  both are the server's configuration (DR-18), and a request never moves a session's end past that limit."
- A10 also gains: "Signing in gives the browser a new token, so a token from before sign-in changes nothing after it
  (DR-18)."

DR-17 and DR-18 carry the status "not reviewed by the operator" until he reviews them.

## Marked: worth your time

### 1. Should an account marked inactive be refused at sign-in?

- **Items:** Q-01 (#2); owner's table #1; finding review-claude-08 (#157, inherited).
- **What was built:** as in legacy, the inactive mark has no effect. An inactive account signs in and books like any other (S-01.01.07, `required`, compared on both applications). Nothing in the application ends an account's sessions.
- **The other answer:** one condition in the sign-in check (`app/services/accounts.ts`), a changed parity spec, and an `approved-change` difference. To end the sessions of an account the team marks inactive, the sessions would also need a check on each request (A8). About two hours with the tests.

### 2. Should a booking be cancellable by whoever holds its link, without signing in?

- **Items:** Q-08 (#9); owner's table #7.
- **What was built:** as in legacy, the link alone cancels.
  - The link now carries a key that cannot be guessed (256 random bits, stored hashed: DR-07). Legacy's link used the booking's number (B-10, a `legacy-bug` fix).
  - The person confirms on a page before the booking is cancelled.
- **The other answer:** cancelling only when signed in as the booker. That means a sign-in step on the cancel page, checking that the account matches, and changes to A5 (a commitment), DR-07 and three parity specs. About half a day, plus a new decision record.

### 3. What should happen to a booking whose confirmation mail could not be sent?

- **Items:** finding review-claude-06 (#150, inherited); Q-14, answered `gap`; backlog #118.
- **What was built:**
  - As you decided at the briefing gate, the booking stands and the page says the mail could not be sent. There is no retry.
  - The reviewer points out a consequence larger than in legacy. The cancel key exists only in the mail (the database holds its hash), so the person can never cancel that booking. Only the team can, by SQL.
- **The other answer:** an outbox that keeps unsent mail and retries it (the fix #118 describes). Or the smaller step: a way for the team to send a new link (a new key replaces the hash). The outbox is about a day, with a new decision record. The resend step is about half a day.

### 4. Is the required lockout acceptable when anyone who knows an address can keep that account locked?

- **Items:** finding review-claude-07 (#157, inherited); Q-02 (#3); Q-07 (#8); owner's table #11.
- **What was built:**
  - The organisation's figures, kept exactly: five wrong passwords lock the account for 15 minutes.
  - The per-client limit (20 failures in 15 minutes) slows one client, but one client can still keep four accounts locked indefinitely.
  - The locked person is told nothing beyond the usual refusal (Q-02). The team unlocks an account in the database (`docs/team-guide.md`).
- **The other answer:** any of these changes a `required` value or message, so it is your call:
  - a lock per account and client instead of per account;
  - a longer window with a CAPTCHA;
  - telling the person they are locked.

  Each is a few hours, plus a design change to A3 (a commitment).

### 5. Changes to the wording of commitments since your approving review (you asked on #149)

Every change since review 6251692782 to a statement or decision marked as a commitment in §18 of the design. Whatever
class the reviewer gave a change, it is listed here. Nothing was undone.

| Commitment | Approved wording | Wording now | Entry in `docs/design-changes.md` | Reviewer's class |
|---|---|---|---|---|
| A6 The confirmation mail | "For each stored booking exactly one attempt is made to send one mail, … Every absolute link the application writes is built from the configured site address, never from anything in the request. When sending fails, …" | The same, with one sentence added after the link sentence: "A booking stored by the test-only route (A14, DR-15) is setup, not a booking made by a person: no mail is sent for it." | 3 (`0babffd`) | `same` (PR #139 review 6254642154) |
| DR-15 Seed and test routes never in production | Status: "proposed in the design pull request; not yet reviewed by the operator". Decision and summary: the test routes create an account, a seminar and a booking with its mail | Status: "approved by the operator in the design pull request #122 (review 6251692782)". Decision and summary unchanged. A new "Appendix 3: as built" says that only one route was built, `/__test/bookings`: it stores a booking of a seeded account with no checks and no mail | 1 (`20c4ed1`) for the status; 3 (`0babffd`) for the appendix | `same` (PR #123 review 6252062573); `same` (PR #139 review 6254642154) |
| DR-08 The team in SQL, bcrypt in the database | Status as above, not yet reviewed | Status approved, as above. A new "Appendix 3: as built" says statement logging is off for the owner role, set by `db/setup.ts` and by the guide | 1 (`20c4ed1`); 4 (`320e853`) | `same`; `stronger` (PR #139 review 6254642154) |
| DR-01, DR-04, DR-07 | Status as above, not yet reviewed | Status approved, as above; nothing else | 1 (`20c4ed1`) | `same` (PR #123 review 6252062573) |

The closing review (#149) holds that this is not enough for DR-15. Its approved summary still describes routes that
were not built, and under the brief a changed decision is a new record naming the one it replaces, not an appendix.

- **What it would take:** a record DR-17 superseding DR-15, with the status `not reviewed by the operator`, its entry in the design-change log and the reviewer's class. About an hour.
- **Your decision:** whether you want that record, and whether A6's added sentence (no mail for a booking stored as test setup) is acceptable within a commitment.

### 6. Should every pull request need an independent review, not only changes to the gates and tests?

- **Items:** finding review-claude-03 (#147); adversarial-claude-05 (#153).
- **What was built:**
  - The brief's merge rule asks for the reviewer only on gates, the exceptions and the pending list, and on a `legacy-bug` fix.
  - The fix round added (#159): any change to the test wiring, to an existing test, or a new file under `e2e/` also needs the reviewer.
  - Application code that keeps every test passing still merges on green checks alone.
- **The other answer:** branch protection requiring one approving review from someone other than the author. That is a repository setting for your hands, plus one line in `ci/merge-check.mjs` (a gate pull request). It slows every change by one review.

### 7. How should accounts be created and passwords reset, and seminars managed, once the application is live?

- **Items:** Q-04 (#5); Q-15 (#16); owner's table #2, #3, #4; backlog #112, #119, #120.
- **What was built:** as you decided at the briefing gate, only the team does these things, and it has no page for them. The team runs the statements in `docs/team-guide.md` as the database's owner role. The database refuses a password that is not hashed (DR-08).
- **The other answer:** before the site is used by real people, decide whether the team can work this way.
  - A team page for accounts and seminars is a new part of the application (a second role, a sign-in for it, several pages): several days, with its own design.
  - A command-line tool for the same statements is about a day.

### 8. Must each account's address be unique, compared without capitals?

- **Items:** Q-05 (#6); owner's table #14.
- **What was built:**
  - The database stores every address lower-cased and trimmed, and refuses a second account with the same address (`db/migrations/0001_schema.ts:33-34`).
  - Sign-in ignores spaces around the typed address and capitals in it, as legacy does.
- **The other answer:** addresses that differ only in capitals as separate accounts. That means a migration of applied data and a changed sign-in rule. It gets dearer with each account created, which is why it is marked.

### 9. How long should an unused session last, and should a session have an absolute limit?

- **Items:** Q-06 (#7); finding review-claude-10 (#156).
- **What was built:**
  - A session ends after 8 hours without a request (DR-06, a builder's choice); legacy's lasted as long as PHP's default browser session (`docs/not-carried-over.md` #2).
  - There is no absolute limit, and the form token issued before sign-in is not renewed when the person signs in.
- **The other answer:** another idle time is one constant. An absolute limit and a token renewed at sign-in change A8 (a commitment) and need a new decision record. About half a day.

### 10. Should the lockout figures and the closing hour stay server configuration, or become settings the team can change?

- **Items:** Q-07 (#8).
- **What was built:** server configuration with legacy's values (`SIGNIN_MAX_FAILURES` 5, `SIGNIN_LOCK_MINUTES` 15, `BOOKING_CLOSE_HOUR` 17). Rows in the settings table that name them are ignored (A19, tested through the server since the fix round).
- **The other answer:** reading them from the settings table on each request. A19 (a commitment) changes, the settings snapshot gains three values with their own checks, and the team's guide gains statements to change them. About half a day.

## Not marked

Defaults you would likely accept, or questions that can wait without cost.

| # | Question | What was built | The other answer would cost |
|---|---|---|---|
| 11 | Should anyone be told when a booking is cancelled? (Q-13, #14; owner's table #8) | No mail on cancelling, on a lockout, or when a seminar changes, as in legacy | A second mail: about two hours each, with a change to A6 (a commitment) |
| 12 | Should a NUL character in a typed password be removed or kept? (#129) | Removed, as A22 says for all typed text; only a hand-made request can send one | A one-line exemption and a design-change entry on A22 |
| 13 | Removing a seminar keeps its bookings (owner's table #5) | `removed_at` marks it; bookings are never deleted (A7) | Deleting or refusing instead: a change to DR-04 and A7 (commitments) |
| 14 | Site name, contact address, sender and time zone stay settings the team changes in the database (owner's table #12) | As in legacy | Moving them to configuration: a release for each change |
| 15 | Nothing deletes or disables an account (owner's table #13) | As in legacy; the team can change the password | A way to disable accounts: see item 1 |
| 16 | Does the organisation want a waiting list? (Q-09, #10; backlog #115) | Not built; legacy's switch is broken (`docs/not-carried-over.md` #9) | A new feature: a table, a page and a mail |
| 17 | Who needs to read dietary needs? (Q-10, #11; backlog #114) | Stored, shown on no page; the team reads them in the database | A team page: see item 7 |
| 18 | How is a live installation set up? (Q-03, #4) | `npm run db:reference-data` creates the settings and no accounts (QR-17) | — |
| 19 | Should seminars on the same day be listed by start time? (Q-12, #13) | By title, as in legacy (`required`) | A one-line ordering change and a changed parity spec |
| 20 | Should the merge gate refuse to run without the secret, instead of falling back to the repository variable? (#148) | The secret is set (#124), and every run used it | A gate pull request; about 15 minutes |
| 21 | Should new pages need an account unless listed as public? (#156, review-claude-11) | One list of the pages that need an account (A9) | Turning the list round, with a test over `app/routes.ts`: a change to A9 (a commitment) |
| 22 | Behind a proxy that rewrites `Host`, a signed-in person is sent to sign in again (#155, adversarial-claude-07; cause not established; fails safe) | — | Finding the cause through a test through the server first |
| 23 | The remaining lower-severity findings (#156: review-claude-12, -13, -14) | Listed on #156, each with what it would take | One to two hours each |
