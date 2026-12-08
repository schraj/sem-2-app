---
kind: knowledge
subject: system
applies_to:
  - "*.php"
  - "includes/**"
  - "setup/**"
  - "config.php"
  - "README.txt"
source:
  - requirements/requirements.json
  - commit cd6344d
model: claude-opus-5-5
aspect: requirements
true_at: cd6344d
consolidates: []
last_verified: 2026-12-08
---

# Requirements: Staff Development Seminars

Code at `cd6344d` · generated 2026-12-08 · 4 epics, 54 stories, 15 questions, 20 suspected bugs, 3 discrepancies

## Roles

| Role | How the system identifies it |
|---|---|
| Member of staff | an account row in the accounts table; signs in with email address and password; the one signed-in role |
| Visitor | anyone not signed in, including whoever holds a cancel link |
| Staff development team | the people who run the programme; not identified by the application at all; they act through direct database access |
| System | automatic actions such as sending mail |

## E-01 Get into the booking site

Signing in and out, and the page frame that shows who is signed in, the site name and whom to contact.

### F-01.01 Sign in

A member of staff signs in with email address and password; per-account lockout after wrong passwords; return to the page that asked for sign-in; the session that follows.

#### S-01.01.01 Sign in with email address and password

**As** Member of staff, **I can** sign in with my email address and password, **so that** I can book places on seminars, which needs sign-in.

Acceptance criteria:
- When the address and password match an account that is not locked out, the person is signed in and taken to the seminar list (when no return page was given, see S-01.01.06).
- On a successful sign-in the system records the time of the sign-in on the account and sets the account's count of wrong passwords back to 0.
- The password must equal the stored password character for character: it is case-sensitive and spaces in it are not removed.
- The password is compared with PHP's loose equality: two different texts that both read as the same number (e.g. "1e3" and "1000") count as matching.
- A person who is already signed in can sign in again; a successful sign-in replaces the session with the account just signed into.

Basis: code, system · Confidence: high · Related: B-03
Evidence: `login.php:8-37@cd6344d`; `login.php:21@cd6344d`; `includes/header.php:11-17@cd6344d`; `records/OBS-20261208-legacy-walk.md#3`; `records/OBS-20261208-legacy-walk.md#4`

#### S-01.01.02 Email address matched without surrounding spaces or capitals

**As** Member of staff, **I can** sign in however I type the capitals of my address.

Acceptance criteria:
- Spaces before and after the typed address are ignored.
- The typed address is turned into lower case before it is looked up.
- The lower-cased address must equal the stored address exactly; the stored address is not lower-cased, so an account stored with capital letters in its address cannot be signed into.
- Nothing checks that the typed text is an email address; any text is looked up and, if no account has it, refused like a wrong password.
- (inferred) If two accounts share one address, the password is checked against only one of them (the first row the database returns), and a wrong password is counted against that one.

Basis: code, system · Confidence: medium · Related: Q-05, B-04
Evidence: `login.php:9,12-14@cd6344d`; `setup/schema.sql:6-9@cd6344d`; `records/OBS-20261208-legacy-walk.md#4`; `records/OBS-20261208-legacy-walk.md#6`

#### S-01.01.03 Told when sign-in is refused

**As** Member of staff, **I can** be told that my sign-in did not work.

Acceptance criteria:
- When the address has no account, the password is wrong, or the account is locked out, sign-in is refused with the message "Sorry, that email address and password do not match our records."
- The message is the same in all three cases: a locked-out person is not told that the account is locked or for how long.
- After a refusal the address is offered again as it was looked up (trimmed and lower-cased) and the password is not.
- An empty address or password is not reported separately; it is refused with the same message.
- A refused sign-in does not change who, if anyone, is signed in.

Basis: code, system · Confidence: high · Related: Q-02
Evidence: `login.php:9,16-27,38,46,50-51@cd6344d`; `records/OBS-20261208-legacy-walk.md#5`; `records/OBS-20261208-legacy-walk.md#6`; `records/OBS-20261208-legacy-walk.md#10`

#### S-01.01.04 Locked out after five wrong passwords

**As** Member of staff, **I can** have my account protected against password guessing.

Acceptance criteria:
- Each wrong password for an existing account adds one to the account's count of wrong passwords and records the time of that wrong password.
- While the count is 5 or more and the last counted wrong password was less than 15 minutes ago, every sign-in to that account is refused, even with the right password.
- Attempts refused during a lockout are not counted and do not move the time of the last wrong password, so a lockout ends 15 minutes after the wrong password that started it.
- The count goes back to 0 only on a successful sign-in (or when the staff development team resets it, S-04.01.04); it does not lapse with time, so wrong passwords on different days add up.
- After a lockout has ended the count is still 5 or more, so a single further wrong password locks the account for another 15 minutes at once; the right password signs in and resets the count.

Basis: both · Confidence: medium · Related: D-02, B-02
Evidence: `login.php:16-31@cd6344d`; `config.php:12-13@cd6344d`; `records/OBS-20261208-legacy-walk.md#5`; `sources/md/repo-docs/README.txt.md#Notes`

#### S-01.01.05 No limit on guessing beyond the per-account lockout

**As** Visitor, **I can** try to sign in.

Acceptance criteria:
- Attempts with an address that has no account are refused without being counted anywhere.
- Nothing limits the number of attempts from one client or spread across many accounts; the per-account count of S-01.01.04 is the only limit.
- Nothing records sign-in attempts apart from each account's count of wrong passwords, the time of its last wrong password and the time of its last sign-in.

Basis: code · Confidence: high
Evidence: `login.php:12-31@cd6344d`; `includes/common.php:1-60@cd6344d`

#### S-01.01.06 Return to the page that asked for sign-in

**As** Member of staff, **I can** come back to the page I was on after signing in.

Acceptance criteria:
- When someone who is not signed in opens a page that needs sign-in, they are sent to sign in, and the address of that page (path and query) is kept as the return page.
- After a successful sign-in the person is taken to the return page; when there is none, to the seminar list.
- The return page is kept across refused attempts.
- The return page is not checked: any address given to sign-in, including one on another site, is followed after a successful sign-in.
- When the page that needed sign-in was reached by submitting a form, only its path is kept and the submitted values are lost; for the booking form the person ends on the seminar list with no booking made and no message.
- When the return page is given but empty, a successful sign-in answers with a redirect to an empty address instead of to the seminar list.

Basis: code, system · Confidence: medium · Related: B-01, B-05
Evidence: `includes/common.php:36-41@cd6344d`; `login.php:6,35,49@cd6344d`; `signup.php:3,5-10,82-83@cd6344d`; `records/OBS-20261208-legacy-walk.md#7`; `records/OBS-20261208-legacy-walk.md#11`; `records/OBS-20261208b-post-after-session.md`; `records/OBS-20261208c-story-review.md#11`

#### S-01.01.07 An account marked inactive can still sign in

**As** Member of staff, **I can** sign in with my account.

Acceptance criteria:
- Each account carries a mark saying whether it is active.
- Sign-in does not read the mark: an account marked inactive signs in like any other.
- Once signed in, an account marked inactive is treated like any other on every page.

Basis: code, system · Confidence: high · Related: Q-01
Evidence: `setup/schema.sql:12@cd6344d`; `setup/reset.php:48@cd6344d`; `login.php:12-37@cd6344d`; `records/OBS-20261208-legacy-walk.md#3`

#### S-01.01.08 Stay signed in while using the site

**As** Member of staff, **I can** stay signed in while I move between pages.

