#!/usr/bin/env bash
#
# Publishes the Cocoper vhosts into the HOST nginx. Runs on the server.
#
#   usage: bash sync-host-nginx.sh
#
# The host nginx (1.24, systemd) already terminates TLS on 80/443 for other
# websites, so it - not a container - is the edge. CI uploads the vhost files to
# /opt/cocoper/host-nginx/ and calls this script at the end of every deploy.
#
# Safety model:
#   - only files that exist in /opt/cocoper/host-nginx are touched; no existing
#     server block, listen directive or default_server is ever modified
#   - the new configuration is validated with `nginx -t` BEFORE reloading
#   - on failure our symlinks are removed and nginx is reloaded back to the
#     previous state, so a bad vhost cannot take the other websites down
#
# Ubuntu's nginx.conf includes both /etc/nginx/conf.d/*.conf and
# /etc/nginx/sites-enabled/*, so sites-available + symlink is the idiomatic
# place for per-site configuration here.

set -euo pipefail

SRC="${SRC:-/opt/cocoper/host-nginx}"
SITES_AVAILABLE="${SITES_AVAILABLE:-/etc/nginx/sites-available}"
SITES_ENABLED="${SITES_ENABLED:-/etc/nginx/sites-enabled}"

if [ ! -d "$SRC" ]; then
  echo "ERROR: ${SRC} does not exist - CI has not uploaded the vhosts yet." >&2
  exit 1
fi

if ! ls "$SRC"/*.conf >/dev/null 2>&1; then
  echo "ERROR: no *.conf files in ${SRC}." >&2
  exit 1
fi

mkdir -p "$SITES_AVAILABLE" "$SITES_ENABLED"

cert_missing() {
  # Returns 0 when the certificate a vhost references does not exist yet.
  local file="$1" cert
  cert="$(grep -E '^[[:space:]]*ssl_certificate[[:space:]]' "$file" | head -n 1 | awk '{print $2}' | tr -d ';' || true)"
  [ -n "$cert" ] && [ ! -f "$cert" ]
}

echo "--> Installing vhosts from ${SRC}"
installed=0
skipped=0
for candidate in "$SRC"/*.conf; do
  name="$(basename "$candidate")"

  # A vhost whose certificate does not exist yet would make `nginx -t` fail and
  # roll the whole reload back. That is the normal state before bootstrap has
  # issued certificates, so skip rather than error; bootstrap installs these
  # same files once the certificates exist.
  if cert_missing "$candidate"; then
    echo "    skipped ${name}: certificate not issued yet (run bootstrap-server.sh)"
    skipped=$((skipped + 1))
    continue
  fi

  cp -f "$candidate" "$SITES_AVAILABLE/${name}"
  ln -sf "$SITES_AVAILABLE/${name}" "$SITES_ENABLED/${name}"
  echo "    enabled ${name}"
  installed=$((installed + 1))
done

if [ "$installed" -eq 0 ]; then
  echo "--> nothing to install yet (${skipped} vhost(s) waiting on certificates)."
  echo "    This is expected before bootstrap-server.sh has run."
  exit 0
fi

echo "--> Validating with nginx -t"
if nginx -t; then
  systemctl reload nginx
  echo "--> host nginx reloaded"
else
  echo "!! nginx -t FAILED - removing the Cocoper vhosts and reloading" >&2
  for candidate in "$SRC"/*.conf; do
    name="$(basename "$candidate")"
    rm -f "$SITES_ENABLED/${name}"
  done
  if nginx -t; then
    systemctl reload nginx
    echo "--> reverted to the previous configuration; other sites unaffected" >&2
  else
    echo "!! nginx -t STILL FAILING after revert - inspect manually:" >&2
    echo "   nginx -t && journalctl -u nginx -n 50" >&2
  fi
  exit 1
fi
