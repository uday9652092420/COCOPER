# Cocoper — Deployment & Operations Guide

Docker + GitHub Actions pipeline serving two isolated environments from one
server (`212.47.74.95`).

| | **Production** | **UAT** |
|---|---|---|
| URL | https://cocoper.com | https://uat.cocoper.com |
| Git branch | `main` | `uat` |
| Server path | `/opt/cocoper/prod` | `/opt/cocoper/uat` |
| Compose project | `cocoper-prod` | `cocoper-uat` |
| Docker network | `cocoper_prod_net` | `cocoper_uat_net` |
| Containers | `cocoper-{frontend,backend,db}-prod` | `cocoper-{frontend,backend,db}-uat` |
| Database | `CoconutCocktailDB` | `CoconutCocktailDB_UAT` |
| Data volume | `cocoper_pgdata_prod` | `cocoper_pgdata_uat` |
| Backend port | 4004 (internal only) | 4014 (internal only) |
| GHCR images | `…/cocoper-frontend:prod`<br>`…/cocoper-backend:prod` | `…/cocoper-frontend:uat`<br>`…/cocoper-backend:uat` |

Both also get an immutable `sha-<short>` tag on every build — that is the handle
used for rollback.

---

## 1. Architecture

```
                        Internet
                            |
                   :80 / :443 only
                            |
              +-------------v--------------+
              |      cocoper-edge-nginx    |   own compose project
              |   routes by Host header    |   so a broken prod deploy
              +-----+----------------+-----+   cannot take uat down
                    |                |
        cocoper.com |                | uat.cocoper.com
                    |                |
     +--------------v---+      +-----v--------------+
     | cocoper_prod_net |      | cocoper_uat_net    |   external named
     |                  |      |                    |   networks
     | frontend  :80    |      | frontend  :80      |
     | backend   :4004  |      | backend   :4014    |
     | db        :5432  |      | db        :5432    |
     +------------------+      +--------------------+
```

Design points worth understanding before changing anything:

**Only the edge publishes a port.** Frontend, backend and Postgres are attached
to a private per-environment network and are unreachable from the internet. The
backend is reached at `https://cocoper.com/api`, proxied by the edge.

**One frontend image serves both environments.** `src/config/api.ts` reads
`window.__APP_CONFIG__.apiBaseUrl` first. The frontend container's entrypoint
writes `/app-config.js` from its `API_BASE_URL` environment variable at startup,
set to the relative `/api`. So the API target is decided when the container
starts, not when the image is built — no rebuild is needed to move an image
between environments.

**One compose file serves both environments.** `docker/compose/app.yml` is fully
parameterised. Production and UAT differ only by the `.env` beside it, which CI
generates from GitHub Environment secrets and variables. There is no duplicated
YAML to drift apart.

**Same-origin `/api` means no CORS and no mixed content.** The browser never
learns a backend hostname or port.

---

## 2. GitHub configuration

Everything below is entered once in the repository's
**Settings → Secrets and variables → Actions** and **Settings → Environments**.

### 2.1 Repository variables (non-sensitive)

| Name | Value |
|---|---|
| `SERVER_HOST` | `212.47.74.95` |
| `SERVER_USER` | `root` (currently) or `deploy` |
| `SERVER_SSH_PORT` | `22` |
| `GHCR_USERNAME` | *(optional)* the GitHub login that **owns the PAT**. Defaults to `maiprosoft` (the repo owner) if unset. |

Set `GHCR_USERNAME` only if `maiprosoft` is an **organisation** and the PAT
belongs to one of its members — in that case it must be the member's personal
login, because GHCR authenticates a token against a user account, not an org.

### 2.2 Repository secrets

| Name | Scope needed | Used by |
|---|---|---|
| `SERVER_SSH_KEY` | — | scp + ssh in the `deploy` job |
| `GHCR_PAT` | `write:packages` | `build` job — pushes images to GHCR |
| `GHCR_READ_PAT` | `read:packages` only | `deploy` job — the server's `docker login` before `docker compose pull` |

**Both GHCR tokens are required**, because the packages are private and
credentials are needed at each end separately. If `GHCR_READ_PAT` is absent the
workflow falls back to `GHCR_PAT`, so a single token works — but see the security
note below.

Generate the SSH pair with:

```bash
ssh-keygen -t ed25519 -f cocoper_deploy -N '' -C "github-actions@cocoper"
ssh-copy-id -i cocoper_deploy.pub deploy@212.47.74.95   # append to authorized_keys
```

