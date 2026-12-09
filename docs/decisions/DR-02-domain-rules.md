# DR-02 Domain rules in one place, kept apart by lint rules

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

The rules of the business live in `app/domain/`, as plain functions over plain values, with no database, mail, framework
or clock; the database and mail work lives in `app/services/`; route modules call services for data and the domain for
rules and wording, and never reach the database or the mail relay themselves. A lint rule fails the build when domain
code imports anything else or reads the clock.

## Summary

- **Chosen:** one package with three layers: `app/domain` (rules: deadline, capacity, one place, lockout, the
  mail's text, the date formats), `app/services` (transactions, queries, sending mail), `app/routes` (pages). Standard 2
  is met because two pages that need a rule call the same function (legacy's list and booking page each counted places
  their own way, which is how defect B-09 arose).
- **Held by:** ESLint rules on `app/domain/**` (no imports outside the domain and the standard library; no `Date`,
  `Date.now` or `Temporal.Now`), with a fixture that breaks each rule to show the check fails.
- **Cost:** a lint rule is the only wall; it must be tested.
- **Rejected:** rules inside each page (fails standard 2); separate npm packages (they do not stop an undeclared import
  either, and add build plumbing for no gain at this size).
- **Revisit if** a second application needs the same rules: then the domain folder becomes a package.

## Read first in the briefing

`docs/domain-briefing.md`: §1 The main things; §4 Legacy defects the new application fixes (B-09).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
Each page module holds the rules it applies (sign-in check and lockout, deadline, one place per person, capacity,
dietary trimming, cancelling), as legacy's pages hold their own rules.

#### 2. How it works here
- `src/pages/sign-in.tsx` holds the address normalising (trim, lower case: `login.php:9`), the lockout test
  (5 wrong passwords within 15 minutes: `login.php:18-26`) and the password check.
- `src/pages/booking.tsx` holds the deadline (`signup.php:16-17`), the one-place rule (`signup.php:23-27`), the capacity
  rule (`signup.php:30-42`), dietary trimming (`signup.php:20-21`) and the mail text (`signup.php:50-61`).
- `src/pages/seminars.tsx` holds "from today on" and "places left / Full" (`index.php:4-9,23,30`).
- `src/pages/cancel.tsx` holds the cancel rules (`cancel.php:11-15`) and the owner's date condition
  (S-03.01.05, `docs/differences.md` #1).
- Shared helpers that are not rules (database pool, layout, formatting) live in `src/lib/`.

#### 3. Requirements it answers
- Each `required` criterion is found in the one file a reader opens for that page: S-02.02.03 (deadline) in the booking
  page, S-01.01.04 #2 / QR-01 in the sign-in page, S-03.01.03-05 in the cancel page. A maintainer reading legacy and the
  new code side by side sees the same layout (`signup.php` ↔ `booking.tsx`).
- Fewest files and no layer to learn; nothing built that no story asks for (brief, "Economy").

#### 4. Costs and risks
- **It does not meet the organisation's standard (2)**: "Domain rules live apart from page code, so that more than one
  page can use them." This option puts them in page code. The design cannot claim to meet the standard, which the brief
  requires it to state.
- Rules that two pages need get written twice. Legacy shows exactly that failure: the list says "Full" at
  taken >= capacity (`index.php:23`) while the booking page refuses only at taken > capacity (`signup.php:34`), which is
  defect B-09, fixed under S-02.02.05 #1b / QR-03a. "A place is taken while not cancelled" (S-02.01.03 #1) is needed by
  the list and the booking page; "the booking deadline" by the booking page and the deadline line it shows
  (S-02.02.02 #5); the cancel date condition by the cancel page. Each copy can drift.
- Rules mixed with request handling are hard to unit-test: QR-01 (14:59 vs 15:00), QR-02 (16:59:59 vs 17:00:00 and
  clock-change days), QR-05 (200 characters) all ask for unit tests with a fixed clock; here each needs an HTTP request
  or extracting the function anyway.
- Simultaneous-use guards (QR-03b, QR-04b) end up in page code with transaction handling interleaved with rendering.
- Future team pages the backlog names (#119, #120, #114) would have to copy rules again or move them then.

#### 5. Cost of reversing it later
Medium, and rising with every page added. Moving rules into a module is mechanical for five pages, but every duplicated
rule must first be reconciled (which copy is right?), and the unit tests written against pages move with them.

#### 6. When it would be the right choice
A throwaway or single-page tool where no rule is used by more than one page and no standard requires separation.
Here standard (2) is fixed by the operator and two rules are already shared, so it is not.

### Alternative B

#### 1. Option
An npm workspaces repository with three packages: `@sem/domain` (pure rules: no I/O, no framework imports, the clock
passed in), `@sem/data` (database access and services) and `apps/web` (React Router); the boundary held by package
dependencies and a lint rule.

#### 2. How it works here
- `packages/domain/src/`: `booking.ts` (`decideBooking({ seminar, now, zone, closeHour, liveCount, hasLiveBooking })`
  returning `closed | already-booked | full | ok`, in legacy's order, `signup.php:19-43`), `deadline.ts`
  (`bookingClosesAt`, `isBookingOpen`), `lockout.ts` (`signInDecision`: 5 / 15 from configuration), `places.ts`
  (`placesLabel(taken, capacity)` → `"<n> left"` or `"Full"`), `dietary.ts` (trim, 200 characters), `returnTo.ts`
  (local paths only), `cancel.ts` (cancellable until the seminar's date ends), `mail.ts` (subject and body text),
  `format.ts` (the date forms). `package.json` has no dependencies.
- `packages/data/src/`: the Kysely database (DR-03), repositories (`accounts`, `seminars`, `bookings`, `settings`,
  `sessions`) and services (`signIn`, `bookPlace`, `cancelBooking`, `listSeminars`) that open transactions and call
  the domain functions; the mailer (DR-10). Depends on `@sem/domain`, `kysely`, `pg`, `nodemailer`.
- `apps/web`: routes call services only. Depends on `@sem/data` and `@sem/domain` (for formatting helpers).
- Boundary: `@sem/domain` cannot import what is not in its `package.json`; an ESLint `no-restricted-imports` rule in
  `packages/domain` forbids `node:*`, `kysely`, `pg`, `react`, `react-router`; the same rule in `apps/web/app/routes`
  forbids `kysely` and `pg` (routes go through services). Each rule has a fixture test that breaks it.
- Tests: `packages/domain` unit tests (Vitest 5) need no database; `packages/data` integration tests run on a
  PostgreSQL container.

#### 3. Requirements it answers
- Organisation standard 2: rules live apart from page code, so more than one page can use them; e.g. the deadline is
  used by the booking page and its action (S-02.02.02 #5, S-02.02.03 #1-#4), the places rule by the list and by
  booking (S-02.01.03 #3, S-02.02.05 #1a), the date forms by the list, booking, cancel page and mail
  (S-02.01.02 #1a, S-02.02.02 #1a, S-03.01.02 #1, S-02.03.02 #2).
- Rules that legacy cannot be made to show (QR-01 at 14:59/15:00, QR-02 boundary and clock-change days, QR-05)
  are unit-tested on the pure functions with a fixed clock (DR-11).
- A future team tool (#119, #120) or an API can reuse `@sem/domain` and `@sem/data` unchanged.

#### 4. Costs and risks
- Workspace set-up: three `package.json`, TypeScript project references or path settings, build order; more
  configuration than one package with folders. Whether TypeScript 7's compiler handles project references as 5.x did
  is not verified here.
- Some rules need data and a decision together (capacity under a lock, DR-05); the rule is pure but its holding is in
  the service, so a reviewer must read both.
- Three packages for about a dozen rules may look heavy to a newcomer; the README must say why.
- Lint rules can be switched off locally (`eslint-disable`); a CI check that counts disables would close that.

#### 5. Cost of reversing it later
Low to medium. Collapsing packages into folders of one package is mechanical (move files, fix imports); the
separation of pure rules from I/O is what matters and survives either way.

#### 6. When it would be the right choice
When the boundary should be enforced by the tools rather than by review, and more than one consumer of the rules is
plausible (pages now; a team tool or API later, #119/#120). Less suited if the team wants the smallest possible
repository layout.

### Alternative C

#### Option
One package with folders `app/domain` (pure rules) and `app/services` (database and mail), the boundary held by an
import-boundary lint rule (dependency-cruiser 18).

#### How it works here
- `app/domain/`: pure functions and types, no I/O, the current instant passed in:
  `booking-rules.ts` (deadline 17:00 local the day before, closed for today or earlier, capacity at `taken >= capacity`,
  one live place per person, which refusal wins: S-02.02.05 #3), `sign-in-rules.ts` (lockout after the configured
  count within the configured minutes), `dietary.ts` (trim, 200 characters), `cancel-rules.ts` (not after the
  seminar's date: S-03.01.05), `mail-text.ts` (subject and body of the confirmation, S-02.03.02), `return-to.ts`
  (only local addresses, QR-22).
- `app/services/`: `db/` (schema, client, migrations), `bookings.ts`, `accounts.ts`, `seminars.ts`, `settings.ts`,
  `mailer.ts`, `clock.ts`. A service loads data, calls the domain to decide, writes the result in a transaction.
- `app/routes/` (pages) call services only.
- `.dependency-cruiser.cjs` rules, run as `npm run lint:deps` in the lint job:
  `domain-is-pure` (no import from `app/services`, `app/routes`, `node:*`, `pg`, `drizzle-orm`, `nodemailer`, `react`);
  `routes-not-db` (routes may not import `app/services/db`); `no-circular`. A fixture folder breaks each rule and the
  lint's own test expects it to fail (stage 7 asks lint checks to be tested this way).

#### Requirements it answers
- The organisation's standard 2: domain rules apart from page code so that more than one page can use them; the
  booking page and the list both use the capacity rule (S-02.01.03 #3 and S-02.02.05 #1a must agree: B-09).
- QR-01, QR-02, QR-05, QR-06: pure functions are unit-tested at their boundaries (14:59/15:00, 16:59:59/17:00:00,
  clock-change days) without a database.
- Statements of the design can be checked by lint rather than by review (the brief's 9.3 asks each rule to bite).

#### Costs and risks
- One `package.json`, one `tsconfig`, one build: the cheapest layout to set up and for a newcomer to find things in.
- The boundary is only as strong as the lint rule: a missing pattern lets an import through. Mitigated by testing the
  rule on fixtures, but a package boundary (a separate workspace package with its own dependencies) would make a
  forbidden import fail to resolve at all, which a lint rule cannot match.
- dependency-cruiser is one more tool with its own config syntax; eslint's `import/no-restricted-paths` or
  `eslint-plugin-boundaries` would do the same inside eslint (https://github.com/sverweij/dependency-cruiser).
- Purity beyond imports (no `Date.now()`, no `Math.random()` in domain) is not caught by an import rule; it needs an
  eslint `no-restricted-globals`/`no-restricted-syntax` rule as well.
- If DR-01 chose two deployables, the browser code could not import `app/domain` without a shared package; this
  option assumes one server-side package.

#### Cost of reversing it later
Low. Moving `app/domain` into its own workspace package later is a folder move and an import-path change; the rules
themselves do not change.

#### When it would be the right choice
A small application with one deployable and one team, where the rules are few (here about six modules) and a
separate package would add build wiring without adding protection a tested lint rule cannot give.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: rules inside each route module

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Organisation standard (2) | **fails** | A says so. |
| S-02.01.03 #3 and S-02.02.05 #1a/#1b agree on "Full" at taken ≥ capacity (B-09) | holds only if the two copies are kept equal by hand | Legacy shows exactly that drift (`index.php:23` vs `signup.php:34`). |
| QR-01, QR-02, QR-05 unit tests at the boundaries | holds only if functions are extracted anyway | A says so. |
| QR-03b, QR-04b in page code | holds, but transaction code ends up mixed with rendering | |

##### B: npm workspaces `@sem/domain`, `@sem/data`, `apps/web`

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Organisation standard (2) | holds | |
| B's claim that "`@sem/domain` cannot import what is not in its `package.json`" | **false under npm workspaces** | npm hoists every workspace's dependencies to the root `node_modules`. Node's and TypeScript's resolution from `packages/domain` walk up and find `kysely`, `pg` and `react` there. An undeclared import resolves and runs. Only a lint rule (`import/no-extraneous-dependencies` or B's `no-restricted-imports`) or a strict package manager (pnpm without hoisting) stops it. So B's package boundary is no stronger than C's lint rule, and B pays the workspace set-up cost without the protection it claims. |
| Purity (clock passed in) | holds only if a rule also forbids `Date`, `Temporal.Now` and `Math.random` in `packages/domain` | B forbids `node:*` and libraries only. `Temporal` is a global (DR-11 B), so no import rule can see `Temporal.Now.instant()`. C names this gap for its own option; B does not. |
| QR-01/02/05 unit tests on pure functions | holds | |
| QR-03b/QR-04b | holds, held in the service | B says a reviewer must read both. |
| Economy / newcomer | partly fails | Three `package.json` files, project references, and possibly a build order for about a dozen functions. TypeScript 7 handling of project references is unverified (B says so). The React Router/Vite build must consume workspace packages as TS source or built output: a further set-up choice B does not name. |
| B-19 and S-01.03.02 #1a (`required`: "Signed in as <name>") | holds | Name read through a service. |

##### C: one package, `app/domain` + `app/services`, dependency-cruiser

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Organisation standard (2) | holds | |
| C's claim that a workspace package "would make a forbidden import fail to resolve at all" | **false** (same hoisting fact) | The argument against B that C concedes does not hold either, so the two options are closer than both writers think. |
| Purity | holds only if C's own suggested extra rule (`no-restricted-globals`/`-syntax` for `Date`, `Temporal.Now`, `Math.random`) is built | C names it. |
| Brief 9.3 (each rule must bite) | holds | C's fixture tests. |
| Economy: "solve the same problem the same way everywhere" | holds only if the import rules live in the same tool as the stage-7 spec/driver lint | Running dependency-cruiser beside ESLint gives two lint tools with two configuration syntaxes. ESLint's `no-restricted-imports` with per-folder overrides, or `eslint-plugin-boundaries`, does the same job in one tool. C mentions this. dependency-cruiser 18.9.1 exists. |
| Interaction with DR-01 C | fails if DR-01 C is chosen | C says so. |

##### Findings, DR-02

1. The decisive comparison between B and C rests on a false premise in both. A workspace package does not stop undeclared imports under npm's hoisting. With the hoisting fact corrected, the protection is the same (a tested lint rule) and B costs more to set up.
2. Neither B nor C as written forbids reading the clock inside the domain. If DR-11 chooses Temporal, `Temporal.Now` is a global no import rule sees. A syntax or global rule with a fixture is needed for "the clock passed in" to be a checkable statement.
3. A fails a fixed standard.

**Survives the attack:** **C**, provided the purity rule for globals is added and the boundary rule uses the same lint tool as the rest of the repository, or the design says why not. **B**, provided it drops the claim that packages enforce the boundary, adds `import/no-extraneous-dependencies` (or uses a non-hoisting package manager), adds the same purity rule, and the design justifies three packages on grounds other than enforcement. **A** does not survive (standard 2).

## Change log

- Created with the design pull request.
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
