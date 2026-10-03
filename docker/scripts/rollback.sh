#!/usr/bin/env bash
#
# Rolls one environment back to a previously deployed image tag. Runs on the
# server from inside the environment directory.
#
#   usage: bash rollback.sh                # back to the tag deploy.sh recorded
#          bash rollback.sh sha-1a2b3c4d   # back to an explicit tag
#
# Every deploy tags its images with an immutable sha-<short> as well as the
# moving prod/uat tag, so a known-good version can always be named exactly.
# List what is still on the box with:
#   docker images --format '{{.Repository}}:{{.Tag}}' | grep cocoper
#
# THIS DOES NOT ROLL BACK THE DATABASE. Migrations applied by the newer release
# stay applied. db/migrate/run-migrations.sh runs each file in a single
# transaction, so a failed migration leaves no partial state, but a successful
# one is permanent unless you restore a volume snapshot
# (see docker/scripts/seed-from-live.sh, which takes one before reseeding).

set -euo pipefail

ENV_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ENV_DIR"

[ -f .env ] || { echo "ERROR: .env missing from ${ENV_DIR}" >&2; exit 1; }

if [ $# -ge 1 ]; then
  TARGET="$1"
elif [ -f .last-image-tag ]; then
  TARGET="$(cat .last-image-tag)"
else
  echo "ERROR: no tag given and no .last-image-tag recorded." >&2
  echo "       usage: bash rollback.sh <image-tag>" >&2
  exit 1
fi

CURRENT="$(grep -E '^IMAGE_TAG=' .env | head -n 1 | cut -d= -f2-)"

if [ "$CURRENT" = "$TARGET" ]; then
  echo ".env already points at ${TARGET}; nothing to change."
  exit 0
fi

echo "Rolling back: ${CURRENT} -> ${TARGET}"

# Keep a copy so the rollback itself can be rolled back.
cp .env ".env.rollback-from-${CURRENT}"
sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=${TARGET}/" .env

docker compose pull frontend backend
docker compose up -d --wait --wait-timeout 300

echo
docker compose ps
echo
echo "Rolled back to ${TARGET}."
echo "To return to ${CURRENT}: bash rollback.sh ${CURRENT}"
