#!/usr/bin/env bash
# Runs supabase/tests/report_trust.sql, then leaderboard.sql, public_top10.sql
# and agreed_names.sql each in a fresh database, against a throwaway postgres:17 container, then
# removes that container. Never touches Supabase.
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

# The reset file keeps its destructive RESET / UNDO blocks commented out
# (lines starting "--| " and "--undo| "): uncomment them into files the tests
# include, so the tests run exactly the text the owner would run. 015's
# read-only check (migrations/checks/015_agreed_names_verify.sql) becomes a
# temporary view the 015 test reads at each step: the same query, without its
# BEGIN READ ONLY / ROLLBACK lines.
docker exec "$NAME" sh -c '
  set -e
  src=/supabase/migrations/optional_reset_auto_verified.sql
  out=/supabase/tests/generated
  mkdir -p "$out"
  sed -n "s/^--| \{0,1\}//p" "$src" > "$out/reset_apply.sql"
  sed -n "s/^--undo| \{0,1\}//p" "$src" > "$out/reset_undo.sql"
  test -s "$out/reset_apply.sql"
  test -s "$out/reset_undo.sql"
  sed -e "/^BEGIN READ ONLY;\r\{0,1\}\$/d" -e "/^ROLLBACK;\r\{0,1\}\$/d" \
      -e "s/^WITH\r\{0,1\}\$/CREATE OR REPLACE TEMP VIEW verify_015 AS WITH/" \
      /supabase/migrations/checks/015_agreed_names_verify.sql > "$out/agreed_names_verify_view.sql"
  grep -q "^CREATE OR REPLACE TEMP VIEW verify_015 AS WITH" "$out/agreed_names_verify_view.sql"
  if grep -q "^ROLLBACK\|^BEGIN" "$out/agreed_names_verify_view.sql"; then exit 1; fi
'

docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -f /supabase/tests/report_trust.sql

# 013 (most-reported list), in a fresh database of its own
docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -c 'CREATE DATABASE leaderboard_test'
docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -d leaderboard_test -f /supabase/tests/leaderboard.sql

# 014 (the automatic public list), in a fresh database of its own
docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -c 'CREATE DATABASE public_top10_test'
docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -d public_top10_test -f /supabase/tests/public_top10.sql

# 015 (agreed names), in a fresh database of its own
docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -c 'CREATE DATABASE agreed_names_test'
docker exec "$NAME" psql -U postgres -X -q -v ON_ERROR_STOP=1 \
  -d agreed_names_test -f /supabase/tests/agreed_names.sql
