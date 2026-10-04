#!/usr/bin/env bash
#
# One-time preparation of a fresh Cocoper server. Run as root (or via sudo) on
# 212.47.74.95 AFTER CI has uploaded /opt/cocoper.
#
#   export LETSENCRYPT_EMAIL=you@cocoper.com
#   sudo -E bash /opt/cocoper/scripts/bootstrap-server.sh
#
# THE EDGE IS THE HOST NGINX. This server already runs nginx 1.24 on
# 0.0.0.0:80/443 for other websites, so there is no containerised edge: the
# containers publish loopback-only ports and the host nginx routes to them via
# the vhosts in docker/host-nginx/. Nothing here stops, replaces or reconfigures
# the existing nginx beyond ADDING two vhost files and one temporary ACME file.
#
# What it does, and why the order matters:
#   1. sanity checks (docker, compose plugin, certbot, nginx running)
#   2. verify DNS already points at this host
#   3. create directories and the ACME webroot
#   4. remove the half-created docker edge container from the pre-redesign run
#   5. install a TEMPORARY port-80 vhost serving only ACME challenges, because
#      the real vhosts reference certificate files and nginx refuses to load a
#      config whose ssl_certificate path is missing - a chicken-and-egg problem
#   6. issue certificates over HTTP-01 through that webroot
#   7. remove the temporary vhost and install the real ones via sync-host-nginx.sh
#   8. install the renewal hook so renewed certificates are actually picked up
#
# Safe to re-run: certbot uses --keep-until-expiring and every step is guarded.

set -euo pipefail

BASE_DIR="${BASE_DIR:-/opt/cocoper}"
LETSENCRYPT_EMAIL="${LETSENCRYPT_EMAIL:?export LETSENCRYPT_EMAIL before running this script}"
APEX_DOMAIN="${APEX_DOMAIN:-cocoper.com}"
UAT_DOMAIN="${UAT_DOMAIN:-uat.cocoper.com}"
WEBROOT="${WEBROOT:-/var/www/cocoper-certbot}"
ACME_TMP="/etc/nginx/conf.d/00-cocoper-acme.conf"

log() { echo; echo "--> $*"; }

# --- 1. sanity checks --------------------------------------------------------
for binary in docker certbot nginx; do
  if ! command -v "$binary" >/dev/null 2>&1; then
    echo "ERROR: '${binary}' is not installed." >&2
    echo "       certbot: apt-get install -y certbot" >&2
    exit 1
  fi
done

docker compose version >/dev/null 2>&1 || {
  echo "ERROR: the docker compose plugin is missing (apt-get install docker-compose-plugin)." >&2
  exit 1
}

systemctl is-active nginx >/dev/null 2>&1 || {
  echo "ERROR: the host nginx is not running. It is the edge for this design." >&2
  exit 1
}

# --- 2. DNS ------------------------------------------------------------------
# HTTP-01 validation only works if these names already resolve to this host.
MY_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
for domain in "$APEX_DOMAIN" "www.${APEX_DOMAIN}" "$UAT_DOMAIN"; do
  resolved="$(getent hosts "$domain" | awk '{print $1}' | head -n 1 || true)"
  if [ -z "$resolved" ]; then
    echo "ERROR: ${domain} does not resolve. Create the DNS record first." >&2
    exit 1
  fi
  if [ -n "$MY_IP" ] && [ "$resolved" != "$MY_IP" ]; then
    echo "ERROR: ${domain} resolves to ${resolved} but this host is ${MY_IP}." >&2
    echo "       Let's Encrypt HTTP-01 will fail until the record points here." >&2
    echo "       Wait for propagation, then re-run this script." >&2
    exit 1
  fi
done

# --- 3. directories ----------------------------------------------------------
log "Creating directory layout under ${BASE_DIR}"
mkdir -p "${BASE_DIR}/prod" "${BASE_DIR}/uat" "${BASE_DIR}/backups"
mkdir -p "${BASE_DIR}/host-nginx"
mkdir -p "${BASE_DIR}/scripts"
mkdir -p "$WEBROOT"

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

[ -f "${BASE_DIR}/host-nginx/cocoper.conf" ] || {
  echo "ERROR: ${BASE_DIR}/host-nginx/cocoper.conf is missing." >&2
  echo "       Let CI upload the docker/host-nginx tree, or copy it manually." >&2
  exit 1
}

# --- 4. clean up the pre-redesign docker edge --------------------------------
# The first bootstrap attempt created this container before failing to bind
# port 80. It is obsolete now that the host nginx is the edge.
if docker inspect cocoper-edge-nginx >/dev/null 2>&1; then
  log "Removing obsolete cocoper-edge-nginx container"
  docker rm -f cocoper-edge-nginx >/dev/null
fi

# --- 5. temporary ACME-only vhost --------------------------------------------
log "Installing the temporary ACME-only vhost"
cat > "$ACME_TMP" <<EOF
# Temporary - written by bootstrap-server.sh, removed once certificates exist.
server {
    listen 80;
    listen [::]:80;
    server_name ${APEX_DOMAIN} www.${APEX_DOMAIN} ${UAT_DOMAIN};

    location /.well-known/acme-challenge/ {
        root ${WEBROOT};
        default_type "text/plain";
    }

    location / {
        return 404;
    }
}
EOF

nginx -t
systemctl reload nginx

# --- 6. certificates ---------------------------------------------------------
# Two separate certificates, matching the paths hard-coded in the vhosts:
#   live/cocoper.com/       <- apex + www
#   live/uat.cocoper.com/   <- uat
# Keeping them apart means a uat renewal problem cannot invalidate production.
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

# --- 7. real vhosts ----------------------------------------------------------
log "Removing the temporary ACME vhost and installing the real ones"
rm -f "$ACME_TMP"
bash "${BASE_DIR}/scripts/sync-host-nginx.sh"

# --- 8. renewal hook ---------------------------------------------------------
# certbot replaces the certificate files on disk, but nginx keeps the old ones
# loaded in memory until it is reloaded. Without this hook a renewal would
# silently stop being served ~90 days later.
log "Installing the certbot renewal deploy hook"
mkdir -p /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/deploy/reload-host-nginx.sh <<'HOOK'
#!/bin/sh
set -e
systemctl reload nginx
HOOK
chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-host-nginx.sh

# Remove the obsolete docker-edge hook from the pre-redesign attempt, if present.
rm -f /etc/letsencrypt/renewal-hooks/deploy/reload-cocoper-edge.sh

if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now certbot.timer >/dev/null 2>&1 || \
    echo "WARNING: could not enable certbot.timer; renewals will not run automatically."
fi

log "Verifying that renewal works"
certbot renew --dry-run || echo "WARNING: certbot renew --dry-run failed."

echo
echo "======================================================"
echo " Host nginx is now the edge for cocoper.com and uat.cocoper.com."
echo " Next: deploy the application stacks."
echo "   cd ${BASE_DIR}/uat  && bash deploy.sh"
echo "   cd ${BASE_DIR}/prod && bash deploy.sh"
echo "======================================================"
