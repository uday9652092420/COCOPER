#!/usr/bin/env bash
#
# One-time preparation of a fresh Cocoper server. Run as root (or via sudo) on
# 212.47.74.95 AFTER CI has uploaded /opt/cocoper.
#
#   export LETSENCRYPT_EMAIL=you@cocoper.com
#   sudo -E bash /opt/cocoper/scripts/bootstrap-server.sh
#
# What it does, and why the order matters:
#   1. create the two external Docker networks the app stacks and the edge proxy
#      all attach to
#   2. create the directory layout
#   3. start edge nginx with ONLY 00-acme.conf, because 10-cocoper.conf and
#      20-uat.conf reference certificate files and nginx refuses to start when a
#      ssl_certificate path cannot be loaded - a chicken-and-egg problem
#   4. obtain certificates over HTTP-01 through that webroot
#   5. promote the real vhosts, validate and reload
#   6. install the renewal hook so a renewed certificate is actually picked up
#
# Safe to re-run: network creation is guarded and certbot uses
# --keep-until-expiring.

set -euo pipefail

BASE_DIR="${BASE_DIR:-/opt/cocoper}"
EDGE_CONTAINER="${EDGE_CONTAINER:-cocoper-edge-nginx}"
LETSENCRYPT_EMAIL="${LETSENCRYPT_EMAIL:?export LETSENCRYPT_EMAIL before running this script}"
APEX_DOMAIN="${APEX_DOMAIN:-cocoper.com}"
UAT_DOMAIN="${UAT_DOMAIN:-uat.cocoper.com}"

log() { echo; echo "--> $*"; }

# --- 0. sanity checks --------------------------------------------------------
for binary in docker certbot; do
  if ! command -v "$binary" >/dev/null 2>&1; then
    echo "ERROR: '${binary}' is not installed." >&2
    echo "       Docker: https://docs.docker.com/engine/install/" >&2
    echo "       certbot: apt-get install -y certbot" >&2
    exit 1
  fi
done

docker compose version >/dev/null 2>&1 || {
  echo "ERROR: the docker compose plugin is missing (apt-get install docker-compose-plugin)." >&2
  exit 1
}

# HTTP-01 validation only works if these names already resolve to this host.
MY_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
for domain in "$APEX_DOMAIN" "www.${APEX_DOMAIN}" "$UAT_DOMAIN"; do
  resolved="$(getent hosts "$domain" | awk '{print $1}' | head -n 1 || true)"
  if [ -z "$resolved" ]; then
    echo "ERROR: ${domain} does not resolve. Create the A record first." >&2
    exit 1
  fi
  if [ -n "$MY_IP" ] && [ "$resolved" != "$MY_IP" ]; then
    echo "WARNING: ${domain} resolves to ${resolved} but this host is ${MY_IP}." >&2
    echo "         Let's Encrypt HTTP-01 will fail until the A record points here." >&2
  fi
done

# --- 1. networks -------------------------------------------------------------
log "Creating external Docker networks"
for network in cocoper_prod_net cocoper_uat_net; do
  if docker network inspect "$network" >/dev/null 2>&1; then
    echo "    ${network} already exists"
  else
    docker network create "$network" >/dev/null
    echo "    created ${network}"
  fi
done

# --- 2. directories ----------------------------------------------------------
log "Creating directory layout under ${BASE_DIR}"
mkdir -p "${BASE_DIR}/prod" "${BASE_DIR}/uat" "${BASE_DIR}/backups"
mkdir -p "${BASE_DIR}/edge/nginx/conf.d"
mkdir -p "${BASE_DIR}/edge/nginx/available"
mkdir -p "${BASE_DIR}/edge/nginx/conf.d.previous"
mkdir -p "${BASE_DIR}/edge/certbot/www"
mkdir -p "${BASE_DIR}/scripts"