Create the PATs at **Settings → Developer settings → Personal access tokens →
Tokens (classic)**. Two separate tokens, not one:

> **Why split read from write.** `GHCR_PAT` is only ever handled by GitHub's
> runner. `GHCR_READ_PAT` is written into `~/.docker/config.json` on your server
> (base64, not encrypted). If the server is compromised and that file holds a
> *write* token, an attacker can push a malicious image to
> `ghcr.io/maiprosoft/cocoper-backend:prod` and your next deploy ships it to live
> clients. A read-only token caps the damage at reading your images.

`GITHUB_TOKEN` is supplied automatically and now only needs `contents: read` for
`actions/checkout` — the workflow no longer asks for `packages: write`, since all
registry traffic goes through the PATs.

> The old `github-actions-variables` file in the repository root listed a
> different, partly obsolete set of names (`DB_CONTAINER_NAME`,
> `VITE_BASE_API_URL`, …). It is superseded by this section and can be deleted.

### 2.3 Environment `production`

Create via **Settings → Environments → New environment**.

**Secrets**

| Name | Notes |
|---|---|
| `DB_PASSWORD` | New strong random value. **Do not reuse** the `StrongPassword@123` that is already committed in `backend/.env` — that one is in git history and must be considered leaked. |
| `JWT_SECRET` | New strong random value. `backend/src/modules/auth/auth.token.ts` throws on startup if this is empty. Must differ from UAT so a token minted on one host is not valid on the other. |

Generate both with `openssl rand -base64 48`. Avoid `$`, backtick, `\` and `"` if
you can — the workflow quotes the heredoc correctly so they would work, but
plain alphanumeric secrets are easier to reason about.

**Variables**

| Name | Value |
|---|---|
| `DB_NAME` | `CoconutCocktailDB` |
| `DB_USER` | `postgres` |
| `BACKEND_PORT` | `4004` |
| `PUBLIC_URL` | `https://cocoper.com` |
| `LOG_LEVEL` | *(optional)* `info` — defaults to `info` if unset |
| `TZ` | *(optional)* `Europe/Madrid` — see §7 before changing |

### 2.4 Environment `uat`

**Secrets** — same two names, **different values**: `DB_PASSWORD`, `JWT_SECRET`.

**Variables**

| Name | Value |
|---|---|
| `DB_NAME` | `CoconutCocktailDB_UAT` |
| `DB_USER` | `postgres` |
| `BACKEND_PORT` | `4014` |
| `PUBLIC_URL` | `https://uat.cocoper.com` |
| `LOG_LEVEL` | *(optional)* `debug` |
| `TZ` | *(optional)* `Europe/Madrid` — keep identical to production |

Using GitHub Environments is what makes this safe: `DB_PASSWORD` has one name but
two values, the workflow needs no branching on secret names, and a UAT run
cannot read production secrets even by accident.

### 2.5 Derived automatically — do not configure these

`ENV_NAME`, `COMPOSE_PROJECT_NAME`, `NETWORK`, `PGDATA_VOLUME`, `IMAGE_PREFIX`,
`IMAGE_TAG` and the deploy path are all computed in the `resolve` job from the
branch name and `github.repository_owner`. Adding them as GitHub variables would
create a second source of truth that can silently disagree with the first.

For this repository they resolve to:

| | production (`main`) | uat (`uat`) |
|---|---|---|
| `IMAGE_PREFIX` | `ghcr.io/maiprosoft/cocoper` | `ghcr.io/maiprosoft/cocoper` |
| `IMAGE_TAG` | `prod` | `uat` |
| frontend image | `ghcr.io/maiprosoft/cocoper-frontend:prod` | `ghcr.io/maiprosoft/cocoper-frontend:uat` |
| backend image | `ghcr.io/maiprosoft/cocoper-backend:prod` | `ghcr.io/maiprosoft/cocoper-backend:uat` |

Note both environments share the **same two GHCR packages** and are separated by
tag, not by separate repositories. Every build also pushes an immutable
`sha-<short>` tag alongside, which is what `rollback.sh` pins.

### 2.6 Package visibility — they stay private, and that is fine

Both packages are **private**, created that way because the repository is private.
The `deploy` job logs the server into GHCR before pulling, so no visibility change
is needed.

An earlier revision of the workflow tried to flip them to public through the REST
API after each push. That step could never work and has been removed:

