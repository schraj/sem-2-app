# CI cost

Runner minutes are the operator's money. This file gives the figures the run brief asks for at each part close and at
the end of stage 10. Minutes are computed from each job's duration rounded up to the minute, with skipped jobs not
counted (`node scripts/ci-minutes.mjs`). Every runner is a GitHub-hosted Linux runner, so each minute counts once.

## The build part (stages 6 to 8), to the merge of the last work item

True at commit 6da49e2 (the merge of #136). Runs created before 2026-12-09T04:14:00Z, from the first pipeline pull
request (#123) to the last work item (#136).

154 workflow runs created before 2026-12-09T04:14:00Z; 587 runner minutes.

| Workflow / job | Jobs run | Minutes |
|---|---|---|
| ci / parity-legacy | 49 | 96 |
| ci / backend | 51 | 81 |
| merge-gate / merge-gate | 70 | 70 |
| ci / e2e-full | 34 | 57 |
| ci / e2e-plan | 51 | 46 |
| ci / frontend | 51 | 45 |
| ci / e2e | 37 | 37 |
| ci / design-changes | 37 | 33 |
| ci / evidence-gate | 37 | 31 |
| ci / parity | 34 | 30 |
| merge-gate-trigger / review-arrived | 26 | 26 |
| ci / e2e-smoke | 23 | 21 |
| ci / main-red | 20 | 14 |

| Workflow / event | Minutes |
|---|---|
| ci / pull_request | 353 |
| ci / push | 109 |
| merge-gate / workflow_run | 70 |
| ci / schedule | 29 |
| merge-gate-trigger / pull_request_review | 26 |

What the figures say:
- The legacy job (`parity-legacy`) is the largest single cost, as the brief expected. It runs the whole comparison suite on every pull request and push (the project's rule), in one shard of about 2 minutes.
- `merge-gate` and `merge-gate-trigger` are one-minute jobs. They run once at the end of each pipeline run and once on each review.
- Pull requests cost about two and a half times what `main` and the schedule cost together (353 minutes against 138). Most pull requests took two or three pushes, one for each review round.

## Red spells on main

From `node ci/red-main-report.mjs` and the run history of `main`:

- 14 whole-suite runs of `main`, from 2026-12-09T00:33Z to 03:45Z.
- `main` went red **0 times**, so no culprit search was run and no `BROKEN: main is red` item was opened.
- The three scheduled runs (whole legacy suite) all passed.

| Runs | Count | Queued, median | Queued, p90 | Working, median | Working, p90 |
|---|---|---|---|---|---|
| pull requests | 37 | 0.1 min | 0.2 min | 3.2 min | 5.3 min |
| main | 14 | 0.0 min | 0.0 min | 4.6 min | 5.3 min |

## My own minutes waiting on CI, by work item

From `docs/item-times.tsv` (`ci_wait_min`: from each push to the result I was waiting for, summed; `~` marks an
estimate):

| Item | Minutes waiting |
|---|---|
| W1 sign-in-out (#128) | 9 |
| W3 seminar-list (#130) | 6 |
| W2 client-limit (#131 gate, #133) | ~14 |
| W4 booking with its mail (#132, W5 folded in) | 17 |
| W6 cancelling (#134) | 9 |
| W7 operations (#135) | 16 |
| W8 team guide and seeds (#136) | 18 |
