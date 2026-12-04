#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGDATABASE:?Set PGDATABASE or use a PostgreSQL service with explicit database name}"
target="${1:?Usage: bash scripts/backup-db.sh /secure/path/backup.dump}"
[[ ! -e "$target" && ! -e "$target.sha256" ]] || { echo "Refusing to overwrite an existing backup" >&2; exit 1; }
tmp=$(mktemp "${target}.XXXXXX")
trap 'rm -f "$tmp"' EXIT
pg_dump --format=custom --no-owner --no-privileges --file="$tmp"
pg_restore --list "$tmp" >/dev/null
mv -- "$tmp" "$target"
(cd "$(dirname "$target")" && sha256sum "$(basename "$target")" > "$(basename "$target").sha256")
echo "Backup created. Contains confidential records; store encrypted and restrict access."
