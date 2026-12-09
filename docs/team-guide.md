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

Every statement that needs a value asks you for it with `\prompt`: paste the whole block, then type each value when
`psql` asks and press Enter. You never edit the statement itself. Values you type this way do not go into your shell's
history or `psql`'s history. They do show on the screen as you type them, so make sure nobody is reading over your
shoulder when you type a password.

A value you leave empty (just press Enter) means "none" or "keep it as it is", as each statement says.

### Start of every session

Run this first, every time you connect. It stops the database from writing your statements, and the passwords in them,
to its log, even when a statement fails. It also shows dates and times in the site's own time zone.

```sql
SET log_statement = 'none';
SET log_min_duration_statement = -1;
SET log_min_error_statement = 'panic';
SELECT set_config('TimeZone', value, false) AS time_zone FROM settings WHERE name = 'timezone';
```

If the first line answers "permission denied to set parameter", stop: the database was set up without the right for
the owner role to switch logging off. Ask whoever runs the server to run `npm run db:setup` again.

When you have finished with passwords, clear them from `psql`'s memory with `\unset password` (or close `psql`).

## Accounts

A person signs in with their email address and password. The site shows their name at the top of every page, and
copies it onto each booking they make.

### Create an account

Asks for the email address, the name, the department (optional) and the password. Type the address in small letters
with no spaces: the database refuses an address with capital letters or spaces at either end, and refuses a second
account with the same address. The account starts active, with no wrong passwords counted.

```sql
\prompt 'Email address: ' email
\prompt 'Name: ' name
\prompt 'Department (Enter for none): ' department
\prompt 'Password: ' password
INSERT INTO accounts (email, name, department, password_hash)
VALUES (:'email', :'name', NULLIF(:'department', ''),
        crypt(encode(digest(:'password', 'sha256'), 'hex'), gen_salt('bf', 12)));
```

The password is stored only as a hash: nobody, including you, can read it back. The site sends no mail: tell the person
their password yourself.

### Reset a password

Asks for the email address and the new password. It answers `UPDATE 1` when it found the account, `UPDATE 0` when it
did not.

```sql
\prompt 'Email address: ' email
\prompt 'New password: ' password
UPDATE accounts
SET password_hash = crypt(encode(digest(:'password', 'sha256'), 'hex'), gen_salt('bf', 12))
WHERE email = :'email';
```

The new password applies from the person's next sign-in. It does not sign out a browser that is already signed in to
the account: that stays signed in until it signs out or is left unused for 8 hours. It sends no mail, and it does not
unlock a locked-out account (see "Unlock an account").

### Mark an account inactive

Asks for the email address.

```sql
\prompt 'Email address: ' email
UPDATE accounts SET active = false WHERE email = :'email';
```

The mark is only a note: **an inactive account can still sign in and book**, exactly as on the old site. To stop
someone using the site, reset their password to one you do not give them. Nothing deletes an account, and the database
refuses to delete one that has bookings.

### Unlock an account

After 5 wrong passwords in a row, an account is locked for 15 minutes and unlocks by itself. This unlocks it at once.
Asks for the email address.

```sql
\prompt 'Email address: ' email
UPDATE accounts SET failed_logins = 0 WHERE email = :'email';
```

Nothing tells anyone about a lockout or an unlock: the site shows no list of locked accounts, and sends no mail. The
person sees the usual "do not match" message while locked, so they may ask you.

## Seminars

Each seminar has a number, which the statements below ask for. A seminar shows on the list, for booking, from the next
page load once it is added, as long as its date is today or later.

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

```sql
\prompt 'Title: ' title
\prompt 'Date (YYYY-MM-DD): ' date
\prompt 'Start time: ' start_time
\prompt 'Room: ' room
\prompt 'Places (Enter for 20): ' capacity
\prompt 'Description (Enter for none): ' description
INSERT INTO seminars (title, seminar_date, start_time, room, capacity, description)
VALUES (:'title', :'date', :'start_time', :'room',
        COALESCE(NULLIF(:'capacity', '')::integer, 20), NULLIF(:'description', ''))
RETURNING id AS number;
```

Booking closes at 17:00 on the day before the seminar (the hour is set in the server's configuration). The database refuses a date that is not a real date and a
number of places below 0.

### Change a seminar

Asks for the seminar's number, then for each detail: type the new value, or press Enter to keep it as it is.

```sql
\prompt 'Seminar number: ' seminar
\prompt 'New title (Enter to keep): ' title
\prompt 'New date, YYYY-MM-DD (Enter to keep): ' date
\prompt 'New start time (Enter to keep): ' start_time
\prompt 'New room (Enter to keep): ' room
\prompt 'New number of places (Enter to keep): ' capacity
\prompt 'New description (Enter to keep): ' description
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

Asks for the seminar's number.

```sql
\prompt 'Seminar number: ' seminar
UPDATE seminars SET removed_at = now() WHERE id = :'seminar'::integer AND removed_at IS NULL;
```

The seminar disappears from the list and can no longer be booked, from the next page load. Its bookings are kept, and
you can still read them (below). **Nobody is told**: the site sends no mail; tell the people booked yourself. Do not
delete a seminar's row: the database refuses when it has bookings.

### See who has booked a seminar

Asks for the seminar's number. Shows each booking: the name as it was when the person booked, their email address,
the dietary needs they gave, when they booked, and when they cancelled. Live bookings come first; cancelled ones,
which are kept, come last, with the moment they were cancelled.

```sql
\prompt 'Seminar number: ' seminar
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

```sql
\prompt 'Setting name: ' setting
\prompt 'New value: ' value
UPDATE settings SET value = :'value' WHERE name = :'setting';
```

The sign-in limits (5 wrong passwords, 15 minutes) and the hour booking closes (17:00 the day before) are not
settings: they are set in the server's configuration (`docs/system-design.md` §6.3).
