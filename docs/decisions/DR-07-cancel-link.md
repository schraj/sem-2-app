# DR-07 The cancel link carries a random key

- **Status:** approved by the operator in the design pull request #122 (review 6251692782).
- **Commitment:** yes (the operator approves it)

## Decision

Each booking gets a random key of 256 bits from a cryptographic source when it is made; the confirmation mail's cancel link is
`<site address>/bookings/<key>/cancel`. Only a hash of the key is stored.

## Summary

- **Chosen:** a secret key per booking. Whoever holds the mail's link may cancel without signing in, as in legacy
  (S-03.01.01 #1, owner's table row 7); nobody can reach another person's booking by changing a number (B-10).
- **Stored as a hash** (SHA-256), so someone who reads the database cannot cancel; the key itself appears only in the
  mail. Keys are never written to the log.
- **The link** is built from the configured site address (never from the request), which has no path (DR-09).
- **Cost:** a lost mail cannot be re-sent with the same link (nothing in the build scope re-sends mails).
- **Rejected:** the booking number, as legacy (B-10: anyone can cancel anyone's booking and see who booked); a link signed
  with a server secret (one secret guards every booking; reused booking numbers after a restore would revive old links).
- **Revisit if** a "my bookings" page is built (#116): it would cancel by the signed-in person, not by key.

## Read first in the briefing

`docs/domain-briefing.md`: §2.2 Visitor: what a cancel link lets anyone do; §4 owner's table row 7; defect B-10.

## Appendix 1: the alternatives

Each was written by a separate subagent that did not see the others (slot A: as legacy does).

### Alternative A

#### 1. Option
The confirmation mail carries the booking's database sequence number, `<site address>/cancel?id=<n>`, and whoever opens
it may cancel that booking without signing in, as `signup.php:57` and `cancel.php:4-15` do (without the `.php` and the
double slash, B-15).

#### 2. How it works here
- Booking: after the insert, the mail body ends with `${config.siteUrl}/cancel?id=${booking.id}` (the site address
  from configuration, never from `Host`: QR-16a).
- `GET /cancel?id=n`: look up the booking joined to its seminar; show the question with the copied name, title, date and
  time (S-03.01.02 #1, #2) and a "Yes, cancel my place" form; unknown or cancelled → "This booking could not be found, or
  it has already been cancelled." (S-03.01.04 #1, #2).
- `POST /cancel` with `id`: set `cancelled_at` (S-03.01.03 #1, #2), refused from the day after the seminar's date
  (S-03.01.05, `docs/differences.md` #1).
- No extra column: the primary key is the link.

#### 3. Requirements it answers
- S-03.01.01 #1, #2 and QR-23a (`required`, owner's table row 7): the link holder cancels without signing in.
- S-02.03.03 #1a (`required`): the link is built from the configured address.
- Parity: the link has the same shape on both applications, so the driver extracts "the number after `id=`" the same way
  on each mail; no difference to list beyond the path.
- Nothing stored beyond legacy's columns; the link is short and readable when a person reads it out on the phone.

#### 4. Costs and risks
- **It keeps defect B-10** ("Anyone can cancel any booking by trying sequential numbers", high), which the requirements
  class as a `convention` fix (S-02.02.08 #3, S-02.03.03 #3, S-03.01.01 #3, QR-23b) and the briefing told the owner would
  be fixed (domain briefing §4, "The link carries a long random key"). QR-23b's test (at least 128 bits from a
  cryptographic source) cannot pass, so QR-23 is reported not met.
- Concretely: any member of staff who books learns their own number and can cancel colleagues' places by changing it,
  and the confirmation page shows each canceller the victim's name and seminar (S-03.01.02 #2): booking ids also disclose
  who booked what, which the owner kept private (S-04.02.03 #1a).
- A request to an old legacy link `/cancel.php?id=n` (DR-13) would hit an unrelated new booking with the same number,
  because data is not migrated.
- Booking numbers reveal how many bookings exist.

#### 5. Cost of reversing it later
Medium. Adding a key column and changing the link format is small code, but every mail already sent carries the old
form: those links must either keep working (keeping the hole open) or stop working (people lose their only way to
cancel, S-03.01.01 #4). Reversing before go-live is low.

#### 6. When it would be the right choice
When the links are reachable only by trusted people and cancelling someone else's booking is harmless, or when cancel
requires signing in as the booker (so the number is only an address, not a credential). Neither holds here.

### Alternative B

#### 1. Option
A random key of at least 128 bits from a cryptographic source, stored in a unique column on the booking; the link
is `<SITE_URL>/bookings/<key>/cancel`.

#### 2. How it works here
- `bookPlace` (DR-05) sets `cancel_key = crypto.randomBytes(32).toString('base64url')` (256 bits, 43 characters,
  URL-safe) before the insert; the `unique` constraint on `bookings.cancel_key` (DR-04) rejects the astronomically
  unlikely collision, which the service treats as an error.
- The mail body (`@sem/domain` `mail.ts`) writes `new URL('/bookings/' + key + '/cancel', SITE_URL)` — one slash,
  built only from the configured site address (B-15 fix; QR-16a).
- Route `apps/web/app/routes/bookings.$key.cancel.tsx`: `loader` looks up the live booking by key (join to the
  seminar) and shows "Cancel the place for <name> at <title> on <date> at <start time>?" or the not-found message;
  `action` (POST, form token DR-16) runs the single `UPDATE … WHERE cancel_key = $1 AND cancelled_at IS NULL`
  (DR-05) after the date rule (refused from the day after the seminar, differences #1).
- The sequential `id` stays as the internal key and never appears in a link or a page.
- `Referrer-Policy: no-referrer` (DR-16) keeps the key out of `Referer` headers; access logs omit the path's key
  segment (logger redaction), so the key is not spread to log readers.

#### 3. Requirements it answers
- S-03.01.01 #1, #2 and S-02.03.03 #4, QR-23a (`required`, owner's table row 7): whoever holds the link cancels
  without signing in; ownership is not checked.
- QR-23b, S-03.01.01 #3, S-02.02.08 #3, S-02.03.03 #3 (B-10 fix): a key cannot be derived from another booking's;
  128+ bits from `crypto.randomBytes` (a CSPRNG, https://nodejs.org/api/crypto.html#cryptorandombytessize-callback).
- S-02.03.03 #1a: link from the configured address, never from `Host`.
- Approved change (no file extensions): `/bookings/<key>/cancel` in place of `cancel.php?id=`.
- S-03.01.02 #1, #3: opening (GET) changes nothing; only the POST cancels.
- S-03.01.04 #1-#3: an unknown key, or a cancelled booking, gives the same message.

#### 4. Costs and risks
- The key is stored in clear: anyone who can read the database can cancel any booking. That is the team (who can
  already change rows directly) and backups. Storing only a hash would remove that at the cost of never being able
  to re-send a link (#118 outbox would need it). Not based on a stated need either way.
- A key in the path appears in browser history and any proxy logs outside our control; the mail itself is the
  bigger exposure and is inherent to a link that works without sign-in.
- Longer link (about 70 characters with the site address); some mail clients wrap long lines in plain-text mail —
  the link has no spaces, so it stays clickable in common clients (not tested here).
- S-03.01.04 #4 (leading-number parsing, `convention`) has no meaning with keys; it is dropped
  (`docs/not-carried-over.md`).

#### 5. Cost of reversing it later
High once mails are out: every link already sent carries this format, so the route must keep answering it for as long
as old bookings matter. Changing how new keys are made (length, hashing) is low.

#### 6. When it would be the right choice
When cancel-without-sign-in is kept (the owner's decision) and links must not be guessable, and the team may later
want to re-send a confirmation (which needs the key recoverable).

### Alternative C

#### Option
The link carries the booking number and a signature made with a server secret (HMAC-SHA-256 of the booking number);
nothing is stored. The link is `<site address>/cancel/<number>.<signature>`.

#### How it works here
- `app/domain/cancel-token.ts` (pure, the secret passed in): `sign(bookingId, secret)` =
  base64url of the first 16 bytes (128 bits) of `HMAC-SHA-256(secret, "cancel-booking:" + bookingId)`;
  `verify(token, secret)` splits at the dot, recomputes and compares with `crypto.timingSafeEqual`
  (https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b).
- `CANCEL_LINK_SECRET`: environment, at least 32 random bytes, the server refuses to start without it (no unsafe
  default). A list of older secrets is accepted for verification during a rotation.
- The confirmation mail builds the link from the configured site address (`SITE_URL`), never from the request
  (QR-16a, S-02.03.03 #1a); no double slash (B-15).
- `GET /cancel/:token`: a bad signature, an unknown number, or a booking already cancelled all answer "This booking
  could not be found, or it has already been cancelled." (S-03.01.04 #1, #2); otherwise the question page
  (S-03.01.02). `POST /cancel/:token` cancels (DR-05's conditional update).

#### Requirements it answers
- S-03.01.01 #1, #2 and QR-23a (`required`, owner's table #7): whoever holds the link cancels without signing in.
- QR-23b, S-02.03.03 #3, S-03.01.01 #3 (B-10): the link cannot be derived from another booking's; changing the number
  invalidates the signature, and guessing a 128-bit signature is not practical.
- S-02.03.03 #1b: the address carries no file extension (approved change) and a key, not a bare number.
- S-03.01.04 #1-3: one message for every failure, so the page reveals nothing about which bookings exist.
- Economy: no column, no index, no migration; the token is a pure function the unit tests check.

#### Costs and risks
- **One secret guards every booking.** If it leaks, anyone can make a valid link for any booking number until the
  secret is changed; a stored random key leaks only one booking at a time.
- **Rotation breaks links already mailed**, unless old secrets are kept for verification; a rotation after a leak must
  break them, so every outstanding confirmation mail's link stops working. A stored key has no such event.
- No single link can be revoked or reissued (e.g. after a mail went to the wrong person); a stored key could be
  replaced.
- The booking number is visible in the link, so it reveals roughly how many bookings exist. Not a requirement; not
  based on a stated concern.
- QR-23's test text says "the key has at least 128 bits from a cryptographic source": an HMAC is not random; the test
  would check instead that the signature is 128 bits and that a changed number or a changed signature is refused.
  The quality requirement's wording would need that amendment (QR-23b is `convention`).
- Data is not migrated (run brief), so no old links need to work.

#### Cost of reversing it later
Medium. Switching to stored keys is a column, a migration and a change in two places, but every link already mailed
under this scheme must either keep verifying (keeping this code) or stop working.

#### When it would be the right choice
When nothing may be stored per booking (no schema change possible) or the links must be verifiable by a service
without database access; and when the secret can be kept and rotated with care.

## Appendix 2: the attack

Written by a further subagent that wrote none of the alternatives; it names the requirements each was tested against.

##### A: sequence number (`/cancel?id=<n>`)

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| S-03.01.01 #1, #2; S-02.03.03 #4; QR-23a (`required`, owner's row 7) | holds | |
| QR-23b, S-03.01.01 #3, S-02.02.08 #3, S-02.03.03 #3 (`convention`, B-10 high) | **fails** | A says so. QR-23 would be reported not met. |
| S-04.02.03 #1a (`required`: only the team sees who booked) | **fails** | Changing the number shows another person's name and seminar on the confirmation page (S-03.01.02 #2). A booking enumerator reads the bookings list the owner kept private. A names this. It turns a `convention` defect into a breach of a `required` criterion. |
| What the owner was told (briefing §4: "The link carries a long random key") | fails | |
| QR-16a, S-02.03.03 #1a | holds | |
| Old legacy links (DR-13) | fails dangerously | `/cancel.php?id=n` would reach a different, new booking with the same number (data not migrated). A says so. |

##### B: stored random key (≥128 bits), `/bookings/<key>/cancel`

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-23a, S-03.01.01 #1, #2 (`required`) | holds | |
| QR-23b and its test as written ("at least 128 bits from a cryptographic source") | holds | `crypto.randomBytes(32)`, 256 bits. |
| S-04.02.03 #1a (`required`: who booked stays private) | holds | Keys cannot be enumerated. |
| S-03.01.04 #1, #2, #3 (`required`: one message for unknown/cancelled) | holds | Unknown key → same message. The parity driver must make an "unknown booking" link on each side as a user would (a made-up number on legacy, a made-up key on the new side). That is driving, not translation. |
| S-03.01.02 #1, #3 (`required`: GET cancels nothing; confirm to cancel) | holds | loader/action |
| QR-16a, S-02.03.03 #1a (`required`), B-15 | **holds only if the site address has no path** | `new URL('/bookings/' + key + '/cancel', SITE_URL)` drops any path in `SITE_URL` (checked: base `https://h.example/seminars/` → `https://h.example/bookings/k/cancel`). Legacy's README installs in a web root, so today's address has no path. A deployment under a path would mail broken links with no test failing unless the test configures a path. Fix: a relative reference without the leading slash, or a statement that `SITE_URL` must have no path, validated at start-up. |
| S-02.03.02 #1 (`required`: body line by line, includes the link) | holds | Long link: nodemailer's quoted-printable soft breaks decode cleanly. |
| Key in logs and Referer | holds | helmet's default `Referrer-Policy: no-referrer` (DR-16); log redaction must be built and tested. |
| Test databases reset or restored (walkthrough script, test seed, a restore from backup) | holds | A fresh random key per booking means an old mail never matches a new booking. |
| Interaction with DR-16 B (token in session) | cost | The anonymous cancel page needs a session row for the token (DR-06 B). |
| Data model | needs `cancel_key` | DR-04 B has it; DR-04 C does not. |
| Clear-text key in the database | real; B names it | The team can already change rows. |

##### C: HMAC of the booking number, `/cancel/<number>.<signature>`

| Requirement or constraint tested | Result | Evidence |
|---|---|---|
| QR-23a (`required`) | holds | |
| QR-23b as written ("at least 128 bits **from a cryptographic source**") | **fails as written** | C says the QR must be reworded. QR-23b is `convention`, so it may be, but the quality requirements are inputs the design answers. Changing one to fit a design choice needs a recorded reason. |
| S-04.02.03 #1a (`required`: who booked stays private) | holds while the secret holds | One leak exposes every booking. |
| **Same id, same token, after a reset or restore** | **fails a case C did not consider** | The token is a pure function of the booking number and the secret. If ids are reused (test copy reset, which the walkthrough and spec set-up do; `TRUNCATE … RESTART IDENTITY`; restore of an older backup followed by new bookings), a mail sent before the reset cancels **a different person's** booking after it. A stored random key has no such failure. In production with no restore this is rare. In the shared test environments of this run it is routine: a mail-catcher message from an earlier run carries a link valid for today's booking with the same number. That can make parity specs read the wrong mail and still pass. |
| Secret rotation | breaks every outstanding link | C says so. |
| Floor: "no unsafe default" | holds | Refuses to start without the secret. |
| Economy claim "no column, no migration" | holds, but a secret, rotation list and timing-safe compare are added | |
| S-03.01.04 #1-#3 (`required`) | holds | |
| Booking count disclosed | minor | C says so. |

##### Findings, DR-07

1. A fails the high defect the owner was told would be fixed, and through it a `required` privacy criterion (S-04.02.03 #1a): a person who changes the number sees another's name and seminar.
2. C has a failure mode its writer did not consider: a token derived from a reusable number survives a reset or restore of the numbers. In this run's test environments that happens on every reset. In production it happens after any restore. It also fails QR-23b's test as written.
3. B holds every requirement tested. Its one defect is a URL-building detail (`new URL` with a leading slash drops a path prefix of the site address). The fix and its test are cheap and belong in the statement on QR-16a.
4. Reversal: B and C are both expensive once mails are out, as both say. Since data is not migrated, the first production mail is the point of no return.

**Survives the attack:** **B**, provided the link is resolved without dropping a path in the site address (or the address is validated to have none) and the redaction of keys from logs is tested. **C** survives only if QR-23b is formally reworded and the design states that booking ids are never reused, including across test resets (for example never `RESTART IDENTITY`, and walkthrough and spec mail read only by their own prefix). A weaker position than B for no gain a requirement asks for. **A** does not survive (QR-23b; S-04.02.03 #1a in practice).

## Note on the appendix

Alternative B's text relies on `Referrer-Policy: no-referrer` to keep the key out of `Referer` headers. DR-16 sets
`same-origin` instead (the spike showed `no-referrer` makes form posts fail), so the cancel page's own form post and
stylesheet request send a `Referer` holding the key to this server only; statement A15 keeps it out of the log.

## Change log

- Created with the design pull request.
- Note on the appendix added after the consistency review (the referrer policy chosen in DR-16).
- Status set to approved after the operator's approving review of #122 (`docs/design-changes.md`, entry 1).
