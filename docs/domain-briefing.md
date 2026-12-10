# Domain briefing: Staff Development Seminars

For the operator, to read with the legacy application open. True at legacy commit `cd6344d` of
`schraj/seminars-legacy` and at the requirements published on 2026-12-08 (issues #2–#106 of `schraj/sem-2-app`;
readable as one page in `docs/requirements.html`).

Every statement about legacy cites a file and line of the legacy code (`login.php:18`) or a story, bug or question of the
requirements (`S-02.02.05`, `B-09`, `Q-01`); where something is my inference and not a fact, it says so.

## 1. Who and what

### Roles

| Role | Who | How a person comes to hold it | What legacy lets them do |
|---|---|---|---|
| **Member of staff** | An employee with an account | The staff development team adds a row to the `accounts` table by hand; there is no self-registration (`README.txt:8`, S-04.01.01) | Sign in and out; see the list; book a place on a seminar with dietary needs; get the confirmation mail; cancel through the link in it |
| **Visitor** | Anyone not signed in, including whoever holds a cancel link | Nothing: anyone who opens the site | See the list (`index.php` has no check); cancel any booking whose link they hold (`cancel.php` has no check, S-03.01.01) |
| **Staff development team** | The people who run the programme and the site | Database access to the server; the application does not know them | Add accounts and seminars, change settings, unlock an account, read who booked — all by SQL, never through a page (`README.txt:51-82`, E-04) |
| **System** | The application itself | — | Sends the confirmation mail (`signup.php:50-61`) |

There is one signed-in role and no permissions beyond "signed in" (`includes/common.php:32-41`).

### The main things and how they relate

```mermaid
erDiagram
    ACCOUNT ||--o{ BOOKING : "makes"
    SEMINAR ||--o{ BOOKING : "has places taken by"
    SETTING }o..o{ SEMINAR : "time zone decides 'today' and the deadline"
    ACCOUNT {
        text email "sign-in name; lower case"
        text password "clear text in legacy"
        text name "shown in the header, copied onto bookings"
        int active "stored, never checked"
        int failed_logins "wrong passwords so far"
    }
    SEMINAR {
        text title
        text seminar_date "YYYY-MM-DD"
        text start_time "free text, e.g. 10:00"
        text room
        int capacity "number of places"
        text description
    }
    BOOKING {
        text name "copy of the account name"
        text dietary "optional, max 200"
        int created_at
        int cancelled_at "empty while live"
    }
    SETTING {
        text name "site_name, contact_email, mail_from, timezone, waitlist_enabled"
        text value
    }
```

- **Account** (`setup/schema.sql:6-17`). One per member of staff: email address, password, name, an unused
  department, an `active` mark that nothing reads (S-01.01.07, Q-01), and the sign-in counters behind the lockout
  (S-01.01.04). Made only by the staff development team in the database.
- **Seminar** (`setup/schema.sql:19-27`). One session of the programme: title, date, start time, room, number of places
  (capacity), optional description. Added only in the database (S-04.02.01). Seminars from today on are listed; the
  list shows how many places are left or "Full" (S-02.01.03).
- **Booking** (table `signups`, `setup/schema.sql:29-37`). One member of staff's place on one seminar. Legacy's pages call
  it "sign up"; this briefing and the new application call it a **booking**. It records the person's name as it was at
  booking and their dietary needs, which nothing ever shows (S-02.02.07, Q-10). A booking is never deleted; cancelling
  stamps it (S-03.01.03).
- **Setting** (`setup/schema.sql:1-4`). Values the team can change without touching files: site name, contact address,
  mail sender, time zone, and a waiting-list switch that cannot work (S-04.03.04, B-11, D-01).

### The life of each main record

**Booking**

```mermaid
stateDiagram-v2
    [*] --> Live: member of staff books (open, not full, not already booked)
    Live --> Cancelled: anyone with the mail link confirms the cancel
    Cancelled --> [*]: kept for ever; the same person may book again (a new booking)
```

