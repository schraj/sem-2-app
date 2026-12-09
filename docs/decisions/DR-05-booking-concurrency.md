# DR-05 Booking under simultaneous use: lock the seminar row

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

A booking is made in one database transaction that locks the seminar's row, then checks the deadline, the one-place rule and
the capacity, and inserts the booking. A unique index on live bookings per seminar and account backs the one-place rule.

## Summary

- **Chosen:** `SELECT … FOR UPDATE` on the seminar, then the checks, then the insert, all in one transaction at
  PostgreSQL's default isolation; a partial unique index on (seminar, account) where the booking is not cancelled.
- **Effect:** two people taking the last place at once: one gets it, the other is told "Sorry, this seminar is full."
  (QR-03); the same person submitting twice: one booking, "You already have a place on this seminar." (QR-04).
- **Details from the attack:** the clock is read after the lock is taken; a unique-index violation is recognised by the
  index's name, not only its error code.
- **Cost:** bookings on one seminar wait for each other for a few milliseconds; the mail is sent after the transaction.
- **Rejected:** no guard, as legacy (fails QR-03b and QR-04b, defect B-12); serialisable transactions with retries (under
  contention a person can get an error page instead of the required refusal).
- **Revisit if** bookings ever need to span several seminars at once.

## Read first in the briefing

`docs/domain-briefing.md`: §4 Legacy defects (B-09, B-12).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
The booking handler counts the person's live bookings and the seminar's live bookings, checks them, and inserts, in
separate statements with no lock, no transaction spanning them and no unique index, as `signup.php:23-47` does.

