# syntax=docker/dockerfile:1
#
# Cocoper backend image.
#
# Build context MUST be the repository root:
#   docker build -f docker/backend/Dockerfile -t cocoper-backend .
#
# No .env file is copied into this image and none is needed: every setting is
# supplied by docker compose from /opt/cocoper/<env>/.env, which keeps one image
# runnable against both the prod and uat databases.

########## Stage 1: install, compile, prune ##########
FROM node:22-bookworm-slim AS build

# bcrypt is declared in backend/package.json and ships a node-gyp install
# script. Nothing imports it (all four call sites use pure-JS bcryptjs), but
# npm ci still builds it, so the toolchain has to be present in this stage.
# Removing bcrypt from backend/package.json would let both stages drop to
# node:22-alpine for a smaller, faster image.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/package.json backend/package-lock.json ./
RUN npm ci

COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build

# Strip typescript, tsx, nodemon and @types/* before the runtime copy.
RUN npm prune --omit=dev

########## Stage 2: runtime ##########
FROM node:22-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production

# package.json is needed at RUNTIME, not only by npm: backend/package.json sets
# "type": "module" and dist/server.js is ESM. Without the nearest package.json
# declaring it, node parses .js as CommonJS and dies on the first import.
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# src/config/env.ts runs dotenv.config({ path: new URL('../../.env', import.meta.url) }),
# which resolves to /app/.env here. That file deliberately does not exist -
# dotenv ignores a missing file and never overrides process.env, so the compose
# environment stays authoritative.

USER node

# Documentation only; the real port comes from the PORT env var
# (4004 for prod, 4014 for uat).
EXPOSE 4004

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4004)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server.js"]
