#!/usr/bin/env bash
#
# PRODUCTION CUTOVER - replaces the prod database with a fresh dump taken from
# the legacy pm2 server (109.199.106.107).
#
#   usage:
#     1. Freeze data entry on the legacy site and take a fresh dump there:
#          pg_dump -h <legacy-host> -U postgres -d CoconutCocktailDB \
#            -v ON_ERROR_STOP=1 -f cocoper-live-$(date +%Y%m%d).sql
#        Use a pg_dump 18 client. The committed db/initial/backup.sql was made
#        with pg_dump 18.3 and uses \restrict; mixing client versions here buys
#        you nothing and can produce a file this container will not load.
#     2. Copy it to the new server, e.g. /opt/cocoper/backups/
#     3. Run:
#          cd /opt/cocoper/prod
#          sudo DUMP_FILE=/opt/cocoper/backups/cocoper-live-YYYYMMDD.sql \
#               bash /opt/cocoper/scripts/seed-from-live.sh
#
# db/initial/backup.sql is a snapshot frozen at 2026-10-02. Everything entered
# on the legacy server after that date is missing from it, which is why this
# script exists. It is NOT run by CI - cutover is a deliberate, supervised act.
#
# The script snapshots the existing prod volume before destroying it, so a
# failed cutover is recoverable.

set -euo pipefail

ENV_DIR="${ENV_DIR:-/opt/cocoper/prod}"
BASE_DIR="${BASE_DIR:-/opt/cocoper}"
DUMP_FILE="${DUMP_FILE:?export DUMP_FILE=/path/to/fresh-dump.sql}"
FORCE="${FORCE:-0}"

cd "$ENV_DIR"

env_value() { grep -E "^$1=" .env | head -n 1 | cut -d= -f2-; }

DB_USER="$(env_value DB_USER)"
DB_NAME="$(env_value DB_NAME)"
PGDATA_VOLUME="$(env_value PGDATA_VOLUME)"
PROJECT="$(env_value COMPOSE_PROJECT_NAME)"

[ -f "$DUMP_FILE" ] || { echo "ERROR: ${DUMP_FILE} does not exist." >&2; exit 1; }

if ! head -n 40 "$DUMP_FILE" | grep -q "PostgreSQL database dump"; then
  echo "ERROR: ${DUMP_FILE} does not look like a pg_dump plain SQL file." >&2
  exit 1
fi

echo "======================================================"
echo " DESTRUCTIVE: this replaces the ${PROJECT} database"
echo "   database : ${DB_NAME}"
echo "   volume   : ${PGDATA_VOLUME}"
echo "   dump     : ${DUMP_FILE}"
echo "======================================================"
if [ "$FORCE" != "1" ]; then
  printf "Type 'yes' to continue: "
  read -r answer
  [ "$answer" = "yes" ] || { echo "Aborted."; exit 1; }
fi

STAMP="$(date +%Y%m%d_%H%M%S)"

echo
echo "--> [1/7] Snapshotting the current data volume"
mkdir -p "${BASE_DIR}/backups"
docker run --rm \
  -v "${PGDATA_VOLUME}:/data:ro" \
  -v "${BASE_DIR}/backups:/backup" \
  alpine tar czf "/backup/${PGDATA_VOLUME}_${STAMP}.tar.gz" -C /data .
echo "    wrote ${BASE_DIR}/backups/${PGDATA_VOLUME}_${STAMP}.tar.gz"

echo
echo "--> [2/7] Stopping the application"
docker compose stop frontend backend

echo
echo "--> [3/7] Removing containers and the old data volume"
docker compose down
docker volume rm "$PGDATA_VOLUME"

echo
echo "--> [4/7] Starting an EMPTY database"
# docker-entrypoint-initdb.d only runs against an empty data directory, so this
# is the moment the committed backup.sql would normally load. It must not: it is
# the stale 2026-10-02 snapshot and would collide with the fresh dump. Pointing
# DB_INIT_DIR at an empty directory (shell env overrides .env during
# interpolation) gives us a clean, empty ${DB_NAME} to load into.
EMPTY_INIT="$(mktemp -d)"
DB_INIT_DIR="$EMPTY_INIT" docker compose up -d --wait --wait-timeout 300 db

echo
echo "--> [5/7] Loading the fresh dump"
# psql runs INSIDE the postgres:18 container so the client version always
# matches the server and \restrict is understood.
docker compose exec -T db \
  psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 --no-psqlrc \
  < "$DUMP_FILE"
rmdir "$EMPTY_INIT" 2>/dev/null || true

echo
echo "--> [6/7] Applying migrations and starting the application"
docker compose --profile tools run --rm migrate
docker compose up -d --wait --wait-timeout 300

echo
echo "--> [7/7] Row counts - compare these against the legacy server"
for table in organizations organization_users roles branches items customers suppliers \
             purchase_invoices sales_orders direct_sales customer_receipts supplier_payments \
             labour_attendance cash_bank_expenses; do
  count="$(docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME" -t -A \
             -c "SELECT count(*) FROM ${table};" 2>/dev/null || echo 'MISSING')"
  printf '    %-24s %s\n' "$table" "$count"
done

echo
echo "======================================================"
echo " Cutover load complete."
echo " BEFORE pointing DNS at this server, verify in the UI:"
echo "   - login works with a known client account"
echo "   - a recent purchase invoice and direct sale are present"
echo "   - stock figures match the legacy system"
echo
echo " Volume snapshot if you need to undo:"
echo "   ${BASE_DIR}/backups/${PGDATA_VOLUME}_${STAMP}.tar.gz"
echo "======================================================"