- Changing a package's visibility requires **admin** rights on the package.
  `GITHUB_TOKEN` cannot be granted them, and a classic PAT would need
  `delete:packages` — there is no `admin:packages` scope.
- Packages created by a push from a private repo inherit private visibility, so
  the first deploy always raced an API call it was not authorised to make.

Keeping them private is also the better outcome: the images are not
world-readable, and the pull credential is scoped to read-only.

**Troubleshooting `unauthorized` on pull.** The failure looks like this, in the
`Deploy over SSH` step — *not* in the build step, because the push already
succeeded:

```
 Image ghcr.io/maiprosoft/cocoper-backend:uat Pulling
 Image ghcr.io/maiprosoft/cocoper-backend:uat Error error from registry: unauthorized
Error response from daemon: error from registry: unauthorized
```

Work through these in order:

| Check | How |
|---|---|
| `GHCR_READ_PAT` (or `GHCR_PAT`) is set as a **repository** secret, not an environment secret | The deploy script reads it before the environment matters. Environment-scoped secrets are invisible to it. |
| The token has `read:packages` | A token with only `repo` or `write:packages` still needs `read:packages` to pull. |
| The token is not expired | Classic PATs expire; an expired token gives exactly this error. |
| `GHCR_USERNAME` matches the token owner | Defaults to `maiprosoft`. Wrong username = `unauthorized`, not "user not found". |
| The username owns or has been granted access to the packages | Package settings → Manage Actions access / Manage roles. |

Reproduce it by hand on the server to isolate CI from the problem:

```bash
echo "$GHCR_READ_PAT" | docker login ghcr.io -u maiprosoft --password-stdin
docker pull ghcr.io/maiprosoft/cocoper-backend:uat
cat ~/.docker/config.json      # confirms the login persisted
```

If you would genuinely prefer anonymous pulls, change visibility **once by hand**
at `https://github.com/maiprosoft?tab=packages` → each package →
**Package settings → Danger Zone → Change visibility → Public**, then delete the
`GHCR_READ_PAT` secret. The deploy script skips `docker login` when no read token
is configured, so it keeps working either way.

---

## 3. Phased rollout

### Phase 0 — prerequisites

- [ ] A records for `cocoper.com`, `www.cocoper.com`, `uat.cocoper.com` → `212.47.74.95`, and propagated (`dig +short cocoper.com`). Let's Encrypt HTTP-01 validation needs this before anything else.
- [ ] Repository is **private**. `db/initial/backup.sql` is a real production dump containing client data.
- [ ] Server has Docker Engine 24+ **with the compose plugin** (`docker compose version`) and `certbot` (`apt-get install -y certbot`).
- [ ] Ports 80 and 443 open in any cloud firewall / security group.
- [ ] Deploy SSH key installed (§2.2) and `ssh deploy@212.47.74.95` works.
- [ ] GitHub Environments and variables/secrets entered (§2.3, §2.4).
- [ ] The legacy pm2 site at `109.199.106.107` is left **running and untouched** until Phase 7.

If `SERVER_USER` is **not** `root`, do this once before the first deploy — CI
uploads over SSH and cannot create anything under a root-owned `/opt`:

```bash
ssh deploy@212.47.74.95
sudo mkdir -p /opt/cocoper && sudo chown -R deploy:deploy /opt/cocoper
sudo usermod -aG docker deploy      # then log out and back in
docker version                      # must work without sudo
```

`bootstrap-server.sh` repeats the chown and warns if the docker group is missing,
but it only runs *after* the first upload has already had to succeed.

### Phase 1 — application source changes

Already applied in this repository:

| Change | Where |
|---|---|
| `GET /api/health` | `backend/src/modules/health/health.routes.ts`, mounted in `backend/src/routes/index.ts` |
| Runtime API config | `scripts/build.mjs` → `prepareProductionHtml()` injects `<script src="/app-config.js">` into the production `dist/index.html`. `src/config/api.ts` needed no change — it already read `window.__APP_CONFIG__`. |
| Strip dev live-reload | Same function removes the inline `new EventSource('/esbuild')` snippet from production builds only |
| Remove broken dep | `"web-creator": "file:.."` deleted from `backend/package.json`; `backend/package-lock.json` regenerated |
| Secrets out of git | `.gitignore` extended, `.env` reset to the local-dev default |

