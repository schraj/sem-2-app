# The team's guide: work in the database

True at: the commit that last changed this file.

This guide is for the staff development team. Some of your work has no page in the site: creating accounts, resetting
passwords, adding and changing seminars, reading who has booked, and changing the site's settings. You do it in the
database, with `psql`, by running the statements below. It replaces the sections "Settings table", "Adding a seminar"
and "Notes" of the old site's README.

The tests in `test/integration/team-guide.test.ts` run every statement in this file exactly as it is written here. If
you change a statement, run them (`npm run build && npm run test:integration`).

## Before you start

You need the address of the database and the password of its owner role, `seminars_owner`. Connect with:

```sh
psql "postgres://seminars_owner@<host>:<port>/<database>"
```

`psql` asks for the owner's password. Do not put it in the address.

A statement that needs values comes in two parts, each in its own box: the **questions** (`\prompt` lines) and the
**statement**. Do it in two steps:

1. Paste the questions. `psql` asks each one in turn: type the answer and press Enter.
2. When it has asked the last one, paste the statement.

Never paste the two parts together: `psql` would read the statement as part of the last question, and do nothing. If
`psql` asks only the first question and seems to swallow the rest of what you pasted, your terminal sends a paste one
line at a time: paste, or type, each `\prompt` line on its own instead.

If an answer fills more than the screen, `psql` shows it in a pager (a screen ending in `(END)`): press `q` to
come back.

You never edit a statement; it uses your answers. Answers do not go into your shell's history or `psql`'s history.
They do show on the screen as you type them, so make sure nobody is reading over your shoulder when you type a
password. An answer you leave empty (just press Enter) means "none" or "keep it as it is", as each statement says.

### Start of every session

Run this first, every time you connect. It shows whether your session is safe for passwords, and sets the session to
show dates and times in the site's time zone.

```sql
SELECT current_setting('log_statement') = 'none'
       AND current_setting('log_min_duration_statement') = '-1'
       AND current_setting('log_min_error_statement') = 'panic'
       AND current_setting('log_min_duration_sample') = '-1'
       AND current_setting('log_transaction_sample_rate') = '0' AS logging_off,
       set_config('TimeZone',
                  COALESCE((SELECT value FROM settings
                            WHERE name = 'timezone' AND value IN (SELECT name FROM pg_timezone_names)),
                           'Europe/London'),
                  false) AS time_zone;
```

`logging_off` must be `t`. The owner role is set up (by `npm run db:setup`) so that the database never writes the text
of its statements, and so the passwords in them, to its log, even when a statement fails or is slow; the role cannot
change that itself. (An error message is still logged, and it can quote the word near a mistake: one more reason
to give a password only as an answer to a question.) If `logging_off` shows `f`, **stop and type no password**: ask whoever runs the server to run
`npm run db:setup` again, then reconnect.

`time_zone` is the zone the site works in: the `timezone` setting, or Europe/London when that setting is missing or
not a zone PostgreSQL knows, as the site does.

When you have finished with passwords, clear them from `psql`'s memory with `\unset password` (or close `psql`).

## Accounts

A person signs in with their email address and password. The site shows their name at the top of every page, and
copies it onto each booking they make.

### Create an account

Asks for the email address, the name, the department (optional) and the password. Type the address in small letters
with no spaces: the database refuses an address with capital letters or spaces at either end, and refuses a second
account with the same address. The account starts active, with no wrong passwords counted.

Questions:

```sql
\prompt 'Email address: ' email
\prompt 'Name: ' name
\prompt 'Department (Enter for none): ' department
\prompt 'Password: ' password
```

Then the statement:

```sql
INSERT INTO accounts (email, name, department, password_hash)
VALUES (:'email', :'name', NULLIF(:'department', ''),
        crypt(encode(digest(:'password', 'sha256'), 'hex'), gen_salt('bf', 12)));
```

