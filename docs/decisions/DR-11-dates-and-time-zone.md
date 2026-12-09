# DR-11 Dates and the time zone: the Temporal API, with a clock passed in

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

Dates and times are worked out with the Temporal API built into Node 26, in the site's time zone, from a current instant that
the caller passes in; dates are written out from fixed English names, not from the platform's locale data.

## Summary

- **Chosen:** no date library. A seminar date is a calendar date (`PlainDate`); "today" and the booking deadline are
  taken in the site's zone (QR-06, S-04.03.03). 17:00 on the day before is 17:00 local time on every day, also when the
  clocks change (defects B-16, D-03).
- **The clock** is passed into the rules, never read by them (DR-02), so tests set any moment.
- **Wording:** legacy writes "Tue 8 Dec 2026" and "Tuesday 22 December 2026"; Node's English locale writes "Sept" and
  adds a comma, so the names come from fixed tables in the domain.
- **Cost:** Temporal must stay on the server (browsers vary); nothing runs in the browser (DR-01).
- **Rejected:** JavaScript `Date` with the process zone set (global state; easy mistakes); date-fns with its zone add-on
  (two dependencies where the platform has the API).

## Read first in the briefing

`docs/domain-briefing.md`: §2.1 the deadline step; §3 Glossary: booking deadline; defect B-16.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
The process's time zone is set to the site's (`process.env.TZ`), as `date_default_timezone_set` does
(`includes/common.php:26`); local dates are handled as `YYYY-MM-DD` strings and `Date` objects in local time.

