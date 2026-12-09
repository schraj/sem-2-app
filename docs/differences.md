# Differences from legacy

Every difference in `required` behaviour and every legacy defect fixed, listed once, each with its item and one kind:
`approved-change`, `legacy-bug` or `one-side-only` (see the run brief's section "What to carry over from legacy").
Behaviour classed `convention` that a user could notice is in `docs/not-carried-over.md` instead.

A `legacy-bug` row stays **pending** until a reviewer that did not write the fix has agreed on its work item; the row
then names that review.

True at commit: the commit that last changed this file.

| # | Difference | Kind | Item | Legacy | New application |
|---|---|---|---|---|---|
| 1 | Cancelling after the seminar | `approved-change` | #12 (Q-11), S-03.01.05 #1, #2 | A booking can be cancelled at any time, also after the seminar's date (`cancel.php:11` checks no date) | Cancelling is refused from the day after the seminar's date, with "This seminar has already taken place, so the place can no longer be cancelled." Decided by the owner on #12 (PR #117, review 6249765033) |
| 2 | Addresses without file extensions | `approved-change` | run brief ("Addresses"); QR-27; DR-13 | Pages at `index.php`, `login.php`, `logout.php`, `signup.php?id=`, `cancel.php?id=` | Pages at `/`, `/sign-in`, `/sign-out`, `/seminars/<n>/book`, `/bookings/<key>/cancel`; old addresses answered as DR-13 says |
| 3 | The new look | `approved-change` | run brief ("Appearance"); DR-14 | `style.css`, coloured message boxes | Pico CSS default theme; messages say in words what happened: each message begins with the word "Error:" or "Success:" before its own words, which are unchanged |
| 4 | A per-client limit on failed sign-ins | `approved-change` | floor item (sign-in limits repeated attempts); QR-14b; DR-12 | Only the per-account lockout; every refusal says "Sorry, that email address and password do not match our records." | After 20 failed sign-ins from one address in 15 minutes, that address is told "Too many sign-in attempts from this connection. Please try again later." until the window passes |
| 5 | B-09 Full seminar takes one booking more | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-09; S-02.02.05 #1b, #2; QR-03 | A booking is refused only when live bookings are more than the capacity (`signup.php:34`), while the list shows "Full" at equal (`index.php:23`) | Refused with "Sorry, this seminar is full." when live bookings equal the capacity; the list and the booking agree |
| 6 | B-04 Capitals in a stored address | `legacy-bug` (the sign-in side agreed: #128, reviews 6252825918 and 6252874162; pending for the rest) | B-04; S-01.01.02 #3, #5; Q-05 | An account stored with capitals in its address can never sign in (`login.php:9,12`); addresses need not be unique | Addresses stored lower-cased and unique; the database refuses otherwise |
| 7 | B-14 Dietary text cut in bytes | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-14; S-02.02.07 #3a, #3b; QR-05 | Cut to 200 bytes, which can split a character (`signup.php:21`) | Cut to 200 characters |
| 8 | B-03 Clear-text passwords, loose comparison | `legacy-bug` (agreed: #128, reviews 6252825918 and 6252874162) | B-03; QR-19 | Stored as typed; compared with `==`, so "1e3" matches "1000" (`login.php:21`) | Stored hashed; compared exactly |
| 9 | B-02 A lockout that has ended re-locks on one wrong password | `legacy-bug` (agreed: #128, reviews 6252825918 and 6252874162) | B-02, D-02; QR-01 | After 15 minutes the count stays at 5 or more, so the next wrong password locks again (`login.php:18-25`) | A wrong password more than 15 minutes after the last one starts the count again at 1 |
| 10 | B-10 Guessable cancel link | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-10; QR-23b; DR-07 | `cancel.php?id=<booking number>` (`signup.php:57`) | A 256-bit random key in the link |
| 11 | B-12 Simultaneous bookings | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-12; QR-03b, QR-04b; DR-05 | Count and insert are not guarded (`signup.php:23-47`) | One transaction with the seminar locked |
| 12 | B-13 The page says the mail was sent when it was not | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-13; S-02.03.04 #2 | `mail()`'s result is ignored (`signup.php:61`) | The page says the mail could not be sent |
| 13 | B-16, D-03 The deadline on clock-change days | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-16, D-03; QR-02 | `strtotime(date -1 day) + 17*3600` (`signup.php:16`) lands at 16:00 or 18:00 | 17:00 local time every day |
| 14 | B-01 Sign-in follows any return address | `legacy-bug` (agreed: #128, reviews 6252825918 and 6252874162) | B-01; QR-22 | `Location: $next` with any value (`login.php:6,35`) | Only a path of this application |
| 15 | B-05 A booking posted after the session ended is lost | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-05; S-02.02.01 | The return address is the form's `signup.php` without the seminar (`includes/common.php:38`) | After signing in, the person is back on that seminar's booking page |
| 16 | B-06, B-07 No cookie protections, headers or form protection; sign-out by a link | `legacy-bug` (agreed: #128, reviews 6252825918 and 6252874162) | B-06, B-07; QR-18, QR-20, QR-21 | `includes/common.php:4`, `includes/header.php:13` | Protected cookie, the floor's headers, form tokens, sign-out by a button |
| 17 | B-08, B-19 A missing database or a removed account | `legacy-bug` (B-19's removed-account part agreed: #128, reviews 6252825918 and 6252874162; B-08 pending) | B-08, B-19 | A missing database file gives an empty error page instead of "Database not available" (`includes/common.php:7`, B-08); a removed account's session lives on (`includes/common.php:43-48`) | An error page with an error status; a removed account is signed out |
| 18 | B-15 `//` in the cancel link | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-15 | `site_url` ends in `/` (`config.php:10`) and `/cancel.php` is appended (`signup.php:57`) | One `/` |
| 19 | B-17 Mail subject not encoded | `legacy-bug` (agreed: #132, reviews 6253205863 and 6253340541) | B-17 | Raw UTF-8 in the `Subject` header (`signup.php:61`) | Encoded by the mail library |
| 20 | B-20 README and schema served | `legacy-bug` (pending) | B-20 | Apache serves `README.txt` and `setup/schema.sql` | Not served |
