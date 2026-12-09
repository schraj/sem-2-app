#!/usr/bin/env bash
# Wait until the database server accepts connections (60 tries, 2 seconds apart). An `infra:` step.
#   PG_HOSTPORT   host:port; localhost:5432
set -euo pipefail
hp="${PG_HOSTPORT:-localhost:5432}"
host="${hp%%:*}" port="${hp##*:}"
for _ in $(seq 1 60); do
  if pg_isready -q -h "$host" -p "$port" 2>/dev/null; then echo "wait-db: $hp accepts connections"; exit 0; fi
  sleep 2
done
echo "wait-db: $hp did not accept connections within 2 minutes" >&2
exit 1
