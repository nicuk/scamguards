#!/usr/bin/env bash
# Runs supabase/tests/report_trust.sql against a throwaway postgres:17
# container, then removes that container. Never touches Supabase.
#
#   bash supabase/tests/run_report_trust.sh
#
# Needs Docker running. PORT (default 55432) is published on 127.0.0.1 only,
# so it never clashes with a local Postgres on 5432.
set -euo pipefail

# Git Bash on Windows would rewrite /supabase/... into a Windows path
export MSYS_NO_PATHCONV=1

cd "$(dirname "$0")/../.."
PORT="${PORT:-55432}"
NAME="scamguards-report-trust-test-$$"

docker run -d --rm --name "$NAME" \
  -e POSTGRES_PASSWORD=throwaway \
  -p "127.0.0.1:${PORT}:5432" \
  postgres:17 >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT

# The entrypoint starts Postgres twice (init, then for real): wait for the second.
for _ in $(seq 1 60); do
  if [ "$(docker logs "$NAME" 2>&1 | grep -c 'database system is ready to accept connections')" -ge 2 ]; then
    break
  fi
  sleep 1
done

docker cp supabase "$NAME":/supabase
docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -f /supabase/tests/report_trust.sql
