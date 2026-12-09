# Not carried over

Behaviour classed `convention` that a user could notice: what legacy does (file and line), what the new application does.
Each line is enough to become a work item if the owner wants the old behaviour back.

True at commit: the commit that last changed this file.

| # | Legacy | New application | Item |
|---|---|---|---|
| 1 | The team removes a seminar by deleting its row in the database (S-04.02.02 #1a; the README shows only adding one, `README.txt:68-74`); its bookings stay, because nothing ties them to it (`setup/schema.sql`, no foreign keys) | The team sets `removed_at`; a `DELETE` of a seminar that has bookings is refused, so bookings are never orphaned (`docs/team-guide.md`) | DR-04, S-04.02.02 #3b |
| 2 | A session lasts as long as PHP's default browser session (`includes/common.php:4`) | A session ends after 8 hours without a request | DR-06, Q-06 (#7) |
| 3 | An unknown time-zone name in the settings raises a PHP notice and the server's default zone is used, UTC in the test copy (`includes/common.php:26`, S-04.03.03 #3) | Europe/London is used and a warning is logged | DR-09 |
| 4 | The team creates an account with a clear-text password in SQL (`setup/schema.sql`, README) | The team's statement hashes it with `crypt(…, gen_salt('bf', 12))`; the database refuses an unhashed password | DR-08, #121 |
| 5 | Sign-out is a link (`includes/header.php:13`) | Sign-out is a button (a form); `/logout.php` leads to the list without signing out | DR-13, DR-16, B-07 |
| 6 | When the database cannot be opened, every page shows only "Database not available. Please try again later." (`includes/common.php:10-13`) | An error page in the stack's usual way, with status 503; changes nothing (the owner's mark at the briefing gate, S-04.05.01 #1a) | QR-11, A15 |
| 7 | A form sent without a token is processed (`signup.php:19`, `cancel.php:11`, `login.php:8`) | Nothing changes and the page is shown again with a fresh token (for example a cancel page left open for a day) | A10, B-07 |
| 8 | The table and columns the team's SQL names: `signups`, `last_failed`, `last_login`, `created_at` as Unix seconds (`setup/schema.sql`) | `bookings`, `last_failed_at`, `last_login_at`, moments as timestamps; an address with capitals or spaces is refused by the database (`docs/team-guide.md`) | DR-04 |
| 9 | With `waitlist_enabled` set to 1, booking a full seminar fails with an error (`signup.php:35-38`, no `waitlist` table) | The switch is read by nothing; a full seminar is refused as full | S-02.02.06, #115 |
| 10 | `/cancel.php?id=<n>` and `/signup.php?id=<n>` open legacy's booking or seminar | `/cancel.php` answers "This booking could not be found, or it has already been cancelled." (404); `/signup.php` leads to the list | DR-13 |
| 11 | A seminar row with a date not written YYYY-MM-DD, a time that is not a time or a capacity below 0 is stored as given (S-04.02.01 #3, `setup/schema.sql`) | The database refuses a malformed date and a negative capacity; the start time stays free text | DR-04 |
| 12 | The team can delete an account in the database, also one with bookings (no foreign keys, `setup/schema.sql`) | Deleting an account that has bookings is refused; to stop someone the team changes the password (S-04.01.03 #3) | DR-04, A7 |
| 13 | A typed password reaches PHP only (`login.php:10`) | The application checks it itself; the team's own statements hash it in the database, with statement logging off for that session (`docs/team-guide.md`) | DR-08 |
| 14 | An empty or malformed address or password is posted and answered with "Sorry, that email address and password do not match our records." (`login.php:8-38`; the address field is `type="text"`, `login.php:50`) | The browser stops the form before it is sent: both fields are required and the address field takes an email address (`app/routes/sign-in.tsx`); the server still refuses such a post with the one message | S-01.01.03 #4, S-01.01.02 #4 |
| 15 | Every wrong password counts until a successful sign-in, however far apart (`login.php:24`), so five wrong passwords spread over days lock the account | A wrong password more than 15 minutes after the last one starts the count again at 1, so only five within the window lock (`app/domain/sign-in.ts`); row 9 of `docs/differences.md` (B-02) is the re-lock after a lockout ends, this line the count before one | S-01.01.04 #4, B-02, A3 |
| 16 | A seminar number followed by other characters opens the booking of the number at its start: `signup.php?id=1abc` and `signup.php?id=1.9` open seminar 1 (`(int)` cast, `signup.php:5`; S-02.02.01 #5) | `/seminars/<n>/book` takes only a whole number written in digits; anything else (`/seminars/1abc/book`) leads to the list, as an unknown seminar does | S-02.02.01 #5 |
