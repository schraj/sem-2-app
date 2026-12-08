# Design review log

One entry per round of the operator's review of the design pull request, with his comments quoted in full, what was
changed, and the commit.

## Before the operator's review

- Consistency review (a subagent that wrote none of the design): 26 findings, all fixed in commit `415acce`.
- The reviewer's attack: 22 findings, dispositions in `docs/design-attack.md`.

## Round 1: approved (2026-12-08)

- **Review:** [6251692782](https://github.com/schraj/sem-2-app/pull/122#pullrequestreview-6251692782) by `schraj`,
  state APPROVED, submitted 2026-12-08T23:56:57Z, on head `cc041a7`. Review text, in full: (empty). No comments on the
  pull request's lines or in its conversation.
- **Question #121** (DR-08's assumption), his comment of 2026-12-08T23:54:50Z, in full: "approved". The assumption is
  confirmed: the team keeps managing accounts in SQL, and PostgreSQL hashes passwords.
- **The approval is newer than the last change to the design:** the last commit touching `docs/system-design.md` or
  `docs/decisions/` is `25fbb26` (2026-12-08T22:11:56Z); the commit after it (`cc041a7`) changes only
  `docs/stage-times.tsv`.
- **Changed in this round:** nothing in the design. This entry is the only addition.
