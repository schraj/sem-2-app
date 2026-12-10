# User guide for members of staff (first draft)

This is a first draft of the guide for members of staff. It was written by running walkthrough 2.1 of
`docs/domain-briefing.md` ("Member of staff: book a place, get the mail, cancel") on the new application, step by step,
and comparing each step with what the briefing shows for the legacy application.

**True at commit:** `87670c1` (main; run on `0df3a44`, the head of #166, whose merge it is, with the same code). The run was made on 10 December 2026 (Europe/London),
in a headless Chromium browser that could reach no host other than `localhost`.

**How to read "same" and "different".** Every page has the new look: the Pico CSS default theme, and messages that start
with the word "Error:" or "Success:" (`docs/differences.md` row 3). The look alone does not make a step "different".
A step is "different" when what a member of staff reads, the address they see, or what happens differs from the
briefing. Where the only difference is the "Error:" or "Success:" word in front of an unchanged message, the step
says so and cites row 3.

From step 4 on, every page shows "Signed in as Robin Walker" and a **Sign out button** at the top right. On legacy,
"Sign out" is a link (`docs/not-carried-over.md` row 5). It works the same way for the person: click it, and you are
signed out.

Dates move with the day you run the walkthrough. The walkthrough seminars are always 10 days ahead, so the screenshots
show different dates on the two applications (legacy: Friday 18 December 2026; new: Sunday 20 December 2026). That is
not a difference.

## Preparing the data

The walkthrough needs its own records, as briefing section 7 creates on legacy: two accounts (Robin Walker and
Alex Walker, with one password that you choose), two seminars 10 days ahead in Walkthrough Room A and B, and Alex's
booking that fills the one-place seminar. The rest of the list ("Introduction to Research Data Management" today, and
the other sample seminars) comes from the test seed.

1. Start a copy of the new application with the test seed, as `README.md` ("Run it on your machine", or `ci/start-app.sh`
   under "Test it") says.
2. Connect to its database as the owner role, as `docs/team-guide.md` ("Before you start") says:

   ```sh
   psql "postgres://seminars_owner@<host>:<port>/<database>"
   ```

3. Run the team guide's "Start of every session" statement. `logging_off` must be `t`; it also sets the session to the
   site's time zone, which "10 days ahead" below depends on.
4. Choose a walkthrough password and give it as an answer. Write it nowhere else.

   ```sql
   \prompt 'Walkthrough password: ' password
   ```

5. Then run the statements. The first four follow the team guide's "Create an account" and "Add a seminar"
   statements, with the walkthrough's values filled in. The team guide has no statement that creates a booking (people
   book through the site), so the last one is written for this walkthrough: it gives Alex the one place, with a random
   cancel key that nobody holds.

   ```sql
   INSERT INTO accounts (email, name, department, password_hash)
   VALUES ('sem-2-walk-robin@example.org', 'Robin Walker', 'Walkthrough',
           crypt(encode(digest(:'password', 'sha256'), 'hex'), gen_salt('bf', 12)));
   INSERT INTO accounts (email, name, department, password_hash)
   VALUES ('sem-2-walk-alex@example.org', 'Alex Walker', 'Walkthrough',
           crypt(encode(digest(:'password', 'sha256'), 'hex'), gen_salt('bf', 12)));

   INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description)
   VALUES ('sem-2-walk Minute Taking', current_date + 10, '10:00', 'Walkthrough Room A', 12,
           'How to take clear minutes. Bring a recent agenda.');
   INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description)
   VALUES ('sem-2-walk One-to-One Coaching', current_date + 10, '14:00', 'Walkthrough Room B', 1, 'A single place.');

   INSERT INTO bookings (seminar_id, account_id, name, dietary, cancel_key_hash)
   SELECT s.id, a.id, a.name, '', digest(gen_random_bytes(32), 'sha256')
   FROM seminars s, accounts a
   WHERE s.title = 'sem-2-walk One-to-One Coaching' AND a.email = 'sem-2-walk-alex@example.org';

   \unset password
   ```

