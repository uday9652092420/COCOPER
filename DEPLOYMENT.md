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
        +-------------------v--------------------+
        |   HOST nginx 1.24 (systemd service)    |  already the TLS edge for
        |   routes by Host header, terminates    |  OTHER websites on this box
        |   TLS with /etc/letsencrypt certs      |  - cocoper vhosts are
        +-----+------------------------+---------+    strictly additive
              |                        |
  cocoper.com |                        | uat.cocoper.com
              |                        |
   127.0.0.1:8080 / :4004   127.0.0.1:8081 / :4014     loopback only
              |                        |
     +--------v-------+      +---------v--------+
     | cocoper-prod   |      | cocoper-uat      |   compose projects
     | frontend  :80  |      | frontend  :80    |   (published on 127.0.0.1)
     | backend  :4004 |      | backend  :4014   |
     | db       :5432 |      | db       :5432   |
     +----------------+      +------------------+
```

Design points worth understanding before changing anything:

**The host nginx is the edge, not a container.** This server already runs nginx
1.24 on `0.0.0.0:80/443` for other websites, so a containerised edge could never
bind those ports. The Cocoper vhosts (`docker/host-nginx/*.conf`) are installed
into `/etc/nginx/sites-available/` and are **strictly additive** — they declare no
`default_server` and modify no existing block, so the other websites cannot be
affected. The containers publish **loopback-only** ports, so they are unreachable
from the internet; the host nginx is the sole way in.

**Frontend, backend and Postgres are otherwise isolated per environment** —
separate compose projects, networks, containers, databases and volumes.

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
| `GHCR_USERNAME` | *(optional)* the GitHub login that **owns the server pull PAT**. Defaults to `maiprosoft` if unset. |

Set `GHCR_USERNAME` only if `maiprosoft` is an **organisation** and the server
pull PAT belongs to one of its members — in that case it must be the member's
personal login, because GHCR authenticates a token against a user account, not
an org. The build job uses the automatically provided `GITHUB_TOKEN` and
`github.actor`; it does not depend on this variable.

### 2.2 Repository secrets

| Name | Scope needed | Used by |
|---|---|---|
| `SERVER_SSH_KEY` | — | scp + ssh in the `deploy` job |
| `GHCR_READ_PAT` | `read:packages` only | `deploy` job — the server's `docker login` before `docker compose pull` |
| `GHCR_PAT` | `read:packages` | Optional fallback for server pulls when `GHCR_READ_PAT` is not set |

The build job pushes with `GITHUB_TOKEN` and `packages: write`; no personal
write token is needed. The server still needs a repository-scoped read token
because it pulls the private images outside the GitHub Actions runner.

Generate the SSH pair with:

```bash
ssh-keygen -t ed25519 -f cocoper_deploy -N '' -C "github-actions@cocoper"
ssh-copy-id -i cocoper_deploy.pub deploy@212.47.74.95   # append to authorized_keys
```

Create the server pull PAT at **Settings → Developer settings → Personal access
tokens → Tokens (classic)** with `read:packages`:

> Keep the server token read-only. `GHCR_READ_PAT` is written into
> `~/.docker/config.json` on your server
> (base64, not encrypted). If the server is compromised and that file holds a
> *write* token, an attacker can push a malicious image to
> `ghcr.io/maiprosoft/cocoper-backend:prod` and your next deploy ships it to live
> clients. A read-only token caps the damage at reading your images.

The package settings must grant this repository Actions access with write
permission for the build job. If these packages were created outside this
repository, open each package's **Package settings → Manage Actions access** and
grant `maiprosoft/cocoper` access. The workflow scopes `packages: write` to the
build job only.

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
| `FRONTEND_HOST_PORT` | `8080` |
| `DB_HOST_PORT` | *(optional)* `15443` — workflow defaults to this if unset (§5) |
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
| `FRONTEND_HOST_PORT` | `8081` |
| `DB_HOST_PORT` | *(optional)* `15442` — workflow defaults to this if unset (§5) |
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

**Troubleshooting `denied` during build login/push.** The build job uses the
repository's automatically provided `GITHUB_TOKEN`, so no PAT is involved.
Check that the repository Actions setting allows read and write permissions,
and that each private package grants this repository Actions access with write
permission under **Package settings → Manage Actions access**.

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
| `GHCR_READ_PAT` (or optional `GHCR_PAT`) is set as a **repository** secret, not an environment secret | The deploy script reads it before the environment matters. Environment-scoped secrets are invisible to it. |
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
- [ ] The **host nginx stays in place** — it already owns `0.0.0.0:80/443` for other websites and is the edge for this design. Confirm `systemctl is-active nginx` prints `active`. Do **not** stop or replace it.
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

### Existing UAT database migration

The UAT workflow stages and runs only SQL migrations in `db/migrate/`; it does
not run `db/deploy_fresh.sql`. For this change, push the application together
with `db/migrate/27_branch_attendance_geofence.sql` and
`db/migrate/28_labour_loading_amount_columns.sql` and
`db/migrate/29_labour_attendance_schema.sql` and
`db/migrate/30_startup_schema_compatibility.sql` and
`db/migrate/33_supplier_payment_number_organization_scope.sql` and
`db/migrate/34_customer_receipt_number_organization_scope.sql` and
`db/migrate/35_sales_order_approval_audit.sql` and
`db/migrate/36_supplier_code_organization_scope.sql` and
`db/migrate/37_direct_sale_item_stock_posting.sql` and
`db/migrate/38_customer_code_organization_scope.sql`. The migration
runner applies these files in lexical order, records each filename in `schema_migrations`, and
skips them on subsequent deployments. The workflow stages each runner file and
its shared SQL definition at `db/27_branch_attendance_geofence.sql` and
`db/28_labour_loading_amount_columns.sql`,
`db/29_labour_attendance_schema.sql`, and
`db/30_startup_schema_compatibility.sql`.

Before deploying, back up UAT and inspect assignment/attendance conflicts. The
migration aborts without changing historical attendance if existing
cross-organization `user_branches`, duplicate user-to-labour mappings, multiple
open attendance rows for one user/branch/date, or duplicate mapped attendance
rows are found. Do not resolve
those automatically; investigate and correct them with an approved data
procedure, then retry the deploy. These read-only preflight queries can be run
against the intended database before deployment:

```sql
-- User-to-branch assignments that cross organization boundaries.
SELECT ub.user_id, ub.branch_id, ou.organization_id AS user_organization_id,
       b.organization_id AS branch_organization_id,
       ub.organization_id AS assignment_organization_id
FROM user_branches ub
JOIN organization_users ou ON ou.id = ub.user_id
JOIN branches b ON b.id = ub.branch_id
WHERE (ub.organization_id IS NOT NULL AND ub.organization_id <> ou.organization_id)
   OR b.organization_id IS NULL
   OR b.organization_id <> ou.organization_id;

-- A labour record must not be assigned to multiple organization users.
SELECT labour_id, COUNT(*) AS user_count
FROM organization_users
WHERE labour_id IS NOT NULL
GROUP BY labour_id
HAVING COUNT(*) > 1;

-- More than one open attendance row for a user/branch/business date.
SELECT user_id, branch_id, attendance_date, COUNT(*) AS row_count
FROM mobile_labour_attendance
WHERE out_time IS NULL
GROUP BY user_id, branch_id, attendance_date
HAVING COUNT(*) > 1;

-- More than one mapped attendance row for a labour/branch/business date.
SELECT labour_id, branch_id, attendance_date, COUNT(*) AS row_count
FROM mobile_labour_attendance
WHERE labour_id IS NOT NULL
GROUP BY labour_id, branch_id, attendance_date
HAVING COUNT(*) > 1;

-- Duplicate values that can block migration 30 unique indexes.
SELECT LOWER(email) AS normalized_email, COUNT(*) AS row_count
FROM organizations
WHERE email IS NOT NULL
GROUP BY LOWER(email)
HAVING COUNT(*) > 1;

SELECT organization_id, code, COUNT(*) AS row_count
FROM customers
WHERE organization_id IS NOT NULL AND code IS NOT NULL
GROUP BY organization_id, code
HAVING COUNT(*) > 1;

SELECT organization_id, code, COUNT(*) AS row_count
FROM suppliers
WHERE organization_id IS NOT NULL AND code IS NOT NULL
GROUP BY organization_id, code
HAVING COUNT(*) > 1;

SELECT organization_id, COUNT(*) AS row_count
FROM roles
WHERE is_system_role = TRUE AND role_name = 'OWNER'
GROUP BY organization_id
HAVING COUNT(*) > 1;

SELECT LOWER(email) AS normalized_email, COUNT(*) AS row_count
FROM organization_users
WHERE email IS NOT NULL
GROUP BY LOWER(email)
HAVING COUNT(*) > 1;

SELECT source_id, item_id, stock_type, COUNT(*) AS row_count
FROM item_stock_ledger
GROUP BY source_id, item_id, stock_type
HAVING COUNT(*) > 1;

SELECT organization_id, receipt_no, COUNT(*) AS row_count
FROM customer_receipts
WHERE organization_id IS NOT NULL AND receipt_no IS NOT NULL
GROUP BY organization_id, receipt_no
HAVING COUNT(*) > 1;

SELECT organization_id, payment_number, COUNT(*) AS row_count
FROM supplier_payments
WHERE organization_id IS NOT NULL
GROUP BY organization_id, payment_number
HAVING COUNT(*) > 1;
```

Existing UAT installs must **never** run `db/deploy_fresh.sql`.

Migration 34 checks for duplicate `(organization_id, receipt_no)` groups and
aborts before dropping the legacy global constraint if any are found. Run the
read-only Customer Receipt duplicate query above against the intended database
before deployment, and review any results without deleting or renumbering
historical receipts. Deploy through the normal workflow so the migration is
recorded in `schema_migrations`; do not run it directly against UAT or
production outside the approved deployment process.

The migration is transaction-wrapped by `db/migrate/run-migrations.sh` and
tracked by filename. Rollback is not automatic: roll back application code
first, preserve any administrator-entered coordinates or labour mappings, and
use a separately reviewed reverse migration if removal is truly necessary.
Removing a migration's tracking row alone causes it to run again; it is not a
schema rollback.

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
# 1. build and start db, backend, frontend. The first build compiles native
#    bcrypt inside the backend image and takes several minutes. app.yml creates
#    the cocoper_uat_net network itself.
docker compose -f docker/compose/app.yml -f docker/compose/local.override.yml \
  --env-file docker/compose/.env.uat.example up -d --build

# 2. apply migrations - creates schema_migrations and reports 0 applied, since
#    db/migrate/ has no .sql files yet. This is the test that the runner works.
docker compose -f docker/compose/app.yml -f docker/compose/local.override.yml \
  --env-file docker/compose/.env.uat.example --profile tools run --rm migrate

# 3. start the local stand-in for the host nginx - THIS is the URL you browse to
docker compose -f docker/edge/docker-compose.local.yml up -d
```

**Use http://127.0.0.1:8080** — the local proxy doing exactly what the host nginx
does on the server: `/api/...` → backend, everything else → frontend.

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
```

### Phase 3 — CI

Push to `uat`. The run must go green through `resolve → build → deploy → verify`.
Check the images appear under the repository's **Packages**.

### Phase 4 — bootstrap the server

One-time, after CI has uploaded `/opt/cocoper` (the upload happens in the `deploy`
job's scp step, which runs *before* the part that can fail — so the files are
usually already there even after a failed run). **Run this before expecting a
deploy to succeed**: the containers come up fine without it, but nothing is
reachable until the vhosts and certificates exist.

```bash
ssh root@212.47.74.95

# gate: all three names must already resolve to this host
getent hosts cocoper.com www.cocoper.com uat.cocoper.com

export LETSENCRYPT_EMAIL=you@cocoper.com
sudo -E bash /opt/cocoper/scripts/bootstrap-server.sh
```

It verifies DNS, creates the directories and the ACME webroot, removes the
obsolete `cocoper-edge-nginx` container left by the pre-redesign attempt,
installs a **temporary** port-80 vhost serving only ACME challenges (the real
vhosts reference certificate files and nginx will not load a config with a
missing `ssl_certificate`), obtains **two** certificates (`cocoper.com` + `www`,
and `uat.cocoper.com` separately), then installs the real vhosts through
`sync-host-nginx.sh` behind an `nginx -t` gate and adds the renewal hook.

It never stops or rewrites the existing nginx configuration — other websites on
this box keep serving throughout. Safe to re-run; if certbot hits stale DNS just
wait for propagation and run it again.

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
| push to `main` (an accepted merge) | `production` | yes → cocoper.com |
| opening / updating a pull request | — | **nothing runs** |
| `workflow_dispatch` | branch you pick | yes |

There is deliberately **no `pull_request` trigger**. Promotion to production is
the *merge* — a push to `main` — and that is the only thing that deploys
cocoper.com. An earlier revision had a `pull_request` trigger, which deployed
production the moment a PR was opened *and* fired a second redundant production
deploy when the same PR was merged; both behaviours are gone.

> **Reading the Actions list.** A `pull_request` run is labelled with the PR's
> *head* branch, so it appears under `uat` even though it targets `main`. If you
> ever see an unexpected `uat`-labelled run, check its **Event** column before
> assuming someone pushed.

### Enforcing "only after the client accepts UAT"

The workflow cannot judge acceptance; that is a branch rule. Add one so nobody
can bypass UAT by pushing straight to `main`:

**Settings → Branches → Add branch ruleset** (or classic branch protection):

- Branch name pattern: `main`
- Require a pull request before merging: **on**, approvals required: **1**
- Optionally: require status checks to pass (the `verify` job)

With that rule, the only path to a production deploy is: push `uat` → client
tests uat.cocoper.com → open PR → approve → merge → production deploys.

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
- `backend/src/config/db.ts` `initializeDatabase()` now performs connectivity
  and required-column preflight only. Schema changes are applied by the
  migration runner before application startup. Migration 30 carries forward
  legacy compatibility DDL without repeating startup data backfills; migration
  09 owns the primary-user email backfill, and migration 12 owns the
  purchase-invoice outstanding-balance backfill.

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

### Database access for developers (pgAdmin over an SSH tunnel)

The `db` container publishes **`127.0.0.1:${DB_HOST_PORT}` → 5432** (uat `15442`,
prod `15443`). Loopback-only, so it is unreachable from the internet; a client
must already have SSH access to the host. The ports are not 5432/5433 because
other projects share this server.

**One-time, on the server** — a restricted account that can forward to those two
ports and nothing else:

```bash
useradd -m -s /usr/sbin/nologin cocoperdb
install -d -m 700 -o cocoperdb -g cocoperdb /home/cocoperdb/.ssh
cat > /home/cocoperdb/.ssh/authorized_keys <<'EOF'
no-pty,no-agent-forwarding,no-X11-forwarding,permitopen="127.0.0.1:15442",permitopen="127.0.0.1:15443" ssh-ed25519 AAAA...dev-pubkey... who@laptop
EOF
chmod 600 /home/cocoperdb/.ssh/authorized_keys
chown -R cocoperdb:cocoperdb /home/cocoperdb/.ssh
```

Rules that matter:

- **One `authorized_keys` line per developer**, each with a comment naming them,
  so one person leaving is a one-line revoke.
- Do **not** use the `restrict` keyword — it implies `no-port-forwarding` and
  breaks this. If you use it, append `,port-forwarding`.
- `permitopen` destinations must be written as `127.0.0.1:<port>`, matching what
  the client requests literally.
- Do not reuse another project's tunnel user; widening its `permitopen` list
  would let one key reach both projects' production databases.

**Production is live client data.** Create a read-only role and use it instead of
the `postgres` superuser:

```bash
docker exec -it cocoper-db-prod psql -U postgres -d CoconutCocktailDB <<'SQL'
CREATE ROLE cocoper_read LOGIN PASSWORD '<strong-password>';
GRANT CONNECT ON DATABASE "CoconutCocktailDB" TO cocoper_read;
GRANT USAGE ON SCHEMA public TO cocoper_read;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO cocoper_read;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO cocoper_read;
SQL
```

**Developer machine** — `~/.ssh/config` (`C:\Users\<you>\.ssh\config` on Windows):

```
Host cocoper-db
    HostName 212.47.74.95
    User cocoperdb
    IdentityFile ~/.ssh/cocoper_dev_key
    LocalForward 15442 127.0.0.1:15442
    LocalForward 15443 127.0.0.1:15443
    ExitOnForwardFailure yes
    ServerAliveInterval 30
    ServerAliveCountMax 3
```

`ExitOnForwardFailure yes` matters: without it, if the local port is already
taken ssh connects but forwards nothing, and pgAdmin reports a misleading
"connection refused".

```powershell
ssh -N cocoper-db                              # leave running
Test-NetConnection 127.0.0.1 -Port 15442       # second window
```

**pgAdmin** — register both inside your server group with **"Use SSH tunneling"
left OFF** (the tunnel is external, so pgAdmin connects plainly to loopback):

| Field | Cocoper UAT | Cocoper PROD |
|---|---|---|
| Host name/address | `127.0.0.1` | `127.0.0.1` |
| Port | `15442` | `15443` |
| Maintenance database | `CoconutCocktailDB_UAT` | `CoconutCocktailDB` |
| Username | `postgres` | `cocoper_read` |
| Password | the `uat` env's `DB_PASSWORD` | the role's password |
| SSL mode | `prefer` | `prefer` |

Two gotchas: GitHub **never reveals** a secret's value, so if `DB_PASSWORD` is
forgotten it cannot be read back. And because the volume is already initialised,
changing that secret alone does nothing — `POSTGRES_PASSWORD` is honoured only on
first init. To actually change it, run `ALTER ROLE postgres PASSWORD '<new>'`
inside the container, then update the secret and redeploy.

Without a tunnel, quick CLI access:

```bash
ssh root@212.47.74.95 "docker exec -it cocoper-db-uat psql -U postgres -d CoconutCocktailDB_UAT"
```

### Update the host nginx vhosts

`sync-host-nginx.sh` copies `/opt/cocoper/host-nginx/*.conf` into
`/etc/nginx/sites-available/`, symlinks them into `/etc/nginx/sites-enabled/`,
validates with `nginx -t` and reloads. On failure it removes **only its own
symlinks** and reloads back to the previous state, so a bad vhost can never take
the other websites on this box offline. CI calls it at the end of every deploy.

```bash
sudo bash /opt/cocoper/scripts/sync-host-nginx.sh
```

Vhosts whose certificate does not exist yet are **skipped**, not installed —
that is the normal state before bootstrap has issued certificates, and it is what
lets a deploy succeed before TLS exists. Once certificates are present the same
script installs them on the next deploy.

### Renew certificates

Automatic — the host `certbot.timer` renews and
`/etc/letsencrypt/renewal-hooks/deploy/reload-host-nginx.sh` reloads the host
nginx. Test with:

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

**The host nginx vhosts are additive — keep them that way.** They proxy to
`127.0.0.1:<port>` literals, so nginx needs no `resolver` and never fails to load
because a container is down (a missing backend is a 502 for that vhost only).
They declare no `default_server` and touch no existing block, which is what keeps
the other websites on this box safe. Do not "tidy" them into the existing
catch-all, and do not add `default_server` to a Cocoper block.

**nginx on this server is 1.24, so HTTP/2 uses the listen parameter**
(`listen 443 ssl http2;`), not the 1.25+ `http2 on;` directive. If the host nginx
is ever upgraded past 1.25 the old form still works but logs a deprecation
warning; that is the moment to switch.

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

Browser geolocation requires a secure context. When running locally, use the
`http://localhost:<port>` URL printed by the dev server on the same computer;
the `http://<LAN-IP>:<port>` URL is not trusted for location access. Other
devices on the LAN need the app served over HTTPS. Branch coordinates can also
be entered manually.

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
│   └── local.override.yml          local-only: build images from source
├── host-nginx/
│   ├── cocoper.conf                production vhost for the HOST nginx
│   └── uat.cocoper.conf            uat vhost for the HOST nginx
├── edge/                           LOCAL VALIDATION ONLY (server uses host nginx)
│   ├── docker-compose.local.yml    plain-HTTP stand-in edge on 127.0.0.1:8080
│   ├── nginx-local/
│   │   └── 00-local.conf           uat routing without TLS
│   └── nginx/
│       └── nginx.conf              resolver, gzip, client_max_body_size
└── scripts/
    ├── bootstrap-server.sh         one-time: dirs, ACME webroot, certs, vhosts
    ├── deploy.sh                   per-env: pull -> migrate -> up --wait
    ├── rollback.sh                 per-env: pin a previous image tag
    ├── sync-host-nginx.sh          validate-then-reload host nginx vhosts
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
├── host-nginx/                     vhosts uploaded by CI for the host nginx
├── scripts/                        bootstrap, sync-host-nginx, seed-from-live
└── backups/                        volume snapshots from seed-from-live.sh

/etc/nginx/sites-available/         cocoper.conf, uat.cocoper.conf (installed)
/etc/nginx/sites-enabled/           symlinks to the two files above
/var/www/cocoper-certbot/           ACME HTTP-01 webroot
```
