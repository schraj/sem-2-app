# Design changes after approval

One entry for every change to `docs/system-design.md` or `docs/decisions/` after the operator's approving review,
written in the same commit as the change. Each entry's heading names the commit by its seven-character id and has the
lines below; the reviewer, not the author, gives the class.

```
## <n>. <seven-character commit id>: <what changed>

- **Approved:** "<the approved text, quoted>"
- **Built now:** <what the code does, with file and line>
- **Why, and who found it:** <reason>
- **Sections changed:** <§n, An, DR-nn>
- **Reviewer's class:** `same|stronger|weaker` (PR #<n> review <id>)
```

## 1. 20c4ed1: the decision records' status lines say approved

- **Approved:** "- **Status:** proposed in the design pull request; not yet reviewed by the operator." (every record,
  DR-01 to DR-16, as approved in #122)
- **Built now:** each record's status line reads "approved by the operator in the design pull request #122 (review
  6251692782)", and its change log says so (`docs/decisions/DR-01-application-shape.md:3` and the same line in each).
- **Why, and who found it:** the operator approved #122 (review 6251692782); the status line is one of the parts of an
  approved record that may change, with an entry in its change log. Found by the builder at the start of the scaffold.
  No decision or summary changed.
- **Sections changed:** DR-01, DR-02, DR-03, DR-04, DR-05, DR-06, DR-07, DR-08, DR-09, DR-10, DR-11, DR-12, DR-13, DR-14,
  DR-15, DR-16 (status lines and change logs only)
- **Reviewer's class:** `same` (PR #123 review 6252062573)

## 2. e3082ac: build and local-run details as built (§9, §6.3)

- **Approved:** §9: "one npm package (Node 26, TypeScript 7). `npm run build` (`react-router build`), `npm start` (`node
  server.js` serving the build)"; "the gates are the skill's, installed unchanged. The template's change of database and
  mail catcher is listed under \"Process changes\""; "`compose.yaml` and CI create both" (the database roles). §6.3
  listed only the server's variables.
- **Built now:** TypeScript 6.0.3 (`package.json`); `npm start` runs `node server.ts` (`package.json`, `server.ts:1`);
  `npm run db:setup` (`db/setup.ts`) creates the two roles and the database from `ADMIN_DATABASE_URL`,
  `OWNER_DATABASE_URL` and `DATABASE_URL`, used by the README's local run and by CI (`.github/workflows/ci.yml`, job
  `backend`; `ci/start-app.sh`); the commands in `db/` connect with `OWNER_DATABASE_URL` (`db/owner.ts`); the legacy job
  judges each shard with `ci/legacy-verdict.py`. The library list now also names `@react-router/node`, `react-dom`,
  `@react-router/dev` and `vite`, which the approved choice of React Router's framework mode (DR-01) brings with it.
- **Why, and who found it:** found by the builder while scaffolding. typescript-eslint 8 supports TypeScript up to 6.0
  only, because TypeScript 7 has no JavaScript interface for tools (the package holds the native compiler and a version
  file); TypeScript 6.0 has the Temporal types DR-11 needs (`lib.esnext.temporal.d.ts`), so DR-11 holds. Node 26 runs
  `server.ts` as written, so no separate compile step is needed. Colima on this machine cannot mount the working area
  into a container, so a database start-up script inside `compose.yaml` was replaced by a command that works the same
  everywhere. The legacy verdict is needed because specs of fixed defects and approved changes fail on legacy by design
  (the parity contract), while the brief asks that every legacy shard report success. No statement and no decision
  changed.
- **Sections changed:** §9, §6.3
- **Reviewer's class:** `same` (PR #123 review 6252062573)
