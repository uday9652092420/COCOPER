#!/usr/bin/env bash
#
# Deploys ONE Cocoper environment. Runs on the server from inside the
# environment directory (/opt/cocoper/prod or /opt/cocoper/uat), next to
# docker-compose.yml and .env. Called by the GitHub Actions deploy job.
#
#   usage: bash deploy.sh
#
# The order is deliberate:
#   1. record the running tag, so rollback still works if this deploy fails
#   2. pull images BEFORE stopping anything (a failed pull leaves prod running)
#   3. bring the database up and confirm it accepts connections
#   4. apply pending migrations from db/migrate
#   5. start the application and wait for healthchecks
#
# Exits non-zero if any container fails to become healthy, which fails the
# GitHub Actions run rather than reporting a green deploy over a broken app.

set -euo pipefail

ENV_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ENV_DIR"

for required in docker-compose.yml .env; do
  if [ ! -f "$required" ]; then
    echo "ERROR: ${required} is missing from ${ENV_DIR}" >&2
    exit 1
  fi
done

env_value() { grep -E "^$1=" .env | head -n 1 | cut -d= -f2-; }

# Compose interpolates from the SHELL ENVIRONMENT in preference to .env. If any
# of these names happens to be exported on the host, it silently wins over the
# file CI just generated and the stack comes up pointing at the wrong database
# or with the wrong credentials. Clearing them makes .env authoritative.
# (This is not hypothetical: a developer machine with DB_PASSWORD exported will
# reproduce it locally.)
unset ENV_NAME COMPOSE_PROJECT_NAME NETWORK PGDATA_VOLUME IMAGE_PREFIX IMAGE_TAG \
      DB_USER DB_PASSWORD DB_NAME BACKEND_PORT JWT_SECRET LOG_LEVEL PUBLIC_URL \
      API_BASE_URL TZ DB_INIT_DIR DB_MIGRATE_DIR

PROJECT="$(env_value COMPOSE_PROJECT_NAME)"
ENV_NAME="$(env_value ENV_NAME)"
TAG="$(env_value IMAGE_TAG)"
BACKEND_CONTAINER="cocoper-backend-${ENV_NAME}"

echo "======================================================"
echo " Deploying ${PROJECT} with image tag: ${TAG}"
echo "======================================================"

# Never source .env: a DB_PASSWORD containing "$" or backticks would be expanded
# by the shell. Compose reads .env itself; we only grep the keys we display.

if docker inspect "$BACKEND_CONTAINER" >/dev/null 2>&1; then
  docker inspect --format '{{.Config.Image}}' "$BACKEND_CONTAINER" \
    | sed 's/.*://' > .last-image-tag
  echo "Previous tag recorded: $(cat .last-image-tag)"
else
  echo "No running backend container found - treating this as a first deploy."
fi

# Preflight. app.yml declares the network as external so the separate edge proxy
# project can join it, which means compose aborts with a cryptic
# "network X declared as external, but could not be found" when the one-time
# server bootstrap has not run yet. Say something actionable instead.
NETWORK_NAME="$(env_value NETWORK)"
if ! docker network inspect "$NETWORK_NAME" >/dev/null 2>&1; then
  echo "ERROR: Docker network '${NETWORK_NAME}' does not exist." >&2
  echo >&2
  echo "  It is created by the one-time server bootstrap, which also brings up the" >&2
  echo "  edge nginx and issues the TLS certificates. Run that first:" >&2
  echo >&2
  echo "    export LETSENCRYPT_EMAIL=you@cocoper.com" >&2
  echo "    sudo -E bash /opt/cocoper/scripts/bootstrap-server.sh" >&2
  echo >&2
  echo "  Or, to create only the network and defer TLS (the stack will start but" >&2
  echo "  will not be reachable from the internet until the edge is configured):" >&2
  echo >&2
  echo "    docker network create ${NETWORK_NAME}" >&2
  exit 1
fi

echo
echo "--> Pulling frontend and backend images"
docker compose pull frontend backend

echo
echo "--> Starting database and waiting for it to accept connections"
docker compose up -d --wait --wait-timeout 300 db

echo
echo "--> Applying pending migrations from db/migrate"
# migrate carries profiles: ["tools"] so that a plain "up -d" never starts it.
# --profile is passed explicitly rather than relying on "run" to activate it.
docker compose --profile tools run --rm migrate

echo
echo "--> Starting application and waiting for healthchecks"
docker compose up -d --wait --wait-timeout 300

echo
echo "--> Pruning dangling images"
docker image prune -f >/dev/null

echo
docker compose ps

echo
echo "======================================================"
echo " ${PROJECT} deployed successfully (tag ${TAG})."
if [ -f .last-image-tag ]; then
  echo " Roll back with: bash rollback.sh $(cat .last-image-tag)"
fi
echo "======================================================"
