#!/usr/bin/env bash
# Run from a trusted, private database connection with standard libpq PG* vars.
# Requires pg_dump, age and sha256sum. No secret accepted as an argument.
set -euo pipefail
umask 077
if [[ $# != 2 || -z "${PGHOST:-}" || -z "${PGDATABASE:-}" || -z "${PGUSER:-}" ]]; then
  printf 'Usage: backup-encrypted.sh <private-output-dir> <age-public-recipient>\n' >&2
  exit 2
fi
output_dir=$1
recipient=$2
[[ -d "$output_dir" && ! -L "$output_dir" ]] || { echo 'Private output directory required' >&2; exit 2; }
[[ "$recipient" =~ ^age1[0-9a-z]+$ ]] || { echo 'Invalid age public recipient' >&2; exit 2; }
for program in pg_dump age sha256sum mktemp; do command -v "$program" >/dev/null; done
stamp=$(date -u +%Y%m%dT%H%M%SZ)
artifact="$output_dir/placa-car-$stamp.dump.age"
[[ ! -e "$artifact" && ! -e "$artifact.sha256" ]] || { echo 'Backup already exists' >&2; exit 2; }
temp=$(mktemp "$output_dir/.placa-car.XXXXXXXX")
trap 'rm -f -- "$temp"' EXIT
# pipefail ensures a partial dump is never published as a successful backup.
pg_dump --no-password --format=custom --no-owner --no-acl | age --encrypt --recipient "$recipient" > "$temp"
[[ -s "$temp" ]] || { echo 'Empty backup' >&2; exit 1; }
# Atomic publish, no overwrite of an existing archive.
ln -- "$temp" "$artifact"
(cd -- "$output_dir" && sha256sum -- "$(basename -- "$artifact")" > "$(basename -- "$artifact").sha256")
printf 'Encrypted backup created; restore verification still required.\n'