Acceptance criteria:
- Being signed in lasts until the person signs out or closes the browser: the session cookie has no expiry date.
- (inferred) A session left unused for about 24 minutes may end (PHP's default idle lifetime; the application sets none), after which the person is no longer signed in.
- A new session identifier is issued at each successful sign-in.
- The name shown as signed in is the account's name at the time of sign-in; a later change of name shows only after signing in again.

Basis: code, system · Confidence: medium · Related: Q-06
Evidence: `includes/common.php:4,32-34@cd6344d`; `login.php:32-34@cd6344d`; `includes/header.php:13@cd6344d`; `records/OBS-20261208-legacy-walk.md#8`

#### S-01.01.09 Protection of the session and of the responses

**As** Member of staff / Visitor, **I can** use the site safely.

Acceptance criteria:
- The session cookie is sent without the HttpOnly, Secure and SameSite attributes.
- Responses carry no content security policy, no framing restriction and no content-type-sniffing restriction.
- Responses name the web server and the language runtime with their versions (Server: Apache/2.4.54 (Debian) and X-Powered-By: PHP/7.4.33 in the test copy).
- The sign-in form carries no token against submission from another site.

Basis: code, system · Confidence: high · Related: B-06, B-07
Evidence: `records/OBS-20261208-legacy-walk.md#8`; `login.php:48-53@cd6344d`; `includes/header.php:1-8@cd6344d`; `records/OBS-20261208c-story-review.md#4`

### F-01.02 Sign out

A signed-in member of staff ends the session.

#### S-01.02.01 Sign out

**As** Member of staff, **I can** sign out, **so that** nobody else using the browser acts as me.

Acceptance criteria:
- Signing out ends the session: afterwards no page treats the person as signed in, and a page that needs sign-in asks for it again.
- After signing out the person is taken to the seminar list, which offers "Sign in".
- No message confirms the sign-out.
- Signing out is done by following a plain link, with no confirmation step and no protection against another site triggering it.
- Signing out when not signed in has the same result and shows no error.

Basis: code, system · Confidence: high · Related: B-07
Evidence: `logout.php:1-6@cd6344d`; `includes/header.php:12-16@cd6344d`; `records/OBS-20261208-legacy-walk.md#9`

### F-01.03 Page frame shown on every page

Site name and title, who is signed in, the footer contact line, the forgotten-password line, and how messages are set apart.

#### S-01.03.01 Site name and page title

**As** Visitor / Member of staff, **I can** see which site and which page I am on.

Acceptance criteria:
- Every page shows the site name (the site_name setting) at the top, as a link to the seminar list.
- The browser title of a page is "<page title> - <site name>"; the page titles are "Seminars" (the list), "Sign in", "Sign up" (booking) and "Cancel" (cancellation).
- With the seed data the site name is "Staff Development Seminars" (so the list's title is "Seminars - Staff Development Seminars").
- If the site_name setting is missing, the site name is shown as empty text, without an error.

Basis: code, system · Confidence: high
Evidence: `includes/header.php:5,10@cd6344d`; `index.php:12@cd6344d`; `login.php:41@cd6344d`; `signup.php:67@cd6344d`; `cancel.php:17@cd6344d`; `includes/common.php:20-24@cd6344d`; `records/OBS-20261208-legacy-walk.md#1`

#### S-01.03.02 See who is signed in

**As** Visitor / Member of staff, **I can** see whether I am signed in, and as whom.

Acceptance criteria:
- When someone is signed in, every page shows "Signed in as <name> | Sign out", with the account's name; "Sign out" signs out (S-01.02.01).
- When nobody is signed in, every page offers "Sign in", which leads to sign-in with no return page.
- Both hold on the sign-in page itself.

Basis: code, system · Confidence: high
Evidence: `includes/header.php:11-17@cd6344d`; `records/OBS-20261208-legacy-walk.md#1`; `records/OBS-20261208-legacy-walk.md#3`

#### S-01.03.03 Contact address in the footer

**As** Visitor / Member of staff, **I can** know whom to ask about a seminar.

Acceptance criteria:
- Every page ends with "Questions about a seminar? Contact <address>", the address being the contact_email setting (staffdev@example.org in the seed).
- The address is shown as text, not as a link.
- If the contact_email setting is missing, the line ends after "Contact" with no address and no error.

Basis: code, system · Confidence: high
Evidence: `includes/footer.php:1-6@cd6344d`; `setup/reset.php:28@cd6344d`; `records/OBS-20261208-legacy-walk.md#1`

#### S-01.03.04 Help for a forgotten password

**As** Member of staff, **I can** know what to do when I have forgotten my password.

Acceptance criteria:
- Sign-in shows "Forgotten your password? Please email <address>.", the address being the contact_email setting.
- The site offers no way to reset or change a password.
- The site offers no way to create an account ("no self registration yet").
- (inferred) A forgotten password is dealt with by hand by whoever reads the contact address (S-04.01.05).

Basis: both · Confidence: medium · Related: Q-04
Evidence: `login.php:54@cd6344d`; `sources/md/repo-docs/README.txt.md#Accounts are set up by us`; `records/OBS-20261208-legacy-walk.md#10`

#### S-01.03.05 Error and success messages are set apart

**As** Visitor / Member of staff, **I can** tell a refusal from a success at a glance.

Acceptance criteria:
- Error messages (such as a refused sign-in) are shown in red on a pale red box; success messages in green on a pale green box.
- The word "Full" in the seminar list is shown in bold red.
- Each such message also says in words whether it is an error or a success; colour is not the only signal.

Basis: code · Confidence: high
Evidence: `style.css:12-14@cd6344d`; `login.php:46@cd6344d`; `signup.php:75,78,81@cd6344d`; `cancel.php:23,25@cd6344d`; `index.php:30@cd6344d`

#### S-01.03.06 Addresses that are not pages

**As** Visitor, **I can** be answered sensibly when I open an address that is not one of the site's pages.

Acceptance criteria:
- An address that names no page or file is answered with the web server's standard "Not Found" page (status 404), without the site's frame.
- The folders that hold the shared page code and the set-up files are answered with the web server's "Forbidden" page (status 403); their contents are not listed.
- The README and the database table definitions are served to anyone who asks for them by address, as text, without sign-in.
- The configuration file and the shared page code, asked for directly, answer with status 200 and an empty or cut-off page; their source and settings are not shown.
- The seminar list is also the site's home: the root address shows it.

Basis: code, system · Confidence: high · Related: B-20
Evidence: `records/OBS-20261208c-story-review.md#1`; `records/OBS-20261208c-story-review.md#2`; `records/OBS-20261208c-story-review.md#3`; `records/OBS-20261208-legacy-walk.md#24`; `records/OBS-20261208-legacy-walk.md#1`; `README.txt:12-24@cd6344d`; `config.php:1-18@cd6344d`; `includes/header.php:5@cd6344d`

## E-04 Run the seminar programme

What the staff development team does outside the pages, directly in the database: accounts, seminars, settings, the test-copy reset; and how the site behaves when its database fails.

### F-04.01 Staff accounts

The team creates accounts, marks them inactive, unlocks them and resets passwords, all directly in the database.

#### S-04.01.01 Create a staff account

**As** Staff development team, **I can** give a member of staff an account.

Acceptance criteria:
- An account is created only by adding it directly in the database; the application has no page or command for it.
- An account holds an email address, a password and a name, and may hold a department; it starts marked active, with no wrong passwords counted.
- The password is stored as typed, in clear text, and sign-in compares against that text.
- The account's name is what the page frame shows as signed in and what each booking records as the person's name.
- Nothing checks the address when the account is added: it need not be unique, and it may contain capitals (such an account cannot sign in, S-01.01.02).

Basis: both · Confidence: high · Related: Q-04, Q-05, B-03, B-04
Evidence: `sources/md/repo-docs/README.txt.md#Accounts are set up by us`; `setup/schema.sql:6-17@cd6344d`; `setup/reset.php:51-54@cd6344d`; `login.php:21,34@cd6344d`; `signup.php:46-47@cd6344d`

#### S-04.01.02 What is kept about each account

**As** Staff development team, **I can** know what the site keeps about a person.

Acceptance criteria:
- The department is stored but nothing shows or uses it.
- The time the account was made is stored only if the team supplies it; nothing fills it in or shows it.
- The time of the last successful sign-in is stored on the account and updated at every sign-in; no page shows it.
- The count of wrong passwords and the time of the last one are kept on the account (S-01.01.04); nothing shows them.

Basis: code · Confidence: high
Evidence: `setup/schema.sql:6-17@cd6344d`; `login.php:24-25,30-31@cd6344d`; `setup/reset.php:51-54@cd6344d`

#### S-04.01.03 Mark an account inactive

**As** Staff development team, **I can** stop someone from using the site.

Acceptance criteria:
- The team can mark an account inactive; accounts are active unless marked otherwise.
- The mark is stored but has no effect anywhere: a person whose account is marked inactive can still sign in and book.
- The application never deletes or disables an account; (inferred) to stop someone the team must change the password or remove the account in the database.
- (inferred) Removing an account from the database does not end a session already signed in to it: the page frame still shows the name, the booking page shows an empty name, and submitting a booking fails with a server error.

Basis: code, system · Confidence: medium · Related: Q-01, B-19
Evidence: `setup/schema.sql:12@cd6344d`; `setup/reset.php:48@cd6344d`; `records/OBS-20261208-legacy-walk.md#3`; `includes/common.php:43-49@cd6344d`; `signup.php:11,46-47@cd6344d`

#### S-04.01.04 Unlock a locked-out account

**As** Staff development team, **I can** let a locked-out member of staff back in.

Acceptance criteria:
- A locked-out account unlocks by itself 15 minutes after the wrong password that locked it.
- Setting the account's count of wrong passwords to 0 in the database unlocks it at once.
- Nothing in the application shows which accounts are locked out.
- Nothing tells the person or the team that an account has been locked.

Basis: both · Confidence: high · Related: D-02, B-02
Evidence: `sources/md/repo-docs/README.txt.md#Notes`; `login.php:16-27@cd6344d`; `config.php:12-13@cd6344d`

#### S-04.01.05 Reset a forgotten password

**As** Staff development team, **I can** give a member of staff a new password.

Acceptance criteria:
- (inferred) A password is reset by the team changing the stored password directly in the database and telling the person; the application has no step for it.
- A changed password applies from the next sign-in; a session already signed in is not ended.

Basis: code · Confidence: medium · Related: Q-04
Evidence: `login.php:21,54@cd6344d`; `includes/common.php:32-34@cd6344d`

### F-04.02 Seminars

The team adds, changes and removes seminars directly in the database, and reads the bookings there.

#### S-04.02.01 Add a seminar

**As** Staff development team, **I can** put a seminar on the programme.

Acceptance criteria:
- A seminar is added only by inserting it directly in the database (the README gives the statement); the application has no page for it.
- A seminar has a title (required), a date (required, written YYYY-MM-DD), a start time (free text, shown as written), a room, a description (optional) and a capacity, the number of places, which is 20 when not given.
- Nothing checks the values when a seminar is added: a date in another form, a time that is not a time, or a capacity of zero or less is stored as given.
- A seminar is offered on the list from the next page load once its date has not passed (the list rules belong to the seminar list).
- The date is held as text in the form YYYY-MM-DD, and the list chooses seminars by comparing that text with today's date in the same form.

Basis: both · Confidence: high
Evidence: `sources/md/repo-docs/README.txt.md#Adding a seminar`; `setup/schema.sql:19-27@cd6344d`; `index.php:4-10@cd6344d`; `sources/md/repo-docs/README.txt.md#Seminars are added`; `sources/md/repo-docs/README.txt.md#seminar_date is YYYY-MM-DD`; `index.php:4-9@cd6344d`; `signup.php:16@cd6344d`

#### S-04.02.02 Change or remove a seminar

**As** Staff development team, **I can** change or withdraw a seminar.

Acceptance criteria:
- A seminar is changed or removed only directly in the database; the application has no page for either.
- Nothing tells the people booked on a seminar that it has been changed or removed.
- Removing a seminar leaves its bookings in the database, as nothing ties them to it.
- (inferred) The cancel link of a booking whose seminar has been removed answers "This booking could not be found, or it has already been cancelled."

Basis: code · Confidence: medium
Evidence: `setup/schema.sql:19-37@cd6344d`; `cancel.php:6-8,24-25@cd6344d`

#### S-04.02.03 See who has booked

**As** Staff development team, **I can** know who is coming and what they need.

Acceptance criteria:
- Who has booked a seminar, and the dietary needs they gave, can be seen only by reading the bookings directly in the database.
- No page, report or export shows the bookings of a seminar or anyone's dietary needs.
- Cancelled bookings stay in the database with the time they were cancelled; they are not deleted.

Basis: both · Confidence: high
Evidence: `signup.php:46-47@cd6344d`; `setup/schema.sql:29-37@cd6344d`; `index.php:6-10@cd6344d`; `cancel.php:11-13@cd6344d`; `sources/md/repo-docs/README.txt.md#Cancelled bookings are kept`

### F-04.03 Site settings

Values kept in the database settings table (changeable without editing files) and in the server configuration file.

#### S-04.03.01 Change the site name and contact address without editing files

**As** Staff development team, **I can** change the site name or contact address.

Acceptance criteria:
- The site name and the contact address are kept as settings in the database and can be changed there without editing any file.
- A changed setting applies from the next page load: the settings are read on every request.
- The site name is shown at the top and in the title of every page; the contact address in the footer of every page and in the forgotten-password line.
- A setting that is missing is shown as empty text, without an error.

Basis: both · Confidence: high
Evidence: `sources/md/repo-docs/README.txt.md#Settings table`; `includes/common.php:15-24@cd6344d`; `includes/header.php:5,10@cd6344d`; `includes/footer.php:3@cd6344d`; `login.php:54@cd6344d`

#### S-04.03.02 Set the sender of the mails

**As** Staff development team, **I can** choose who the mails come from.

Acceptance criteria:
- The mail_from setting is used as the sender (From) of every mail the site sends; the only such mail is the booking confirmation.
- In the seed the sender is "Staff Development <staffdev@example.org>".
- (inferred) If the setting is missing, mails go out with an empty From line, leaving the sender to the mail system.

Basis: both · Confidence: medium
Evidence: `signup.php:59-61@cd6344d`; `setup/reset.php:29@cd6344d`; `sources/md/repo-docs/README.txt.md#Settings table`; `records/OBS-20261208-legacy-walk.md#19`

#### S-04.03.03 Set the time zone

**As** Staff development team, **I can** have dates and deadlines worked out in our local time.

Acceptance criteria:
- The timezone setting, a time-zone name, decides the zone in which every date and time the site works out is taken: today's date, booking deadlines and the dates shown.
- When the setting is missing, Europe/London is used.
- (inferred) An unknown zone name is ignored (PHP raises a notice that is not shown) and the server's own default zone is used instead (UTC in the test copy).
- Moments the site records (sign-ins, wrong passwords, bookings, cancellations) are stored as instants and do not depend on the setting.

Basis: both · Confidence: medium
Evidence: `includes/common.php:26@cd6344d`; `sources/md/repo-docs/README.txt.md#Settings table`; `login.php:24-25,30-31@cd6344d`; `signup.php:16-17,46-47@cd6344d`

#### S-04.03.04 Switch the waiting list on or off

**As** Staff development team, **I can** decide whether full seminars take a waiting list.

Acceptance criteria:
- The waiting-list switch is a setting, off (0) in the seed; the README describes it as 0 or 1.
- Only the value 1 turns it on; any other value, or no setting, is off.
- The setting is read only when someone tries to book a seminar the booking page finds full; nothing else uses it (its effect is part of booking).
- The database has no waiting-list table, so turning the switch on cannot work as the README suggests (D-01).

Basis: both · Confidence: high · Related: D-01
Evidence: `signup.php:34-41@cd6344d`; `setup/reset.php:31@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `sources/md/repo-docs/README.txt.md#waitlist_enabled`

#### S-04.03.05 Server settings that need a file edit

**As** Staff development team, **I can** set what differs from one server to another.

Acceptance criteria:
- The database location, the site address used to build links in mails, the sign-in limits (5 wrong passwords, 15 minutes), the hour on the day before a seminar when booking closes (17) and a debug switch (off) are kept in a configuration file on the server, not in the database.
- Changing any of them needs an edit of that file on the server.
- The site address is used only to build the cancel link in the confirmation mail.
- The debug switch only adds the database's error text to the "Database not available" message (S-04.05.01).
- The configuration file sits in the web folder; requested from a browser it shows nothing.

Basis: both · Confidence: high
Evidence: `config.php:1-18@cd6344d`; `sources/md/repo-docs/README.txt.md#Files`; `sources/md/repo-docs/README.txt.md#Setting up a test copy`; `signup.php:16,57,88@cd6344d`; `includes/common.php:11@cd6344d`

### F-04.04 Test copy reset

setup/reset.php wipes the database and loads the sample data; test copies only.

#### S-04.04.01 Reset a test copy

**As** Staff development team, **I can** start a test copy over with known data.

Acceptance criteria:
- Run from the command line, the reset replaces the whole database with a new one holding only the sample data; everything in the old database is lost.
- (inferred) The new database is built in a separate file and put in place of the old one at the end, so the old database stays usable until then; the reset ends by printing "Database reset: <database file>".
- Requested from a browser, the reset does nothing and answers "Run from the command line."
- The reset is the only thing that creates the tables and the settings: there is no way to set up a database without the sample people and seminars.

Basis: both · Confidence: medium · Related: Q-03
Evidence: `setup/reset.php:1-24,97-103@cd6344d`; `sources/md/repo-docs/README.txt.md#Setting up a test copy`

#### S-04.04.02 Sample data in a test copy

**As** Staff development team, **I can** have realistic data to try the site with.

Acceptance criteria:
- Settings: site name "Staff Development Seminars", contact address staffdev@example.org, sender "Staff Development <staffdev@example.org>", time zone Europe/London, waiting list off.
- Twelve sample accounts whose clear-text passwords are written in the reset script (e.g. anna.berg@example.org / bergen22); one of them, Ruth Evans, is marked inactive.
- Eight seminars dated from the day of the reset (14 and 2 days before; that day; 1, 7 (two), 14 and 30 days after), so a test copy always has past, same-day and coming seminars.
- Twelve bookings made 20 days before the reset, one of them cancelled a day later; "Ethics in Fieldwork" (4 places) is fully booked.

Basis: both · Confidence: high
Evidence: `setup/reset.php:26-95@cd6344d`; `sources/md/repo-docs/README.txt.md#Sample logins are in setup/reset.php`; `records/OBS-20261208-legacy-walk.md#2`

### F-04.05 Behaviour when the database fails

App-wide failure behaviour: database unavailable, uncaught database errors, logging and health.

#### S-04.05.01 Database not available

**As** Visitor / Member of staff, **I can** be told when the site cannot work.

Acceptance criteria:
- When the database cannot be opened, every page shows only the text "Database not available. Please try again later.", without the page frame, and does nothing else.
- With the debug switch on, the database's error text is shown just before that message.
- (inferred) That answer carries the status 200 (success), not an error status.
- (inferred) A database file that is missing from a folder the web server can write to is created empty instead, so the message is not shown and every page fails as in S-04.05.02.

Basis: code · Confidence: medium · Related: B-08
Evidence: `includes/common.php:6-13@cd6344d`; `config.php:18@cd6344d`

#### S-04.05.02 Unexpected database errors

**As** Visitor / Member of staff, **I can** not be left with a half-done action without knowing.

Acceptance criteria:
- (inferred) A database error after the database has opened (a missing table, a database the web server cannot write to) is not handled: the page stops and answers with HTTP status 500 and an empty body (error display is off in the test copy).
- (inferred) Because the settings are read on every page, a database without its settings table fails every page that way.
- (inferred) Because every sign-in attempt writes to the account, a database the web server cannot write to makes sign-in fail that way too.

Basis: code · Confidence: low
Evidence: `includes/common.php:8,15-18@cd6344d`; `login.php:24-31@cd6344d`

#### S-04.05.03 No log and no health check

**As** Staff development team, **I can** know whether the site is working and what went wrong when it was not.

Acceptance criteria:
- The application writes no log of its own; errors reach only the web server's error output.
- The application has no check that reports whether the database or the mail relay can be reached.

Basis: both · Confidence: high
Evidence: `includes/common.php:1-60@cd6344d`; `signup.php:61@cd6344d`; `sources/md/repo-docs/README.txt.md#Requirements`

## E-02 Find and book a seminar

See the coming seminars, book a place, and receive the confirmation mail.

### F-02.01 See the coming seminars

A public list of seminars from today on, with places left or Full; seminars are put in by the staff development team in the database.

#### S-02.01.01 Which seminars are listed, and in what order

**As** Visitor / Member of staff, **I can** see the seminars that are coming up, **so that** they can choose one to book.

Acceptance criteria:
- The list contains every seminar whose date is today or later, today taken in the site time zone; seminars dated before today are not listed.
- A seminar dated today stays on the list for the whole of that day, also after its start time and after booking for it has closed.
- Seminars are ordered by date, then by title; the start time plays no part in the order of seminars on the same day.
- The list needs no sign-in and shows the same seminars to visitors and to signed-in members of staff.
- When no seminar is dated today or later, the list says "There are no seminars planned at the moment."
- (inferred) Titles are compared by character code, not alphabetically: every capital letter sorts before every small letter (e.g. "Zoology" before "art") and letters with accents sort after "z" (the database's default text comparison; no other order is asked for).

Basis: code, system · Confidence: medium · Related: Q-12
Evidence: `index.php:1-10@cd6344d`; `index.php:17-18@cd6344d`; `includes/common.php:26@cd6344d`; `records/OBS-20261208-legacy-walk.md#1`; `records/OBS-20261208-legacy-walk.md#2`; `index.php:9@cd6344d`; `setup/schema.sql:19-27@cd6344d`

#### S-02.01.02 Details of each seminar on the list

**As** Visitor / Member of staff, **I can** see when and where each coming seminar is.

Acceptance criteria:
- Each seminar shows its date as abbreviated weekday, day of the month without a leading zero, abbreviated month and year (e.g. "Tue 8 Dec 2026").
- Each seminar shows its start time exactly as stored (e.g. "09:30"), its title and its room.
- The list does not show the seminar's description.
- Every listed seminar offers a way to go on to booking it, including seminars shown as Full and seminars whose booking has closed.
- The columns are headed "Date", "Time", "Seminar", "Room" and "Places".
- Seminar text (title, start time, room) is shown exactly as stored: characters such as "<" and "&" appear as typed and are never treated as page markup.

Basis: code, system · Confidence: high · Related: B-18
Evidence: `index.php:21-31@cd6344d`; `records/OBS-20261208-legacy-walk.md#2`; `includes/common.php:28-30@cd6344d`

#### S-02.01.03 Places left or Full

**As** Visitor / Member of staff, **I can** see how many places are still free on each coming seminar, **so that** they know whether a place can still be had.

Acceptance criteria:
- The places taken on a seminar are its bookings that are not cancelled.
- When fewer places are taken than the seminar's capacity, the list shows the number free followed by "left" (capacity minus taken, e.g. "23 left").
- When the places taken are equal to or more than the capacity, the list shows "Full" instead of a number, and never a negative number.
- A cancelled booking stops counting as taken at once; the list shows the new count, which is "Full" still when the seminar was over its capacity before the cancellation.

Basis: code, system · Confidence: high · Related: B-09
Evidence: `index.php:6@cd6344d`; `index.php:23@cd6344d`; `index.php:30@cd6344d`; `records/OBS-20261208-legacy-walk.md#2`; `records/OBS-20261208-legacy-walk.md#17`; `records/OBS-20261208-legacy-walk.md#18`; `records/OBS-20261208-legacy-walk.md#21`; `records/OBS-20261208c-story-review.md#9`

### F-02.02 Book a place

A signed-in member of staff books one place on an open seminar, with optional dietary needs.

#### S-02.02.01 Booking needs sign-in, and an existing seminar

**As** Member of staff / Visitor, **I can** reach the booking for a seminar.

Acceptance criteria:
- Booking a place requires being signed in: a visitor who asks to book a seminar is sent to sign in, and after signing in is brought back to the booking for that same seminar.
- When the seminar asked for does not exist, or none is named, a signed-in member of staff is taken to the list of seminars with no message.
- A visitor who asks for a seminar that does not exist is sent to sign in first; the seminar is checked only after sign-in.
- If the sign-in has ended by the time a booking is submitted, the person is sent to sign in and afterwards lands on the list: no booking is made and the dietary text entered is lost.
- A seminar number followed by other characters (e.g. "1abc") is read as the number at its start; a value that does not start with a number counts as no seminar named.

Basis: code, system · Confidence: high · Related: B-05
Evidence: `signup.php:2-10@cd6344d`; `includes/common.php:32-41@cd6344d`; `signup.php:82-83@cd6344d`; `records/OBS-20261208-legacy-walk.md#11`; `records/OBS-20261208-legacy-walk.md#12`; `records/OBS-20261208b-post-after-session.md`; `records/OBS-20261208c-story-review.md#6`

#### S-02.02.02 See the seminar and who is booking before booking

**As** Member of staff, **I can** see the details of the seminar and what the booking will contain.

Acceptance criteria:
- Before booking, the member of staff sees the seminar's title and the line "<date> at <start time>, <room>", the date written in full as weekday, day, month name and year (e.g. "Tuesday 22 December 2026").
- The seminar's description is shown when it has one, as typed and with its line breaks kept; nothing is shown when it is empty.
- The booking is made for the signed-in member of staff, whose name is shown ("Name: <name>") and cannot be changed; nobody can book for someone else.
- Dietary needs can be given as optional free text, labelled "Dietary needs (optional)".
- While booking is open the deadline is stated: "Sign-up closes at 17:00 the day before." (the hour is the configured closing hour).

Basis: code, system · Confidence: high
Evidence: `signup.php:70-72@cd6344d`; `signup.php:80-88@cd6344d`; `includes/common.php:58-60@cd6344d`; `records/OBS-20261208-legacy-walk.md#14`

#### S-02.02.03 The booking deadline

**As** Member of staff / System, **I can** book only until the deadline.

Acceptance criteria:
- Booking for a seminar closes at 17:00 (the configured closing hour) on the day before the seminar's date, in the site time zone; from that moment no booking can be made.
- A seminar dated today or earlier is always closed for booking.
- When booking is closed the member of staff is told "Sign-up for this seminar has closed." and is offered no way to book.
- A booking submitted after the deadline (for example from a form opened before it) is not made, and the closed message is shown with no other message.
- (inferred) On the day before a seminar, when that day is a clock-change day, the deadline falls at 18:00 (spring) or 16:00 (autumn) local time, because 17 hours are added to that day's midnight.

Basis: both · Confidence: medium · Related: D-03, B-16
Evidence: `signup.php:16-19@cd6344d`; `signup.php:77-79@cd6344d`; `config.php:15-16@cd6344d`; `sources/md/repo-docs/README.txt.md#Bookings close at 5pm the day before`; `records/OBS-20261208-legacy-walk.md#13`

#### S-02.02.04 One place per person

**As** Member of staff, **I can** hold at most one place on a seminar.

Acceptance criteria:
- A member of staff who already has a booking on the seminar that is not cancelled cannot book it again: the system answers "You already have a place on this seminar." and offers the booking again.
- A cancelled booking does not count: after cancelling, the member of staff can book the same seminar again, which makes a new booking.
- The check is made per account (not per name or address).
- (inferred) Two submissions by the same person at the same moment can both pass the check, giving two live bookings; nothing locks between the check and the storing.

Basis: code, system · Confidence: medium · Related: B-12
Evidence: `signup.php:23-27@cd6344d`; `signup.php:45-47@cd6344d`; `records/OBS-20261208-legacy-walk.md#16`

#### S-02.02.05 A seminar's capacity

**As** Member of staff, **I can** book only while places are free.

Acceptance criteria:
- When the seminar's bookings that are not cancelled number more than its capacity, a booking is refused with "Sorry, this seminar is full." and the booking is offered again (waiting list setting off).
- When those bookings equal the capacity (the list shows "Full"), one more booking is still accepted, so a seminar can hold capacity + 1 live bookings.
- The one-place-per-person check comes before the capacity check: someone already booked on a full seminar is told "You already have a place on this seminar."
- Before submitting, nothing on the booking says that the seminar is full or how many places are left; fullness shows only on submitting.
- (inferred) Two bookings made at the same moment can both pass the capacity check; nothing locks between the count and the storing.

Basis: code, system · Confidence: medium · Related: B-09, B-12, B-18
Evidence: `signup.php:29-43@cd6344d`; `index.php:23@cd6344d`; `records/OBS-20261208-legacy-walk.md#15`; `records/OBS-20261208-legacy-walk.md#18`

#### S-02.02.06 Waiting list when the setting is on

**As** Member of staff, **I can** be put on a waiting list when a seminar is full.

Acceptance criteria:
- With the setting waitlist_enabled set to '1' and the seminar over capacity, the system tries to record the person on a waiting list instead of refusing.
- (inferred) No waiting-list table exists in the database, so that attempt fails with a server error (an empty error page) and nothing is stored.
- The message "This seminar is full. You have been put on the waiting list and we will email you if a place comes up." exists in the code but cannot be reached with the shipped database.
- Nothing sends the promised mail or offers a freed place to anyone waiting.
- With the shipped setting ('0') a full seminar is refused as in the capacity story.

Basis: both · Confidence: low · Related: Q-09, D-01, B-11
Evidence: `signup.php:34-41@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `setup/reset.php:31@cd6344d`; `sources/md/repo-docs/README.txt.md#waitlist_enabled`

#### S-02.02.07 Dietary needs with a booking

**As** Member of staff, **I can** tell the organisers about dietary needs when booking.

Acceptance criteria:
- The dietary text is optional; a booking without it stores empty text.
- Spaces and line breaks at the start and end of the dietary text are removed before it is stored.
- Dietary text longer than 200 bytes is cut to its first 200 bytes without telling the user (a character of more than one byte at the cut can be split).
- The dietary text is stored with the booking.
- No page and no mail shows the dietary text; it can be read only in the database.
- When a booking is refused (already booked, or full), the dietary text entered is not kept: the booking is offered again with the dietary field empty.

Basis: code, system · Confidence: high · Related: Q-10, B-14
Evidence: `signup.php:20-21@cd6344d`; `signup.php:46-47@cd6344d`; `signup.php:85@cd6344d`; `records/OBS-20261208-legacy-walk.md#17`; `records/OBS-20261208c-story-review.md#7`; `records/OBS-20261208c-story-review.md#8`

#### S-02.02.08 A booking is made

**As** Member of staff, **I can** book a place on an open seminar with free places, **so that** they have a place.

Acceptance criteria:
- A booking records the seminar, the account, a copy of the account's name as it is at that moment, the dietary text and the time it was made.
- A new booking is live (not cancelled) and counts as a place taken at once.
- Each booking gets the next number in sequence; that number is what the cancel link carries.
- After booking, the member of staff is told "Thank you, your place is booked. A confirmation has been sent to <the account's email address>." and is no longer offered the booking form.
- The booking form carries no token against submission from another site: a page elsewhere can make a booking in the name of whoever is signed in.

Basis: code, system · Confidence: high · Related: B-13, B-07
Evidence: `signup.php:45-48@cd6344d`; `signup.php:63@cd6344d`; `signup.php:74-76@cd6344d`; `setup/schema.sql:29-37@cd6344d`; `records/OBS-20261208-legacy-walk.md#17`; `records/OBS-20261208-legacy-walk.md#19`; `signup.php:19,82-87@cd6344d`

### F-02.03 Booking confirmation mail

One plain-text mail to the member of staff for each booking, carrying the cancel link.

#### S-02.03.01 A confirmation mail is sent for each booking

**As** System, **I can** send the member of staff a confirmation of the booking, **so that** they have a record of the booking and a way to cancel.

Acceptance criteria:
- When a booking is made, exactly one mail is sent, to the account's email address; nobody else (no organiser) gets a mail.
- The sender is the configured mail_from setting ("Staff Development <staffdev@example.org>" in the shipped data).
- The subject is "Your place at: <seminar title>".
- The mail is plain text in UTF-8, with no HTML part.
- No mail is sent when a booking is refused (already booked, full, or closed).

Basis: both · Confidence: high · Related: B-17
Evidence: `signup.php:50-61@cd6344d`; `sources/md/repo-docs/README.txt.md#They get an email with`; `records/OBS-20261208-legacy-walk.md#19`

#### S-02.03.02 What the confirmation mail says

**As** System, **I can** tell the member of staff what was booked.

Acceptance criteria:
- The body is, line by line: "Dear <name>,", a blank line, "Thank you for signing up. Your place is booked:", a blank line, then indented by two spaces the seminar title, "<date> at <start time>" and the room, a blank line, "If you can no longer come, please cancel so that someone else can have the place:", the cancel link, a blank line, and "Staff Development".
- The date is written in full as weekday, day, month name and year (e.g. "Tuesday 22 December 2026"); the start time is as stored.
- The name is the account's name at the time of booking.
- The closing line "Staff Development" is fixed text, not taken from any setting.

Basis: code, system · Confidence: high
Evidence: `signup.php:50-58@cd6344d`; `includes/common.php:58-60@cd6344d`; `records/OBS-20261208-legacy-walk.md#19`

#### S-02.03.03 The cancel link in the mail

**As** System, **I can** give the member of staff a link that cancels this booking.

Acceptance criteria:
- The link is built from the configured site address, never from the address the request came in on, followed by "/cancel.php?id=<booking number>".
- The configured site address ends in "/", so the link has a double slash before "cancel.php"; the link still works.
- The link carries only the booking's sequential number; nothing secret is in it.
- Following the link opens the cancellation of that booking without signing in.

Basis: code, system · Confidence: high · Related: B-15, B-10
Evidence: `signup.php:56-57@cd6344d`; `config.php:9-10@cd6344d`; `cancel.php:1-8@cd6344d`; `records/OBS-20261208-legacy-walk.md#19`; `records/OBS-20261208-legacy-walk.md#20`

#### S-02.03.04 When the confirmation mail cannot be sent

**As** System / Member of staff, **I can** know what happens to a booking whose mail fails.

Acceptance criteria:
- (inferred) When sending the mail fails, the booking is kept.
- The member of staff is still told that a confirmation has been sent to their address.
- (inferred) The failure is not recorded or reported to anyone, and the mail is not tried again.

Basis: code · Confidence: medium · Related: Q-14, B-13
Evidence: `signup.php:61-63@cd6344d`; `signup.php:75@cd6344d`

## E-03 Cancel a booking

Cancel a place by the link in the confirmation mail.

### F-03.01 Cancel by the link in the mail

Whoever holds the link from the confirmation mail confirms and cancels the booking; the place is freed and the record kept.

#### S-03.01.01 Who may cancel a booking

**As** Visitor / Member of staff, **I can** cancel a booking from the link in its confirmation mail, **so that** the place can go to someone else.

Acceptance criteria:
- Anyone who opens the cancel link can cancel the booking; no sign-in is needed.
- The system does not check that the person cancelling is the one who booked: a signed-in member of staff, or anyone, can cancel another person's booking.
- The booking is identified only by its sequential number, so any booking can be reached by trying numbers.
- No page leads to cancelling and no page lists a person's own bookings; the mail link is the only way in.
- The cancel form carries no token against submission from another site: a page elsewhere can cancel any booking whose number it sends.

Basis: code, system · Confidence: high · Related: Q-08, B-10, B-07
Evidence: `cancel.php:1-15@cd6344d`; `setup/schema.sql:29-30@cd6344d`; `records/OBS-20261208-legacy-walk.md#20`; `records/OBS-20261208-legacy-walk.md#21`; `cancel.php:11,29-32@cd6344d`

#### S-03.01.02 Confirm before cancelling

**As** Visitor, **I can** see which booking will be cancelled and confirm it.

Acceptance criteria:
- Opening the link of a live booking cancels nothing; it asks "Cancel the place for <name> at <seminar title> on <date> at <start time>?" with the date written in full (e.g. "Tuesday 22 December 2026").
- The name shown is the name copied onto the booking when it was made.
- The booking is cancelled only when the person confirms, with a control reading "Yes, cancel my place".
- Every outcome of the cancel link is headed "Cancel a place" and offers a way back to the list.

Basis: code, system · Confidence: high
Evidence: `cancel.php:20-35@cd6344d`; `records/OBS-20261208-legacy-walk.md#20`

#### S-03.01.03 The booking is cancelled

**As** Visitor / System, **I can** cancel the booking, **so that** someone else can have the place.

Acceptance criteria:
- On confirming, the booking is marked cancelled with the time of cancelling; its record is kept, not deleted.
- The person is told "Your place at <seminar title> has been cancelled. Thank you for letting us know."
- No mail is sent on cancelling, to the person or anyone else.
- The place stops counting as taken at once: someone else can book it, and the list's count of places taken goes down by one. Because legacy lets a seminar take one booking more than its capacity (B-09), a seminar that was over its capacity can still show "Full" after one cancellation.
- The same member of staff can book the same seminar again afterwards.

Basis: both · Confidence: high · Related: Q-13
Evidence: `cancel.php:11-15@cd6344d`; `cancel.php:22-23@cd6344d`; `index.php:6@cd6344d`; `signup.php:23@cd6344d`; `sources/md/repo-docs/README.txt.md#Cancelled bookings are kept`; `records/OBS-20261208-legacy-walk.md#21`; `records/OBS-20261208c-story-review.md#9`

#### S-03.01.04 Unknown or already cancelled booking

**As** Visitor, **I can** be told when a cancel link no longer works.

Acceptance criteria:
- When the link names no booking, an unknown number, or a value that does not start with a number, the person is told "This booking could not be found, or it has already been cancelled." and nothing changes.
- When the booking is already cancelled, the same message is shown, both on opening the link and on confirming a second time, and nothing changes.
- The message does not say which of the two cases applies.
- A booking number followed by other characters (e.g. "1abc"), or preceded by a space, is read as that number and opens that booking.

Basis: code, system · Confidence: high
Evidence: `cancel.php:4-11@cd6344d`; `cancel.php:24-25@cd6344d`; `records/OBS-20261208-legacy-walk.md#22`; `records/OBS-20261208-legacy-walk.md#24`; `records/OBS-20261208c-story-review.md#5`

#### S-03.01.05 No deadline on cancelling

**As** Visitor, **I can** cancel a booking at any time.

Acceptance criteria:
- A booking can be cancelled at any time: after the booking deadline, on the day of the seminar, after it has started and after its date has passed.
- Cancelling is not limited by the seminar's date in any way; the only condition is that the booking exists and is live.

Basis: code, system · Confidence: high · Related: Q-11
Evidence: `cancel.php:1-15@cd6344d`; `records/OBS-20261208-legacy-walk.md#23`

## Open questions

### Q-01 Should an account marked inactive be refused at sign-in (and so be unable to book)? (high priority)

Every account carries an active mark and the sample data marks one person inactive, but nothing reads the mark: an inactive account signs in and books (observed).

Options: Refuse sign-in for inactive accounts (with what message) / Keep the mark with no effect, as today / Drop the mark

Blocks: S-01.01.07, S-04.01.03 · Evidence: `setup/schema.sql:12@cd6344d`; `setup/reset.php:48@cd6344d`; `records/OBS-20261208-legacy-walk.md#3`

### Q-04 How should the team create accounts and reset passwords in the new application? (high priority)

Today the team types the password into the database in clear text. If the new application stores passwords so they cannot be read back, a plain database insert no longer works, so the team needs some tool; the site itself has no account page, reset or self-registration.

Options: A command-line script for the team (create account, set password) / An administration page / Self-service password reset by mail

Blocks: S-04.01.01, S-04.01.05, S-01.03.04 · Evidence: `login.php:21,54@cd6344d`; `setup/schema.sql:9@cd6344d`; `sources/md/repo-docs/README.txt.md#Accounts are set up by us`

### Q-08 Should a booking be cancellable by whoever holds its link without signing in, and how hard must that link be to guess? (high priority)

Today the cancel link carries only the sequential booking number and needs no sign-in, so anyone can cancel any booking by trying numbers (B-10). Cancelling straight from the mail without signing in may be a deliberate convenience.

Options: Link works without sign-in but carries an unguessable key / Cancelling requires signing in as the person who booked / Keep as legacy (sequential number, no sign-in)

Blocks: S-03.01.01, S-02.03.03 · Evidence: `cancel.php:1-15@cd6344d`; `signup.php:57@cd6344d`; `records/OBS-20261208-legacy-walk.md#20`; `records/OBS-20261208-legacy-walk.md#21`

### Q-15 How will the staff development team add seminars and read bookings once the database is replaced? (high priority)

The team does both by hand-written SQL against the legacy SQLite schema (README "Adding a seminar"); the rewrite moves to a new database, so their SQL and tools change even if no page is added.

Options: Direct SQL on the new database, with the statements documented / A page for the team (new feature)

Blocks: S-04.02.01, S-04.02.03 · Evidence: `sources/md/repo-docs/README.txt.md#Adding a seminar`; `setup/schema.sql:19-37@cd6344d`

### Q-03 How is a new live database set up, given that the only set-up script also loads sample people with known passwords? (medium priority)

setup/reset.php is the only thing that creates the tables and the five settings, and it always loads twelve sample accounts and eight seminars; README calls it 'TEST COPY ONLY'. How the live database was first made is not recorded.

Options: A separate set-up that creates the tables and settings only / Run the reset and delete the sample data by hand

Blocks: S-04.04.01 · Evidence: `setup/reset.php:1-95@cd6344d`; `sources/md/repo-docs/README.txt.md#TEST COPY ONLY`

### Q-05 Must each account have its own email address, compared without regard to capitals? (medium priority)

Nothing stops two accounts sharing an address, or an address stored with capitals (which can then never sign in); sign-in lower-cases what is typed.

Options: Unique, stored and compared in lower case / As today: no rule

Blocks: S-01.01.02, S-04.01.01 · Evidence: `setup/schema.sql:8@cd6344d`; `login.php:9,12-14@cd6344d`

### Q-09 Does the organisation want a waiting list for full seminars? (medium priority)

The code has a half-built waiting list behind the setting waitlist_enabled (off in the shipped data); turned on it fails because its table does not exist, and the promised mail was never written (B-11, D-01).

Options: No waiting list: a full seminar refuses bookings / A waiting list with mail when a place comes up (new feature)

Blocks: S-02.02.06 · Evidence: `signup.php:34-41@cd6344d`; `sources/md/repo-docs/README.txt.md#waitlist_enabled`

### Q-10 Who needs to read the dietary needs given with bookings, and how? (medium priority)

The text is stored with each booking but no page or mail shows it; presumably the team reads it from the database before ordering catering.

Options: Stored only; read from the database as today / A list of bookings with dietary needs for the team (new page) / Included in a mail to the organisers

Blocks: S-02.02.07, S-04.02.03 · Evidence: `signup.php:46-47@cd6344d`; `signup.php:20-21@cd6344d`

### Q-14 When the confirmation mail cannot be sent, should the booking still stand? (medium priority)

Today the result of sending is ignored: the booking stays and the page claims the mail was sent (B-13). The member of staff then has no cancel link.

Options: Booking stands; the person is told the mail could not be sent / Booking is not made unless the mail is accepted / As today

Blocks: S-02.03.04 · Evidence: `signup.php:61-63@cd6344d`

### Q-02 Should a locked-out person be told that the account is locked, and until when? (low priority)

Today a lockout gives the same message as a wrong password, so the person keeps trying and does not know to wait 15 minutes or to ask the team.

Options: Keep the single message / Say the account is locked and for how long / Say it is locked without the time

Blocks: S-01.01.03 · Evidence: `login.php:18-20,38@cd6344d`; `records/OBS-20261208-legacy-walk.md#5`

### Q-06 How long should a signed-in session last when unused? (low priority)

The application sets no lifetime: the cookie lasts until the browser closes and PHP's default idle lifetime (about 24 minutes) applies; this is not a stated choice.

Options: About 24 minutes idle, as PHP's default / A longer or shorter idle time / Until the browser closes only

Blocks: S-01.01.08 · Evidence: `includes/common.php:4@cd6344d`; `records/OBS-20261208-legacy-walk.md#8`

### Q-07 Should the sign-in limits (5 wrong passwords, 15 minutes) and the booking closing hour (17:00 the day before) stay server configuration, or be settings the team can change? (low priority)

The README separates values 'changed without touching the files' (the settings table) from server configuration; these business values sit in config.php.

Options: Server configuration, as today / Settings the team can change

Blocks: S-04.03.05 · Evidence: `config.php:12-16@cd6344d`; `sources/md/repo-docs/README.txt.md#Settings table`

### Q-11 Should cancelling be allowed after the booking deadline, or after the seminar has taken place? (low priority)

There is no date check on cancelling; a booking on a past seminar can still be cancelled (OBS #23). Late cancellations may matter for catering or attendance records.

Options: No deadline (as today) / Cancel only until the booking deadline / Cancel until the seminar starts

Blocks: S-03.01.05 · Evidence: `cancel.php:1-15@cd6344d`; `records/OBS-20261208-legacy-walk.md#23`

### Q-12 Should seminars on the same day be listed by start time rather than by title? (low priority)

The list orders by date, then title, so a 15:00 seminar can precede a 13:30 one on the same day (OBS #2). It may be an oversight.

Options: Date, then title (as today) / Date, then start time

Blocks: S-02.01.01 · Evidence: `index.php:9@cd6344d`; `records/OBS-20261208-legacy-walk.md#2`

### Q-13 Should anyone be told when a booking is cancelled (the person, the organisers)? (low priority)

Cancelling sends no mail at all; the person gets only the on-screen message, and the team sees it only in the database.

Options: No mail (as today) / Confirmation mail to the person / Notice to the organisers

Blocks: S-03.01.03 · Evidence: `cancel.php:11-15@cd6344d`

## Suspected bugs

### B-09 A seminar shown as Full still accepts one more booking (high)

- Where: signup.php (capacity check)
- Behavior: The booking refuses only when live bookings exceed capacity (count > capacity), so at count = capacity one more booking is accepted; capacity + 1 places can be taken. The list treats taken >= capacity as Full.
- Expected: No booking once live bookings reach capacity, matching the list's own Full rule; capacity is the number of places.
- Reproduce: Fresh seed. Sign in as helen.cho@example.org; book Ethics in Fieldwork (capacity 4, 4 booked, list shows Full): the booking is accepted; 5 live bookings.
- Evidence: `signup.php:34@cd6344d`; `index.php:23@cd6344d`; `records/OBS-20261208-legacy-walk.md#18`

### B-10 Anyone can cancel any booking by trying sequential numbers (high)

- Where: cancel.php
- Behavior: The cancel page needs no sign-in, checks no ownership, and identifies the booking by its sequential id; any visitor can cancel other people's bookings.
- Expected: Only the person who booked (or the holder of that booking's own mail link) can cancel it.
- Reproduce: Not signed in, open cancel.php?id=1 (a seeded booking that is not yours) and confirm: the booking is cancelled.
- Evidence: `cancel.php:4-15@cd6344d`; `setup/schema.sql:30@cd6344d`; `records/OBS-20261208-legacy-walk.md#20`; `records/OBS-20261208-legacy-walk.md#21`

### B-01 Sign-in follows any return address, including other sites (medium)

- Where: login.php (next)
- Behavior: The return page is taken from the request and sent as the redirect after sign-in unchecked; next=https://example.com/x was followed (observed).
- Expected: Only pages of this site are followed; a link to the site's sign-in should never send a member of staff elsewhere (basic expectation; the only legitimate source is require_login, which gives a local path).
- Reproduce: Open /login.php?next=https://example.com/x, sign in as anna.berg@example.org / bergen22; the browser goes to example.com. Medium, not high: it does not itself expose data, but lets a crafted link land a person on a look-alike page.
- Evidence: `login.php:6,35,49@cd6344d`; `includes/common.php:38@cd6344d`; `records/OBS-20261208-legacy-walk.md#7`

### B-02 After a lockout ends, one wrong password locks the account again (medium)

- Where: login.php
- Behavior: The count of wrong passwords is not reset when a lockout ends, so it stays at 5 or more and the next wrong password locks the account for another 15 minutes.
- Expected: README: the lockout 'clears by itself after a while'; a person should get the usual 5 attempts again.
- Reproduce: Five wrong passwords for an account; wait 15 minutes; one wrong password; then the right password is refused for 15 more minutes. Not observed (needs the wait).
- Evidence: `login.php:16-27@cd6344d`; `sources/md/repo-docs/README.txt.md#Notes`

### B-03 Passwords stored in clear text and compared loosely (medium)

- Where: login.php, accounts table
- Behavior: Passwords are kept as typed and compared with PHP's loose ==, so two different number-like passwords (e.g. 1e3 and 1000) match.
- Expected: Passwords cannot be read back by anyone with the database, and only the exact password signs in (basic expectation).
- Reproduce: Set an account's password to 1000 in the database; sign in with 1e3: signed in. Reading the accounts table shows every password. Medium: needs database access or a number-like password.
- Evidence: `login.php:21@cd6344d`; `setup/schema.sql:9@cd6344d`; `setup/reset.php:38-49@cd6344d`

### B-04 An account whose address has capital letters can never sign in (medium)

- Where: login.php
- Behavior: The typed address is lower-cased but the stored one is not, and the lookup is case-sensitive, so no input matches an address stored with capitals.
- Expected: The lower-casing shows the intent that capitals do not matter; it should apply to both sides.
- Reproduce: Insert an account with email Test.Person@example.org; sign in with that address and its password: refused with the wrong-password message. Needs the team to type capitals (the seed does not). Not observed.
- Evidence: `login.php:9,12-14@cd6344d`; `setup/schema.sql:8@cd6344d`; `records/RQA-1-stored-address-case.md`

### B-05 A booking submitted after the session ended is lost after signing in (medium)

- Where: includes/common.php require_login, signup.php
- Behavior: The return page keeps only the path of a form submission (/signup.php, no seminar), so after signing in the person lands on the seminar list with no booking and no message.
- Expected: The person returns to the seminar they were booking (the evident intent of the return page).
- Reproduce: Sign in, open a seminar's booking form, delete the session cookie (or wait for it to expire), submit: sent to sign-in with next=%2Fsignup.php; sign in: the list. Not observed.
- Evidence: `includes/common.php:36-41@cd6344d`; `signup.php:3,5-10,82-83@cd6344d`; `records/RQA-2-next-lost-on-post.md`; `signup.php:3@cd6344d`; `signup.php:82-83@cd6344d`

### B-11 Turning on the documented waiting-list setting breaks booking of full seminars (medium)

- Where: signup.php (waiting list branch)
- Behavior: With waitlist_enabled = '1', booking an over-capacity seminar inserts into a table waitlist that the schema does not create; the database error is uncaught (server error). The promised mail is never sent by anything.
- Expected: Either a working waiting list, or no setting that offers one (README lists it as a 0/1 setting).
- Reproduce: Set waitlist_enabled to '1' by SQL; make a seminar over capacity (e.g. Ethics in Fieldwork after B-09's booking); a further member of staff books it: server error. Not reachable in the shipped data (setting '0').
- Evidence: `signup.php:35-38@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `sources/md/repo-docs/README.txt.md#waitlist_enabled`

### B-12 Simultaneous bookings can exceed capacity or duplicate a booking (medium)

- Where: signup.php
- Behavior: The duplicate check, the capacity count and the insert run without a transaction or constraint; two requests at the same moment can both pass.
- Expected: The checks and the insert are atomic.
- Reproduce: (not observed) Submit two bookings for the last place, or two for the same person, concurrently.
- Evidence: `signup.php:23-47@cd6344d`; `setup/schema.sql:29-37@cd6344d`

### B-13 The page says the confirmation was sent even when sending failed (medium)

- Where: signup.php (mail)
- Behavior: The result of mail() is ignored; the success message always says a confirmation has been sent.
- Expected: The person is not told a mail was sent when it was not (they would have no cancel link).
- Reproduce: (not observed) Stop the mail transport; book a place: success message claims a confirmation was sent; no mail arrives.
- Evidence: `signup.php:61-63@cd6344d`; `signup.php:75@cd6344d`

### B-06 Session cookie and responses lack the usual protections (low)

- Where: every page
- Behavior: PHPSESSID without HttpOnly, Secure or SameSite; no content security policy, framing or sniffing restriction; X-Powered-By shows the PHP version (observed on the test copy; server set-up of the live site unknown).
- Expected: Usual practice for a site with sign-in.
- Reproduce: Sign in and read the response headers. Low: no script injection was found (output is escaped), so the gaps need a further fault to be used.
- Evidence: `records/OBS-20261208-legacy-walk.md#8`; `includes/common.php:4@cd6344d`

### B-07 No protection against forms submitted from another site (sign-in, sign-out, booking, cancelling) (low)

- Where: login.php, logout.php, signup.php, cancel.php
- Behavior: No form carries a token and sign-out is a plain GET, so another site can sign a person out, sign them in to an account of its choosing, book a place in their name while they are signed in, or cancel a booking whose number it knows.
- Expected: Usual practice; low impact here.
- Reproduce: A page elsewhere with <img src="http://localhost:8480/logout.php"> signs out a visitor who is signed in.
- Evidence: `login.php:48-53@cd6344d`; `logout.php:1-6@cd6344d`; `signup.php:19@cd6344d`; `signup.php:82-87@cd6344d`; `records/OBS-20261208-legacy-walk.md#8`; `cancel.php:11,29-32@cd6344d`

### B-08 A missing database file gives an empty error page instead of 'Database not available' (low)

- Where: includes/common.php
- Behavior: (inferred) When the database file is missing but its folder is writable, an empty database is created and the settings query fails uncaught (HTTP 500, empty body) on every page.
- Expected: The site's own 'Database not available. Please try again later.' message, which exists for this case.
- Reproduce: Move the database file away (folder writable); open any page. Not observed. Low: only after an operating mistake.
- Evidence: `includes/common.php:6-18@cd6344d`; `records/RQA-3-empty-database-created.md`

### B-14 Dietary text is cut by bytes and can split a character (low)

- Where: signup.php
- Behavior: strlen/substr cut the text at 200 bytes; a multi-byte character at the cut is broken; the user is not told.
- Expected: A limit counted in characters, or a stated limit.
- Reproduce: Book with 199 ASCII characters followed by "é"; the stored text ends in a broken byte.
- Evidence: `signup.php:21@cd6344d`; `signup.php:85@cd6344d`

### B-15 Cancel link has a double slash (low)

- Where: signup.php mail body
- Behavior: site_url ends in '/' and the code adds '/cancel.php', giving '//cancel.php'. Works on Apache.
- Expected: A single slash.
- Reproduce: Book any seminar; read the mail's link.
- Evidence: `config.php:10@cd6344d`; `signup.php:57@cd6344d`; `records/OBS-20261208-legacy-walk.md#19`

### B-16 Booking deadline moves by an hour when the clocks change the day before (low)

- Where: signup.php deadline
- Behavior: The deadline is midnight of the day before plus 17 × 3600 seconds, so on a clock-change day it falls at 18:00 (spring) or 16:00 (autumn) local time.
- Expected: 17:00 local time on the day before ("Bookings close at 5pm the day before").
- Reproduce: (not observed) A seminar on the Monday after the last Sunday of March: booking is still open at 17:30 on the Sunday.
- Evidence: `signup.php:16@cd6344d`; `sources/md/repo-docs/README.txt.md#Bookings close at 5pm the day before`

### B-17 Mail subject is not encoded for titles with non-ASCII characters (low)

- Where: signup.php mail
- Behavior: The seminar title is put raw into the Subject header; no MIME encoding is applied.
- Expected: An encoded subject (RFC 2047) so non-ASCII titles display correctly.
- Reproduce: (not observed) Add a seminar titled with "é" by SQL; book it; inspect the raw subject. Shipped titles are ASCII.
- Evidence: `signup.php:50@cd6344d`; `signup.php:59-61@cd6344d`

### B-18 Full and closed seminars are offered for booking (low)

- Where: index.php, signup.php
- Behavior: Every list row has the booking link, including Full and closed seminars; the booking form shows nothing about fullness, which is found only on submitting (and with B-09 not even then).
- Expected: A seminar that cannot be booked says so before the person tries.
- Reproduce: Open the list; Ethics in Fieldwork shows Full with a Sign up link; open it: the form is offered.
- Evidence: `index.php:31@cd6344d`; `signup.php:80-89@cd6344d`; `records/OBS-20261208-legacy-walk.md#2`; `records/OBS-20261208-legacy-walk.md#15`

### B-19 Booking with a session whose account no longer exists fails with a server error (low)

- Where: booking (signup.php)
- Behavior: (inferred) If an account is removed from the database while its session is live, the booking page shows an empty name and storing the booking fails on account_id NOT NULL, an uncaught database error (HTTP 500).
- Expected: A session whose account no longer exists is treated as signed out.
- Reproduce: Sign in; remove the account row in the database; open the booking page of an open seminar and submit. Needs database access (staff development team), so not reachable by a member of staff alone.
- Evidence: `includes/common.php:43-49@cd6344d`; `signup.php:11@cd6344d`; `signup.php:46-47@cd6344d`

### B-20 README and database table definitions are served to anyone (low)

- Where: web folder (README.txt, setup/schema.sql)
- Behavior: The README (with the database path and the settings) and setup/schema.sql (every table and column) are in the web folder and are served to any visitor by address, without sign-in. The folders themselves are not listed, and the PHP files there show nothing.
- Expected: Only the pages and the stylesheet are reachable from a browser; set-up notes and schema stay on the server. The application's own pages keep PHP files out of reach (config.php shows nothing), so publishing the others looks unintended.
- Reproduce: Fresh seed, not signed in: open http://localhost:8480/README.txt and http://localhost:8480/setup/schema.sql; both are shown in full.
- Evidence: `records/OBS-20261208c-story-review.md#1`; `README.txt:12-24@cd6344d`; `setup/schema.sql:1-37@cd6344d`

## Discrepancies (code vs documents)

### D-01 README offers a waiting-list switch that cannot work

- Code: The booking page, with waitlist_enabled = 1 and a seminar it finds full, inserts into a table waitlist that schema.sql does not create, so the insert fails with an uncaught database error; no mail to waiting-list people exists anywhere.
- Documents: README lists waitlist_enabled 0/1 among the settings that 'can be changed without touching the files'.
- Recommendation: Treat the code as current behaviour (no working waiting list; switch off). Whether a waiting list is wanted is a booking question for part-b.
- Evidence: `sources/md/repo-docs/README.txt.md#waitlist_enabled`; `signup.php:34-41@cd6344d`; `setup/schema.sql:1-37@cd6344d`; `signup.php:35-38@cd6344d`

### D-02 README says a lockout clears by itself; the code re-locks on one wrong password

- Code: After 15 minutes a further attempt is allowed, but the count of wrong passwords stays at 5 or more until a successful sign-in, so one more wrong password locks the account for another 15 minutes.
- Documents: 'If someone gets locked out after too many wrong passwords it clears by itself after a while, or set failed_logins to 0 for them.'
- Recommendation: Treat the README as the intent (after a lockout ends the person has a fresh 5 attempts); see B-02.
- Evidence: `sources/md/repo-docs/README.txt.md#Notes`; `login.php:16-27@cd6344d`

### D-03 "Bookings close at 5pm the day before" does not hold on clock-change days

- Code: Deadline = midnight of the day before + 17 hours, i.e. 18:00 or 16:00 local on a clock-change day; the hour is a per-server configuration value.
- Documents: "Bookings close at 5pm the day before."
- Recommendation: Treat the document (17:00 local) as correct; B-16.
- Evidence: `sources/md/repo-docs/README.txt.md#Bookings close at 5pm the day before`; `signup.php:16@cd6344d`; `config.php:16@cd6344d`

## Coverage

### Entry points: 14/17 covered

| Ref | Covered by | Note |
|---|---|---|
| `login.php` | S-01.01.01, S-01.01.02, S-01.01.03, S-01.01.04, S-01.01.05, S-01.01.06, S-01.01.07, S-01.01.09, S-01.03.04 |  |
| `logout.php` | S-01.02.01 |  |
| `includes/header.php` | S-01.03.01, S-01.03.02 |  |
| `includes/footer.php` | S-01.03.03 |  |
| `includes/common.php` | S-01.01.06, S-01.01.08, S-04.03.01, S-04.03.03, S-04.05.01, S-04.05.02, S-04.05.03 |  |
| `config.php` | S-04.03.05, S-01.01.04 |  |
| `setup/reset.php` | S-04.04.01, S-04.04.02 |  |
| `setup/schema.sql` | S-04.01.01, S-04.01.02, S-04.02.01, S-04.02.02, S-04.03.04 |  |
| `style.css` | S-01.03.05 | only the colour meanings are behaviour; the look is not carried over |
| `index.php` | — | owned by part-b (seminar list); part-a covers only its frame and title |
| `signup.php` | — | owned by part-b (booking, confirmation mail); part-a covers the sign-in redirect (S-01.01.06) and the settings it reads |
| `cancel.php` | — | owned by part-b (cancellation) |
| `index.php` | S-02.01.01, S-02.01.02, S-02.01.03 |  |
| `signup.php` | S-02.02.01, S-02.02.02, S-02.02.03, S-02.02.04, S-02.02.05, S-02.02.06, S-02.02.07, S-02.02.08, S-02.03.01, S-02.03.02, S-02.03.03, S-02.03.04 |  |
| `cancel.php` | S-03.01.01, S-03.01.02, S-03.01.03, S-03.01.04, S-03.01.05 |  |
| `README.txt (served from the web folder)` | S-01.03.06 |  |
| `unknown addresses and folders (Apache)` | S-01.03.06 |  |

### Documents: 15/15 covered

| Ref | Covered by | Note |
|---|---|---|
| `sources/md/repo-docs/README.txt.md#Booking pages for the staff development seminar programme` | S-01.01.01 | list, booking, mail and cancel link: part-b |
| `sources/md/repo-docs/README.txt.md#Accounts are set up by us` | S-04.01.01, S-01.03.04, S-04.02.01 |  |
| `sources/md/repo-docs/README.txt.md#Files` | S-04.03.05, S-04.04.01, S-01.01.01, S-01.02.01 | index.php, signup.php, cancel.php lines: part-b |
| `sources/md/repo-docs/README.txt.md#Requirements` | S-04.05.03 | mail() working: part-b (mail sending) |
| `sources/md/repo-docs/README.txt.md#Setting up a test copy` | S-04.04.01, S-04.04.02, S-04.03.05 |  |
| `sources/md/repo-docs/README.txt.md#Settings table` | S-04.03.01, S-04.03.02, S-04.03.03, S-04.03.04, D-01 |  |
| `sources/md/repo-docs/README.txt.md#Adding a seminar` | S-04.02.01, S-04.03.05 | 'Bookings close at 5pm the day before' as a booking rule: part-b |
| `sources/md/repo-docs/README.txt.md#Notes` | S-04.01.04, D-02 | 'Cancelled bookings are kept': part-b (cancellation) |
| `sources/md/repo-docs/README.txt.md#see the list of coming seminars and book a place` | S-02.01.01, S-02.02.08 |  |
| `sources/md/repo-docs/README.txt.md#They get an email with` | S-02.03.01, S-02.03.03, S-03.01.01 |  |
| `sources/md/repo-docs/README.txt.md#Seminars are added` | S-04.02.01, Q-15 |  |
| `sources/md/repo-docs/README.txt.md#seminar_date is YYYY-MM-DD` | S-04.02.01 |  |
| `sources/md/repo-docs/README.txt.md#Bookings close at 5pm the day before` | S-02.02.03, D-03, B-16 |  |
| `sources/md/repo-docs/README.txt.md#waitlist_enabled` | S-02.02.06, D-01, B-11 |  |
| `sources/md/repo-docs/README.txt.md#Cancelled bookings are kept` | S-03.01.03, S-04.02.03 |  |

### Cross-area items

- ✔ part-a → part-b: Booking page requires sign-in (signup.php:3); part-a covers the redirect and return page (S-01.01.06), part-b the access rule of booking
- ✔ part-a → part-b: Waiting-list switch on: insert into missing waitlist table → uncaught error (signup.php:34-41); part-a records the README side (D-01, S-04.03.04); the booking behaviour and its bug are part-b's
- ✔ part-a → part-b: mail_from setting and site_url config feed the confirmation mail (signup.php:57-61); double slash in the cancel link; part-a states the settings (S-04.03.02, S-04.03.05), part-b the mail
- ✔ part-a → part-b: An account marked inactive can book (signup.php does not read active); stated in S-01.01.07/S-04.01.03, booking story should not contradict it
- ✔ part-a → part-b: Account removed while its session lives: current_account() returns false and the booking insert gets no account (signup.php:11,46-47) → (inferred) database error
- ✔ part-a → part-b: Dietary needs shown nowhere and bookings visible only in the database (S-04.02.03); cancelled bookings kept (README Notes)
- ✔ part-a → part-b: Booking and cancel forms carry no anti-forgery token (sweep, like B-07); dates and deadlines use the timezone setting (S-04.03.03)
- ✔ part-a → part-b: Uncaught database errors on booking/cancel give HTTP 500 (S-04.05.02 states the app-wide behaviour)
- ✔ part-b → part-a: Booking relies on sign-in and the return address after sign-in (next); the open redirect (O3) belongs to sign-in.
- ✔ part-b → part-a: An account marked inactive can still book (active never checked, O5).
- ✔ part-b → part-a: 'Today', the booking deadline and all dates use the site time zone setting; the setting itself is configuration.
- ✔ part-b → part-a: Uncaught database errors give a server error (instance: waiting-list insert, B-11); generic handling belongs to part-a.
- ✔ part-b → part-a: No CSRF token on any form and session cookie without SameSite (O9, O10); instance on the booking form here.
- ✔ part-b → part-a: Session ending before a booking is submitted loses it (B-05); session lifetime belongs to part-a.
- ✔ part-b → part-a: An account deleted while its session is live: booking shows an empty name and the insert fails on account_id NOT NULL (server error) because the session is not re-validated (includes/common.php:43-48, signup.php:11,47). Not observed.
- ✔ part-b → part-a: Page frame (header, footer, page titles 'Sign up' / 'Cancel' / 'Seminars') and the settings mail_from/site_url as configuration.
