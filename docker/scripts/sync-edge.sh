#!/usr/bin/env bash
#
# Publishes edge nginx configuration safely. Runs on the server.
#
#   usage: bash sync-edge.sh
#
# CI uploads every vhost into /opt/cocoper/edge/nginx/available/. This script
# promotes them into nginx/conf.d/ - the directory actually mounted into the
# container - but only after validating the result with "nginx -t". If the new
# configuration is invalid it restores the previous one and exits non-zero, so a
# typo in a vhost can never take both environments offline.
#
# A vhost is skipped when the certificate it references does not exist yet.
# That is what makes this script safe to run before certbot has issued anything,
# and it self-heals on the next run once the certificate appears.

set -euo pipefail

EDGE_DIR="${EDGE_DIR:-/opt/cocoper/edge}"
CONTAINER="${CONTAINER:-cocoper-edge-nginx}"

cd "$EDGE_DIR"

mkdir -p nginx/available nginx/conf.d nginx/conf.d.previous

cert_missing() {
  # Prints nothing; returns 0 when a referenced certificate is absent.
  local file="$1" cert
  cert="$(grep -E '^[[:space:]]*ssl_certificate[[:space:]]' "$file" | head -n 1 | awk '{print $2}' | tr -d ';' || true)"
  [ -n "$cert" ] && [ ! -f "$cert" ]
}

echo "--> Snapshotting the currently active configuration"
rm -f nginx/conf.d.previous/*.conf
if ls nginx/conf.d/*.conf >/dev/null 2>&1; then
  cp -f nginx/conf.d/*.conf nginx/conf.d.previous/
fi

# 00-acme.conf must always be present: it answers ACME HTTP-01 challenges and
# /nginx-health, and it is the only config nginx can start with before any
# certificate exists.
echo "--> Promoting vhosts into conf.d"
rm -f nginx/conf.d/*.conf
cp -f nginx/available/00-acme.conf nginx/conf.d/

for candidate in nginx/available/*.conf; do
  name="$(basename "$candidate")"
  [ "$name" = "00-acme.conf" ] && continue

  if cert_missing "$candidate"; then
    echo "    skipping ${name}: certificate not issued yet"
    continue
  fi

  cp -f "$candidate" nginx/conf.d/
  echo "    enabled  ${name}"
done

echo "--> Validating with nginx -t"
if docker exec "$CONTAINER" nginx -t; then
  docker exec "$CONTAINER" nginx -s reload
  echo "--> Edge nginx reloaded"
else
  echo "!! nginx -t FAILED - restoring the previous configuration" >&2
  rm -f nginx/conf.d/*.conf
  if ls nginx/conf.d.previous/*.conf >/dev/null 2>&1; then
    cp -f nginx/conf.d.previous/*.conf nginx/conf.d/
  fi
  docker exec "$CONTAINER" nginx -t || true
  exit 1
fi
