# Not carried over

Behaviour classed `convention` that a user could notice: what legacy does (file and line), what the new application does.
Each line is enough to become a work item if the owner wants the old behaviour back.

True at commit: the commit that last changed this file.

| # | Legacy | New application | Item |
|---|---|---|---|
| 1 | The team removes a seminar by deleting its row in the database (S-04.02.02 #1a; the README shows only adding one, `README.txt:68-74`); its bookings stay, because nothing ties them to it (`setup/schema.sql`, no foreign keys) | The team sets `removed_at`; a `DELETE` of a seminar that has bookings is refused, so bookings are never orphaned (`docs/team-guide.md`) | DR-04, S-04.02.02 #3b |
| 2 | A session lasts as long as PHP's default browser session (`includes/common.php:4`) | A session ends after 8 hours without a request | DR-06, Q-06 (#7) |
| 3 | An unknown time-zone name in the settings makes every page fail (`includes/common.php:26`) | Europe/London is used and a warning is logged | DR-09 |
| 4 | The team creates an account with a clear-text password in SQL (`setup/schema.sql`, README) | The team's statement hashes it with `crypt(…, gen_salt('bf', 12))`; the database refuses an unhashed password | DR-08, #121 |
| 5 | Sign-out is a link (`includes/header.php:13`) | Sign-out is a button (a form); `/logout.php` leads to the list without signing out | DR-13, DR-16, B-07 |
