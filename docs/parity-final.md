# Parity: the final comparison

True at commit: 2912774. Computed by `node scripts/parity-final.mjs` from the reports of CI run https://github.com/schraj/sem-2-app/actions/runs/48441881035: the
legacy suite (`legacy-1.xml`) and the new application's suite, unit, integration, route and check reports
(`e2e-full/new-1.xml`, `checks/new.xml`, `backend/junit.xml`, `frontend/junit.xml`).

## Preserved `required` criteria

Counted over the criteria classed `required` in `docs/criteria-classes.tsv` only. A test holds a criterion when its
title names the story and the criterion and it passed in this run.

| Level | Criteria |
|---|---|
| 1. Shown on both applications (a comparison spec passed on both, or an approved exception) | 65 |
| 2. Held on the new side only (no page of legacy can show it, or it is not compared) | 51 |
| 3. Not tested | 0 |
| All `required` criteria | 116 |

Stories with `required` criteria: 43. Stories whose `required` criteria are all at level 1 or 2:
**43**, of which 23 rest at least in part on level 2 and 20 are shown on both applications throughout.

Exceptions: **2** entries in `e2e/parity-exceptions.yaml` (one `legacy-bug`, B-09; one `approved-change`, the owner's decision 1 on #163), each approved by the reviewer's review on the pull request that added it; pending tests: 0 (`e2e/pending-allowed.yaml` names none).

Quality requirements classed `required` (rows "QR" below): 12, of which 3 shown on both applications, 9 held on the new side only and 0 not tested.

A criterion held on the new side only says why in the last column: the row of `docs/differences.md` that names it
(`one-side-only`: no page of legacy can show it; `approved-change`: the owner changed it, so legacy differs).

## The comparison (parity.py compare)

Its "untested" stories are stories with no comparison spec; the levels above count every test of the run.

### Parity: passed

Baseline **legacy** vs **new**: 38 tests · 36 parity · 0 pending · 0 regression · 2 divergence · 0 broken · 0 not run · 2 approved

| Test | legacy | new | Class | Approved |
|---|---|---|---|---|
| specs/booking.spec.ts :: [S-02.02.05] A seminar's capacity › S-02.02.05 #1b, #2: a seminar the list shows "Full" refuses a booking as full, and nothing is booked | failed | passed | divergence | legacy-bug (B-09): Legacy refuses a booking only when the live bookings are more than the capacity (signup.php:34), while its list shows Full when they are equal (index.php:23), so on a seminar at its capacity it takes one booking more. The new application refuses at the capacity (docs/differences.md row 5). |
| specs/sign-in.spec.ts :: [S-01.01.07] An account marked inactive is refused at sign-in › S-01.01.07 #2, #3, S-04.01.03 #2: an account marked inactive is refused with the usual words and is not signed in, so it cannot book | failed | passed | divergence | approved-change (docs/differences.md row 29 (the owner's decision on): Legacy's sign-in does not read the active mark (login.php:12-37), so an inactive account signs in and books. The owner decided that an inactive account is refused at sign-in and its sessions end at their next request; the spec asserts the decided behaviour, which legacy does not have. |

**Stories:** 54 in scope · 27 tested · 27 preserved (parity or approved) · 27 untested
- untested: S-01.01.05 No limit on guessing beyond the per-account lockout
- untested: S-01.01.06 Return to the page that asked for sign-in
- untested: S-01.01.08 Stay signed in while using the site
- untested: S-01.01.09 Protection of the session and of the responses
- untested: S-01.03.05 Error and success messages are set apart
- untested: S-01.03.06 Addresses that are not pages
- untested: S-04.01.01 Create a staff account
- untested: S-04.01.02 What is kept about each account
- untested: S-04.01.03 Mark an account inactive
- untested: S-04.01.04 Unlock a locked-out account
- untested: S-04.01.05 Reset a forgotten password
- untested: S-04.02.01 Add a seminar
- untested: S-04.02.02 Change or remove a seminar
- untested: S-04.02.03 See who has booked
- untested: S-04.03.01 Change the site name and contact address without editing files
- untested: S-04.03.02 Set the sender of the mails
- untested: S-04.03.03 Set the time zone
- untested: S-04.03.04 Switch the waiting list on or off
- untested: S-04.03.05 Server settings that need a file edit
- untested: S-04.04.01 Reset a test copy
- untested: S-04.04.02 Sample data in a test copy
- untested: S-04.05.01 Database not available
- untested: S-04.05.02 Unexpected database errors
- untested: S-04.05.03 No log and no health check
- untested: S-02.02.07 Dietary needs with a booking
- untested: S-02.03.04 When the confirmation mail cannot be sent
- untested: S-03.01.05 No deadline on cancelling

## By story

| Story | `required` | Both | New side only | Not tested |
|---|---|---|---|---|
| S-01.01.01 | 3 | 3 | 0 |  |
| S-01.01.02 | 2 | 2 | 0 |  |
| S-01.01.03 | 2 | 2 | 0 |  |
| S-01.01.04 | 1 | 1 | 0 |  |
| S-01.01.05 | 1 | 0 | 1 |  |
| S-01.01.07 | 3 | 0 | 3 |  |
| S-01.02.01 | 1 | 1 | 0 |  |
| S-01.03.01 | 1 | 1 | 0 |  |
| S-01.03.02 | 1 | 1 | 0 |  |
| S-01.03.03 | 1 | 1 | 0 |  |
| S-01.03.04 | 2 | 1 | 1 |  |
| S-04.01.01 | 3 | 1 | 2 |  |
| S-04.01.02 | 2 | 0 | 2 |  |
| S-04.01.03 | 3 | 0 | 3 |  |
| S-04.01.04 | 3 | 0 | 3 |  |
| S-04.01.05 | 1 | 0 | 1 |  |
| S-04.02.01 | 2 | 0 | 2 |  |
| S-04.02.02 | 3 | 0 | 3 |  |
| S-04.02.03 | 2 | 0 | 2 |  |
| S-04.03.01 | 1 | 0 | 1 |  |
| S-04.03.02 | 2 | 1 | 1 |  |
| S-04.03.03 | 2 | 0 | 2 |  |
| S-04.03.05 | 2 | 0 | 2 |  |
| S-04.04.02 | 1 | 0 | 1 |  |
| S-02.01.01 | 5 | 4 | 1 |  |
| S-02.01.02 | 2 | 2 | 0 |  |
| S-02.01.03 | 4 | 4 | 0 |  |
| S-02.02.01 | 1 | 1 | 0 |  |
| S-02.02.02 | 5 | 5 | 0 |  |
| S-02.02.03 | 4 | 2 | 2 |  |
| S-02.02.04 | 3 | 3 | 0 |  |
| S-02.02.05 | 2 | 2 | 0 |  |
| S-02.02.06 | 1 | 1 | 0 |  |
| S-02.02.07 | 4 | 0 | 4 |  |
| S-02.02.08 | 3 | 2 | 1 |  |
| S-02.03.01 | 4 | 4 | 0 |  |
| S-02.03.02 | 4 | 4 | 0 |  |
| S-02.03.03 | 2 | 1 | 1 |  |
| S-03.01.01 | 2 | 2 | 0 |  |
| S-03.01.02 | 3 | 3 | 0 |  |
| S-03.01.03 | 5 | 4 | 1 |  |
| S-03.01.04 | 3 | 3 | 0 |  |
| S-03.01.05 | 2 | 0 | 2 |  |
| QR | 12 | 3 | 9 |  |

## Every `required` criterion

| Criterion | Level | A test that holds it | Why not on both |
|---|---|---|---|
| S-01.01.01 #1a | both | specs/sign-in.spec.ts: S-01.01.01 #1a: the right address and password sign the member of staff in and show the seminar list @smoke |  |
| S-01.01.01 #2 | both | specs/sign-in.spec.ts: S-01.01.01 #2, #3: the password must match exactly, and a sign-in sets the count of wrong passwords back to 0 |  |
| S-01.01.01 #3 | both | specs/sign-in.spec.ts: S-01.01.01 #2, #3: the password must match exactly, and a sign-in sets the count of wrong passwords back to 0 |  |
| S-01.01.02 #1 | both | specs/sign-in.spec.ts: S-01.01.02 #1: spaces before and after the typed address are ignored |  |
| S-01.01.02 #2 | both | specs/sign-in.spec.ts: S-01.01.02 #2: an address typed with capitals reaches the account |  |
| S-01.01.03 #1 | both | specs/sign-in.spec.ts: S-01.01.03 #1, #2: an unknown address, a wrong password and a locked-out account are all refused with the same message |  |
| S-01.01.03 #2 | both | specs/sign-in.spec.ts: S-01.01.03 #1, #2: an unknown address, a wrong password and a locked-out account are all refused with the same message |  |
| S-01.01.04 #2 | both | specs/sign-in.spec.ts: S-01.01.04 #2: after five wrong passwords even the right password is refused: the per-account limit of QR-14a |  |
| S-01.01.05 #3a | new side only | test/integration/sign-in.test.ts: A3: QR-08a: S-01.01.05 #3a, S-04.01.02 #3a: the right address and password sign in, set the count to 0 and record the sign-in moment | differences row 21 (one-side-only) |
| S-01.01.07 #1 | new side only | test/integration/team-guide.test.ts: A3: S-04.01.03 #1, #2, S-01.01.07 #1: an account marked inactive by the guide's statement is stored inactive and refused at sign-in; marked active again, it signs in and books | differences row 21 (one-side-only) |
| S-01.01.07 #2 | new side only | specs/sign-in.spec.ts: S-01.01.07 #2, #3, S-04.01.03 #2: an account marked inactive is refused with the usual words and is not signed in, so it cannot book | differences row 29 (approved-change) |
| S-01.01.07 #3 | new side only | specs/sign-in.spec.ts: S-01.01.07 #2, #3, S-04.01.03 #2: an account marked inactive is refused with the usual words and is not signed in, so it cannot book | differences row 29 (approved-change) |
| S-01.02.01 #1 | both | specs/sign-out.spec.ts: S-01.02.01 #1: after signing out no page treats the person as signed in, and booking asks for sign-in again |  |
| S-01.03.01 #3 | both | specs/frame/site-name.spec.ts: S-01.03.01 #3: with the seed data the site name is "Staff Development Seminars" and the list is titled "Seminars - Staff Development Seminars" @smoke |  |
| S-01.03.02 #1a | both | specs/page-frame.spec.ts: S-01.03.02 #1a: the pages say "Signed in as" with the account's name, and stop saying it once signed out |  |
| S-01.03.03 #1 | both | specs/page-frame.spec.ts: S-01.03.03 #1: every page ends with the contact line and the seed's contact address |  |
| S-01.03.04 #1 | both | specs/page-frame.spec.ts: S-01.03.04 #1: sign-in says to email the contact address about a forgotten password |  |
| S-01.03.04 #3a | new side only | test/integration/forms.test.ts: A14: S-01.03.04 #2, #3a: the route list holds no account-creation or password route | differences row 28 (one-side-only) |
| S-04.01.01 #1a | new side only | test/integration/team-guide.test.ts: A3: DR-08: S-04.01.01 #1a, #2, #4, S-04.01.02 #1a: an account created by the guide's statement is active with no wrong passwords, signs in, and its name is shown and copied onto a booking | differences row 28 (one-side-only) |
| S-04.01.01 #2 | new side only | test/integration/team-guide.test.ts: A3: DR-08: S-04.01.01 #1a, #2, #4, S-04.01.02 #1a: an account created by the guide's statement is active with no wrong passwords, signs in, and its name is shown and copied onto a booking | differences row 21 (one-side-only) |
| S-04.01.01 #4 | both | specs/cancelling.spec.ts: S-03.01.01 #2, S-04.01.01 #4: a member of staff signed in as someone else can cancel another person's booking, and the frame names the one signed in |  |
| S-04.01.02 #1a | new side only | test/integration/team-guide.test.ts: A3: DR-08: S-04.01.01 #1a, #2, #4, S-04.01.02 #1a: an account created by the guide's statement is active with no wrong passwords, signs in, and its name is shown and copied onto a booking | differences row 21 (one-side-only) |
| S-04.01.02 #3a | new side only | test/integration/sign-in.test.ts: A3: QR-08a: S-01.01.05 #3a, S-04.01.02 #3a: the right address and password sign in, set the count to 0 and record the sign-in moment | differences row 21 (one-side-only) |
| S-04.01.03 #1 | new side only | test/integration/team-guide.test.ts: A3: S-04.01.03 #1, #2, S-01.01.07 #1: an account marked inactive by the guide's statement is stored inactive and refused at sign-in; marked active again, it signs in and books | differences row 21 (one-side-only) |
| S-04.01.03 #2 | new side only | specs/sign-in.spec.ts: S-01.01.07 #2, #3, S-04.01.03 #2: an account marked inactive is refused with the usual words and is not signed in, so it cannot book | differences row 29 (approved-change) |
| S-04.01.03 #3 | new side only | test/integration/team-guide.test.ts: A7: S-04.01.03 #3a, S-04.02.02 #3a: no statement in the guide deletes or empties a record, and a seminar or account with bookings cannot be deleted | differences row 21 (one-side-only) |
| S-04.01.04 #1 | new side only | test/integration/sign-in.test.ts: A3: QR-01: S-04.01.04 #1: 15 minutes after the last wrong password the right password signs in again | differences row 23 (one-side-only) |
| S-04.01.04 #2 | new side only | test/integration/team-guide.test.ts: A3: S-04.01.04 #2: the guide's unlock sets the count of wrong passwords to 0 and lets a locked-out account in at once | differences row 21 (one-side-only) |
| S-04.01.04 #4 | new side only | test/integration/team-guide.test.ts: A6: S-04.01.04 #4a: no mail is sent on a lockout or on the guide's unlock | differences row 21 (one-side-only) |
| S-04.01.05 #1a | new side only | test/integration/team-guide.test.ts: DR-08: S-04.01.01 #2, S-04.01.05 #1a: answers holding quotes and backslashes are stored exactly as typed: the name, and passwords that sign in | differences row 21 (one-side-only) |
| S-04.02.01 #1a | new side only | test/integration/team-guide.test.ts: S-04.02.01 #1a, #2: a seminar added by the guide's statement shows on the next page load, with 20 places when none is given | differences row 21 (one-side-only) |
| S-04.02.01 #2 | new side only | test/integration/team-guide.test.ts: S-04.02.01 #1a, #2: a seminar added by the guide's statement shows on the next page load, with 20 places when none is given | differences row 21 (one-side-only) |
| S-04.02.02 #1a | new side only | test/integration/team-guide.test.ts: S-04.02.02 #1a: a change made by the guide's statement shows on the next page load, what is left empty is kept, and a wrong number changes nothing | differences row 21 (one-side-only) |
| S-04.02.02 #2 | new side only | test/integration/team-guide.test.ts: A6: S-04.02.02 #2: no mail is sent when the guide's statements change or remove a seminar | differences row 21 (one-side-only) |
| S-04.02.02 #3a | new side only | test/integration/records-kept.test.ts: A7: a seminar or account with bookings cannot be deleted, even by the owner (S-04.02.02 #3a) | differences row 21 (one-side-only) |
| S-04.02.03 #1a | new side only | test/integration/team-guide.test.ts: S-04.02.03 #1a, #3: the guide's bookings query gives who booked with their dietary needs, and the cancelled bookings with their moments | differences row 21 (one-side-only) |
| S-04.02.03 #3 | new side only | test/integration/team-guide.test.ts: S-04.02.03 #1a, #3: the guide's bookings query gives who booked with their dietary needs, and the cancelled bookings with their moments | differences row 21 (one-side-only) |
| S-04.03.01 #1 | new side only | test/integration/server.test.ts: A2: S-01.03.01 #3, S-04.03.01 #1: the site name and contact address are read for each request | differences row 24 (one-side-only) |
| S-04.03.02 #1 | new side only | test/integration/booking.test.ts: A6: S-02.03.01 #1, #2, #3, #4, S-02.03.02 #1-#4, S-02.02.08 #4, S-04.03.02 #1: one plain-text mail to the account, from mail_from, with the body and a cancel link whose key's hash is stored | differences row 24 (one-side-only) |
| S-04.03.02 #2 | both | specs/confirmation-mail.spec.ts: S-02.03.01 #1, #2, #3, S-04.03.02 #2: a booking sends exactly one mail, to the account's address only, from the configured sender, with the seminar in the subject |  |
| S-04.03.03 #1 | new side only | test/integration/booking.test.ts: A2: QR-02: QR-06: S-02.02.03 #1, S-04.03.03 #1: the loader says closed from 17:00 on the day before, in the site's zone | differences row 22 (one-side-only) |
| S-04.03.03 #2 | new side only | test/integration/team-guide.test.ts: A2: S-04.03.03 #2: the guide's start block shows times in the timezone setting's zone, or in Europe/London when it is missing or unknown | differences row 24 (one-side-only) |
| S-04.03.05 #1a | new side only | test/unit/config.test.ts: A19: QR-01: S-04.03.05 #1a: a complete configuration is read, with the organisation's values as defaults (DR-09) | differences row 24 (one-side-only) |
| S-04.03.05 #3 | new side only | test/integration/booking.test.ts: A6: QR-16a, S-02.03.03 #1a, S-04.03.05 #3: a forged Host or X-Forwarded-Host does not reach the link | differences row 25 (one-side-only) |
| S-04.04.02 #1 | new side only | test/integration/reference-data.test.ts: S-04.04.02 #1: a setting the team changed keeps its value | differences row 24 (one-side-only) |
| S-02.01.01 #1 | both | specs/seminar-list.spec.ts: S-02.01.01 #1, #2, #3a, #4: every seminar from today on is listed, today's included, in date order, to visitors and members of staff alike @smoke |  |
| S-02.01.01 #2 | both | specs/seminar-list.spec.ts: S-02.01.01 #1, #2, #3a, #4: every seminar from today on is listed, today's included, in date order, to visitors and members of staff alike @smoke |  |
| S-02.01.01 #3a | both | specs/seminar-list.spec.ts: S-02.01.01 #1, #2, #3a, #4: every seminar from today on is listed, today's included, in date order, to visitors and members of staff alike @smoke |  |
| S-02.01.01 #4 | both | specs/seminar-list.spec.ts: S-02.01.01 #1, #2, #3a, #4: every seminar from today on is listed, today's included, in date order, to visitors and members of staff alike @smoke |  |
| S-02.01.01 #5 | new side only | test/integration/seminar-list.test.ts: S-02.01.01 #5: with no seminar dated today or later the list is empty | differences row 27 (one-side-only) |
| S-02.01.02 #1a | both | specs/seminar-list.spec.ts: S-02.01.02 #1a, #2: each seminar shows its date, its start time as stored, its title and its room |  |
| S-02.01.02 #2 | both | specs/seminar-list.spec.ts: S-02.01.02 #1a, #2: each seminar shows its date, its start time as stored, its title and its room |  |
| S-02.01.03 #1 | both | specs/seminar-list.spec.ts: S-02.01.03 #1, #4a: only bookings that are not cancelled take a place, and a cancelled booking frees its place at once |  |
| S-02.01.03 #2 | both | specs/seminar-list.spec.ts: S-02.01.03 #2, #3: the places left are the capacity less the places taken, and "Full" once the places taken reach the capacity or pass it |  |
| S-02.01.03 #3 | both | specs/seminar-list.spec.ts: S-02.01.03 #2, #3: the places left are the capacity less the places taken, and "Full" once the places taken reach the capacity or pass it |  |
| S-02.01.03 #4a | both | specs/seminar-list.spec.ts: S-02.01.03 #1, #4a: only bookings that are not cancelled take a place, and a cancelled booking frees its place at once |  |
| S-02.02.01 #1a | both | specs/booking.spec.ts: S-02.02.01 #1a: a visitor who asks to book is asked to sign in and no booking is made, while a signed-in member of staff is offered the booking |  |
| S-02.02.02 #1a | both | specs/booking.spec.ts: S-02.02.02 #1a, #3, #4, #5: before booking, the page shows the seminar, when and where, who the booking is for, the dietary field and the deadline |  |
| S-02.02.02 #2 | both | specs/booking.spec.ts: S-02.02.02 #2: the description is shown as typed, and nothing is shown for a seminar without one |  |
| S-02.02.02 #3 | both | specs/booking.spec.ts: S-02.02.02 #1a, #3, #4, #5: before booking, the page shows the seminar, when and where, who the booking is for, the dietary field and the deadline |  |
| S-02.02.02 #4 | both | specs/booking.spec.ts: S-02.02.02 #1a, #3, #4, #5: before booking, the page shows the seminar, when and where, who the booking is for, the dietary field and the deadline |  |
| S-02.02.02 #5 | both | specs/booking.spec.ts: S-02.02.02 #1a, #3, #4, #5: before booking, the page shows the seminar, when and where, who the booking is for, the dietary field and the deadline |  |
| S-02.02.03 #1 | new side only | test/integration/booking.test.ts: A4: S-02.02.03 #1, #4: the deadline is judged on the moment read after the seminar's lock | differences row 22 (one-side-only) |
| S-02.02.03 #2 | both | specs/booking.spec.ts: S-02.02.03 #2, #3: booking a seminar dated today is closed: the person is told so and offered no way to book |  |
| S-02.02.03 #3 | both | specs/booking.spec.ts: S-02.02.03 #2, #3: booking a seminar dated today is closed: the person is told so and offered no way to book |  |
| S-02.02.03 #4 | new side only | test/integration/booking.test.ts: A4: S-02.02.03 #4, S-02.02.04 #1a, S-02.02.05 #1a, #1b, A7: refusals (closed, already booked, full, removed, unknown) change nothing | differences row 22 (one-side-only) |
| S-02.02.04 #1a | both | specs/booking.spec.ts: S-02.02.04 #1a, #3: an account that holds a place is refused a second one and no second booking is made, while another account can still book |  |
| S-02.02.04 #2 | both | specs/booking.spec.ts: S-02.02.04 #2, S-03.01.03 #5: after cancelling, the same seminar can be booked again, which makes a new booking |  |
| S-02.02.04 #3 | both | specs/booking.spec.ts: S-02.02.04 #1a, #3: an account that holds a place is refused a second one and no second booking is made, while another account can still book |  |
| S-02.02.05 #1a | both | specs/booking.spec.ts: S-02.02.05 #1a, #3: on a seminar over its capacity a booking is refused as full and nothing is booked, and someone already booked on it is told that first |  |
| S-02.02.05 #3 | both | specs/booking.spec.ts: S-02.02.05 #1a, #3: on a seminar over its capacity a booking is refused as full and nothing is booked, and someone already booked on it is told that first |  |
| S-02.02.06 #5 | both | specs/booking.spec.ts: S-02.02.06 #5: with the shipped setting, a booking on a seminar over its capacity is refused as full, as in the capacity story |  |
| S-02.02.07 #1 | new side only | test/unit/booking.test.ts: A22: S-02.02.07 #1: no dietary text is empty text | differences row 21 (one-side-only) |
| S-02.02.07 #2 | new side only | test/integration/booking.test.ts: A4: S-02.02.08 #1, #2, S-02.02.07 #2, #3a, #4, QR-05: what is stored: the account, a copy of its name, the dietary text trimmed and cut, the key's hash and the moment | differences row 21 (one-side-only) |
| S-02.02.07 #3a | new side only | test/integration/booking.test.ts: A4: S-02.02.08 #1, #2, S-02.02.07 #2, #3a, #4, QR-05: what is stored: the account, a copy of its name, the dietary text trimmed and cut, the key's hash and the moment | differences row 7 (legacy-bug) |
| S-02.02.07 #4 | new side only | test/integration/booking.test.ts: A4: S-02.02.08 #1, #2, S-02.02.07 #2, #3a, #4, QR-05: what is stored: the account, a copy of its name, the dietary text trimmed and cut, the key's hash and the moment | differences row 21 (one-side-only) |
| S-02.02.08 #1 | new side only | test/integration/booking.test.ts: A4: S-02.02.08 #1, #2, S-02.02.07 #2, #3a, #4, QR-05: what is stored: the account, a copy of its name, the dietary text trimmed and cut, the key's hash and the moment | differences row 21 (one-side-only) |
| S-02.02.08 #2 | both | specs/booking.spec.ts: S-02.02.08 #2, #4: after booking, the person is told the place is booked and where the confirmation went, and the place counts at once @smoke |  |
| S-02.02.08 #4 | both | specs/booking.spec.ts: S-02.02.08 #2, #4: after booking, the person is told the place is booked and where the confirmation went, and the place counts at once @smoke |  |
| S-02.03.01 #1 | both | specs/confirmation-mail.spec.ts: S-02.03.01 #1, #2, #3, S-04.03.02 #2: a booking sends exactly one mail, to the account's address only, from the configured sender, with the seminar in the subject |  |
| S-02.03.01 #2 | both | specs/confirmation-mail.spec.ts: S-02.03.01 #1, #2, #3, S-04.03.02 #2: a booking sends exactly one mail, to the account's address only, from the configured sender, with the seminar in the subject |  |
| S-02.03.01 #3 | both | specs/confirmation-mail.spec.ts: S-02.03.01 #1, #2, #3, S-04.03.02 #2: a booking sends exactly one mail, to the account's address only, from the configured sender, with the seminar in the subject |  |
| S-02.03.01 #5 | both | specs/confirmation-mail.spec.ts: S-02.03.01 #5: no mail is sent when a booking is refused, as already booked or as full |  |
| S-02.03.02 #1 | both | specs/confirmation-mail.spec.ts: S-02.03.02 #1, #2, #3, #4: the body greets the person by name, names the seminar, its full date, start time and room, gives the cancel link and closes with "Staff Development" |  |
| S-02.03.02 #2 | both | specs/confirmation-mail.spec.ts: S-02.03.02 #1, #2, #3, #4: the body greets the person by name, names the seminar, its full date, start time and room, gives the cancel link and closes with "Staff Development" |  |
| S-02.03.02 #3 | both | specs/confirmation-mail.spec.ts: S-02.03.02 #1, #2, #3, #4: the body greets the person by name, names the seminar, its full date, start time and room, gives the cancel link and closes with "Staff Development" |  |
| S-02.03.02 #4 | both | specs/confirmation-mail.spec.ts: S-02.03.02 #1, #2, #3, #4: the body greets the person by name, names the seminar, its full date, start time and room, gives the cancel link and closes with "Staff Development" |  |
| S-02.03.03 #1a | new side only | test/integration/booking.test.ts: A6: QR-16a, S-02.03.03 #1a, S-04.03.05 #3: a forged Host or X-Forwarded-Host does not reach the link | differences row 25 (one-side-only) |
| S-02.03.03 #4 | both | specs/confirmation-mail.spec.ts: S-02.03.03 #4: following the link opens the cancellation of that booking without signing in |  |
| S-03.01.01 #1 | both | specs/cancelling.spec.ts: S-03.01.01 #1: whoever opens the cancel link can cancel the booking without signing in |  |
| S-03.01.01 #2 | both | specs/cancelling.spec.ts: S-03.01.01 #2, S-04.01.01 #4: a member of staff signed in as someone else can cancel another person's booking, and the frame names the one signed in |  |
| S-03.01.02 #1 | both | specs/cancelling.spec.ts: S-03.01.02 #1, #2, #3, S-04.01.01 #4: opening the link asks about the booking by the booked name, the full date and the start time, and cancels nothing until "Yes, cancel my place" is used @smoke |  |
| S-03.01.02 #2 | both | specs/cancelling.spec.ts: S-03.01.02 #1, #2, #3, S-04.01.01 #4: opening the link asks about the booking by the booked name, the full date and the start time, and cancels nothing until "Yes, cancel my place" is used @smoke |  |
| S-03.01.02 #3 | both | specs/cancelling.spec.ts: S-03.01.02 #1, #2, #3, S-04.01.01 #4: opening the link asks about the booking by the booked name, the full date and the start time, and cancels nothing until "Yes, cancel my place" is used @smoke |  |
| S-03.01.03 #1 | new side only | test/integration/cancelling.test.ts: A1: A5: QR-07: S-03.01.03 #1, #2, S-03.01.05 #1: confirming on the seminar's own date sets the cancellation moment once and changes nothing else | differences row 21 (one-side-only) |
| S-03.01.03 #2 | both | specs/cancelling.spec.ts: S-03.01.03 #2, #3, #4a: on confirming, the person is told the place is cancelled, no mail is sent, and the place stops counting at once @smoke |  |
| S-03.01.03 #3 | both | specs/cancelling.spec.ts: S-03.01.03 #2, #3, #4a: on confirming, the person is told the place is cancelled, no mail is sent, and the place stops counting at once @smoke |  |
| S-03.01.03 #4a | both | specs/cancelling.spec.ts: S-03.01.03 #2, #3, #4a: on confirming, the person is told the place is cancelled, no mail is sent, and the place stops counting at once @smoke |  |
| S-03.01.03 #5 | both | specs/booking.spec.ts: S-02.02.04 #2, S-03.01.03 #5: after cancelling, the same seminar can be booked again, which makes a new booking |  |
| S-03.01.04 #1 | both | specs/cancelling.spec.ts: S-03.01.04 #1: a cancel link that names no booking gets the message, offers nothing to confirm, and changes no seminar's places |  |
| S-03.01.04 #2 | both | specs/cancelling.spec.ts: S-03.01.04 #2, #3: a cancelled booking's link, opened again or confirmed a second time, gets the one message that does not say which case applies, and changes nothing |  |
| S-03.01.04 #3 | both | specs/cancelling.spec.ts: S-03.01.04 #2, #3: a cancelled booking's link, opened again or confirmed a second time, gets the one message that does not say which case applies, and changes nothing |  |
| S-03.01.05 #1 | new side only | test/integration/cancelling.test.ts: A1: A5: QR-07: S-03.01.03 #1, #2, S-03.01.05 #1: confirming on the seminar's own date sets the cancellation moment once and changes nothing else | differences row 1 (approved-change) |
| S-03.01.05 #2 | new side only | test/integration/cancelling.test.ts: A5: S-03.01.04 #1, #2, #3, S-03.01.05 #2: every other case changes nothing and shows its message, on opening and on confirming alike[unknown] | differences row 1 (approved-change) |
| QR #QR-01 | new side only | test/integration/booking.test.ts: A19: QR-01: QR-02: the organisation's values come from the configuration only: rows in the settings table that name them change nothing | differences row 9 (legacy-bug) |
| QR #QR-02 | new side only | test/integration/booking.test.ts: A2: QR-02: QR-06: S-02.02.03 #1, S-04.03.03 #1: the loader says closed from 17:00 on the day before, in the site's zone | differences row 13 (legacy-bug) |
| QR #QR-03a | new side only | test/integration/booking.test.ts: A4: QR-03: simultaneous bookings for the last place store one, and the seminar never holds more than its capacity | differences row 5 (legacy-bug) |
| QR #QR-04a | new side only | test/integration/booking.test.ts: A4: QR-04: simultaneous submissions by one account store one booking; the others are told it already has a place | differences row 26 (one-side-only) |
| QR #QR-05a | new side only | test/integration/booking.test.ts: A4: S-02.02.08 #1, #2, S-02.02.07 #2, #3a, #4, QR-05: what is stored: the account, a copy of its name, the dietary text trimmed and cut, the key's hash and the moment | differences row 7 (legacy-bug) |
| QR #QR-06a | new side only | test/integration/booking.test.ts: A2: QR-02: QR-06: S-02.02.03 #1, S-04.03.03 #1: the loader says closed from 17:00 on the day before, in the site's zone | differences row 22 (one-side-only) |
| QR #QR-07 | new side only | test/integration/cancelling.test.ts: A1: A5: QR-07: S-03.01.03 #1, #2, S-03.01.05 #1: confirming on the seminar's own date sets the cancellation moment once and changes nothing else | differences row 21 (one-side-only) |
| QR #QR-08a | new side only | test/integration/sign-in.test.ts: A3: QR-08a: S-01.01.05 #3a, S-04.01.02 #3a: the right address and password sign in, set the count to 0 and record the sign-in moment | differences row 21 (one-side-only) |
| QR #QR-13a | both | specs/cancelling.spec.ts: QR-13a: a second cancellation of a booking already cancelled changes nothing and shows "This booking could not be found, or it has already been cancelled." |  |
| QR #QR-14a | both | specs/sign-in.spec.ts: S-01.01.04 #2: after five wrong passwords even the right password is refused: the per-account limit of QR-14a |  |
| QR #QR-16a | new side only | test/integration/booking.test.ts: A6: QR-16a, S-02.03.03 #1a, S-04.03.05 #3: a forged Host or X-Forwarded-Host does not reach the link | differences row 25 (one-side-only) |
| QR #QR-23a | both | specs/cancelling.spec.ts: QR-23a: whoever holds the cancel link may cancel the booking without signing in |  |
