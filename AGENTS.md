# Staff Development Seminars

A server-rendered web application: members of staff sign in, see the coming seminars, book a place (and get a
confirmation mail with a cancel link), and cancel. It replaces a PHP site and keeps its required behaviour exactly.
TypeScript throughout: React Router 8 in framework mode on Express 5, PostgreSQL 17 through Kysely, mail by nodemailer.
The team's own work (accounts, seminars, settings) is done in the database with the statements in `docs/team-guide.md`.

## Commands

```sh
npm ci && cp .env.example .env          # set SESSION_SECRET in .env
docker compose up -d --wait             # PostgreSQL and Mailpit (web view http://localhost:8025)
npm run db:setup && npm run db:migrate
APP_ENV=test npm run db:test-seed       # sample data; sign in as anna.berg@example.org / bergen22
npm run build && npm start              # http://localhost:3000
npm run typecheck && npm run lint       # types; the application's and the E2E suite's lint rules
npm test                                # unit, integration (needs `npm run build` first) and route tests
npm run e2e && npm run e2e:checks       # the browser suite and checks: see README "Test it" for starting the server
```

## Conventions that matter most

Full list, with a file to copy from and the check that holds each: `docs/conventions.md`.

1. Business rules are pure functions in `app/domain/`: no I/O, no clock, the moment is a parameter (lint-enforced).
2. Database and mail work is in `app/services/`; a change of several rows is one transaction.
3. Routes in `app/routes/` are thin: loader, action, component. Their data comes from `requestContext` and `servicesContext`.
4. A loader returns only what its page shows.
5. A page that needs an account goes in `PAGES_NEEDING_ACCOUNT` (`app/middleware.ts`).
6. Every form is a `PostForm` (it carries the form token); nothing changes on a `GET`.
7. Words a person reads live in `app/domain/wording.ts`; dates are written only by `app/domain/dates.ts`.
8. Pages send no script and use the one stylesheet; messages go through `Message`, in words.
9. Errors: an expected refusal is returned as data with its status; anything else is thrown to the root error page.
10. Nothing is deleted: seminars get `removed_at`, bookings `cancelled_at`; the application's database role cannot delete.
11. Schema changes are new files in `db/migrations/`; then `npm run db:types`.
12. Test titles start with the statement or requirement numbers they hold (`A8: S-01.01.08 #2: …`). A new feature first
    gets its story: an issue labelled `req:story`, titled `[S-<epic>.<feature>.<n>] …`, added to
    `requirements/requirements.json`, with its criteria classed in `docs/criteria-classes.tsv`.
13. New settings go in `app/config.ts` (checked at start), `.env.example` and `docs/system-design.md` §6.3.
14. A new page is added to `e2e/checks/pages.ts`, so the accessibility check scans it.

## Before a pull request

- `npm run typecheck`, `npm run lint` and `npm test` pass locally, and the E2E suite for what you touched.
- CI must be green. Merging is decided by the commit status `merge-gate`, which applies the merge rule
  (`node ci/merge-check.mjs <pr>` says why a pull request may not merge).
- A change that makes the design untrue (a new column changes the data model of §5; a new page changes §6.1) changes
  `docs/system-design.md` too. Make that change in one commit and its entry in `docs/design-changes.md` in a later one,
  naming the first commit's id. CI checks the entry, and also that a reviewer classed it (`same`, `stronger` or `weaker`)
  in a review on the same pull request, stating `Design-change entry <n>: <class>`; the entry cites that review.
- A behaviour that now differs from legacy is listed in `docs/differences.md`; a new feature the owner asked for is an
  `approved-change` row naming the issue that asked for it. A spec that shows the difference needs an
  entry in `e2e/parity-exceptions.yaml`, approved in a review by someone other than its author.

## Do not change without asking

- An applied migration in `db/migrations/`: add a new one instead.
- The pipeline's gates: `.github/workflows/`, `ci/`, `e2e/lint/`. A gate change goes alone in its pull request and
  needs a reviewer's approval.
- A test's assertions, in order to make it pass. If the test is wrong, say why in the pull request.
- Required wording, limits and values (`docs/criteria-classes.tsv`, class `required`): they are the organisation's.
- An approved decision record's decision and summary: write a new record that replaces it.

## E2E tiers

Every pull request now runs the whole E2E suite, and the legacy comparison runs on every pull request too.
To run only a tier on pull requests instead (the smoke set, the tests the change's contract cites, and changed specs),
set `gh variable set E2E_TIERS --body on`. The whole suite then runs on `main` after each merge, and a red `main` stops
merging until it is fixed. Turn the tiers on when pull requests wait for E2E longer than for review.
`gh variable delete E2E_TIERS` turns them off.

## Where to read, by task

| Task | Read |
|---|---|
| Something looks like a bug | `docs/differences.md`, `docs/not-carried-over.md` and the open `gap` issues first: it may be deliberate or inherited from legacy |
| What the application must do | `docs/requirements.html`, `docs/criteria-classes.tsv`, `docs/quality-requirements.md` |
| How it is built and why | `docs/system-design.md` (statements A1–A22 in §17), `docs/decisions/` |
| Which tests hold a rule | `docs/trace.md` |
| Adding a page, route, setting or migration | `docs/conventions.md` |
| The team's work in the database | `docs/team-guide.md` |
| How a member of staff uses it | `docs/user-guide-draft.md`, `docs/domain-briefing.md` |
| Comparing with legacy | `e2e/`, `docs/parity-final.md` |
| What the owner still has to decide | `docs/owner-decisions.md`, `docs/polishing-backlog.md` |
| CI, its cost and the merge rule | `.github/workflows/ci.yml`, `docs/ci-cost.md`, `ci/merge-check.mjs` |
