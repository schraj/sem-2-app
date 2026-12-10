# Polishing backlog

For the polishing that follows this run, when the owner uses the application and files work items on how its pages
look and behave. **Nothing here is decided or built in this run.** It gathers three things:
- the open `gap` items;
- the doubts about page behaviour that I settled myself (classed `convention` by the doubt rule, and never sent to the owner);
- the lines of `docs/not-carried-over.md` most likely to be missed.

Questions of data, permissions or what is sent are in `docs/owner-decisions.md`, not here.

True at commit: 6581f0a.

## Open `gap` items

Legacy is incomplete here and the fix needs something new (a page, a mail, a record). Each is left as legacy has it,
and no test pins it.

| Item | What is missing |
|---|---|
| #112 | Members of staff cannot reset a forgotten password themselves |
| #113 | The team cannot see which accounts are locked out |
| #114 | Nobody can see who booked a seminar, or their dietary needs, without querying the database |
| #115 | The waiting list for full seminars is incomplete (legacy's switch breaks booking; the new application ignores it) |
| #116 | A member of staff cannot see or cancel their own bookings except through the mail link |
| #118 | A confirmation mail that cannot be sent is lost; nobody is told and it is not retried (see owner decision 3) |
| #119 | The team can create accounts and reset passwords only in the database |
| #120 | The team can add, change or remove seminars only in the database |

## Page behaviour I settled myself

These criteria are classed `convention` because they concern how a page behaves, not what the business decides. Each
was done the stack's usual way, and legacy was not consulted. The rows are in `docs/criteria-classes.tsv`.

| Criteria | What the new application does | Why someone might ask |
|---|---|---|
| S-01.01.01 #1b; S-01.01.06 #1-#3, #5, #6; S-02.02.01 #1b, #3; QR-22 | After signing in, the person returns to the page that asked for it (with the booking form, not a lost submission: B-05); otherwise to the list | Where people land after sign-in is the most visible flow |
| S-01.02.01 #2, #4, #5; S-01.03.02 #1b, #2, #3 | Sign-out is a button in the header (a protected form, B-07) and leads to the list | Legacy's was a link |
| S-01.01.03 #3, #4; S-01.01.02 #4; S-02.02.04 #1b; S-02.02.07 #6 | After a refusal the form is shown again with the typed address or text kept; the browser checks an empty or malformed address before sending | Legacy cleared or kept fields differently |
| S-01.03.01 #1a, #1b; S-04.03.01 #3 | One page frame: the site name as a link to the list, and the contact address in the footer (Pico CSS, the approved new look) | Where each value sits on the page |
| S-01.03.06 #5 | The list of seminars is the home page | Legacy's `index.php` was the same list |
| S-02.01.02 #4 (B-18); S-02.02.05 #4 | The list's and booking page's wording around places left and Full | Small wording around the required values |
| S-04.05.01 #1a, #1b; QR-11 | When the database is down, an error page in the stack's usual way, with status 503 (your mark at the briefing gate) | Legacy showed one bare sentence |
| S-04.02.01 #4; S-04.02.02 #4; S-04.01.02 #1b, #3b | When a new seminar appears on the list; what an orphaned booking shows; account fields no page shows | Team-side behaviour seen only after a database change |

## Most likely to be missed

From `docs/not-carried-over.md`. The number is the row there, which says what legacy did and where.

| Row | What changed | Why it may be missed |
|---|---|---|
| 2 | A session ends after 30 minutes without a request and 8 hours after signing in (the owner's decision 9); legacy's lasted as long as the browser session | Anyone away from the desk for half an hour signs in again; a form left open that long is answered by the sign-in page. Both figures are settings (README) |
| 5 | Sign-out is a button, and an old `/logout.php` bookmark no longer signs out | A bookmark or habit |
| 7 | A form sent without its token (a cancel page left open for a day, say) is shown again instead of acting | One extra click, with no message saying why |
| 14 | The browser stops an empty or malformed address before sending | The browser's own message, in the browser's language |
| 15 | Wrong passwords more than 15 minutes apart no longer add up to a lockout | Fewer lockouts; anyone used to the old count |
| 10 | Old `/cancel.php?id=…` links from legacy's mails no longer cancel | Mail sent before the switch-over |