**Still to do by hand** — `.env` and `backend/.env` are already tracked, so
`.gitignore` alone does not untrack them:

```bash
git rm --cached .env backend/.env
git commit -m "chore: stop tracking env files"
```

The files stay on disk. Coordinate this with the team: after this commit, anyone
who pulls must create their own `backend/.env` from `backend/.env.example`. The
committed values also remain in git history, so **rotate `JWT_SECRET` and every
database password** regardless.

### Phase 2 — validate the images locally

This needs a **running Docker daemon** — Docker Desktop on Windows/macOS, or
`systemctl start docker` on Linux. `docker compose version` succeeding only
proves the CLI is installed, not that the engine is up. Confirm with:

```bash
docker info --format '{{.ServerVersion}}'
```

**Before you start, four things to know:**

1. **`IMAGE_PREFIX` is already filled in** as `ghcr.io/maiprosoft/cocoper`, taken
   from your origin remote. It only matters locally — CI computes its own from
   `github.repository_owner`. If the repo is ever renamed or transferred, update
   it in both `.env.*.example` files. Docker requires lowercase here and rejects
   `<`, `>` with `invalid reference format`.
2. **`CHANGE_ME_…` secrets are fine locally.** Postgres will happily use
   `CHANGE_ME_STRONG_RANDOM_PASSWORD` as a local password. Don't paste production
   secrets into a file that could get committed.
3. **`DB_PASSWORD` may be exported in your shell**, which silently overrides the
   env file. Both the db and the backend read the same override, so they stay
   consistent and it still works — but the rendered value won't match the file.
   Check with `echo %DB_PASSWORD%` in cmd.exe (`echo $DB_PASSWORD` in bash).
4. **This loads real client data onto your laptop.** The bind mount feeds
   `db/initial/backup.sql` into a local Postgres volume. That is the point — it
   proves the pg_dump 18 restore works — but remove the volume afterwards.

**Run, from the repository root:**

```bash
docker network create cocoper_uat_net

# 1. build and start db, backend, frontend. The first build compiles native
#    bcrypt inside the backend image and takes several minutes.
docker compose -f docker/compose/app.yml -f docker/compose/local.override.yml \
  --env-file docker/compose/.env.uat.example up -d --build

# 2. apply migrations - creates schema_migrations and reports 0 applied, since
#    db/migrate/ has no .sql files yet. This is the test that the runner works.
docker compose -f docker/compose/app.yml -f docker/compose/local.override.yml \
  --env-file docker/compose/.env.uat.example --profile tools run --rm migrate

# 3. start the local edge proxy - THIS is the URL you browse to
docker compose -f docker/edge/docker-compose.local.yml up -d
```

**Use http://127.0.0.1:8080 — the local edge nginx doing exactly what the
production edge does: `/api/...` → backend, everything else → frontend.

> Do **not** test the app at the frontend's own port (8081). That container only
> serves static files; it has no `/api` proxy, so every API call falls through its
> `try_files` and returns `index.html` with HTTP 200. You would see a login page
> that silently fails and waste a long time debugging the wrong layer.

**Checks:**

```bash
curl http://127.0.0.1:8080/api/health      # {"status":"ok",...}
curl http://127.0.0.1:8080/app-config.js   # apiBaseUrl:"/api"
curl -I http://127.0.0.1:8080/main.js      # cache-control: no-cache

docker compose -f docker/compose/app.yml \
  --env-file docker/compose/.env.uat.example ps      # all three healthy
docker compose -f docker/compose/app.yml \
  --env-file docker/compose/.env.uat.example logs backend
```

Expect `Database connected successfully.` in the backend logs, then
`Backend listening on http://localhost:4014`.

Then log in at `http://127.0.0.1:8080/#/login` and confirm in DevTools → Network
that **no request goes to `109.199.106.107`** and **no `/esbuild` request
appears**.

**Teardown** (removes the local copy of client data):

```bash
docker compose -f docker/edge/docker-compose.local.yml down
docker compose -f docker/compose/app.yml \
  --env-file docker/compose/.env.uat.example down -v
docker network rm cocoper_uat_net
```

### Phase 3 — CI

Push to `uat`. The run must go green through `resolve → build → deploy → verify`.
Check the images appear under the repository's **Packages**.

### Phase 4 — bootstrap the server

One-time, after CI has uploaded `/opt/cocoper`:

```bash
ssh root@212.47.74.95
export LETSENCRYPT_EMAIL=you@cocoper.com
sudo -E bash /opt/cocoper/scripts/bootstrap-server.sh
```

It creates the networks and directories, starts the edge nginx with the
ACME-only config, obtains **two** certificates (`cocoper.com` + `www`, and
`uat.cocoper.com` separately, matching the paths hard-coded in the vhosts),
promotes the real vhosts behind an `nginx -t` gate, and installs the renewal
deploy-hook. Safe to re-run.

### Phase 5 — deploy UAT

```bash
cd /opt/cocoper/uat && sudo bash deploy.sh
```

Confirm `docker compose ps` shows `db`, `backend` and `frontend` all healthy.

### Phase 6 — UAT acceptance

Log in at `https://uat.cocoper.com/#/login` and exercise, at minimum:

- [ ] login with a real account
- [ ] **an attachment upload** (customer receipt or supplier payment) — this is what proves `client_max_body_size 20m` is working; the nginx default of 1m would return 413
- [ ] a purchase invoice and a direct sale
- [ ] labour attendance entry
- [ ] the profit-loss / stock snapshot report (slowest query path)
- [ ] confirm the connected database is `CoconutCocktailDB_UAT` and that production data is untouched

> UAT is seeded from the **same** `backup.sql` as production, so it starts out
> holding a copy of real client data. It is not a throwaway sandbox.

### Phase 7 — production cutover

`db/initial/backup.sql` is frozen at **2026-10-02**. Everything entered on the
legacy server after that date is missing from it, so production must be re-seeded
from a fresh dump. Do this in a low-traffic window.

```bash
# 1. on the LEGACY server (109.199.106.107) - freeze data entry first
pg_dump -U postgres -d CoconutCocktailDB -v ON_ERROR_STOP=1 \
  -f cocoper-live-$(date +%Y%m%d).sql

# 2. copy it to the new server
scp cocoper-live-*.sql deploy@212.47.74.95:/opt/cocoper/backups/

# 3. on the NEW server
cd /opt/cocoper/prod
sudo DUMP_FILE=/opt/cocoper/backups/cocoper-live-YYYYMMDD.sql \
     bash /opt/cocoper/scripts/seed-from-live.sh
```

The script snapshots the existing volume to `/opt/cocoper/backups/` **before**
destroying it, loads the dump with the container's own psql 18, applies
migrations, restarts, and prints row counts to compare against the legacy
system.

Then:

- [ ] verify login and a few recent records at `https://cocoper.com`
- [ ] leave the legacy pm2 site **running but idle** for a 48h rollback window
- [ ] after that window: `pm2 stop coconut-cocktail-backend && pm2 delete coconut-cocktail-backend && pm2 save`, and disable its nginx vhost
- [ ] any installed **mobile app** pointing at `http://109.199.106.107:3005/api` must be re-pointed at `https://cocoper.com/api` (see `backend/src/modules/mobile/mobile.routes.ts`)

### Phase 8 — deferred / hardening

- [ ] **Nightly database backups — currently none.** Client data lives only in a Docker volume. Add a `pg_dump` sidecar with retention, or confirm provider snapshots cover Docker volumes.
- [ ] Tighten CORS in `backend/src/app.ts` from `origin: true` to the two known domains.
- [ ] Add Dependabot for `docker`, `github-actions` and `npm`.
- [ ] Optional: add a **required reviewer** to the `production` environment for a one-click gate on production deploys (see §4).
- [ ] Optional: drop the unused native `bcrypt` from `backend/package.json` (all four call sites import pure-JS `bcryptjs`), then switch `docker/backend/Dockerfile` to `node:22-alpine` and delete the `python3 make g++` build stage.

---

## 4. How deploys are triggered

| Event | Environment | Deploys? |
|---|---|---|
| push to `uat` | `uat` | yes → uat.cocoper.com |
| push to `main` | `production` | yes → cocoper.com |
| pull request targeting `main` | `production` | **yes → cocoper.com** |
| `workflow_dispatch` | branch you pick | yes |

> ⚠️ **A pull request into `main` deploys production.** This was an explicit
> choice that matches the uat → main promotion flow, but it means an open,
> unreviewed or broken PR goes straight to live clients. The `verify` job exists
> to catch that, and `deploy.sh` records the previous tag so
> `bash rollback.sh` undoes it in seconds.
>
> If you want a human gate later, add a required reviewer to the `production`
> GitHub Environment. No workflow change is needed — GitHub will simply pause the
> `deploy` job until someone approves it.