#### 2. How it works here
- At start-up and after reading settings: `process.env.TZ = settings.timezone || 'Europe/London'`. Node applies a changed
  `TZ` at run time (https://nodejs.org/api/cli.html#tz). Instants stay `Date`/epoch values.
- `src/lib/dates.ts`:
  - `today(now = new Date())` → `YYYY-MM-DD` from local fields (list filter, S-02.01.01 #1, #2; legacy `index.php:4`).
  - `bookingCloses(seminarDate)` → `new Date(y, m - 1, d - 1, closeHour, 0, 0)`; built from local fields, not by adding
    seconds, so it is 17:00 local on clock-change days too. Checked with Node 26: with TZ Europe/London,
    `new Date(2027, 2, 27, 17)` is 17:00Z and `new Date(2027, 2, 28, 17)` is 16:00Z, both 17:00 local (fixes B-16, D-03,
    S-02.02.03 #5, which legacy's `strtotime(... ' -1 day') + 17*3600` gets wrong: `signup.php:16`).
  - `longDate('2026-12-22')` → "Tuesday 22 December 2026" and `shortDate` → "Tue 22 Dec 2026" from
    `Intl.DateTimeFormat('en-GB').formatToParts` joined by hand: the plain `format()` gives "Tuesday, 22 December 2026"
    and "Tue, 22 Dec 2026" (checked on Node 26), not legacy's `date('l j F Y')` / `date('D j M Y')`.
- Every function takes `now` as a parameter so unit tests fix the clock; tests set `TZ` in the test runner's config.

#### 3. Requirements it answers
- QR-02 and S-02.02.03 #1-#4 (`required`): 17:00 the day before in the site zone; today and earlier closed.
- QR-06a, S-04.03.03 #1, #2 (`required`): every date in the site zone, Europe/London by default.
- S-02.03.02 #2 (`required`): the mail's date written exactly as legacy; S-02.01.02 #1b, S-02.02.02 #1b (`leave`).
- No dependency; behaviour familiar to anyone who knows `Date`.

#### 4. Costs and risks
- `process.env.TZ` is process-wide mutable state: every library, log timestamp and test in the process shares it; a
  setting changed by the team takes effect for everything at once; two zones in one process are impossible.
- `Date` has no date-only or zoned type; mixing a `YYYY-MM-DD` string parsed with `new Date('2026-12-22')` (read as UTC)
  with local-field constructors is a classic error that type checking does not catch (MDN, Date: "date-only forms are
  interpreted as UTC", https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/parse).
- A local time that does not exist (spring gap) or exists twice (autumn) is resolved silently by `Date`; 17:00 is never
  in a gap in Europe/London, so it is safe here only by that fact.
- An unknown zone name in `TZ` falls back silently to UTC (as legacy, S-04.03.03 #3); validation is by hand.
- Node 26 ships the Temporal API, which models exactly these types; choosing `Date` passes over a built-in, maintained
  alternative, which the economy rule asks the design to justify.
- Tests must run with `TZ` set and also with the host in UTC (QR-06 test), or they pass by accident.

#### 5. Cost of reversing it later
Low. All date logic sits in `src/lib/dates.ts` behind string-in, string-out functions; replacing the inside does not
touch callers, and the unit tests stay.

#### 6. When it would be the right choice
A single-zone site with a few date rules, a runtime without Temporal, and a wish for no dependency. With Temporal
built into the runtime, the case is weaker.

### Alternative B

#### 1. Option
The Temporal API built into Node 26, with no date library; the current instant comes from a clock object passed in,
which tests can set.

#### 2. How it works here
- `packages/domain/src/clock.ts`: `interface Clock { now(): Temporal.Instant }`; production `systemClock` uses
  `Temporal.Now.instant()`; tests use `fixedClock(instant)`. Services receive the clock; domain functions receive
  `now` as an argument and never read the time themselves (lint: `Temporal.Now` and `Date.now` forbidden outside
  `clock.ts`).
- Today in the site zone: `now.toZonedDateTimeISO(zone).toPlainDate()`; passed to the list query as `YYYY-MM-DD`.
- Deadline: `date.subtract({ days: 1 }).toZonedDateTime({ timeZone: zone, plainTime: { hour: closeHour } })
  .toInstant()` → 17:00 local on every day. Checked on Node v26.13.0: for a seminar on 29 March 2027 it gives
  `2027-03-28T17:00+01:00` (16:00Z), not legacy's 18:00 (B-16).
- Database edge: `date` columns read as text → `Temporal.PlainDate.from`; `timestamptz` ↔
  `Temporal.Instant.fromEpochMilliseconds` (DR-03).
- Formats: `"Tue 8 Dec 2026"` and `"Tuesday 22 December 2026"` built in `format.ts` from
  `Intl.DateTimeFormat('en-GB').formatToParts` — the plain `toLocaleString('en-GB', …)` inserts a comma
  ("Tuesday, 22 December 2026", checked on Node v26.13.0), which would break the required wording.
- Dates are formatted on the server; browsers never run Temporal code (loaders return strings).

#### 3. Requirements it answers
- QR-06a, S-04.03.03 #1-#2: every "today", deadline and shown date in the site zone; Europe/London default.
- QR-02, S-02.02.03 #1-#4, #5 (B-16 fix): 17:00 local, also on clock-change days; unit-tested at 16:59:59 / 17:00:00
  and on both 2027 change days with a fixed clock — legacy cannot be made to show these (one-side tests).
- QR-01: lockout at 14:59 / 15:00 after the last wrong password, tested with the clock.
- S-02.01.01 #1-#2: a seminar dated today stays listed all day.
- S-02.01.02 #1a, S-02.02.02 #1a, S-02.03.02 #2, S-03.01.02 #1: the two date forms, exactly.
- Cancel refused from the day after the seminar's date (differences #1): `today > seminarDate` in the zone.

#### 4. Costs and risks
- Temporal is new in runtimes; edge behaviour and ICU data depend on Node's build. Pinning the Node major in CI and
  production (an `.nvmrc` / `engines`) limits surprises.
- TypeScript's type definitions for Temporal must be available in the chosen `lib` setting for TypeScript 7; not
  verified here.
- Libraries in the stack still hand out `Date` (`pg`, nodemailer); conversions at the edges are our code.
- Browser support is uneven, so Temporal must stay server-side; a lint rule keeps it out of client modules.
- A clock passed everywhere is a little more plumbing in every service signature.

#### 5. Cost of reversing it later
Low to medium. Date logic is confined to `@sem/domain` (`clock.ts`, `deadline.ts`, `format.ts`) and the repository
edge; swapping to a library rewrites those files and their tests.

#### 6. When it would be the right choice
When the runtime is pinned to a Node version with Temporal built in and the date rules are few but zone-sensitive —
the case here — and an extra dependency is not wanted.

### Alternative C

#### Option
date-fns 4 with @date-fns/tz 1.5 for every calendar calculation in the site's time zone, and an injectable clock
(`now()` passed in) so tests can set the instant.

#### How it works here
- `app/services/clock.ts`: `interface Clock { now(): Date }`; the server uses `systemClock`, tests a fixed clock. The
  domain never calls `Date.now()` (a lint rule, DR-02).
- Seminar dates stay calendar dates: Drizzle `date('seminar_date', { mode: 'string' })` returns `"YYYY-MM-DD"`, never a
  `Date`, so no zone shift on reading (node-postgres otherwise parses `date` to local midnight:
  https://node-postgres.com/features/types).
- `app/domain/calendar.ts`:
  - today in the zone: `format(now, 'yyyy-MM-dd', { in: tz(zone) })`;
  - the deadline: `new TZDate(y, m - 1, d - 1, closeHour, 0, 0, zone)`, compared with `now` as instants; date-fns adds
    days on the calendar, so the day before a clock change still closes at 17:00 local (B-16, D-03);
  - display: list `EEE d MMM yyyy` (legacy `D j M Y`, `index.php:26`), booking page and mail `EEEE d MMMM yyyy`
    (legacy `l j F Y`, `includes/common.php:58-60`).
- Instants (bookings, sign-ins, cancellations) are `Date` in code and `timestamptz` in the database (QR-06b).
- Docs: https://date-fns.org/docs/Time-Zones, https://github.com/date-fns/tz.

#### Requirements it answers
- QR-02, S-02.02.03 #1-#5: 17:00 on the day before in the site zone, on every day including clock changes; unit tests
  at 16:59:59 and 17:00:00 with a fixed clock on the two clock-change Saturdays.
- QR-06a, S-04.03.03 #1, #2, S-02.01.01 #1, #2: "today" and the list's cut-off in Europe/London (or the setting) with
  the server in UTC.
- QR-01: the lockout's 15 minutes are instant arithmetic on the injected clock (14:59 / 15:00 tests).
- S-03.01.05 (approved change #12): "the day after the seminar's date" in the zone.
- S-02.01.02 #1a/#1b, S-02.02.02 #1a/#1b, S-02.03.02 #2: dates written as legacy writes them.

#### Costs and risks
- Two dependencies where Node 26 has the Temporal API built in (`Temporal.PlainDate`, `ZonedDateTime`), which models
  calendar dates and zones directly; this option adds about a library's worth of surface for what the standard library
  now does. Its advantage: date-fns is long established, widely known by newcomers, and its format tokens are familiar.
- date-fns works on `Date`, which is an instant; a calendar date must be kept as a string to avoid zone mistakes. One
  careless `new Date('2026-12-21')` (parsed as UTC midnight) reintroduces the error; a lint rule against `new Date(`
  with a string in `app/domain` is needed.
- Format tokens differ from PHP's (`EEEE` for `l`): each format is a place for a wording mismatch the comparison
  tests must cover.
- An unknown zone name in the setting: `tz()` must be validated at start-up or on reading (S-04.03.03 #3 is `convention`).

#### Cost of reversing it later
Low. Date logic sits in `app/domain/calendar.ts` behind a handful of functions; replacing the library is local and the
unit tests stay.

#### When it would be the right choice
When the runtime lacks Temporal, or the team prefers a widely known library over a new standard API; here, on Node 26,
the main argument left is familiarity.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: `Date` and `YYYY-MM-DD` strings, with the process time zone set to the site's

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-02, S-02.02.03 #1-#4 (`required`); #5 (B-16) | holds | verified on Node 26.13: with `TZ=Europe/London`, `new Date(2027,2,28,17)` is `16:00Z` (17:00 BST) |
| QR-06a, S-04.03.03 #1-#2 | holds | |
| QR-06's test ("server clock in UTC") | holds only if the test runner's host is UTC and the application itself sets `TZ` | A relies on a process-wide zone, so the test must prove the application sets it |
| S-02.01.02 #1b (`leave`: list date as legacy `date('D j M Y')`, `index.php:26`, e.g. "Tue 8 Sep 2026") | **fails** for September | verified on Node 26.13: `Intl.DateTimeFormat('en-GB', {month:'short'})` gives **"Sept"**; PHP gives "Sep". `formatToParts` with en-GB inherits it |
| S-02.02.02 #1a, S-02.03.02 #2, S-03.01.02 #1 (`required` long dates) | holds | full month names are the same |
| S-04.03.03 #3 (`convention`, unknown zone) | holds | verified: an invalid `TZ` silently gives UTC, which is legacy's behaviour too |
| Organisation's standard 2 (domain rules apart, usable by more than one page) and their testability | weakens | the rules read a mutable process global. A unit test of another zone mutates `process.env.TZ` for the whole test process. That is "global to the application" (parity contract, line 26) |
| Economy: Temporal is built in (Node 26.13: `typeof Temporal === 'object'`, verified) | **fails** unless the design gives a reason | A admits it |

##### B: the Temporal API, with an injected clock

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-02, S-02.02.03 #1-#5 | holds | verified: `PlainDate.from('2027-03-29').subtract({days:1}).toZonedDateTime({timeZone:'Europe/London', plainTime:{hour:17}})` gives `2027-03-28T17:00:00+01:00` |
| QR-06a, S-04.03.03 #1-#2; QR-01's 15-minute boundary with a fixed clock | holds | |
| S-02.01.02 #1b (`leave`: "Sep") | **fails** as written | B explicitly builds "Tue 8 Dec 2026" from `formatToParts('en-GB')`, which gives "Sept" in September (verified). B's example month hides it. The fix is a fixed month table or en-US parts for the short form, plus a unit test for September |
| S-04.03.03 #3 (unknown zone) | holds only if the zone is validated where the setting is read | verified: `Temporal` throws `RangeError` on an unknown zone, so every page would fail. DR-09 B promises fallback and logging, and that must be built |
| B's open point: TypeScript types for Temporal | holds | `typescript@7.0.2` ships `lib.esnext.temporal.d.ts` (verified in the package) |
| Database edge: "`date` columns read as text" | holds only with a `pg` type-parser override for `date` (OID 1082) | node-postgres parses `date` into a local-midnight `Date` by default (node-postgres types docs). B does not say how text is obtained. Interacts with DR-03 |
| DR-01 interaction | holds under DR-01 B | loaders return strings. Under DR-01 C (a SPA) Temporal could leak into browser code, where support is uneven. B's lint rule covers it |
| Economy | holds | no dependency |

##### C: date-fns 4 with @date-fns/tz, and an injected clock

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-02, S-02.02.03 #1-#5 | holds | verified: `new TZDate(2027,2,28,17,0,0,'Europe/London')` gives `16:00Z`. Day-0 overflow `(2027,3,0,…)` gives 31 March, also verified. C's reason ("date-fns adds days on the calendar") is not the mechanism its own code uses (constructor overflow), but the result is right |
| S-02.01.02 #1b (`leave`: "Sep") | holds | verified: `format(…, 'EEE d MMM yyyy')` with the default en-US locale gives "Wed 9 Sep 2026", PHP's form |
| S-02.02.02 #1a, S-02.03.02 #2, S-03.01.02 #1 | holds | `EEEE d MMMM yyyy` gives "Wednesday 9 September 2026" |
| S-04.03.03 #3 | holds only if validated | verified: `TZDate` throws "Invalid time zone specified", and `format` with a bad `tz()` throws "Invalid time value". C says validation is needed |
| Library facts | holds | date-fns 4.4.0 and @date-fns/tz 1.5.0 are current. The `in:` option exists in v4 |
| Calendar dates held as strings | holds only with the lint rule C names | `new Date('2026-12-21')` is parsed as UTC midnight (MDN) |
| Economy: two dependencies where the runtime has Temporal | holds only with a stated reason | the reason C gives is familiarity. Exact PHP-like short month names are an additional, factual reason this attack found |

##### Findings

- A works on the rules but puts the zone in mutable process state, which weakens standard 2 and test isolation. It also
  passes over a built-in API. A and B share one factual error: en-GB short months give "Sept", so the list's
  September dates differ from legacy's `leave` format. C does not have it, by accident of the en-US default.
- B's open questions are now settled in its favour (Temporal is present, and TS 7 has types). Its remaining hidden work
  is the `pg` date parser and zone validation.
- Whichever is chosen, a unit test that formats a September date pins the `leave` format cheaply.

**Survives the attack:** B, if the short date is built without en-GB's "Sept", the `pg` date parser is set, and the
zone is validated on reading. C, with zone validation, the string-date lint rule, and the design stating why two
dependencies beat a built-in. A stands only technically (the "Sept" fix too) and carries process-global state that
the other two avoid.

## Change log

- Created with the design pull request.
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
