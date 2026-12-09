# DR-13 Old legacy addresses

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** no (the builder’s choice, recorded for a newcomer)

## Decision

Old addresses that name a page without data are redirected to the new page (`/index.php` to `/`, `/login.php` to `/sign-in`);
old addresses that name a legacy record (`/signup.php?id=…`, `/cancel.php?id=…`) and `/logout.php` get the list or a
not-found page, because legacy's records are not carried over.

## Summary

- **Chosen:** `/index.php` → `/` and `/login.php` → `/sign-in` (permanent redirects; a `next` given to the old
  sign-in is passed on only if it names a page of this application). `/signup.php?id=N` → the list (seminar N of legacy
  is not seminar N here). `/logout.php` → the list, without signing out (sign-out is a form, defect B-07).
  `/cancel.php?id=N` → status 404 with "This booking could not be found, or it has already been cancelled."
- **Why:** no data is migrated, so no old link can lead to the same record; a bookmark of the list or sign-in still works.
- **Cost:** a handful of routes; a cancel link in an old legacy mail no longer works (its booking does not exist here).
- **Rejected:** serving old addresses as aliases (breaks the approved rule on addresses, and an old cancel link could
  cancel someone else's new booking); 404 for everything (bookmarks of the list would break for no gain).

## Read first in the briefing

`docs/domain-briefing.md`: §2.1 addresses on each page; docs/differences.md (addresses).

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
`/index.php`, `/login.php`, `/logout.php`, `/signup.php?id=n` and `/cancel.php?id=n` answer with the same page the new
address serves (no redirect), so every bookmark, intranet link and link in an old mail still opens a working page.

#### 2. How it works here
- `src/server/legacy-aliases.ts` registers each old path on the same handler as its new one:
  `/index.php` → seminar list; `/login.php` → sign-in (with `next` kept, subject to the same-site rule of QR-22);
  `/signup.php?id=n` → booking page of seminar `n`; `/cancel.php?id=n` → the cancel page's lookup.
- `/logout.php` serves a page with the sign-out button, not a sign-out by GET (QR-20, S-01.02.01 #4).
- Each aliased page carries `<link rel="canonical">` to the new address; every link and form the new pages render use
  the new addresses only, so no new address carries a file extension.
- The old addresses are listed once in `docs/differences.md` with the approved change on extensions.

#### 3. Requirements it answers
- QR-27 (`convention`): "a request to a legacy address gets an answer the design states": the answer is the page itself.
- Continuity for people: links saved in browsers, intranet pages and the team's notes keep working on day one; nothing
  for the team to announce.
- The parity driver could reuse the same paths on both sides (not needed, since the driver maps addresses anyway).

#### 4. Costs and risks
- **The approved change says the new application's addresses never carry the legacy technology's file extensions**
  (run brief, "Addresses"; QR-27 "no address of the new application carries a file extension"). An alias that answers
  200 at `/login.php` is an address of the new application carrying `.php`; a reviewer can fairly read this option as
  breaching the change it is meant to serve. The canonical link softens it; it does not remove it.
- Data is not migrated, so ids do not match: `/signup.php?id=5` opens whatever the new database's seminar 5 is, and an old
  mail's `/cancel.php?id=13` reaches whatever booking has that number (with sequential ids, DR-07 option A, that is
  someone else's booking: a wrong cancellation). With key-based cancel links the lookup simply fails.
- Two addresses per page: analytics, accessibility scans (QR-24 pages list) and security headers must cover both, and
  tests double.
- Aliases tend to stay for ever because no one knows who still uses them.

#### 5. Cost of reversing it later
Low. Removing the alias module, or turning each alias into a redirect, is one file; the only cost is that links people
saved stop resolving to a page.

#### 6. When it would be the right choice
When the same data moves across with the same ids, many external systems link to the old addresses, and no rule
forbids the old extensions being served. Here data is not migrated and the extension rule is fixed.

### Alternative B

#### 1. Option
Permanent redirects to the new addresses with the query mapped (`signup.php?id=N` → the booking page of seminar N);
`/logout.php` → the list without signing out; `/cancel.php` → a page saying the link cannot be found, because bookings
are not migrated.

#### 2. How it works here
`apps/web/server/legacyAddresses.ts`, an Express router mounted before the React Router handler, GET and HEAD only
(other methods fall through to 404):

| Old address | Answer |
|---|---|
| `/index.php` | 301 → `/` |
| `/login.php` | 301 → `/sign-in`; `next` kept only if it maps to a local new address by this table, else dropped |
| `/logout.php` | 301 → `/`; does not sign out (signing out is a protected POST, DR-16, QR-20) |
| `/signup.php?id=N` | 301 → `/seminars/N/book` when `id` is a positive integer; otherwise 301 → `/` |
| `/cancel.php?id=…` | 404, page headed "Cancel a place" with "This booking could not be found, or it has already been cancelled." and a link to the list |
| any other `*.php`, `/README.txt`, `/setup/*`, `/style.css` | 404 like any unknown address |

The `/cancel.php` page reuses legacy's required sentence for an unknown booking (S-03.01.04 #1) rather than new
wording; its status is 404 because nothing is found.

#### 3. Requirements it answers
- QR-27 and the brief's "Addresses": no new address carries `.php`; each old address gets a stated answer.
- S-01.03.06 #5 (`convention`): the root is the list; `/index.php` lands there.
- S-02.02.01 #1a: `signup.php?id=N` still leads to the booking of seminar N, through sign-in if needed; bookmarks and
  links in other documents (e.g. an intranet page linking a seminar, not known to exist) keep working.
- B-20 fix (S-01.03.06 #3): README and schema are not served.
- QR-20 / B-07: an old sign-out link, which another site could embed, cannot sign anyone out.
- Cancel: legacy cancel links name legacy booking numbers; the new database holds none of them (no migration, brief
  "Out of scope") and its links use keys (DR-07), so no old link can be honoured. A redirect would land on a page
  that cannot find the booking anyway; answering at once is clearer.

#### 4. Costs and risks
- 301 is cached by browsers indefinitely; a wrong mapping is hard to take back from people who followed it once.
  Starting with 302 and moving to 301 after a period would limit that, at the cost of a second change.
- Old addresses only reach this application if it takes over the legacy host name; mails already sent point at the
  legacy `site_url` (`config.php:10`). If the host changes, none of this is reached and it is dead code.
- `/signup.php?id=1abc`: legacy reads the leading number (S-02.02.01 #5, `convention`); this table sends it to the
  list. Listed in `docs/not-carried-over.md`.
- A person with an old cancel link cannot cancel; they must ask the team (the contact address is in the footer). The
  owner should know this (it is a consequence of not migrating, not of this design).
- One more small module and its integration tests (one per row).

#### 5. Cost of reversing it later
Low in code (one router); medium in effect because permanent redirects are cached by clients.

#### 6. When it would be the right choice
When the new application replaces the old one at the same host name and people hold bookmarks to the list or to a
seminar's booking page, while old cancel links cannot be honoured because their bookings do not exist here.

### Alternative C

#### Option
Every old address (`/index.php`, `/login.php`, `/logout.php`, `/signup.php?id=…`, `/cancel.php?id=…`, and any other
path ending in `.php`) answers 404 Not Found with the site's ordinary not-found page, which carries a link to the
seminar list.

#### How it works here
- No route matches a `.php` path, so the request falls through to the one not-found handler the site needs anyway
  (S-01.03.06 #1, `convention`): status 404, the site's frame, the text "This page could not be found." and a link
  "Go to the list of seminars" to `/`.
- No mapping table, no redirect rule, no special case for query strings. One integration test per old address asserts
  404 and the link (QR-27's test).
- `/logout.php` neither signs out nor redirects: sign-out is a POST only (B-07, QR-20), and a GET must not change
  state.
- Old cancel links (`/cancel.php?id=N`) cannot work in any design: the data is not migrated (run brief, out of scope)
  and the new links carry a key (QR-23b), so no booking an old link names exists in the new database.

#### Requirements it answers
- QR-27 (`convention`, approved change listed in `docs/differences.md`): the design states the answer, and no address
  of the new application carries a file extension.
- QR-20, S-01.02.01 #4 (B-07): an old GET sign-out address cannot sign anyone out from another site.
- S-01.03.06 #1: the same not-found page and status for every unknown address, old or new.
- QR-24: the not-found page is a page of the site, scanned like the others, with a keyboard-reachable link.
- Economy rule ("build only what a story, a quality requirement or a design statement asks for"): nothing is built
  beyond the not-found page.

#### Costs and risks
- A person with a bookmark to `/index.php` or `/login.php` lands on a not-found page and must follow one link; a
  redirect would take them there directly. The site is internal to one organisation (no live site exists for this
  run, so the number of such bookmarks is unknown; not based on a fact).
- A 404 tells a person nothing about what replaced the old address; the page text could say "This address belongs to
  the old booking site", which is a special case for `.php` again (a small one).
- If the new application is ever installed at the legacy's address, search engines and browser autocomplete keep
  offering old addresses for a while; 404 lets them drop out, a permanent redirect would move them.
- The answer is not a user-visible requirement (QR-27 is `convention`), so no comparison test is affected.

#### Cost of reversing it later
Low. Adding redirects later is a handful of routes or one middleware; nothing else depends on the 404.

#### When it would be the right choice
When no old link can lead to working data (no data migration, as here), the user base is small and internal, and
the simplest correct answer is preferred over a mapping that must be kept and tested.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: old addresses keep working as aliases

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief, "Addresses" ("the new application's addresses never carry … `.php`") and QR-27's second clause | **fails** | an address that answers 200 at `/login.php` is an address of the new application. A admits it |
| `/signup.php?id=n` and `/cancel.php?id=n` | **fails** | data is not migrated (brief, Scope), so `n` names an unrelated new record. Under DR-07 A it would cancel someone else's booking |
| QR-24/QR-18 | double cost | two addresses per page to scan and to cover |

##### B: permanent redirects with the query mapped; `/logout.php` to the list; `/cancel.php` answered at once with "could not be found"

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief "Addresses", QR-27 | holds | |
| `/signup.php?id=N` → `/seminars/N/book` (B's claim on S-02.02.01 #1a: "bookmarks … keep working") | **fails** | data is not migrated, so new seminar N is unrelated or absent. A bookmark to legacy's "Ethics in Fieldwork" opens whatever new seminar has the same number. B rejects mapping `/cancel.php` for exactly this reason (§2) and does not apply it to `signup.php`. The booking page shows the title (S-02.02.02 #1a), which limits the harm. The redirect should go to `/` |
| `/login.php?next=…` | holds only if `next` is mapped by the corrected table | legacy's `next` is `REQUEST_URI` (`includes/common.php:38`), e.g. `/signup.php?id=3`, which falls under the row above |
| `/logout.php` → `/` without signing out (QR-20, B-07) | holds for QR-20; weak for S-01.02.01 #1's purpose | someone using an old sign-out bookmark on a shared computer stays signed in. The header shows "Signed in as …", so it is visible, but a page with the sign-out button would serve the purpose better |
| `/cancel.php` → 404 with the `required` sentence of S-03.01.04 #1 | holds | |
| B-20 (README and schema not served) | holds | |
| Reversal | B states it | 301s are cached by browsers indefinitely. B suggests starting with 302 |
| Economy | holds only if the new application takes the legacy host name | otherwise the module is dead code (B admits it) |

##### C: 404 with the site's not-found page and a link to the list

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| Brief "Addresses", QR-27 | holds | the design states the answer. One integration test per old address |
| QR-20, B-07, S-01.02.01 #4 | holds | |
| S-01.03.06 #1 (`convention`) | holds | one not-found page |
| QR-24 | holds only if the not-found page is in the scanned list | C says it is scanned. It is not a page of the build scope's stories, so it must be added on purpose |
| Economy | holds | nothing built beyond the not-found page |
| User cost (bookmarks to `/index.php`, `/login.php`) | holds; listing needed | one extra click. It goes under the single approved-change line for addresses in `docs/differences.md` |

##### Findings

- No old link can lead to working data, because data is not migrated. That one fact decides most of this decision. B
  sees it for cancel links but not for seminar links. Once that is corrected, B's table reduces to: the list, sign-in
  and sign-out go to their new addresses, and everything else is "not found". That is C plus three redirects.
- A breaks an approved constraint and does not survive.

**Survives the attack:** C as written. B only with `signup.php` redirected to the list (not to seminar N), `next`
mapped the same way, and 302 until the mapping is settled. A does not survive.

## Change log

- Created with the design pull request.
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
