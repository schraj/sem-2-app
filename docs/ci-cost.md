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

## At the end of stage 10 (the part review and the final comparison included)

Runs created before 2026-12-09T06:46:00Z, from the first pipeline pull request (#123) to the final comparison (#140);
true at commit 5b83201 of #140. 210 workflow runs; **880 runner minutes**, of which 293 since the build part closed
(the part review's #137 to #139 and the comparison's #140).

| Workflow / job | Jobs run | Minutes |
|---|---|---|
| ci / backend | 72 | 140 |
| ci / parity-legacy | 70 | 135 |
| ci / e2e-full | 54 | 115 |
| merge-gate / merge-gate | 96 | 96 |
| ci / e2e-plan | 72 | 67 |
| ci / frontend | 72 | 63 |
| ci / e2e | 52 | 52 |
| ci / design-changes | 52 | 48 |
| ci / parity | 54 | 47 |
| ci / evidence-gate | 52 | 43 |
| merge-gate-trigger / review-arrived | 31 | 31 |
| ci / e2e-smoke | 27 | 23 |
| ci / main-red | 29 | 20 |

| Workflow / event | Minutes |
|---|---|
| ci / pull_request | 538 |
| ci / push | 159 |
| merge-gate / workflow_run | 96 |
| ci / schedule | 56 |
| merge-gate-trigger / pull_request_review | 31 |

What changed since the build part:
- `backend` passed `parity-legacy` as the largest job: the integration tests grew (518 tests), and each run of the backend job also runs the secret scan.
- Every pull request of the part review and the comparison ran the whole suite (`e2e-full`, `parity-full`) by its label, as the brief asks at stage 10; the tiers saved nothing there.
- Six scheduled runs (01:22Z to 06:40Z), all passed.

Red spells on `main` up to 2026-12-09T05:49Z (`node ci/red-main-report.mjs`): 20 whole-suite runs of `main`; `main`
went red **0 times**. Pull requests: 52 runs, queued 0.0 min (median), working 4.2 min (median), 5.3 min (p90).
`main`: 20 runs, queued 0.0 min, working 4.9 min (median), 5.3 min (p90).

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

## At the end of the run (true at 2026-12-10T01:08Z; commit `2912774`, the last code commit, and the documents after it)

From `node scripts/ci-minutes.mjs` (job durations rounded up to the minute, Linux minutes counted once) and
`node ci/red-main-report.mjs`, over every workflow run of the repository:

- **403 workflow runs; 1570 runner minutes.** Of these, 880 were spent by the end of stage 10 (above), so the closing
  review, the fix round, the answers round and the handover cost 690 runner minutes.

| Workflow / job | Jobs run | Minutes |
|---|---|---|
| ci / backend | 122 | 291 |
| ci / parity-legacy | 120 | 228 |
| ci / e2e-full | 80 | 192 |
| merge-gate / merge-gate | 173 | 173 |
| ci / e2e-plan | 136 | 130 |
| ci / frontend | 122 | 110 |
| ci / e2e | 83 | 83 |
| ci / design-changes | 83 | 78 |
| ci / parity | 86 | 70 |
| ci / e2e-smoke | 54 | 70 |
| ci / evidence-gate | 80 | 63 |
| merge-gate-trigger / review-arrived | 45 | 45 |
| ci / main-red | 49 | 37 |

| Workflow / event | Minutes |
|---|---|
| ci / pull_request | 877 |
| ci / push | 339 |
| merge-gate / workflow_run | 173 |
| ci / schedule | 136 |
| merge-gate-trigger / pull_request_review | 45 |

- **Red spells:** 39 whole-suite runs of `main` from 2026-12-09T00:33Z to 2026-12-10T00:50Z; `main` went red
  **0 times**. No culprit search ran and no `BROKEN: main is red` item opened.
- **Scheduled runs:** 24, all passed (the last, run 48443231586, at 00:50Z). 10 ran the whole legacy suite; the other
  14 skipped it because `main` had not moved since the last scheduled run that passed.
- **Infrastructure failures:** one, run 48432493799 on #164 (`e2e-smoke` timed out installing the browser's
  system packages); CI was run again with an empty commit.

| Runs | Count | Queued, median | Queued, p90 | Working, median | Working, p90 |
|---|---|---|---|---|---|
| pull requests | 82 | 0.0 min | 0.2 min | 4.5 min | 5.3 min |
| main | 52 | 0.0 min | 0.0 min | 4.8 min | 5.6 min |

My own minutes waiting on CI per work item, including the fix-round and answers-round items, are the `ci_wait_min`
column of `docs/item-times.tsv`.
