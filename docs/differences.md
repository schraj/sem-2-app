# Differences from legacy

Every difference in `required` behaviour and every legacy defect fixed, listed once, each with its item and one kind:
`approved-change`, `legacy-bug` or `one-side-only` (see the run brief's section "What to carry over from legacy").
Behaviour classed `convention` that a user could notice is in `docs/not-carried-over.md` instead.

True at commit: the commit that last changed this file.

| # | Difference | Kind | Item | Legacy | New application |
|---|---|---|---|---|---|
| 1 | Cancelling after the seminar | `approved-change` | #12 (Q-11), S-03.01.05 #1, #2 | A booking can be cancelled at any time, also after the seminar's date (`cancel.php:11` checks no date) | Cancelling is refused from the day after the seminar's date. Decided by the owner on #12 (PR #117, review 6249765033) |
| 2 | Addresses without file extensions | `approved-change` | run brief ("Addresses"); QR-27; DR-13 | Pages at `index.php`, `login.php`, `logout.php`, `signup.php?id=`, `cancel.php?id=` | Pages at `/`, `/sign-in`, `/sign-out`, `/seminars/<n>/book`, `/bookings/<key>/cancel`; old addresses answered as DR-13 says |
| 3 | The new look | `approved-change` | run brief ("Appearance"); DR-14 | `style.css`, coloured message boxes | Pico CSS default theme; messages say in words what happened |
| 4 | A per-client limit on failed sign-ins | `approved-change` | floor item (sign-in limits repeated attempts); QR-14b; DR-12 | Only the per-account lockout; every refusal says "Sorry, that email address and password do not match our records." | After 20 failed sign-ins from one address in 15 minutes, that address is told "Too many sign-in attempts from this connection. Please try again later." until the window passes |
