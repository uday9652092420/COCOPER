#!/usr/bin/env bash
#
# Applies every *.sql file in the migrations directory that is not yet recorded
# in the schema_migrations tracking table, in filename order.
#
# Runs as the one-shot "migrate" service of docker/compose/app.yml
#   docker compose run --rm migrate
# and therefore talks to Postgres over the compose network with psql. The
# previous version shelled out to "docker exec -i cocoper-postgres_db-1", which
# hard-coded one container name, required the docker socket, and could not run
# inside a container at all.
#
# Naming: files are applied in lexical order, so prefix them with an
# incrementing number, e.g. 27_supplier_credit_limit.sql. Once a file has been
# applied on an environment it is skipped forever - edit it in place will NOT
# re-run it. Ship a new numbered file instead.
#
# Note that backend/src/config/db.ts also runs a large block of idempotent DDL
# on every boot. Anything added here is applied BEFORE that, so prefer this
# folder for new schema work and treat db.ts as legacy.
#
# Required environment: DB_HOST, DB_USER, DB_NAME, DB_PASSWORD
# Optional:              DB_PORT (5432), MIGRATE_DIR (script's own directory)

set -eu

DB_HOST="${DB_HOST:?DB_HOST is required}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USER:?DB_USER is required}"
DB_NAME="${DB_NAME:?DB_NAME is required}"
DB_PASSWORD="${DB_PASSWORD:?DB_PASSWORD is required}"
MIGRATE_DIR="${MIGRATE_DIR:-$(cd "$(dirname "$0")" && pwd)}"

export PGPASSWORD="$DB_PASSWORD"

psql_exec() {
  psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
       -v ON_ERROR_STOP=1 --no-psqlrc "$@"
}

psql_query() {
  psql_exec -t -A -c "$1"
}

echo "🔄 Waiting for ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME} ..."
ready=0
attempt=1
while [ "$attempt" -le 30 ]; do
  if pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" >/dev/null 2>&1; then
    ready=1
    break
  fi
  attempt=$((attempt + 1))
  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "❌ Database did not become ready in time."
  exit 1
fi

echo "🔄 Ensuring schema_migrations tracking table exists..."
psql_query "
CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(255) PRIMARY KEY,
    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);"

applied=0
for file in "$MIGRATE_DIR"/*.sql; do
  # No *.sql present yet: the glob stays literal, so skip it.
  [ -e "$file" ] || continue

  filename=$(basename "$file")

  if [ "$(psql_query "SELECT 1 FROM schema_migrations WHERE version = '$filename';")" = "1" ]; then
    echo "⏭️  Skipping already applied migration: $filename"
    continue
  fi

  echo "🚀 Applying migration: $filename ..."

  # -1 runs the whole file in a single transaction, so a statement failing
  # halfway cannot leave the schema partially migrated.
  psql_exec -1 -f "$file"

  psql_query "INSERT INTO schema_migrations (version) VALUES ('$filename');"

  applied=$((applied + 1))
  echo "✅ Successfully applied: $filename"
done

echo "🎉 Database migrations complete (${applied} newly applied)."