#### 2. How it works here
- In the booking action (`POST /seminars/:id/book`):
  1. `SELECT count(*) FROM signups WHERE seminar_id=$1 AND account_id=$2 AND cancelled_at IS NULL` → refuse with
     "You already have a place on this seminar." (S-02.02.04 #1a).
  2. `SELECT count(*) FROM signups WHERE seminar_id=$1 AND cancelled_at IS NULL` → refuse at `count >= capacity` with
     "Sorry, this seminar is full." (S-02.02.05 #1a; the threshold fixed per B-09, S-02.02.05 #1b).
  3. `INSERT INTO signups …`, then send the mail.
- Cancelling: `UPDATE signups SET cancelled_at=… WHERE id=$1` after reading that it is live (`cancel.php:11-13`).
- Each statement autocommits under PostgreSQL's default READ COMMITTED isolation.

#### 3. Requirements it answers
- Every sequential `required` rule: S-02.02.04 #1a, #2, #3; S-02.02.05 #1a, #3; QR-03a; QR-04a; QR-13a; the comparison
  tests run one browser at a time and see the same answers as legacy.
- Simplest code: three statements, no retry or lock handling, nothing a newcomer must learn.
- At the scale observed (one staff programme, seminars of 4 to 30 places: `setup/reset.php:61-70`) simultaneous
  submissions for the last place are rare; this is an expectation, not a measurement.

#### 4. Costs and risks
- **QR-03b and QR-04b are not met**: their tests ("many simultaneous bookings on a seminar with one place left store
  exactly one"; "two simultaneous submissions") would fail, so the quality requirements would be reported not met. B-12
  (classed `convention`, a defect to fix: S-02.02.04 #4, S-02.02.05 #5) stays unfixed, and the briefing told the owner it
  would be fixed ("one database transaction that locks the seminar", domain briefing §4).
- Under READ COMMITTED two requests can both read count = capacity − 1 and both insert. Node interleaves requests at every
  `await`, so even one process races, and a double-click on "Sign up" is enough to create two bookings for one person.
- The result is wrong data: a seminar holding more than its capacity, or a person with two live bookings and two mails.
  Nothing detects it afterwards; the team sees it only when reading the database.
- QR-13b: two simultaneous cancellations both "succeed"; the second overwrites `cancelled_at` (harmless but untidy).

#### 5. Cost of reversing it later
Low in code (wrap the three statements in a locking transaction, add a partial unique index), but a unique index cannot
be created while duplicate live bookings exist: any duplicates already stored must be found and resolved by hand first.

#### 6. When it would be the right choice
A single-user tool, or one where over-booking is acceptable and corrected by people. Not where a quality requirement
says the limit holds under simultaneous use, as QR-03 and QR-04 do here.

### Alternative B

#### 1. Option
Each booking runs in one transaction that locks the seminar row (`SELECT … FOR UPDATE`), re-checks the deadline, the
one-place rule and capacity, then inserts; a partial unique index on live bookings per (seminar, account) backs the
one-place rule.

#### 2. How it works here
- `packages/data/src/services/bookPlace.ts`:
  1. `BEGIN` (READ COMMITTED, PostgreSQL's default).
  2. `SELECT … FROM seminars WHERE id = $1 FOR UPDATE` — every booker of that seminar now queues here.
  3. `SELECT count(*) FILTER (WHERE account_id = $2) AS mine, count(*) AS taken FROM bookings
     WHERE seminar_id = $1 AND cancelled_at IS NULL`.
  4. `decideBooking(...)` from `@sem/domain` with the clock's `now` (DR-11): closed → one-place → full, legacy's order
     (`signup.php:19, 23-27, 29-43`), with "full" at `taken >= capacity` (B-09 fix).
  5. `INSERT INTO bookings (…, cancel_key, created_at) VALUES (…)`; `COMMIT`; then the mail (DR-10).
- Migration: `CREATE UNIQUE INDEX bookings_one_live ON bookings (seminar_id, account_id) WHERE cancelled_at IS NULL`.
  A unique violation (`23505` on that index) is mapped to the "already booked" outcome — only reachable if the lock
  were bypassed (e.g. by the team's SQL).
- Cancelling: `UPDATE bookings SET cancelled_at = $now WHERE cancel_key = $1 AND cancelled_at IS NULL RETURNING …`;
  zero rows → "could not be found, or already cancelled". One statement, so two simultaneous cancels cancel once.

#### 3. Requirements it answers
- QR-03a/b and S-02.02.05 #1a, #2, #5: with the row lock, the count and the insert are serialised per seminar, so a
  seminar never holds more live bookings than its capacity, also under simultaneous submits (B-12, B-09).
- QR-04a/b and S-02.02.04 #1a, #3, #4: one live booking per account per seminar, held twice (check under lock and the
  index); cancelled bookings do not count, so re-booking works (S-02.02.04 #2, S-03.01.03 #5).
- S-02.02.03 #4: the deadline is re-checked inside the transaction, so a form opened before 17:00 and sent after is
  refused with the closed message only.
- S-02.02.05 #3: the one-place check precedes capacity, so the wording is legacy's.
- QR-13a/b and S-03.01.04 #2: cancel twice → one change, same message.
- Test: an integration test fires N parallel `bookPlace` calls on a seminar with one place left and asserts exactly
  one row (QR-03), and two parallel calls by one account (QR-04), on a real PostgreSQL.

#### 4. Costs and risks
- Bookings on the same seminar wait for each other for the length of one short transaction (milliseconds). At this
  site's scale (one organisation's staff; load not known, domain briefing §5) that is not a constraint.
- The mail must stay outside the transaction, or the lock would be held during an SMTP round trip (DR-10).
- Correctness depends on every writer taking the lock; the team's hand-written SQL does not. The partial index still
  holds one-place; capacity is not held against hand inserts (none expected: the team does not book for people).
- Needs real PostgreSQL in unit/integration CI (a service container); an in-memory fake cannot test locks.

#### 5. Cost of reversing it later
Low. The logic is in one service function and one index; switching to SERIALIZABLE with retries or an atomic
`INSERT … SELECT … WHERE` is a contained change, covered by the same concurrency tests.

#### 6. When it would be the right choice
When the rules need several reads (deadline, one-place, count) before one write and contention per seminar is low —
the case here. With very high contention on one row, a counter column or queue would be considered instead.

### Alternative C

#### Option
Each booking and each cancellation runs in a SERIALIZABLE transaction that is retried on a serialization failure
(SQLSTATE 40001); plus a partial unique index on live bookings per (seminar, account).

#### How it works here
- `app/services/bookings.ts` `book(seminarId, accountId, dietary, now)`:
  1. `db.transaction(async tx => { … }, { isolationLevel: 'serializable' })`;
  2. inside: read the seminar, count its live bookings, look for the person's live booking, ask the domain
     (`booking-rules.ts`) which outcome applies (closed, already booked, full, or book) and, if book, insert;
  3. on 40001 (and 40P01 deadlock) the whole function is run again, up to a fixed number of attempts (figure set in
     the decision record; 5 proposed) with a short random pause; when attempts run out, an error page.
- PostgreSQL's serializable snapshot isolation detects that two transactions each read the count the other changed
  and fails one; on its retry it sees the other's booking and answers "Sorry, this seminar is full." or "You already
  have a place on this seminar." (https://www.postgresql.org/docs/current/transaction-iso.html#XACT-SERIALIZABLE).
- `CREATE UNIQUE INDEX one_live_booking ON bookings (seminar_id, account_id) WHERE cancelled_at IS NULL`: a second live
  booking by one person cannot be stored whatever the isolation; 23505 is mapped to the same wording.
- Cancelling: `UPDATE bookings SET cancelled_at = $now WHERE id = $id AND cancelled_at IS NULL RETURNING id`; no row
  means the "could not be found, or already cancelled" message (QR-13).
- Nothing with an effect outside the database (the mail) runs inside the retried function; mail follows the commit.

#### Requirements it answers
- QR-03b, S-02.02.05 #5 (B-12): many simultaneous bookings on the last place store exactly one.
- QR-04b, S-02.02.04 #4 (B-12): two simultaneous submissions store one booking; the index holds it even if a future
  code path forgets the transaction.
- QR-03a, S-02.02.05 #1a, #3 and QR-04a: the rules are decided by the domain on data read in the transaction, so the
  refusal wording is the same with or without contention.
- QR-13b: two simultaneous cancellations change one row.
- S-02.02.03 #4: the deadline is re-checked inside the transaction with the request's instant.

#### Costs and risks
- The guarantee is general: any later rule that reads and then writes (a waiting list, #115; a per-person limit) is
  protected without anyone remembering to lock the right row. That is the main argument for it over explicit locks.
- Every transaction that relies on it must be SERIALIZABLE; a write by the team's SQL at READ COMMITTED is not part of
  the guarantee (PostgreSQL documentation, section 13.2.3). Bookings are written only by the application, so this
  matters only if the team inserts bookings by hand.
- Retries are code that must be right: the retried function must be free of side effects, the attempt limit and pause
  must be tested, and the test of contention is less deterministic than a lock (a test must force the overlap,
  e.g. with two connections and a barrier).
- False positives: SSI can fail transactions that did not truly conflict (predicate locks on index pages); under this
  site's load (staff of one organisation; not measured) retries are rare, but each costs a round trip.
- Drizzle supports the isolation level per transaction (https://orm.drizzle.team/docs/transactions); the retry loop is
  hand-written (about 20 lines), or a small library.
- Monitoring: a run of exhausted retries shows as error pages; QR-09 logs them.

#### Cost of reversing it later
Low. The transaction is in one service function; switching to a row lock (`SELECT … FOR UPDATE` on the seminar) is a
local change, and the unique index stays either way.

#### When it would be the right choice
When several rules read and then write across rows and more are expected, so that one general guarantee is cheaper
than finding the right row to lock for each; and when the team accepts writing retry-safe transactions.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: no guard

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-03b, S-02.02.05 #5 (`convention`, B-12) | **fails** | A says so. |
| QR-04b, S-02.02.04 #4 (`convention`, B-12) | **fails** | A double-click is enough. Node interleaves at each `await`. |
| QR-13b (`convention`) | fails in form | Both succeed; the second overwrites the time. |
| QR-03a, QR-04a, QR-13a, S-02.02.04 #1a, S-02.02.05 #1a/#3 (`required`, sequential) | holds | |
| What the owner was told | fails | Briefing §4, defects table: "The checks and the insert happen in one database transaction that locks the seminar". |
| QR-01 lockout counter (same race on `failed_logins + 1`) | holds | The increment is atomic in SQL. |

##### B: `SELECT … FOR UPDATE` on the seminar row, READ COMMITTED, partial unique index

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-03a/b, S-02.02.05 #1a, #2, #5 | holds | Under READ COMMITTED the count after the lock is a new statement with a new snapshot, so it sees the committed bookings of the transaction that held the lock (PostgreSQL docs §13.2.1). The mechanism is correct. |
| QR-04a/b, S-02.02.04 #1a, #3, #4 | holds twice | Lock and index. The 23505 mapping holds only if it is keyed on the **index name**: `cancel_key unique` (DR-04 B) raises the same SQLSTATE. B says "on that index". |
| S-02.02.04 #2, S-03.01.03 #5 (`required`: book again after cancelling) | holds | Partial index excludes cancelled. |
| S-02.02.03 #4 (`required`: late submission refused with only the closed message) | holds only if `now` is read after the lock is granted | At this load it is immaterial, but the statement should say which instant. |
| S-02.02.05 #3 (`required`: one-place wins over full) | holds | Order kept. |
| QR-13a/b, S-03.01.04 #2 | holds | A single conditional UPDATE. The second cancel re-evaluates its WHERE and changes no row. |
| differences #1 (cancel refused from the day after the seminar) | holds | The date does not change under the user. |
| Mail outside the transaction (DR-10) | holds only if DR-10 sends after commit | B says so. |
| What the owner was told (briefing §4) | holds | The same words. |
| Writes by the team's SQL | capacity not held against hand inserts | Not expected: the team does not book. |
| Test determinism | holds | Locks make the parallel test deterministic in outcome. |

##### C: SERIALIZABLE with retries, partial unique index

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-03b, QR-04b | holds | Write skew on the count is detected by SSI (PostgreSQL docs §13.2.3). |
| S-02.02.05 #1a, S-02.02.04 #1a (`required` wording to every refused person) | **holds only if retries never run out under the contention the test creates** | C claims "the refusal wording is the same with or without contention". It is not, when retries are exhausted: those people get an error page instead of "Sorry, this seminar is full." The QR-03 test ("many simultaneous bookings … store exactly one") would still pass while the wording requirement fails for some of them. The test must also assert every other request got the `required` refusal. |
| Breadth of conflicts | wider than C says | "A sequential scan will always necessitate a relation-level predicate lock" (§13.2.3). On a small `bookings` table the planner uses sequential scans, so **any** two concurrent bookings, on **different** seminars, conflict and one is retried. C attributes false positives to "index pages" only. At this site's load, retries stay rare, but the test-suite's parallel shards on one database will see them. |
| QR-13a/b | holds, but SERIALIZABLE is not needed | A conditional UPDATE is already safe at READ COMMITTED (§13.2.1). Making cancellation serializable adds retries for nothing. |
| S-02.02.03 #4 | holds | Re-checked inside. |
| Economy: no hand-written replacement for a maintained library | partly fails | The retry loop is hand-written ("about 20 lines, or a small library"); no library is named. |
| What the owner was told (briefing §4: "one database transaction that locks the seminar") | departs | Mechanism only (`convention`), but the briefing's words would need correcting. |
| Generality claim (future waiting list #115) | true but not asked for | Economy: #115 is `gap` and not built. |
| Library support (Drizzle/Kysely isolation level) | holds | Both. |

##### Findings, DR-05

1. A fails QR-03b, QR-04b and QR-13b, and contradicts what the briefing told the owner.
2. B is correct as written. Its two fine points (map 23505 by index name; read `now` after the lock) should become part of the statement.
3. C is correct in its guarantee, but its user-facing claim is not: under heavy contention some people get an error page instead of the `required` refusal. Its conflicts are also broader than it says (relation-level locks on sequential scans). The parallel-booking test would need to check every response, not only the stored count, and the retry limit becomes part of what holds the wording. Making cancellation serializable is unnecessary.
4. Reversal cost is low for B and C, as both say. For A, duplicates already stored would block the index.

**Survives the attack:** **B**, as written, with the two refinements above. **C**, provided the concurrency test asserts the `required` wording on every refused request, retries are limited to the booking (not cancelling), and the briefing's description of the fix is corrected. **A** does not survive (QR-03b, QR-04b).

## Change log

- Created with the design pull request.
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
