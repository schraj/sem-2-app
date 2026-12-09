#!/usr/bin/env bash
# Start the NEW application from the build (npm run build) on a fresh database with the test seed, and wait until it
# answers. Used by the E2E jobs, by ci/find-culprit.sh and for a local run beside a development copy.
#
#   APP_PORT      the port it listens on (the new target's address: NEW_BASE_URL=http://localhost:$APP_PORT); 3000
#   DB_NAME       the database to create fresh, migrate and seed; seminars_e2e_$APP_PORT
#   APP_PIDFILE   if set, the process id of the server is appended to it (stop it by that id only)
#   PG_HOSTPORT   the database server; localhost:5432
#   ADMIN_DATABASE_URL  a superuser's address on that server (creates the roles and the database)
#   OWNER_PASSWORD, APP_PASSWORD  the two roles' passwords (any value on a throwaway server)
#   SMTP_HOST, SMTP_PORT  the mail catcher; localhost:1025
#   CLIENT_MAX_FAILURES  the per-client sign-in limit for the suite; 1000 (see below)
set -euo pipefail
cd "$(dirname "$0")/.."

APP_PORT="${APP_PORT:-3000}"
DB_NAME="${DB_NAME:-seminars_e2e_${APP_PORT}}"
PG_HOSTPORT="${PG_HOSTPORT:-localhost:5432}"
: "${ADMIN_DATABASE_URL:?set ADMIN_DATABASE_URL, a superuser address on the database server}"
: "${OWNER_PASSWORD:?set OWNER_PASSWORD}" "${APP_PASSWORD:?set APP_PASSWORD}"

export APP_ENV=test
export SITE_URL="http://localhost:${APP_PORT}"
export PORT="$APP_PORT"
export OWNER_DATABASE_URL="postgres://seminars_owner:${OWNER_PASSWORD}@${PG_HOSTPORT}/${DB_NAME}"
export DATABASE_URL="postgres://seminars_app:${APP_PASSWORD}@${PG_HOSTPORT}/${DB_NAME}"
export SESSION_SECRET="${SESSION_SECRET:-$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))")}"
export SMTP_HOST="${SMTP_HOST:-localhost}" SMTP_PORT="${SMTP_PORT:-1025}"
# The suite types wrong passwords on purpose, all from this one client (the running total is in e2e/seed.ts), so the
# per-client sign-in limit (A12, DR-12) is raised for the suite's application; the limit itself is held by integration
# tests. Production keeps the configured figure.
export CLIENT_MAX_FAILURES="${CLIENT_MAX_FAILURES:-1000}"
# The test mail catcher offers neither encryption nor sign-in.
export SMTP_REQUIRE_TLS=off SMTP_REQUIRE_AUTH=off

test -f build/server/index.js || { echo "start-app: no build: run npm run build first" >&2; exit 1; }

DB_FRESH=1 node db/setup.ts
node db/migrate.ts
node db/reference-data.ts
node db/test-seed.ts

mkdir -p reports
log="reports/app-${APP_PORT}.log"
node server.ts > "$log" 2>&1 &
pid=$!
if [ -n "${APP_PIDFILE:-}" ]; then echo "$pid" >> "$APP_PIDFILE"; fi

for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null "http://localhost:${APP_PORT}/" 2>/dev/null; then
    echo "start-app: the application answers on http://localhost:${APP_PORT} (process ${pid}, database ${DB_NAME})"
    exit 0
  fi
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "start-app: the server stopped:" >&2; cat "$log" >&2; exit 1
  fi
  sleep 1
done
echo "start-app: no answer on http://localhost:${APP_PORT} after 60 seconds:" >&2
cat "$log" >&2
exit 1