The password is stored only as a hash: nobody, including you, can read it back. The site sends no mail: tell the person
their password yourself.

### Reset a password

Asks for the email address and the new password. It answers `UPDATE 1` when it found the account, `UPDATE 0` when it
did not.

Questions:

```sql
\prompt 'Email address: ' email
\prompt 'New password: ' password
```

Then the statement:

```sql
UPDATE accounts
SET password_hash = crypt(encode(digest(:'password', 'sha256'), 'hex'), gen_salt('bf', 12))
WHERE email = :'email';
```

The new password applies from the person's next sign-in. It does not sign out a browser that is already signed in to
the account: that stays signed in until it signs out, is left unused for the server's idle time, or reaches its
absolute limit (30 minutes and 8 hours unless the server is set otherwise; README, "Settings"). It sends no mail, and it does not
unlock a locked-out account (see "Unlock an account").

### Mark an account inactive

Asks for the email address.

Questions:

```sql
\prompt 'Email address: ' email
```

Then the statement:

```sql
UPDATE accounts SET active = false WHERE email = :'email';
```

An inactive account cannot sign in: the sign-in page refuses it with the same words as a wrong password. A browser
already signed in to it is signed out at its next page. (On the old site the mark had no effect; the owner chose this
change.) Bookings the person already holds stay, and their cancel links still work. Nothing deletes an account, and
the database refuses to delete one that has bookings.

### Mark an account active again

Asks for the email address.

Questions:

```sql
\prompt 'Email address: ' email
```

Then the statement:

```sql
UPDATE accounts SET active = true WHERE email = :'email';
```

The person can sign in again at once, with the password they had.

### Unlock an account

After 5 wrong passwords in a row, an account is locked for 15 minutes and unlocks by itself. This unlocks it at once.
Asks for the email address.

Questions:

```sql
\prompt 'Email address: ' email
```

Then the statement:

```sql
UPDATE accounts SET failed_logins = 0 WHERE email = :'email';
```

Nothing tells anyone about a lockout or an unlock: the site shows no list of locked accounts, and sends no mail. The
person sees the usual "do not match" message while locked, so they may ask you.

## Seminars

Each seminar has a number, which the statements below ask for. A seminar shows on the list from the next page load
once it is added, as long as its date is today or later.

### List the seminars

Shows every seminar with its number, the places taken and whether it has been removed.

```sql
SELECT s.id AS number, s.seminar_date AS date, s.start_time, s.title, s.room, s.capacity,
       count(b.id) FILTER (WHERE b.cancelled_at IS NULL) AS places_taken,
       s.removed_at
FROM seminars s
LEFT JOIN bookings b ON b.seminar_id = s.id
GROUP BY s.id
ORDER BY s.seminar_date, s.title;
```

### Add a seminar

Asks for the title, the date (written `YYYY-MM-DD`, for example `2027-03-14`), the start time (written as you want it
shown, for example `10:00`), the room, the number of places and a description. Leave the number of places empty for
20. Leave the description empty for none. It answers with the new seminar's number.

Questions:

```sql
\prompt 'Title: ' title
\prompt 'Date (YYYY-MM-DD): ' date
\prompt 'Start time: ' start_time
\prompt 'Room: ' room
\prompt 'Places (Enter for 20): ' capacity
\prompt 'Description (Enter for none): ' description
```

Then the statement:

```sql
INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description)
VALUES (:'title', :'date', :'start_time', :'room',
        COALESCE(NULLIF(:'capacity', '')::integer, 20), NULLIF(:'description', ''))
RETURNING id AS number;
```

