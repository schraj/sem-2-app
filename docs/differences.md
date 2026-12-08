# Differences from legacy

Every difference in `required` behaviour and every legacy defect fixed, listed once, each with its item and one kind:
`approved-change`, `legacy-bug` or `one-side-only` (see the run brief's section "What to carry over from legacy").
Behaviour classed `convention` that a user could notice is in `docs/not-carried-over.md` instead.

True at commit: the commit that last changed this file.

| # | Difference | Kind | Item | Legacy | New application |
|---|---|---|---|---|---|
| 1 | Cancelling after the seminar | `approved-change` | #12 (Q-11), S-03.01.05 #1, #2 | A booking can be cancelled at any time, also after the seminar's date (`cancel.php:11` checks no date) | Cancelling is refused from the day after the seminar's date. Decided by the owner on #12 (PR #117, review 6249765033) |
