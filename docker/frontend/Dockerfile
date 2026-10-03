# syntax=docker/dockerfile:1
#
# Cocoper frontend image.
#
# Build context MUST be the repository root:
#   docker build -f docker/frontend/Dockerfile -t cocoper-frontend .
#
# The image is environment agnostic. The API base URL is written into
# /usr/share/nginx/html/app-config.js when the CONTAINER STARTS (see
# docker-entrypoint.sh), not when the image is built, so this exact same image
# serves both cocoper.com and uat.cocoper.com.

########## Stage 1: build the static bundle ##########
FROM node:22-alpine AS build

WORKDIR /app

# Dependency manifests first so this layer is cached until they change.
COPY package.json package-lock.json ./
RUN npm ci

# tsconfig.json is required, not optional: esbuild reads compilerOptions.paths
# from it to resolve the "@/*" alias used across src/.
COPY tsconfig.json tailwind.config.js global.d.ts index.html ./
COPY scripts ./scripts
COPY src ./src

# Root .env is excluded by .dockerignore and would only carry a developer's
# local setting. Write an explicit same-origin value so that even if
# app-config.js somehow fails to load, the bundle degrades to "/api" (proxied
# by the edge nginx) instead of pointing at a hard-coded host.
RUN printf 'VITE_BASE_API_URL=/api\n' > .env

RUN npm run build

########## Stage 2: serve with nginx ##########
FROM nginx:1.27-alpine AS runtime

# The stock nginx image sources every executable /docker-entrypoint.d/*.sh in
# version order before starting, so 40- runs after its own 10/15/20/30 scripts.
COPY docker/frontend/docker-entrypoint.sh /docker-entrypoint.d/40-app-config.sh
# Git on Windows does not reliably preserve the executable bit.
RUN chmod +x /docker-entrypoint.d/40-app-config.sh

COPY docker/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# Relative "/api" = same origin; the edge nginx routes it to this env's backend.
ENV API_BASE_URL=/api

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