Booking closes at 17:00 on the day before the seminar (the hour is set in the server's configuration), so a seminar
dated today is listed but can no longer be booked. The database refuses a date that is not a real date and a number
of places below 0.

### Change a seminar

Asks for the seminar's number, then for each detail: type the new value, or press Enter to keep it as it is. It
answers `UPDATE 1` when it found the seminar, `UPDATE 0` when no seminar has that number.

Questions:

```sql
\prompt 'Seminar number: ' seminar
\prompt 'New title (Enter to keep): ' title
\prompt 'New date, YYYY-MM-DD (Enter to keep): ' date
\prompt 'New start time (Enter to keep): ' start_time
\prompt 'New room (Enter to keep): ' room
\prompt 'New number of places (Enter to keep): ' capacity
\prompt 'New description (Enter to keep): ' description
```

Then the statement:

```sql
UPDATE seminars
SET title = COALESCE(NULLIF(:'title', ''), title),
    seminar_date = COALESCE(NULLIF(:'date', '')::date, seminar_date),
    start_time = COALESCE(NULLIF(:'start_time', ''), start_time),
    room = COALESCE(NULLIF(:'room', ''), room),
    capacity = COALESCE(NULLIF(:'capacity', '')::integer, capacity),
    description = COALESCE(NULLIF(:'description', ''), description)
WHERE id = :'seminar'::integer;
```

The change shows from the next page load. **Nobody is told**: the site sends no mail to the people booked, and the
confirmation mails they already have keep the old details. Tell them yourself. Lowering the number of places below
the places already taken cancels nobody; the seminar just shows as full.

### Remove a seminar

Asks for the seminar's number. It answers `UPDATE 1` when it removed the seminar, `UPDATE 0` when no seminar has that
number or it was already removed.

Questions:

```sql
\prompt 'Seminar number: ' seminar
```

Then the statement:

```sql
UPDATE seminars SET removed_at = now() WHERE id = :'seminar'::integer AND removed_at IS NULL;
```

The seminar disappears from the list and can no longer be booked, from the next page load. Its bookings are kept, and
you can still read them (below). **Nobody is told**: the site sends no mail; tell the people booked yourself. The cancel
link in their confirmation mail now answers "This booking could not be found, or it has already been cancelled.", so
they cannot cancel: the booking stays as it is. Do not delete a seminar's row: the database refuses when it has
bookings.

### See who has booked a seminar

Asks for the seminar's number. Shows each booking: the name as it was when the person booked, their email address,
the dietary needs they gave, when they booked, and when they cancelled. Live bookings come first; cancelled ones,
which are kept, come last, with the moment they were cancelled.

Questions:

```sql
\prompt 'Seminar number: ' seminar
```

Then the statement:

```sql
SELECT b.name, a.email, b.dietary, b.created_at AS booked_at, b.cancelled_at
FROM bookings b
JOIN accounts a ON a.id = b.account_id
WHERE b.seminar_id = :'seminar'::integer
ORDER BY b.cancelled_at IS NOT NULL, b.created_at, b.id;
```

This is the only place the dietary needs can be read: no page or mail shows them.

## Settings

The site reads its settings on every page, so a change shows from the next page load, without a restart.

| Setting | What it is |
|---|---|
| `site_name` | the name at the top and in the title of every page |
| `contact_email` | the address in the footer of every page and on the sign-in page |
| `mail_from` | the sender of the confirmation mail, for example `Staff Development <staffdev@example.org>` |
| `timezone` | the time zone every date and deadline is worked out in, for example `Europe/London`; when it is missing or not a known zone, Europe/London is used |
| `waitlist_enabled` | kept from the old site, read by nothing: a full seminar is always refused |

### See the settings

```sql
SELECT name, value FROM settings ORDER BY name;
```

### Change a setting

Asks for the setting's name and its new value. It answers `UPDATE 1` when the setting exists.

Questions:

```sql
\prompt 'Setting name: ' setting
\prompt 'New value: ' value
```

Then the statement:

```sql
UPDATE settings SET value = :'value' WHERE name = :'setting';
```

The sign-in limits (5 wrong passwords, 15 minutes) and the hour booking closes (17:00 the day before) are not
settings: they are set in the server's configuration (`docs/system-design.md` §6.3).
