#!/bin/sh
set -eu

# Writes the runtime configuration read by src/config/api.ts
# (window.__APP_CONFIG__.apiBaseUrl, the highest priority in getAPIBaseUrl).
#
# Regenerated on every container start so the SAME image can point at a
# different backend without being rebuilt - this is what lets one frontend
# image serve both cocoper.com and uat.cocoper.com.

CONFIG_FILE="/usr/share/nginx/html/app-config.js"
API_BASE_URL="${API_BASE_URL:-/api}"

cat > "$CONFIG_FILE" <<EOF
window.__APP_CONFIG__ = {
  apiBaseUrl: "${API_BASE_URL}"
};
EOF

echo "[app-config] wrote ${CONFIG_FILE} with apiBaseUrl=${API_BASE_URL}"
