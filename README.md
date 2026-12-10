# Staff Development Seminars (sem-2)

A rewrite of the legacy staff development seminar booking site in TypeScript: React in front, Node behind,
PostgreSQL for data. Members of staff sign in, see the coming seminars, book a place and get a confirmation
mail with a link to cancel.

All of the legacy site's work is built: signing in and out, the seminar list, booking a place with its confirmation
mail, and cancelling by the mail's link. `docs/system-design.md` says how it is made, `docs/requirements.html` what it
must do, and `docs/differences.md` where it deliberately differs from legacy.

## What you need

- Node 26.13 or later (Node runs `server.ts` and the `db/` commands as written, with no compile step).
- Docker with Compose (`docker compose`, or `docker-compose`), for PostgreSQL 17 and Mailpit, a mail catcher.

## Run it on your machine

```sh
npm ci
cp .env.example .env                 # then set SESSION_SECRET (the file says how)
docker compose up -d --wait          # PostgreSQL on port 5432, Mailpit on 1025 (mail) and 8025 (web)
npm run db:setup                     # the two database roles and the database (see below)
npm run db:migrate                   # the schema
APP_ENV=test npm run db:test-seed    # sample people, seminars and bookings (test copies only; also adds the settings)
npm run build
npm start                            # http://localhost:3000
```

If a port is taken, move it: `PG_PORT=55432 MAIL_SMTP_PORT=1026 MAIL_WEB_PORT=8026 docker compose up -d --wait`, and change
the same ports in `.env` (`DATABASE_URL`, `OWNER_DATABASE_URL`, `ADMIN_DATABASE_URL`, `SMTP_PORT`). If port 3000 is
taken, set `PORT` and `SITE_URL` in `.env` together (for example `PORT=3010` and `SITE_URL=http://localhost:3010`).
When its port is taken the server stops at once with `"msg":"cannot listen"` and `EADDRINUSE`; whatever then answers on
that port is another program, not this one.

The Compose project is named `seminars-dev`, whatever the directory: a second copy on the same machine shares its
containers and volumes unless it is started with its own name (`docker compose -p <another-name> up -d --wait`, and the
same `-p` for `down`).

Mail the application sends appears in Mailpit at http://localhost:8025.

**The database roles.** `db:setup` creates the roles `seminars_owner` and `seminars_app` with the passwords in your
`.env`, and a database with the name in your `DATABASE_URL`. Roles belong to the whole PostgreSQL server, not to one
database: every copy on the same server shares them, and if they already exist their passwords are not changed. The
integration tests make their own database beside yours, named `<your database>_test`.

**Signing in.** The test seed holds legacy's sample people, all test data. A member of staff: `anna.berg@example.org`
with the password `bergen22`. The others are in `db/test-seed.ts`.

**A copy that is not a test copy** gets the settings with `npm run db:reference-data` instead of the test seed, and
no accounts: the team creates them in the database. Leave `APP_ENV` unset there.

**The team's work in the database.** Creating accounts, resetting passwords, adding, changing and removing seminars,
reading who has booked and changing the settings have no page: the team runs the statements in
[`docs/team-guide.md`](docs/team-guide.md) with `psql`, as the owner role. `npm run db:setup` sets that role so that the
server never logs the text of its statements, which hold passwords; the guide's first block shows that it is so.

### Settings

The server reads environment variables (`.env` locally) and refuses to start when one is missing or malformed;
`.env.example` lists them, and `docs/system-design.md` §6.3 says what each means. `APP_ENV=test` switches on the
test-only routes and the test seed, and is refused unless `SITE_URL` is a loopback address; `.env.example` leaves it
unset, and the commands above give it to the test seed alone.

**Behind a reverse proxy,** set `TRUST_PROXY` to the number of proxies in front of the server. Left at 0, every person
has the proxy's address, so twenty wrong passwords from anyone stop everyone signing in for the window; the server
warns once in its log when a request arrives through a proxy while it is 0.

**Sessions** end after `SESSION_IDLE_MINUTES` without a request (30) and at the latest `SESSION_MAX_HOURS` after
signing in (8); `docs/decisions/DR-18-session-lifetime.md` says where the defaults come from.

## Test it

```sh
npm run typecheck
npm run lint
npm run test:unit                    # the domain, the configuration, the lint rules
npm run build && npm run test:integration   # against the database in .env (it makes its own <name>_test database)
npm test                             # the unit, integration and route-rendering tests (not typecheck or lint)
```

The unit tests take about a second; the integration tests about a minute and a half, as does `npm test`. The
integration tests read the mail they check from Mailpit's web address, `http://localhost:8025` unless `NEW_MAIL_URL`
says otherwise: if you moved the Compose ports, run them with `NEW_MAIL_URL=http://localhost:8026`.

The end-to-end suite runs the built server, as CI does:

```sh
npx playwright install chromium      # once
APP_PORT=3001 PG_HOSTPORT=localhost:5432 \
  ADMIN_DATABASE_URL=postgres://postgres:dev-only-superuser@localhost:5432/postgres \
  OWNER_PASSWORD=dev-only-owner APP_PASSWORD=dev-only-app APP_PIDFILE=/tmp/app.pids \
  ci/start-app.sh                    # a fresh database, the test seed, the server on port 3001
NEW_BASE_URL=http://localhost:3001 STAFF_PASSWORD=bergen22 npm run e2e
NEW_BASE_URL=http://localhost:3001 STAFF_PASSWORD=bergen22 npm run e2e:checks   # accessibility, stylesheets, headers, keyboard
kill "$(cat /tmp/app.pids)"          # stop the server it started
```

The suite takes about a minute and a half and the checks about half a minute. Run the checks after the suite, on the
same server. Both change the data, so before running them again stop the server and start `ci/start-app.sh` again: it
makes a fresh database each time: `DB_NAME`, or `seminars_e2e_<port>` when unset, is dropped and created again, so on a
database server others use, give it a name of your own. If you moved the Compose ports, give `ci/start-app.sh` the database's port
(`PG_HOSTPORT=localhost:55432` and the same port in `ADMIN_DATABASE_URL`) and the mail port (`SMTP_PORT=1026`), and
give the suite Mailpit's web address (`NEW_MAIL_URL=http://localhost:8026`).

The same suite runs against the legacy application (`npm run e2e:legacy`, with `LEGACY_BASE_URL` pointing at a
running copy): every `required` behaviour is shown on both. See `e2e/` and `docs/system-design.md` §10.

## Where things are

| Path | Holds |
|---|---|
| `server.ts` | the Express server: security headers, static files, the React Router handler |
| `app/routes/` | one module per page |
| `app/domain/` | the business rules and the words, with no input or output (lint-enforced) |
| `app/services/` | use cases, settings, the database and mail |
| `app/db/` | the database connection and the generated table types (`npm run db:types`) |
| `db/` | migrations, the reference data, the test seed, the database set-up |
| `e2e/` | the end-to-end suite that runs on both applications, and checks of the new one |
| `test/` | unit, integration and route-rendering tests |
| `ci/`, `.github/` | the pipeline and its merge gates |
| `docs/` | requirements, design, decisions and records |
