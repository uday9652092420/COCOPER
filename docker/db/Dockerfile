# syntax=docker/dockerfile:1
#
# Cocoper database image.
#
# ---------------------------------------------------------------------------
# postgres:18 IS NOT NEGOTIABLE.
#
# db/initial/backup.sql was produced by pg_dump 18.3 and opens with
#   \restrict OR3qkUBdv0mtlaJetkvBhsDae5mfq3pawF6wayxUDKgCePcBuchNEU9rH5ZJeW7
# and closes with the matching \unrestrict. Those are psql 18 meta-commands.
# Restoring this dump with a postgres:16 or postgres:17 client aborts with
#   invalid command \restrict
# and leaves the database half-initialised.
#
# If you ever need to run an older Postgres, re-dump with that version's
# pg_dump (or strip the \restrict / \unrestrict lines) first.
# ---------------------------------------------------------------------------
#
# NO SQL IS COPIED INTO THIS IMAGE, ON PURPOSE.
#
# backup.sql is a real production dump containing client data. Baking it into an
# image would publish that data to anyone who can pull the image, and .dockerignore
# excludes db/ from every build context to make that impossible by accident.
# The schema arrives through a bind mount of db/initial/ onto
# /docker-entrypoint-initdb.d/ declared in docker/compose/app.yml.
#
# docker/compose/app.yml therefore uses "image: postgres:18-alpine" directly
# rather than building this file, so that "docker compose pull" works uniformly
# and the server needs no build context for the database. This Dockerfile is the
# canonical local-development image and the single documented place for the
# version pin. Build it with:
#   docker build -f docker/db/Dockerfile -t cocoper-db:pg18 docker/db

FROM postgres:18-alpine

# The official postgres image ships no HEALTHCHECK. docker/compose/app.yml
# declares the same probe so that "depends_on: condition: service_healthy"
# gates the migration job and the backend on a database that actually accepts
# connections, not merely one whose container has started.
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=6 \
  CMD pg_isready -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-postgres}"