- *Live*: counts as a place taken (`index.php:6`); blocks the same person booking the seminar again (S-02.02.04).
- *Cancelled*: `cancelled_at` set; no longer counts; nothing else changes and no mail is sent (S-03.01.03). There is no
  deadline for cancelling in legacy (S-03.01.05); the new application refuses it from the day after the seminar's date
  (your answer on Q-11, #12: an approved change).

**Seminar** (no state column; its state follows from the date, the clock and its bookings)

```mermaid
stateDiagram-v2
    [*] --> Open: added by the team with a future date
    Open --> Full: live bookings reach capacity
    Full --> Open: a booking is cancelled
    Open --> Closed: 17:00 on the day before
    Full --> Closed: 17:00 on the day before
    Closed --> Past: the day after its date
    Past --> [*]: no longer listed
```

- *Open*: listed with "N left"; bookable.
- *Full*: listed as "Full", but legacy still accepts one more booking (B-09).
- *Closed*: listed until the end of its day, still with a "Sign up" link, but the page says "Sign-up for this seminar has
  closed." (S-02.02.03).
- *Past*: not listed (S-02.01.01); in legacy its bookings can still be cancelled (S-03.01.05); in the new application
  not from the day after its date (Q-11, #12).

**Account**

```mermaid
stateDiagram-v2
    [*] --> Usable: added by the team
    Usable --> LockedOut: 5th wrong password
    LockedOut --> Usable: 15 minutes pass, or the team sets failed_logins to 0
    Usable --> Usable: right password resets the count
```

- *Locked out*: every sign-in refused, also with the right password, with the same message as a wrong password
  (S-01.01.03, S-01.01.04). After the 15 minutes the count is still 5, so a single further wrong password locks it again
  (B-02, inferred from the code).
- The `active` mark does not create a state: an "inactive" account signs in and books like any other (S-01.01.07).


## 2. Walkthroughs

Three walkthroughs, about ten minutes each, on the legacy copy described in section 7 ("Preparation"). They use their
own accounts and seminars (names starting `sem-2-walk`), which the tests never touch. `<your password>` is the
walkthrough password you chose in section 7. After each step a screenshot shows what legacy showed when this briefing
was written (dates move with the day you run it: the walkthrough seminars are always 10 days ahead).

### 2.1 Member of staff: book a place, get the mail, cancel (Robin Walker)

1. **Open `http://localhost:8480/`.** You see "Upcoming seminars": a table of seminars from today on, with Date, Time,
   Seminar, Room and Places. "sem-2-walk Minute Taking" shows "12 left"; "sem-2-walk One-to-One Coaching" shows "Full";
   today's seminar "Introduction to Research Data Management" is listed too. Top right: "Sign in". Footer: "Questions
   about a seminar? Contact staffdev@example.org". — S-02.01.01, S-02.01.02, S-02.01.03, S-01.03.03

   ![The list, not signed in](briefing/legacy/m01-list.png)

2. **Click "Sign up" in the row of "sem-2-walk Minute Taking".** You are not signed in, so you get the sign-in page:
   "Sign in", fields "Email address" and "Password", and "Forgotten your password? Please email staffdev@example.org."
   The address bar keeps where you were going, encoded (`login.php?next=%2Fsignup.php%3Fid%3D…`). — S-02.02.01,
   S-01.01.06, S-01.03.04

   ![Sign in](briefing/legacy/m02-sign-in.png)

3. **Type `sem-2-walk-robin@example.org` and a wrong password; click "Sign in".** You see "Sorry, that email address and
   password do not match our records." The address stays filled in; the password does not. The address bar now shows
   only `login.php`, but the page still carries where you were going (a hidden field), as step 4 shows. — S-01.01.03

   ![Refused](briefing/legacy/m03-refused.png)

4. **Type `<your password>` and click "Sign in".** You land on the booking page of "sem-2-walk Minute Taking" (not the
   list): title, "Friday 18 December 2026 at 10:00, Walkthrough Room A", the description, "Name: Robin Walker",
   "Dietary needs (optional)", a "Sign up" button and "Sign-up closes at 17:00 the day before." Top right: "Signed in as
   Robin Walker | Sign out". — S-01.01.01, S-01.01.06, S-01.03.02, S-02.02.02

   ![Booking page](briefing/legacy/m04-booking-page.png)

5. **Type `Vegetarian` in "Dietary needs (optional)" and click "Sign up".** You see "Thank you, your place is booked. A
   confirmation has been sent to sem-2-walk-robin@example.org." and "Back to the list". — S-02.02.08, S-02.02.07

   ![Booked](briefing/legacy/m05-booked.png)

6. **Click "Back to the list".** "sem-2-walk Minute Taking" now shows "11 left". — S-02.01.03

   ![List after booking](briefing/legacy/m06-list-after.png)

7. **Click its "Sign up" again, then "Sign up" on the form.** You see "You already have a place on this seminar." and the
   form again, with the dietary field empty. — S-02.02.04, S-02.02.07

   ![Already booked](briefing/legacy/m07-already.png)

8. **Go back to the list and click "Sign up" for "sem-2-walk One-to-One Coaching" (shown "Full").** The form looks like
   any other; nothing says the seminar is full. — S-02.02.05

   ![Form of a full seminar](briefing/legacy/m08-full-form.png)

9. **Click "Sign up".** Legacy **accepts** the booking ("Thank you, your place is booked…"), though the seminar has one
   place and it was taken: a full seminar takes one booking more than its capacity. This is a defect the new application
   fixes (B-09; section 4). The list still shows "Full". — S-02.02.05, B-09

   ![Full seminar accepted](briefing/legacy/m09-full-accepted.png)

10. **Go back to the list and click "Sign up" for today's "Introduction to Research Data Management".** You see
    "Sign-up for this seminar has closed.", a "Back to the list" link, and no form: booking closes at 17:00 the day
    before. — S-02.02.03

    ![Closed](briefing/legacy/m10-closed.png)

11. **Open the mail catcher, `http://localhost:8481/`.** It stands in for Robin's mailbox. You see the mails "Your place
    at: sem-2-walk Minute Taking" and "Your place at: sem-2-walk One-to-One Coaching", from "Staff Development". —
    S-02.03.01. (The mail catcher shows times in your browser's local time; the database queries in 2.3 show UTC.)

    ![Mailbox](briefing/legacy/m11-mailbox.png)

12. **Open "Your place at: sem-2-walk Minute Taking".** Plain text: "Dear Robin Walker,", "Thank you for signing up. Your
    place is booked:", the seminar, its date and time and room, "If you can no longer come, please cancel so that
    someone else can have the place:", a link `http://localhost:8480//cancel.php?id=<number>`, and "Staff Development".
    The number is the booking's position in sequence. — S-02.03.02, S-02.03.03

    ![The mail](briefing/legacy/m12-mail.png)

13. **Click the link.** "Cancel a place": "Cancel the place for **Robin Walker** at **sem-2-walk Minute Taking** on Friday
    18 December 2026 at 10:00?" and a button "Yes, cancel my place". Opening the link cancels nothing yet. — S-03.01.02

    ![Confirm cancel](briefing/legacy/m13-cancel-confirm.png)

14. **Click "Yes, cancel my place".** "Your place at sem-2-walk Minute Taking has been cancelled. Thank you for letting us
    know." No mail is sent. — S-03.01.03

    ![Cancelled](briefing/legacy/m14-cancelled.png)

15. **Open `http://localhost:8480/` again.** "sem-2-walk Minute Taking" shows "12 left" again. — S-03.01.03, S-02.01.03

    ![Place freed](briefing/legacy/m15-list-freed.png)

16. **Click "Sign out".** You are back on the list, with "Sign in" at the top right and no message. — S-01.02.01

    ![Signed out](briefing/legacy/m16-signed-out.png)

### 2.2 Visitor: what a cancel link lets anyone do

Continue from 2.1 (signed out). This is the visitor's part in what a member of staff submits: a booking can be cancelled
by whoever holds its link, without signing in.

1. **Stay signed out, in the same browser. In the mail catcher, open Robin's mail "Your place at: sem-2-walk Minute
   Taking" (not the coaching one) and look at its cancel link.** Note the number after `id=`; it was `14` when this was
   written and is whatever your copy gave. — S-02.03.03
2. **Type the same address with that number minus one (e.g. `…cancel.php?id=13`) in the address bar.** You see "Cancel the
   place for **Alex Walker** at **sem-2-walk One-to-One Coaching**…?" — someone else's booking, open to you without
   signing in. You could cancel it with one click (don't, or the next walkthrough loses its full seminar). This is the
   defect B-10; the new application keeps "whoever holds the link may cancel" but makes the link impossible to guess
   (section 4). — S-03.01.01, B-10

   ![Someone else's booking](briefing/legacy/v01-other-booking.png)

3. **Open Robin's own link again (the number from step 1).** "This booking could not be found, or it has already been
   cancelled." The same words would appear for a number that does not exist. — S-03.01.04

   ![Already cancelled](briefing/legacy/v02-already-cancelled.png)

### 2.3 Staff development team: reading bookings, unlocking an account

The team has no page; it works in the database (`README.txt:51-82` of the legacy code). Here you play the team with the
helper `scripts/walkthrough/legacy-sql.sh`, which runs one SQL statement on the legacy copy and prints the result; the
exact command lines are in section 7.

1. **See who has booked the walkthrough seminars, with dietary needs** (query 1 in section 7). You see Robin's cancelled
   booking with "Vegetarian" and a cancellation time, and the two live bookings on the coaching seminar (Alex's and
   Robin's: two bookings on one place). No page shows any of this. Times are UTC. — S-04.02.03, S-02.02.07, S-03.01.03

   ```
   title | name | dietary | booked | cancelled
   sem-2-walk One-to-One Coaching | Alex Walker |  | 2026-12-08 17:51:23 | NULL
   sem-2-walk Minute Taking | Robin Walker | Vegetarian | 2026-12-08 17:51:24 | 2026-12-08 17:51:28
   sem-2-walk One-to-One Coaching | Robin Walker |  | 2026-12-08 17:51:24 | NULL
   ```

2. **On `http://localhost:8480/login.php`, sign in as `sem-2-walk-alex@example.org` with a wrong password five times,
   then with `<your password>`.** The right password is refused too, with the same message as a wrong one: the account is
   locked for 15 minutes and nobody is told. — S-01.01.04, S-01.01.03

   ![Locked out](briefing/legacy/t01-locked-right-password.png)

3. **Look at the account, then unlock it** (queries 2 and 3 in section 7). The account shows `failed_logins` 5; setting
   it to 0 unlocks it at once (query 3 prints `(1 rows changed)`). — S-04.01.04, S-04.01.02
4. **Sign in as Alex with `<your password>`.** You are signed in ("Signed in as Alex Walker"). — S-01.01.01

   ![Unlocked](briefing/legacy/t02-unlocked-signed-in.png)

**How these walkthroughs were checked.** A subagent that had seen neither legacy nor its code followed sections 2 and
7 from this text alone, in a fresh clone (2026-12-08, 17:57–18:03 UTC). It got stuck at no step and saw nothing
different from the text; it reported six places where the wording could mislead a newcomer (which mail to use in 2.2,
the encoded return address, the return address disappearing from the address bar, the "Back to the list" link on a
closed seminar, the exact output of query 3, and local against UTC times). All six were corrected.

## 3. Glossary

Terms the design and the new application use that a newcomer would not know, with the walkthrough step where each is
seen.

| Term | Meaning | Seen at |
|---|---|---|
| **Seminar** | One session of the staff development programme, on one date, with a number of places. | 2.1 step 1 |
| **Booking** | One member of staff's place on one seminar. Legacy's pages say "sign up" and its table is `signups`; the new application says "booking" everywhere except where it keeps legacy's wording. | 2.1 step 5 |
| **Capacity** | A seminar's number of places. | 2.1 step 8 |
| **Places left / Full** | Capacity minus live bookings; "Full" when none are left. | 2.1 steps 1, 6 |
| **Live / cancelled booking** | A booking counts while live; cancelling stamps it with the time and it stops counting. It is never deleted. | 2.1 steps 14–15; 2.3 step 1 |
| **Booking deadline** ("sign-up closes") | 17:00 on the day before the seminar, in the site's time zone; a seminar today or earlier is closed. | 2.1 step 10 |
| **Site time zone** | The zone in which "today", the deadline and every date shown are taken: Europe/London. | 2.1 steps 1, 10 |
| **Dietary needs** | Optional free text given with a booking, up to 200 characters; stored, shown nowhere. | 2.1 step 5; 2.3 step 1 |
| **Confirmation mail** | The one mail the application sends: to the person who booked, with the seminar and the cancel link. | 2.1 steps 11–12 |
| **Cancel link** | The link in the confirmation mail; whoever holds it may cancel that booking without signing in. In the new application it carries a **cancel key**: a long random value that cannot be guessed from another link. | 2.1 step 13; 2.2 |
| **Lockout** | After 5 wrong passwords an account refuses every sign-in for 15 minutes. | 2.3 step 2 |
| **Unlocking** | The team setting the wrong-password count back to 0 in the database. | 2.3 step 3 |
| **Settings** | Values the team can change in the database without a new release: site name, contact address, mail sender, time zone. | 2.1 step 1 (site name, contact) |
| **Staff development team** | The people who run the programme; they work in the database, not through pages. | 2.3 |
| **Reference data** | What a new, empty installation needs before anyone can use it: the settings. No accounts. | — (section 7) |
| **Test seed** | The sample people, seminars and bookings that tests start from; only in test copies. | — |
| **Mail catcher** | A program that receives every mail the application sends and shows it on a web page, standing in for mailboxes in test copies (Mailpit here). | 2.1 step 11 |
| **Comparison test** (parity test) | A test that runs the same steps on legacy and on the new application and must pass on both. | — |
| **Class** (`required`, `convention`, `gap`, `leave`) | What the run brief says to do with each acceptance criterion: keep exactly and compare with legacy; do it the new stack's way; leave as is and log the missing feature; keep legacy's way without comparing. Section 4. | — |

## 4. Classes

The run brief gives every acceptance criterion and quality requirement one class: **`required`** (the business decides
it; kept exactly and compared with legacy), **`convention`** (the new stack decides how; legacy is not consulted; a legacy
defect is this class), **`gap`** (legacy is wrong or incomplete and fixing it needs new functionality; left as legacy has
it, with a backlog item), **`leave`** (nothing wrong, the stack is indifferent; legacy's way kept, not compared).
`docs/criteria-classes.tsv` has every row with its reason, the second classifier's class and the third classifier's class
(below).

### Counts

| | `required` | `convention` | `gap` | `leave` | Rows |
|---|---|---|---|---|---|
| Acceptance criteria (227 criteria, 254 rows after splitting two-part criteria) | 104 | 117 | 22 | 11 | 254 |
| Quality requirements (27, 36 rows after splitting) | 12 | 22 | 1 | 1 | 36 |

These counts include your decisions on the owner's table (rows 2, 3, 4, 6, 9 and 10), your marks on the second sample (row 20, and QR-11 with it) and the three changes made after the
third classification (below).

Two classifiers worked separately: I, and a subagent that wrote none of the requirements. Where they differed, the doubt
rule settled the class (data, permissions, what is stored or sent, and structure → `required`; how a page looks or
behaves → `convention` or `gap`). The classes that resulted differed from the second classifier's on 27 of the 284 rows
as split then (257 agreed), and differ on 35 of the 290 rows now, after your decisions. (An earlier version of this
paragraph also said that 56 rows differed; that figure cannot be reconciled with the 257 and is withdrawn.) Two classifiers agreeing is weak evidence:
your marks on the samples below are the check. The 23 `gap` rows are eight backlog items: #112 (password reset), #113 (no
view of locked accounts), #114 (nobody can see bookings or dietary needs), #115 (waiting list), #116 (no "my bookings"),
#118 (a confirmation mail that cannot be sent is lost; your decision on row 9), #119 (no page for the team to create
accounts or reset passwords) and #120 (no page for the team to manage seminars), the last two by your decision on
rows 2 to 4 of the owner's table.

### The owner's table

Only items classed `required` because a wrong call would be expensive (data, permissions, what is stored or sent,
structure). For each: what legacy does, which the new application keeps exactly, and what the other class would mean.
Doubts about how a page looks or behaves are not here; they go to the polishing backlog after the build.

| # | Criterion | What legacy does (kept) | The other class would mean |
|---|---|---|---|
| 1 | S-01.01.07 #2, #3; S-04.01.03 #2 (Q-01) | An account marked inactive signs in and books like any other; the mark has no effect | `convention` fix: inactive accounts are refused at sign-in (one line of code; changes who may sign in) |
| 2 | S-01.03.04 #3; S-04.01.01 #1 (Q-04) | Only the staff development team creates accounts, outside the pages; no self-registration. In the new application passwords are stored hashed, so the team uses a command on the server instead of an SQL `INSERT` (the means is `convention`) | **Your decision (review 6248896321): split.** `required` that nobody outside the team can create an account (#3a, #1a); `gap` that the team has no page for it (#3b, #1b; backlog #119). |
| 3 | S-04.01.05 #1 (Q-04); S-01.03.04 #4 | Only the team resets a password, by hand, after an email to the contact address | **Your decision (review 6248896321): split.** `required` that nobody outside the team can reset a password (#1a); `gap` that the team has no step for it (#1b, and S-01.03.04 #4; backlog #119; self-service reset #112). |
| 4 | S-04.02.01 #1; S-04.02.02 #1 (Q-15) | Only the team adds, changes or removes seminars, by SQL; no page | **Your decision (review 6248896321): split.** `required` that nobody outside the team can (#1a of each); `gap` that the team has no page (#1b of each; backlog #120). |
| 5 | S-04.02.02 #3a | Removing a seminar leaves its bookings in the database: bookings are never lost | `convention`: the database could also delete a seminar's bookings with it, or refuse to remove a seminar that has bookings |
| 6 | S-04.02.03 #1 (Q-10) | Who booked, and their dietary needs, can be read only in the database: no page exposes them | **Your decision (review 6248896321): split.** `required` that nobody outside the team can see them (#1a); `gap` that the team has no page (#1b; backlog #114). |
| 7 | S-03.01.01 #1, #2 (Q-08) | Whoever holds a booking's cancel link may cancel it without signing in, also someone other than the booker (the new application makes the link unguessable: defect B-10, below) | `convention`: cancelling only when signed in as the booker |
| 8 | S-03.01.03 #3 (Q-13); S-04.01.04 #4; S-04.02.02 #2 | No mail on cancelling, on a lockout, or when a seminar changes | `gap`: new mails |
| 9 | S-02.03.04 #1 (Q-14); S-02.03.04 #3b | When the confirmation mail fails the booking stands; the mail is not retried | **Your decision (review on this PR): `gap`.** Left as legacy has it, with backlog item #118 (an outbox that retries and tells someone); no test pins it. QR-10 follows. |
| 10 | S-02.03.01 #4 | The confirmation mail is plain text only | **Your decision (review on this PR): `leave`.** Plain text is kept, not compared. |
| 11 | S-04.01.04 #2 | The team unlocks an account at once by setting its wrong-password count to 0 in the database | `convention`: unlocking by another means |
| 12 | S-04.03.01 #1 | Site name and contact address are settings the team changes in the database, without a release | `convention`: configuration changed by a release |
| 13 | S-04.01.03 #3 | Nothing in the application deletes or disables an account | `gap`: a way to disable accounts |
| 14 | S-01.01.02 #1, #2 (added after the third classification) | Spaces around the typed address are ignored and capitals do not matter: " Anna.Berg@Example.org " reaches the account anna.berg@example.org | `leave`: kept the same but not compared, so a later change could quietly alter who can sign in with what they type |

### Legacy defects the new application fixes

Each is established from the legacy code (file and line on its issue) and listed in `docs/differences.md` as a
`legacy-bug` once a reviewer that did not write the fix has agreed on its work item. None is pinned by a test on legacy.

| Bug | What legacy does | The fix |
|---|---|---|
| B-09 | A seminar shown "Full" accepts one more booking (`signup.php:34` counts `>` where the list counts `>=`, `index.php:23`) | Refuse at capacity; the list and the booking agree |
| B-10 | Cancel links carry the booking's sequence number: anyone can cancel any booking by changing it (walkthrough 2.2) | The link carries a long random key; whoever holds it may still cancel without signing in |
| B-12 | Two simultaneous bookings can both pass the capacity and one-place checks | The checks and the insert happen in one database transaction that locks the seminar |
| B-16, D-03 | On the day before a seminar, when the clocks change, the deadline falls at 16:00 or 18:00 | 17:00 local time on every day |
| B-14 | Dietary text cut at 200 bytes can split a character | 200 characters |
| B-13 | The page says the confirmation was sent even when sending failed | The page says the place is booked and that the mail could not be sent |
| B-15 | The cancel link has `//` | A clean link |
| B-17 | The mail subject is not encoded for non-ASCII titles | Encoded (the mail library does it) |
| B-02, D-02 | After a lockout ends, one wrong password locks the account again | After 15 minutes the count starts again (the 5 and 15 are kept) |
| B-03 | Passwords stored in clear text and compared loosely ("1e3" matches "1000") | Stored hashed; compared exactly |
| B-04 | An account whose address has capitals can never sign in; addresses need not be unique | Addresses unique and compared without regard to capitals |
| B-01 | Sign-in follows any return address, also on another site | Only addresses of this application |
| B-05 | A booking submitted after the session ended is lost | After signing in, the person is back on that seminar's booking page |
| B-06, B-07 | No cookie protections, no security headers, no protection against forms sent from another site; sign-out by a link | Protected cookie, the floor's headers, protected forms; sign-out is a button |
| B-08, B-19 | A missing database or a removed account gives an empty error page | An error page with an error status, in the stack's usual way (your mark on the second sample, row 20); a removed account is signed out |
| B-20 | The README and the table definitions are served to anyone | Not served |

Not fixed, because fixing needs new functionality (`gap`): B-11 (the waiting list, #115). Kept, because it is page
behaviour classed `leave`: B-18 (full and closed seminars still offer "Sign up"; the page then says why).

### A first sample for you to mark

Twenty criteria drawn at random, seven `required`, seven `convention`, three `leave` and three `gap` (fixed seed
20261208, drawn within each class). Your marks (review 6248155436 and three corrections in comments on this pull
request): **agree on all twenty**.

| # | Criterion | What it says | Class given | Your mark |
|---|---|---|---|---|
| 1 | S-01.01.03 #2 | The message is the same in all three cases: a locked-out person is not told that the account is locked or for how long. | `required` — rule 4: absence that is a protection (lockout not revealed) | agree |
| 2 | S-01.01.06 #1 | When someone who is not signed in opens a page that needs sign-in, they are sent to sign in, and the address of that page (path and query) is kept as the return page. | `convention` — navigation: return to the page that needed sign-in | agree |
| 3 | S-01.02.01 #2 | After signing out the person is taken to the seminar list, which offers "Sign in". | `convention` — doubt rule: where sign-out lands is page behaviour | agree |
| 4 | S-04.01.03 #1 | The team can mark an account inactive; accounts are active unless marked otherwise. | `required` — what is stored: the active mark | agree |
| 5 | S-04.02.01 #4 | A seminar is offered on the list from the next page load once its date has not passed (the list rules belong to the seminar list). | `convention` — doubt rule: page behaviour: when the list shows a new seminar | agree |
| 6 | S-04.03.03 #4 | Moments the site records (sign-ins, wrong passwords, bookings, cancellations) are stored as instants and do not depend on the setting. | `convention` — storage of instants | agree |
| 7 | S-04.03.04 #2 | Only the value 1 turns it on; any other value, or no setting, is off. | `convention` — configuration handling | agree |
| 8 | S-04.03.04 #3 | The setting is read only when someone tries to book a seminar the booking page finds full; nothing else uses it (its effect is part of booking). | `gap` — doubt rule: the waiting list needs a new record and mail | agree |
| 9 | S-04.03.05 #1a | The database location, the site address used to build links in mails, the sign-in limits (5 wrong passwords, 15 minutes), the hour on the day before a seminar when booking closes (17) and a debug switch (off) are kept in a configuration file on the server, not in the database. *(part a: values chosen: 5 wrong passwords, 15 minutes, closing hour 17)* | `required` — see part | agree |
| 10 | S-04.04.02 #2 | Twelve sample accounts whose clear-text passwords are written in the reset script (e.g. anna.berg@example.org / bergen22); one of them, Ruth Evans, is marked inactive. | `convention` — doubt rule: test data is tooling, not production data | agree |
| 11 | S-04.04.02 #4 | Twelve bookings made 20 days before the reset, one of them cancelled a day later; "Ethics in Fieldwork" (4 places) is fully booked. | `convention` — doubt rule: test data is tooling | agree |
| 12 | S-02.01.01 #3a | Seminars are ordered by date, then by title; the start time plays no part in the order of seminars on the same day. *(part a: seminars are listed in date order)* | `required` — see part | agree |
| 13 | S-02.01.02 #3 | The list does not show the seminar's description. | `leave` — description not on the list; keep | agree |
| 14 | S-02.01.02 #5 | The columns are headed "Date", "Time", "Seminar", "Room" and "Places". | `leave` — column headings; keep | agree |
| 15 | S-02.02.02 #1b | Before booking, the member of staff sees the seminar's title and the line "<date> at <start time>, <room>", the date written in full as weekday, day, month name and year (e.g. "Tuesday 22 December 2026"). *(part b: the line's format and the full date; keep)* | `leave` — see part | agree |
| 16 | S-02.02.04 #1a | A member of staff who already has a booking on the seminar that is not cancelled cannot book it again: the system answers "You already have a place on this seminar." and offers the booking again. *(part a: refused: a second live booking; its wording)* | `required` — see part | agree |
| 17 | S-02.02.05 #1a | When the seminar's bookings that are not cancelled number more than its capacity, a booking is refused with "Sorry, this seminar is full." and the booking is offered again (waiting list setting off). *(part a: refused when full, with the wording 'Sorry, this seminar is full.' (rule 3 split))* | `required` — see part | agree |
| 18 | S-02.02.06 #4 | Nothing sends the promised mail or offers a freed place to anyone waiting. | `gap` — waiting list needs a new mail | agree |
| 19 | S-02.03.02 #4 | The closing line "Staff Development" is fixed text, not taken from any setting. | `required` — what is sent: fixed closing line | agree |
| 20 | S-03.01.01 #4 | No page leads to cancelling and no page lists a person's own bookings; the mail link is the only way in. | `gap` — rule 4: no page lists one's own bookings; needs a new page | agree |

### The third classification, on Fable

At your request (review 6248155436) the second classification was run again by a subagent on `claude-fable-5-2` (its
transcript records that model). It got the same inputs as the first classifier: the class rules from the run brief, the
legacy code, and the criteria and quality requirements without any class; not my classes, the first classifier's, or
your marks. Its class is the column `fable_class` of `docs/criteria-classes.tsv`; the column `classifier_class` is kept.
Where it split a criterion this file does not split, or the other way round, each of its parts is compared. It differed
from the class given on 55 of 284 rows (as they were split then). The doubt rule settled each as before, and three
classes changed: S-01.01.02 #1 and #2 to `required` (row 14 of the owner's table) and S-04.01.02 #4b to `gap` (#113).
Its main pattern: it classed the team's database-only work (creating accounts, resetting passwords, managing seminars,
reading bookings) as `gap`, where this file had kept `required`. You agreed with it (review 6248896321): those criteria are now split
into `required` that nobody outside the team can do these things and `gap` for the missing page (owner's table rows 2,
3, 4 and 6; backlog #119, #120, #114). The column "Changed" says so on each of those rows.

| # | Criterion | Class given (before) | Fable | Changed | Why |
|---|---|---|---|---|---|
| 1 | S-01.01.01 #1b | `convention` | `required` | no | kept `convention`: where a page leads is navigation, which the new stack's router decides (React Router); the two classes differ only in whether legacy's page is copied, and no comparison follows from either |
| 2 | S-01.01.02 #1 | `leave` | `required` | yes | **changed to `required`**: which typed address reaches an account decides who is let in; a wrong call is a permissions call (doubt rule); added to the owner's table (row 14) |
| 3 | S-01.01.02 #2 | `leave` | `required` | yes | **changed to `required`**: as #1; matching without capitals decides who is let in (row 14) |
| 4 | S-01.01.05 #3a | `required` | `gap` | no | kept `required`: this part is what is stored on the account (the count and times); the classifier read the whole criterion as the missing attempt log, which is part b |
| 5 | S-01.01.05 #3b | `leave` | `gap` | no | kept `leave`: no attempt log is neither a protection nor plainly wrong; a log would be a new record, but nothing shows the business wants one, and a wrong call costs one work item later |
| 6 | S-01.02.01 #2 | `convention` | `leave` | no | kept `convention`: where a page leads is navigation, which the new stack's router decides (React Router); the two classes differ only in whether legacy's page is copied, and no comparison follows from either |
| 7 | S-01.02.01 #5 | `convention` | `leave` | no | kept `convention`: where a page leads is navigation, which the new stack's router decides (React Router); the two classes differ only in whether legacy's page is copied, and no comparison follows from either |
| 8 | S-01.03.01 #1a | `convention` | `required` | no | kept `convention`: where the site name appears is the page frame (doubt rule: page look); the name's value is a setting, `required` under S-04.03.01 #1 |
| 9 | S-01.03.01 #1b | `convention` | `leave` | no | kept `convention`: where a page leads is navigation, which the new stack's router decides (React Router); the two classes differ only in whether legacy's page is copied, and no comparison follows from either |
| 10 | S-01.03.02 #1b | `convention` | `required` | no | kept `convention`: this part is where sign-out is offered; who is signed in (the name shown) is part a, `required` in both |
| 11 | S-01.03.02 #2 | `convention` | `leave` | no | kept `convention`: where a page leads is navigation, which the new stack's router decides (React Router); the two classes differ only in whether legacy's page is copied, and no comparison follows from either |
| 12 | S-01.03.02 #3 | `convention` | `leave` | no | kept `convention`: page frame (doubt rule: page look) |
| 13 | S-01.03.04 #3 | `required` | `gap` | yes | **split by your decision (review 6248896321)**: part a `required` (nobody outside the team can do it), part b `gap` (the team has no page; backlog #119) |
| 14 | S-01.03.04 #4 | `leave` | `gap` | yes | **changed to `gap` by your decision (review 6248896321)**: the team resetting by hand is the missing step of #119 |
| 15 | S-01.03.06 #5 | `convention` | `leave` | no | kept `convention`: where a page leads is navigation, which the new stack's router decides (React Router); the two classes differ only in whether legacy's page is copied, and no comparison follows from either |
| 16 | S-04.01.01 #1 | `required` | `gap` | yes | **split by your decision (review 6248896321)**: part a `required` (nobody outside the team can do it), part b `gap` (the team has no page; backlog #119) |
| 17 | S-04.01.02 #1b | `convention` | `gap` | no | kept `convention`: nothing is wrong in leaving it unshown, so it is not a shortcoming (rule 4) and not `gap`; nothing to build or compare |
| 18 | S-04.01.02 #2 | `convention` | `convention` (2a) / `gap` (2b) | no | kept `convention`: the new application fills the creation time (a column default); that nothing shows it is not a shortcoming (rule 4) |
| 19 | S-04.01.02 #3b | `convention` | `gap` | no | kept `convention`: nothing is wrong in leaving it unshown, so it is not a shortcoming (rule 4) and not `gap`; nothing to build or compare |
| 20 | S-04.01.02 #4b | `convention` | `gap` | yes | **changed to `gap`**: the team not seeing which accounts are locked is the shortcoming already open as #113; rule 5 (it needs a new page). Your mark on the second sample agrees |
| 21 | S-04.01.03 #3 | `required` | `required` (3a) / `gap` (3b) | no | kept `required`, unsplit: never deleting and no way to disable are one protection the team relies on (owner's table row 13); a disable page would be `gap` if you want one |
| 22 | S-04.01.04 #2 | `required` | `convention` | no | kept `required`: who may unlock, and that it takes effect at once, is a permissions call (doubt rule); how the count is kept is mechanism, classed under S-04.01.02 #4a; owner's table row 11 |
| 23 | S-04.01.04 #4 | `required` | `required` (4a) / `gap` (4b) | no | kept `required`, unsplit: what is sent (no mail) is in the owner's table (row 8); a mail to the team would be `gap` |
| 24 | S-04.01.05 #1 | `required` | `gap` | yes | **split by your decision (review 6248896321)**: part a `required` (nobody outside the team can do it), part b `gap` (the team has no page; backlog #119) |
| 25 | S-04.02.01 #1 | `required` | `gap` | yes | **split by your decision (review 6248896321)**: part a `required` (nobody outside the team can do it), part b `gap` (the team has no page; backlog #120) |
| 26 | S-04.02.01 #4 | `convention` | `leave` | no | kept `convention`: when the list shows a new seminar is page behaviour; the new application reads the database on every request, so the result is the same |
| 27 | S-04.02.02 #1 | `required` | `gap` | yes | **split by your decision (review 6248896321)**: part a `required` (nobody outside the team can do it), part b `gap` (the team has no page; backlog #120) |
| 28 | S-04.02.02 #2 | `required` | `gap` | no | kept `required`: what is sent (doubt rule); owner's table row 8 |
| 29 | S-04.02.02 #3a | `required` | `convention` | no | kept `required`: whether bookings survive is data (doubt rule); owner's table row 5. The classifier called legacy's missing foreign key a defect; the design must keep bookings while still using the database's integrity |
| 30 | S-04.02.03 #1 | `required` | `gap` | yes | **split by your decision (review 6248896321)**: part a `required` (nobody outside the team can do it), part b `gap` (the team has no page; backlog #114) |
| 31 | S-04.03.01 #2 | `convention` | `leave` | no | kept `convention`: when a changed setting takes effect is mechanism (rule 2) |
| 32 | S-04.03.01 #3 | `convention` | `required` | no | kept `convention`: where each value is shown is page look; the values are `required` under #1 |
| 33 | S-04.03.04 #1 | `gap` | `leave` | no | kept `gap` (#115, D-01): the switch exists but the waiting list behind it is incomplete; keeping it 'off' is what `gap` does anyway |
| 34 | S-04.03.04 #3 | `gap` | `convention` | no | kept `gap` (#115): what the setting would do needs a new record and mail |
| 35 | S-04.03.05 #1a | `required` | `convention` | no | kept `required`: this part is the values the organisation chose (5, 15, 17), rule 2; where they live is part b, `convention` in both |
| 36 | S-04.03.05 #3 | `required` | `convention` | no | kept `required`: the address links in mails are built from is what is sent (doubt rule), and a protection (links never from the request); QR-16a |
| 37 | S-04.04.02 #2 | `convention` | `leave` | no | kept `convention`: the sample data is test tooling the new application writes for itself; legacy's seed is not production data |
| 38 | S-04.04.02 #3 | `convention` | `leave` | no | kept `convention`: the sample data is test tooling the new application writes for itself; legacy's seed is not production data |
| 39 | S-04.04.02 #4 | `convention` | `leave` | no | kept `convention`: the sample data is test tooling the new application writes for itself; legacy's seed is not production data |
| 40 | S-04.05.01 #1a | `required` | `convention` | no | kept `required`: the text tells the user something (rule 1). Your mark on the second sample is `convention` too: see "Where your marks differ" below |
| 41 | S-02.01.01 #3b | `leave` | `required` | no | kept `leave`: the order within a day is page behaviour, so not for the owner's table (doubt rule); legacy's order is kept, not compared |
| 42 | S-02.01.02 #4 | `convention` | `leave` | no | kept `convention`: whether full or closed seminars offer the link is page behaviour (B-18) |
| 43 | S-02.02.04 #1b | `convention` | `required` | no | kept `convention`: this part is what the form does after the refusal; the refusal and its wording are part a, `required` in both |
| 44 | S-02.02.05 #1b | `convention` | `required` | no | kept `convention`: this part is legacy's off-by-one threshold, the defect B-09; the refusal and its wording are part a, `required` in both |
| 45 | S-02.03.01 #4 | `leave` | `required` | no | owner's decision at the briefing gate (PR #117, review 6248155436) stands |
| 46 | S-02.03.02 #4 | `required` | `leave` | no | kept `required`: the closing line is wording that is sent (doubt rule: what is sent) |
| 47 | S-02.03.04 #1 | `gap` | `required` | no | owner's decision at the briefing gate (PR #117, review 6248155436) stands |
| 48 | S-03.01.03 #4b | `convention` | `required` (unsplit #4) | no | kept `convention`: this part is the consequence of the overbooking defect B-09, which is fixed; the place being freed at once is part a, `required` in both. Your corrected mark agrees |
| 49 | S-03.01.04 #3 | `required` | `leave` | no | kept `required`: wording that tells the user something |
| 50 | QR-08b | `leave` | `convention` | no | kept `leave`, as S-01.01.05 #3b |
| 51 | QR-10 | `gap` | `required` | no | owner's decision at the briefing gate (PR #117, review 6248155436) stands |
| 52 | QR-11 | `required` | `convention` | no | kept `required`: the text tells the user something (rule 1); how the error travels is `convention` elsewhere |
| 53 | QR-14a | `required` | `convention` | no | kept `required`: the per-account limit's values are the organisation's (rule 2) |
| 54 | QR-16a | `required` | `convention` | no | agree in substance: the classifier labelled the two parts the other way round (its 16a is test-only routes, its 16b links from the configured address), and gave each part the class given here |
| 55 | QR-16b | `convention` | `required` | no | agree in substance (see QR-16a) |

### The second sample, marked

Twenty criteria drawn at random (seed 20261209) from the criterion rows that are not in the first sample, leaving out
the rows of the owner's table. You marked them blind (review 6248896321) and corrected six marks
([comment](https://github.com/schraj/sem-2-app/pull/117#issuecomment-7530331752)); the class given is now shown beside
your mark. You agree on eighteen of the twenty.

| # | Criterion | What it says | Class given | Your mark | |
|---|---|---|---|---|---|
| 1 | S-01.01.02 #3 | The lower-cased address must equal the stored address exactly; the stored address is not lower-cased, so an account stored with capital letters in its address cannot be signed into. | `convention` | `convention` | agree |
| 2 | S-01.03.03 #1 | Every page ends with "Questions about a seminar? Contact <address>", the address being the contact_email setting (staffdev@example.org in the seed). | `required` | `required` | agree |
| 3 | S-01.03.06 #4 | The configuration file and the shared page code, asked for directly, answer with status 200 and an empty or cut-off page; their source and settings are not shown. | `convention` | `convention` | agree |
| 4 | S-02.02.01 #5 | A seminar number followed by other characters (e.g. "1abc") is read as the number at its start; a value that does not start with a number counts as no seminar named. | `convention` | `convention` | agree |
| 5 | S-02.02.05 #5 | (inferred) Two bookings made at the same moment can both pass the capacity check; nothing locks between the count and the storing. | `convention` | `convention` | agree |
| 6 | S-02.02.07 #1 | The dietary text is optional; a booking without it stores empty text. | `required` | `required` | agree |
| 7 | S-02.02.07 #2 | Spaces and line breaks at the start and end of the dietary text are removed before it is stored. | `required` | `required` | agree |
| 8 | S-02.03.01 #2 | The sender is the configured mail_from setting ("Staff Development <staffdev@example.org>" in the shipped data). | `required` | `required` | agree |
| 9 | S-02.03.02 #3 | The name is the account's name at the time of booking. | `required` | `required` (corrected from `gap`) | agree |
| 10 | S-02.03.04 #3a | (inferred) The failure is not recorded or reported to anyone, and the mail is not tried again. *(part a: the failure is not recorded or reported to anyone)* | `convention` | `convention`: record it; `gap`: don't build a queue | agree (part a is the recording; the retry is part b, `gap` by your decision on row 9) |
| 11 | S-03.01.01 #5 | The cancel form carries no token against submission from another site: a page elsewhere can cancel any booking whose number it sends. | `convention` | `convention` | agree |
| 12 | S-03.01.02 #1 | Opening the link of a live booking cancels nothing; it asks "Cancel the place for <name> at <seminar title> on <date> at <start time>?" with the date written in full (e.g. "Tuesday 22 December 2026"). | `required` | `required` (corrected from `convention`) | agree |
| 13 | S-03.01.03 #4a | The place stops counting as taken at once: someone else can book it, and the list's count of places taken goes down by one. Because legacy lets a seminar take one booking more than its capacity (B-09), a seminar that was over its capacity can still show "Full" after one cancellation. *(part a: the place is freed at once, for booking and on the list)* | `required` | `required` | agree |
| 14 | S-03.01.03 #4b | The place stops counting as taken at once: someone else can book it, and the list's count of places taken goes down by one. Because legacy lets a seminar take one booking more than its capacity (B-09), a seminar that was over its capacity can still show "Full" after one cancellation. *(part b: an overbooked seminar can still show "Full" after a cancellation, a consequence of B-09)* | `convention` | `convention` (corrected from `required`) | agree |
| 15 | S-03.01.05 #1 | A booking can be cancelled at any time: after the booking deadline, on the day of the seminar, after it has started and after its date has passed. | `required` | `convention` | **differs** |
| 16 | S-04.01.02 #3a | The time of the last successful sign-in is stored on the account and updated at every sign-in; no page shows it. *(part a: storing the time)* | `required` | `required` (corrected from `gap`) | agree |
| 17 | S-04.01.02 #4b | The count of wrong passwords and the time of the last one are kept on the account (S-01.01.04); nothing shows them. *(part b: that nothing shows them)* | `gap` | `gap` | agree |
| 18 | S-04.02.03 #3 | Cancelled bookings stay in the database with the time they were cancelled; they are not deleted. | `required` | `required` | agree |
| 19 | S-04.03.04 #4 | The database has no waiting-list table, so turning the switch on cannot work as the README suggests (D-01). | `gap` | `gap` | agree |
| 20 | S-04.05.01 #1a | When the database cannot be opened, every page shows only the text "Database not available. Please try again later.", without the page frame, and does nothing else. *(part a: the text shown)* | `required` | `convention` | **differs** |

#### Where your marks differed

Both settled by you (review 6249765033): row 15 as you answered on Q-11 (#12): cancelling is refused from the day after the
seminar's date; S-03.01.05 #1 and #2 stay `required` in that new form, an approved change listed in
`docs/differences.md`. Row 20 is now `convention`, as is QR-11, which states the same message.


| # | Criterion | Class given | Your mark | My reason | What each answer means for the build |
|---|---|---|---|---|---|
| 15 | S-03.01.05 #1 (cancelling at any time, also after the seminar) | `required` | `convention` | The criterion says what is permitted (who may cancel, and when), which the class rules make `required`; legacy permits it: `cancel.php:11` checks only that the booking exists and is not yet cancelled, with no date. The README describes the link as one "to cancel if they can't come" (`README.txt:6`), which leans your way, but it does not say a later cancel must be refused, so I could not call the code a defect against its own intent. Your note ("it does not make sense to cancel after a seminar has happened") is a business rule, not the stack's way of doing it; the open business question Q-11 (#12) asks exactly this. | If `required` as now: the new application lets a booking be cancelled at any time, as legacy does, and a comparison test holds it. If you want cancelling refused once the seminar has happened: the rule becomes `required` in its new form, listed in `docs/differences.md` as a change you approved, with a test on the new side; I would refuse from the day after the seminar's date (legacy's start time is free text, so "after it started" cannot be judged reliably). Please say which, and which moment, on Q-11 (#12). |
| 20 | S-04.05.01 #1a (the text "Database not available. Please try again later.") | `required` | `convention` | I classed it `required` as wording that tells the user something (rule 1). The text is an error message that legacy shows only when its database is missing; the doubt rule sends how a page behaves on an error to `convention`, and Fable gave `convention` too. | If `convention`: the new application answers with an error page in the stack's usual way (status 503, a plain message of its own choosing, the floor's health check), not compared with legacy, and listed in `docs/not-carried-over.md`. If `required`: that exact sentence is kept and tested. I recommend your mark, `convention`; I will apply it unless you say otherwise. |

On your note that rows 14 and 16 were hard to class as written: the requirement texts of S-03.01.03 #4 and
S-04.01.02 #3 now say what each part is about (the overbooking defect, and storage only), and the parts' scopes are
written into the reasons in `docs/criteria-classes.tsv`.

## 5. What this briefing cannot tell you

I know what the code and the screens show, not why the organisation works this way. These business questions are open;
each is a `req:question` item with the assumption the build proceeds on (all listed on `docs/requirements.html`):

| Question | Assumption until answered | Item |
|---|---|---|
| Should an account marked inactive be refused at sign-in? | No: inactive accounts sign in and book, as in legacy | Q-01 |
| How should the team create accounts and reset passwords once passwords are stored hashed (they can no longer be typed into the database)? | A command the team runs on the server; no page | Q-04 |
| How will the team add seminars and read bookings once the database is PostgreSQL? | By SQL, as today; the statements are documented for them | Q-15 |
| Must each account have its own address, compared without capitals? | Yes (legacy data already complies) | Q-05 |
| Who should be able to cancel a booking, and how hard must the link be to guess? | Whoever holds the link, without signing in; the link cannot be guessed | Q-08 |
| Does the organisation want a waiting list for full seminars? | No; the broken switch is not carried over | Q-09 |
| Who needs to read dietary needs, and how? | Stored and shown nowhere, as today; the team reads them in the database | Q-10 |
| May a booking be cancelled after the seminar? | **Answered at this gate:** no; cancelling is refused from the day after the seminar's date, an approved change from legacy (#12) | Q-11 |
| Should anyone be told when a booking is cancelled? | No mail, as today | Q-13 |
| When the confirmation mail cannot be sent, should the booking stand? | **Answered at this gate: `gap`** — it stands, as in legacy, with backlog item #118; the page says the mail could not be sent (B-13) | Q-14 |
| How is a new live installation set up without sample people? | Reference data (settings) only; sample data is test-only | Q-03 |
| Should same-day seminars be listed by start time? | No: by title, as today | Q-12 |
| Should a locked-out person be told? | No: one message for every refusal | Q-02 |
| How long should an unused session last? | Chosen in the design; not compared with legacy | Q-06 |
| Should the limits (5 wrong passwords, 15 minutes, 17:00) be settings the team can change? | No: server configuration with the same values | Q-07 |

Also unknown from the code alone: who reads `staffdev@example.org` and how forgotten passwords are handled today; whether
there is a production server with real data (the brief says data is not migrated); and how many people use the site
(nothing in the code limits or measures load).

## 6. Where the requirements are

- `docs/requirements.html`: every epic, feature and story with its criteria, questions, suspected bugs and discrepancies,
  searchable and filterable. Regenerated before each gate.
- `docs/criteria-classes.tsv`: the class of every criterion and quality requirement (section 4).
- `docs/quality-requirements.md`: what legacy guarantees that is not a user action, plus the floor (`QR-01`…`QR-27`).
- The issues of `schraj/sem-2-app` labelled `req:*`: the same items, one issue each; stories are sub-issues of features,
  features of epics.

How they were made: two subagents wrote the stories in parallel from the code and the knowledge base; after merging,
a third that wrote none of them reviewed all 52 against the code and the running legacy application: 36 unchanged,
15 changed, 1 split, 1 added (54 stories now), and 4 found wrong (a criterion the code or the running application
contradicted: S-02.01.01, S-02.01.03, S-03.01.03, S-03.01.04). The counts are kept in the knowledge base.

## 7. Preparation

**A legacy copy is running on this machine** for you, started under the agent's account from
`schraj/seminars-legacy-env` and left running at this gate:

- the application: `http://localhost:8480/`
- the mail catcher (every mail legacy sends lands here): `http://localhost:8481/`

Open both in your browser. You need a terminal for the set-up commands, because the containers belong to the agent's
account (`agentarm`): anything that runs inside them goes through `sudo -iu agentarm`.

1. **Get the scripts.** In a directory of yours:

   ```sh
   git clone https://github.com/schraj/sem-2-app.git
   cd sem-2-app
   git checkout docs/briefing
   ```

2. **Reset legacy to its sample data and empty the mail catcher** (wipes every booking anyone made; a second to run):

   ```sh
   sudo -iu agentarm docker exec seminars-app php /var/www/html/setup/reset.php
   curl -fsS -X DELETE http://localhost:8481/api/v1/messages
   ```

3. **Choose a walkthrough password and create the walkthrough data** (two accounts, `sem-2-walk-robin@example.org` and
   `sem-2-walk-alex@example.org`, both with your password; two seminars 10 days ahead, one of them full). The first
   line asks for the password without showing it; nothing stores it.

   ```sh
   read -rs WALK_PASSWORD
   sudo -iu agentarm env WALK_PASSWORD="$WALK_PASSWORD" sh -s < scripts/walkthrough/legacy-data.sh
   ```

   It prints `Walkthrough data ready: …`. You can run it again at any time to start the walkthroughs over (it replaces
   only its own records).

4. **The queries of walkthrough 2.3** (run from the `sem-2-app` directory):

   ```sh
   # query 1: who booked the walkthrough seminars, with dietary needs (times in UTC)
   sudo -iu agentarm sh -s -- "SELECT s.title, g.name, g.dietary, datetime(g.created_at,'unixepoch') AS booked, datetime(g.cancelled_at,'unixepoch') AS cancelled FROM signups g JOIN seminars s ON s.id = g.seminar_id WHERE s.title LIKE 'sem-2-walk%' ORDER BY g.id" < scripts/walkthrough/legacy-sql.sh
   # query 2: Alex's sign-in counters
   sudo -iu agentarm sh -s -- "SELECT email, failed_logins, datetime(last_failed,'unixepoch') AS last_failed FROM accounts WHERE email = 'sem-2-walk-alex@example.org'" < scripts/walkthrough/legacy-sql.sh
   # query 3: unlock Alex
   sudo -iu agentarm sh -s -- "UPDATE accounts SET failed_logins = 0 WHERE email = 'sem-2-walk-alex@example.org'" < scripts/walkthrough/legacy-sql.sh
   ```

If you would rather run your own copy: stop nothing of the agent's yourself; ask in a comment and the agent will stop its
copy (it holds ports 8480 and 8481) so that yours can start from the `schraj/seminars-legacy-env` README.

The seeded sign-ins (for example `anna.berg@example.org` / `bergen22`) also work, but the tests use those accounts; the
walkthrough accounts are yours alone.