# CI uploads over SSH as SERVER_USER, and /opt is normally root-owned 755, so a
# non-root deploy user cannot create /opt/cocoper at all. Hand the tree to the
# account that actually deploys. When run through sudo, SUDO_USER is that account.
DEPLOY_USER="${DEPLOY_USER:-${SUDO_USER:-}}"
if [ -n "$DEPLOY_USER" ] && [ "$DEPLOY_USER" != "root" ]; then
  log "Chowning ${BASE_DIR} to ${DEPLOY_USER}"
  chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "$BASE_DIR"

  if ! id -nG "$DEPLOY_USER" | grep -qw docker; then
    echo "WARNING: ${DEPLOY_USER} is not in the 'docker' group, so deploy.sh" >&2
    echo "         cannot run docker commands. Fix with:" >&2
    echo "           usermod -aG docker ${DEPLOY_USER}" >&2
    echo "         then have that user log out and back in." >&2
  fi
fi

cd "${BASE_DIR}/edge"

[ -f docker-compose.yml ] || {
  echo "ERROR: ${BASE_DIR}/edge/docker-compose.yml is missing." >&2
  echo "       Let CI upload the docker/edge tree, or copy it manually." >&2
  exit 1
}

[ -f nginx/available/00-acme.conf ] || {
  echo "ERROR: nginx/available/00-acme.conf is missing." >&2
  exit 1
}

# --- 3. start nginx with the ACME-only config --------------------------------
log "Starting edge nginx with the ACME-only configuration"
rm -f nginx/conf.d/*.conf
cp -f nginx/available/00-acme.conf nginx/conf.d/
docker compose up -d

for _ in $(seq 1 30); do
  if docker exec "$EDGE_CONTAINER" wget -q -O /dev/null http://127.0.0.1/nginx-health 2>/dev/null; then
    break
  fi
  sleep 1
done

docker exec "$EDGE_CONTAINER" wget -q -O /dev/null http://127.0.0.1/nginx-health || {
  echo "ERROR: edge nginx did not become healthy. Check: docker logs ${EDGE_CONTAINER}" >&2
  exit 1
}

# --- 4. certificates ---------------------------------------------------------
# Two separate certificates, matching the paths hard-coded in the vhosts:
#   live/cocoper.com/       <- apex + www
#   live/uat.cocoper.com/   <- uat
# Keeping them apart means a uat renewal problem cannot invalidate production.
WEBROOT="${BASE_DIR}/edge/certbot/www"

log "Requesting certificate for ${APEX_DOMAIN} and www.${APEX_DOMAIN}"
certbot certonly --webroot -w "$WEBROOT" \
  -d "$APEX_DOMAIN" -d "www.${APEX_DOMAIN}" \
  --email "$LETSENCRYPT_EMAIL" --agree-tos --no-eff-email \
  --keep-until-expiring --non-interactive

log "Requesting certificate for ${UAT_DOMAIN}"
certbot certonly --webroot -w "$WEBROOT" \
  -d "$UAT_DOMAIN" \
  --email "$LETSENCRYPT_EMAIL" --agree-tos --no-eff-email \
  --keep-until-expiring --non-interactive

# --- 5. enable the real vhosts -----------------------------------------------
log "Enabling application vhosts"
if [ -f /opt/cocoper/scripts/sync-edge.sh ]; then
  bash /opt/cocoper/scripts/sync-edge.sh
else
  cp -f nginx/available/*.conf nginx/conf.d/
  docker exec "$EDGE_CONTAINER" nginx -t
  docker exec "$EDGE_CONTAINER" nginx -s reload
fi

# --- 6. renewal hook ---------------------------------------------------------
# certbot replaces the certificate files on the host, but nginx keeps the old
# ones loaded in memory until it is reloaded. Without this hook a renewal would
# silently stop being served ~90 days later.
log "Installing the certbot renewal deploy hook"
mkdir -p /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/deploy/reload-cocoper-edge.sh <<'HOOK'
#!/bin/sh
set -e
docker exec cocoper-edge-nginx nginx -s reload
HOOK
chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-cocoper-edge.sh

if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now certbot.timer >/dev/null 2>&1 || \
    echo "WARNING: could not enable certbot.timer; renewals will not run automatically."
fi

log "Verifying that renewal works"
certbot renew --dry-run || echo "WARNING: certbot renew --dry-run failed."

echo
echo "======================================================"
echo " Edge proxy is ready on 80/443."
echo " Next: deploy the application stacks."
echo "   cd ${BASE_DIR}/uat  && bash deploy.sh"
echo "   cd ${BASE_DIR}/prod && bash deploy.sh"
echo "======================================================"
