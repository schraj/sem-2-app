# DR-17 Test data: the shared seed, and one test-only route that stores a booking without checks or mail

- **Status:** not reviewed by the operator. Written after the operator's answer on #163 (decision 5), which asked
  for this record in place of DR-15's appendix.
- **Commitment:** yes, as DR-15 was (the guard protects access: nobody creates records through the site).
- **Replaces:** DR-15 (removed from this folder; `docs/decisions/README.md` says where to read it), whose decision and summary named test routes that were not built.

## Decision

The comparison tests start the new application from a test seed with the same people, seminars and bookings as legacy's
`setup/reset.php`, with rows allocated to each spec. A single test-only route stores a booking of a seeded account on an
offered seminar, with no checks and no mail. Like the seed, it exists only when a setting switches it on, and the server
refuses that setting in production.

## Summary

- **Chosen:** every spec on both applications uses the seeded people and seminars, each spec its own allocated rows
  (`e2e/seed.ts`). No route creates accounts or seminars.
- **The one route,** `POST /__test/bookings`, stores a live booking past every rule: capacity, deadline, and no mail. It
  is the suite's only way to put a seminar over its capacity, which no page does (B-09). It answers with a status and no
  body. Results are read only from pages and mails.
- **Guard (the commitment, unchanged from DR-15):** the route and the seed need `APP_ENV=test` and a loopback site
  address; otherwise the route does not exist and the seed refuses (A14). **Cost:** no mail for such a booking (A6).
- **Rejected:** building DR-15's three routes (an account, a seminar, a booking with its mail). No spec needed them, and
  each would be one more way in to guard.
- **Revisit** if a spec needs data the seed cannot hold.

## Read first in the briefing

`docs/domain-briefing.md`: §7 Preparation (the walkthrough data script, which tests never touch).

## Appendix 1: the alternatives

- **A. As DR-15 says.** Routes that create an account, a seminar, and a booking with its confirmation mail, each named
  with the spec's prefix. More set-up power, three routes to guard, and an account-creating route in the application
  even if switched off.
- **B. As built (chosen).** The shared seed with allocated rows, and one booking route without checks or mail.
- **C. No test-only route.** The seed alone. The capacity spec (S-02.02.05) would then need a seminar seeded over its
  capacity, a state the database would have to accept from the seed but that no page can make. Rejected because the
  seed would then carry a state for one spec that every other spec sees.

DR-15's appendices (the alternatives written separately, and the attack) still apply to the seed and the guard; read
them in DR-15 as `docs/decisions/README.md` says. The
reviewer's class of this change is recorded in `docs/design-changes.md`.

## Change log

- Created after the operator's answer on #163 (decision 5), replacing DR-15 (`docs/design-changes.md`, entry 5).
- Summary shortened to ten lines, as the brief requires, at the reviewer's request on #164 (review 6271217000).
- DR-15 removed from `docs/decisions/` at the handover; the Replaces line points to the index (`docs/design-changes.md`, entry 9).