6. The new application's mail goes to the copy's Mailpit (http://localhost:8025 unless you moved its ports). It stands
   in for Robin's mailbox in steps 11 and 12. Search it for `to:sem-2-walk-robin@example.org` to see only Robin's mail.

To run the walkthrough again, start the copy again on a fresh database (`ci/start-app.sh` makes one each time) and
repeat these statements.

## The walkthrough

### 1. Open the list of seminars

Open the site's address (in this run, `http://localhost:3377/`). You see "Upcoming seminars": a table of seminars from
today on, with Date, Time, Seminar, Room and Places, and a "Sign up" link in each row. "sem-2-walk Minute Taking" shows
"12 left". "sem-2-walk One-to-One Coaching" shows "Full". Today's seminar, "Introduction to Research Data Management",
is listed too. At the top right is "Sign in". The footer says "Questions about a seminar? Contact staffdev@example.org".

**Same as legacy.**

| Legacy | New |
|---|---|
| ![Legacy: the list, not signed in](briefing/legacy/m01-list.png) | ![New: the list, not signed in](user-guide/new/step-01.png) |

### 2. Choose a seminar before signing in

Click "Sign up" in the row of "sem-2-walk Minute Taking". You are not signed in, so the site shows the sign-in page:
"Sign in", the fields "Email address" and "Password", a "Sign in" button, and "Forgotten your password? Please email
staffdev@example.org." The address bar keeps where you were going: `/sign-in?next=%2Fseminars%2F9%2Fbook`.

**Different from legacy:** the address. Legacy shows `login.php?next=%2Fsignup.php%3Fid%3D…`; the new site has
addresses without `.php` (`docs/differences.md` row 2). The page itself says the same.

| Legacy | New |
|---|---|
| ![Legacy: sign in](briefing/legacy/m02-sign-in.png) | ![New: sign in](user-guide/new/step-02.png) |

### 3. A wrong password

Type `sem-2-walk-robin@example.org` and a wrong password, and click "Sign in". You see "Error: Sorry, that email address
and password do not match our records." The email address stays filled in; the password field is empty.

**Different from legacy:** the message starts with "Error:" (`docs/differences.md` row 3); its words are the same. The
address bar also differs: legacy then shows only `login.php`, while the new site still shows
`/sign-in?next=%2Fseminars%2F9%2Fbook` (`docs/not-carried-over.md` row 22, found by this draft; see "Differences not listed" below). On both, the next step still takes you to
the seminar you chose.

| Legacy | New |
|---|---|
| ![Legacy: refused](briefing/legacy/m03-refused.png) | ![New: refused](user-guide/new/step-03.png) |

### 4. Sign in

Type your walkthrough password and click "Sign in". You land on the booking page of "sem-2-walk Minute Taking", not on
the list: its title, "Sunday 20 December 2026 at 10:00, Walkthrough Room A", the description "How to take clear
minutes. Bring a recent agenda.", "Name: Robin Walker", a box "Dietary needs (optional)", a "Sign up" button and
"Sign-up closes at 17:00 the day before." At the top right: "Signed in as Robin Walker" and a "Sign out" button.

**Same as legacy,** apart from Sign out being a button rather than a link (`docs/not-carried-over.md` row 5). The page's
address is `/seminars/9/book` (legacy: `signup.php?id=…`; `docs/differences.md` row 2).

| Legacy | New |
|---|---|
| ![Legacy: booking page](briefing/legacy/m04-booking-page.png) | ![New: booking page](user-guide/new/step-04.png) |

### 5. Book a place

Type `Vegetarian` in "Dietary needs (optional)" and click "Sign up". The page shows the seminar's title, date, room and
description, then "Success: Thank you, your place is booked. A confirmation has been sent to
sem-2-walk-robin@example.org." and a link "Back to the list".

**Different from legacy:** only the word "Success:" in front of the message (`docs/differences.md` row 3).

| Legacy | New |
|---|---|
| ![Legacy: booked](briefing/legacy/m05-booked.png) | ![New: booked](user-guide/new/step-05.png) |

### 6. Back to the list

Click "Back to the list". "sem-2-walk Minute Taking" now shows "11 left".

**Same as legacy.**

| Legacy | New |
|---|---|
| ![Legacy: list after booking](briefing/legacy/m06-list-after.png) | ![New: list after booking](user-guide/new/step-06.png) |

### 7. Try to book the same seminar again

Click "Sign up" for "sem-2-walk Minute Taking" again, then "Sign up" on the form. You see "Error: You already have a
place on this seminar." and the form again, with the dietary box empty.

**Different from legacy:** only the word "Error:" in front of the message (`docs/differences.md` row 3).

| Legacy | New |
|---|---|
| ![Legacy: already booked](briefing/legacy/m07-already.png) | ![New: already booked](user-guide/new/step-07.png) |

### 8. Open a full seminar

Go back to the list and click "Sign up" for "sem-2-walk One-to-One Coaching", which the list shows as "Full". The form
looks like any other. Nothing on it says the seminar is full.

**Same as legacy.**

| Legacy | New |
|---|---|
| ![Legacy: form of a full seminar](briefing/legacy/m08-full-form.png) | ![New: form of a full seminar](user-guide/new/step-08.png) |

### 9. Try to book the full seminar

Click "Sign up". The new site **refuses** the booking: "Error: Sorry, this seminar is full.", and the form is shown
again. No mail is sent for it (step 11). The list still shows the seminar as "Full".

**Different from legacy:** legacy accepts this booking ("Thank you, your place is booked…"), so a full seminar takes
one booking more than its places. The new site fixes this defect (`docs/differences.md` row 5, B-09).

| Legacy | New |
|---|---|
| ![Legacy: full seminar accepted](briefing/legacy/m09-full-accepted.png) | ![New: full seminar refused](user-guide/new/step-09.png) |

### 10. A seminar whose sign-up has closed

Go back to the list and click "Sign up" for today's "Introduction to Research Data Management". You see the seminar's
title, date, room and description, then "Error: Sign-up for this seminar has closed." and a "Back to the list" link.
There is no form: booking closes at 17:00 the day before.

**Different from legacy:** only the word "Error:" in front of the message (`docs/differences.md` row 3).

| Legacy | New |
|---|---|
| ![Legacy: closed](briefing/legacy/m10-closed.png) | ![New: closed](user-guide/new/step-10.png) |

### 11. Look in the mailbox

Open the mail catcher (Mailpit) and search for `to:sem-2-walk-robin@example.org`. It stands in for Robin's mailbox. You
see one mail: "Your place at: sem-2-walk Minute Taking", from "Staff Development".

**Different from legacy:** legacy's mailbox also holds "Your place at: sem-2-walk One-to-One Coaching", because legacy
booked the full seminar in step 9. The new site refused that booking, so it sent no mail for it (`docs/differences.md`
row 5). The mail catcher is a different program in this run (Mailpit for the new site), which is a test tool, not part
of either application.

| Legacy | New |
|---|---|
| ![Legacy: mailbox](briefing/legacy/m11-mailbox.png) | ![New: mailbox](user-guide/new/step-11.png) |

### 12. Read the confirmation mail

Open "Your place at: sem-2-walk Minute Taking". It is plain text, from "Staff Development <staffdev@example.org>":
"Dear Robin Walker,", "Thank you for signing up. Your place is booked:", the seminar, "Sunday 20 December 2026 at
10:00" and "Walkthrough Room A", then "If you can no longer come, please cancel so that someone else can have the
place:", a link, and "Staff Development".

**Different from legacy:** the link. Legacy's link is `http://localhost:8480//cancel.php?id=<number>`, where the number
is the booking's place in sequence. The new link is `<site address>/bookings/<key>/cancel`: no `.php`
(`docs/differences.md` row 2), a long random key that cannot be guessed instead of the booking number (row 10, B-10),
and a single `/` after the site address (row 18, B-15). The rest of the mail reads the same.

| Legacy | New |
|---|---|
| ![Legacy: the mail](briefing/legacy/m12-mail.png) | ![New: the mail](user-guide/new/step-12.png) |

### 13. Open the cancel link

Click the link. You see "Cancel a place": "Cancel the place for Robin Walker at sem-2-walk Minute Taking on Sunday 20
December 2026 at 10:00?", a button "Yes, cancel my place" and a link "Back to the list". Opening the link cancels
nothing yet.

**Same as legacy.** (The address is the mail's link: see step 12.)

| Legacy | New |
|---|---|
| ![Legacy: confirm cancel](briefing/legacy/m13-cancel-confirm.png) | ![New: confirm cancel](user-guide/new/step-13.png) |

### 14. Cancel the place

Click "Yes, cancel my place". You see "Success: Your place at sem-2-walk Minute Taking has been cancelled. Thank you for
letting us know." and "Back to the list". No mail is sent: Robin's mailbox still holds only the one mail from step 11.

**Different from legacy:** only the word "Success:" in front of the message (`docs/differences.md` row 3).

| Legacy | New |
|---|---|
| ![Legacy: cancelled](briefing/legacy/m14-cancelled.png) | ![New: cancelled](user-guide/new/step-14.png) |

### 15. The place is free again

Open the list again. "sem-2-walk Minute Taking" shows "12 left" again.

**Same as legacy.**

| Legacy | New |
|---|---|
| ![Legacy: place freed](briefing/legacy/m15-list-freed.png) | ![New: place freed](user-guide/new/step-15.png) |

### 16. Sign out

Click the "Sign out" button. You are back on the list, with "Sign in" at the top right and no message.

**Same as legacy** in what you see. Sign out is a button on the new site and a link on legacy
(`docs/not-carried-over.md` row 5).

| Legacy | New |
|---|---|
| ![Legacy: signed out](briefing/legacy/m16-signed-out.png) | ![New: signed out](user-guide/new/step-16.png) |

## Summary

| Step | Result | Reference |
|---|---|---|
| 1 | Same | |
| 2 | Different (address) | `docs/differences.md` row 2 |
| 3 | Different ("Error:" word; address bar) | `docs/differences.md` row 3; address bar not listed |
| 4 | Same | (Sign out button: `docs/not-carried-over.md` row 5) |
| 5 | Different ("Success:" word) | `docs/differences.md` row 3 |
| 6 | Same | |
| 7 | Different ("Error:" word) | `docs/differences.md` row 3 |
| 8 | Same | |
| 9 | Different (full seminar refused) | `docs/differences.md` row 5 |
| 10 | Different ("Error:" word) | `docs/differences.md` row 3 |
| 11 | Different (one mail, not two) | `docs/differences.md` row 5 |
| 12 | Different (cancel link) | `docs/differences.md` rows 2, 10, 18 |
| 13 | Same | |
| 14 | Different ("Success:" word) | `docs/differences.md` row 3 |
| 15 | Same | |
| 16 | Same | (Sign out button: `docs/not-carried-over.md` row 5) |

Seven steps are the same and nine are different. Five of the nine differ only by the "Error:" or "Success:" word in
front of an unchanged message.

## Differences not listed

- **Step 3, the address bar after a wrong password.** On legacy, after a refused sign-in the address bar shows only
  `login.php`; where the person was going is carried in a hidden field of the form (briefing step 3). On the new site
  the address bar still shows `/sign-in?next=%2Fseminars%2F9%2Fbook` after the refusal. No list recorded this when the
  draft was written; it is now `docs/not-carried-over.md` row 22. The outcome is the same: after the right password,
  both take the person to the seminar's booking page (step 4).