Concurrency is grouped per environment with `cancel-in-progress: false`, so an
in-flight deploy is never interrupted; a second push queues.

---

## 5. Runbooks

### Roll back an environment

```bash
cd /opt/cocoper/prod                      # or /opt/cocoper/uat
cat .last-image-tag                       # what deploy.sh recorded
sudo bash rollback.sh                     # back to that tag
sudo bash rollback.sh sha-1a2b3c4         # or an explicit tag
docker images --format '{{.Repository}}:{{.Tag}}' | grep cocoper   # what's available
```

Takes seconds — no rebuild, it just rewrites `IMAGE_TAG` and re-creates the
containers.

**A rollback does not roll back the database.** Migrations already applied stay
applied. Each migration file runs in a single transaction
(`psql -1`), so a *failed* migration leaves no partial state, but a successful
one is permanent unless you restore a volume snapshot.

### Add a database migration

1. Create `db/migrate/NN_short_description.sql`, numbered above the highest
   existing file. Files are applied in lexical order.
2. Commit and push to `uat`. `deploy.sh` runs
   `docker compose --profile tools run --rm migrate`, which applies it and records
   the filename in the `schema_migrations` table.
3. Once accepted, merge to `main` — the same file is applied to production by the
   production deploy.

Rules:

- **Never edit an applied migration.** It is skipped forever by filename. Ship a
  new numbered file instead.
- Write idempotent DDL where practical (`IF NOT EXISTS`, `IF EXISTS`) — the whole
  file is wrapped in one transaction, but a retry after a partial failure is
  still easier to reason about.
- Note that `backend/src/config/db.ts` `initializeDatabase()` **also** runs a
  large block of idempotent DDL on every boot, before the server listens. That is
  legacy. New schema work belongs in `db/migrate/`, which runs first.

### Inspect a running environment

```bash
cd /opt/cocoper/uat
docker compose ps
docker compose logs -f backend
docker compose exec db psql -U postgres -d CoconutCocktailDB_UAT
docker compose exec backend node -e "console.log(process.env.DB_NAME, process.env.PORT)"
curl -k https://uat.cocoper.com/api/health
curl -k https://uat.cocoper.com/app-config.js
```

### Update the edge proxy config

`sync-edge.sh` promotes files from `nginx/available/` into `nginx/conf.d/`,
validates with `nginx -t` and **restores the previous configuration on failure**,
so a typo cannot take both environments offline. It also skips any vhost whose
certificate does not exist yet, which is what makes it safe before certbot has
run. CI calls it at the end of every deploy.

```bash
sudo bash /opt/cocoper/scripts/sync-edge.sh
```

### Renew certificates

Automatic — the host `certbot.timer` renews and
`/etc/letsencrypt/renewal-hooks/deploy/reload-cocoper-edge.sh` reloads the edge
container. Test with:

```bash
sudo certbot renew --dry-run
sudo certbot certificates
```

---

## 6. Things that will bite you

**Postgres must be 18.** `db/initial/backup.sql` was produced by pg_dump 18.3 and
opens with `\restrict …` / closes with `\unrestrict …`. Those are psql 18
meta-commands. Restoring into `postgres:16` or `:17` fails with
`invalid command \restrict` and leaves the database half-initialised. The pin
lives in `docker/compose/app.yml` and `docker/db/Dockerfile`.

**`backup.sql` must never enter an image.** It is real client data. `.dockerignore`
excludes the whole `db/` directory so it cannot be `COPY`ed by accident, and
`docker/db/Dockerfile` bakes no SQL — the dump reaches Postgres through a bind
mount onto `/docker-entrypoint-initdb.d/`. For the same reason that image is
never pushed to GHCR; compose uses the stock `postgres:18-alpine` tag directly.

**`docker-entrypoint-initdb.d` only runs against an empty data directory.** That
is deliberate — once a volume holds client data, editing `backup.sql` must not
silently re-seed it. Re-seeding is an explicit act via `seed-from-live.sh`.

**Compose reads the shell environment before `.env`.** If `DB_PASSWORD` (or any
other interpolated name) is exported on the host, it silently overrides the file
CI generated and the stack comes up with the wrong credentials. `deploy.sh`
`unset`s every interpolated name to prevent this. Locally, check with
`echo $DB_PASSWORD` if a value looks wrong — a developer machine with it exported
will reproduce the symptom.

