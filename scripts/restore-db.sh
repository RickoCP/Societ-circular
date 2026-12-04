#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGDATABASE:?Set an empty target database}"
archive="${1:?Usage: SOCIET_RESTORE_CONFIRM=database bash scripts/restore-db.sh backup.dump}"
[[ "${SOCIET_RESTORE_CONFIRM:-}" == "$PGDATABASE" ]] || { echo "Explicit confirmation of target database required" >&2; exit 1; }
actual=$(psql -XAt -v ON_ERROR_STOP=1 -c 'SELECT current_database()')
[[ "$actual" == "$PGDATABASE" ]] || { echo "Database mismatch" >&2; exit 1; }
count=$(psql -XAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_%' AND c.relkind IN ('r','p','v','m','S','f')")
[[ "$count" == "0" ]] || { echo "Target is not empty; restore stopped" >&2; exit 1; }
(cd "$(dirname "$archive")" && sha256sum -c "$(basename "$archive").sha256")
pg_restore --list "$archive" >/dev/null
pg_restore --dbname="$PGDATABASE" --no-owner --no-privileges --exit-on-error --single-transaction "$archive"
# Invalidate sessions in a restored copy to prevent replay of backed-up bearer credentials.
psql -X -v ON_ERROR_STOP=1 -c 'TRUNCATE societ_sessions'
echo "Restore completed; verify health, tenant isolation and ledger reconciliation before accepting traffic."