**Upstreams are referenced through variables in `proxy_pass`.** With a literal
hostname, nginx resolves it while loading the config and **refuses to start** if
the container is missing (`host not found in upstream`) — which would take
uat.cocoper.com down every time production was mid-deploy. The variables plus the
`resolver 127.0.0.11` in `docker/edge/nginx/nginx.conf` defer resolution to
request time, so a missing backend degrades to a 502 for that vhost only. Do not
"simplify" this.

**`main.js` and `main.css` are not content-hashed.** `scripts/build.mjs` sets
esbuild `entryNames: '[name]'`, so every release overwrites the same filenames.
`docker/frontend/nginx.conf` therefore serves them with `Cache-Control: no-cache`
(ETag revalidation). Setting `immutable` or a long `max-age` would pin browsers to
a stale bundle for the duration of that max-age. If you switch to hashed names,
that file is where to move to long-lived caching.

**`client_max_body_size` is 20m for a reason.** Attachments are stored as base64
inside JSON request bodies and `backend/src/app.ts` sets
`express.json({ limit: '15mb' })`. The nginx default of 1m returns 413 before the
request reaches the API, which looks exactly like "uploads are broken".

**Timezone affects which day a shift belongs to.** `labour_attendance.attendance_date`
and several `created_at` columns default to `CURRENT_DATE`, which depends on the
session timezone. The stack defaults to `Europe/Madrid` because the production
dump header records CEST. Confirm this against the legacy server before cutover;
change it with the `TZ` environment variable, not by editing the compose file.

---

## 7. Local development

Unchanged from before:

```bash
npm install
cd backend && npm install && cd ..
npm run dev:all        # esbuild watch + tsx watch backend
```

`.env` keeps the local default `VITE_BASE_API_URL=http://localhost:4004/api`.
**Do not** set it to a relative `/api` — the esbuild dev server has no `/api`
proxy, so every request would 404. The container build writes its own `.env`;
this file is not used by Docker (`.dockerignore` excludes it).

To run the full containerised stack locally, see Phase 2 in §3.

---

## 8. Repository layout

```
docker/
├── backend/Dockerfile              node:22 multi-stage, tsc build, non-root
├── db/Dockerfile                   postgres:18 pin + healthcheck (local dev)
├── frontend/
│   ├── Dockerfile                  esbuild -> nginx:alpine
│   ├── docker-entrypoint.sh        writes /app-config.js from API_BASE_URL
│   └── nginx.conf                  static serving + cache policy
├── compose/
│   ├── app.yml                     THE stack, parameterised, both envs
│   ├── .env.prod.example           reference values for production
│   ├── .env.uat.example            reference values for uat
│   └── local.override.yml          local-only: build + publish on 127.0.0.1
├── edge/
│   ├── docker-compose.yml          nginx + certbot webroot, joins both networks
│   ├── docker-compose.local.yml    LOCAL ONLY: plain-HTTP edge on 127.0.0.1:8080
│   ├── nginx-local/
│   │   └── 00-local.conf           LOCAL ONLY: uat routing without TLS
│   └── nginx/
│       ├── nginx.conf              resolver, gzip, client_max_body_size
│       └── conf.d/
│           ├── 00-acme.conf        default_server: ACME + health, 444 otherwise
│           ├── 10-cocoper.conf     production vhost
│           └── 20-uat.conf         uat vhost
└── scripts/
    ├── bootstrap-server.sh         one-time: networks, dirs, TLS, renewal hook
    ├── deploy.sh                   per-env: pull -> migrate -> up --wait
    ├── rollback.sh                 per-env: pin a previous image tag
    ├── sync-edge.sh                validate-then-reload edge config
    └── seed-from-live.sh           production cutover re-seed

db/
├── initial/backup.sql              pg_dump 18 baseline (client data - private)
└── migrate/run-migrations.sh       applies NN_*.sql, tracks schema_migrations

.github/workflows/deploy.yml        resolve -> build -> deploy -> verify
```

Server layout:

```
/opt/cocoper/
├── prod/                           docker-compose.yml, .env, deploy.sh, db/
├── uat/                            docker-compose.yml, .env, deploy.sh, db/
├── edge/                           docker-compose.yml, nginx/, certbot/www/
├── scripts/                        bootstrap, sync-edge, seed-from-live
└── backups/                        volume snapshots from seed-from-live.sh
```
