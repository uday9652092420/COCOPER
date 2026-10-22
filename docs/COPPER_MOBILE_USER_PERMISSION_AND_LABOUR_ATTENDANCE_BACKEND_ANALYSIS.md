# COPPER Mobile Permissions and Labour Attendance: Backend Analysis

## Scope and evidence status

**Analysis only.** This document describes the current source tree and a read-only inspection of the configured database. No source code, API, schema, configuration, or existing documentation was changed for this analysis. Existing uncommitted backend changes in the working tree were preserved.

- **VERIFIED** means present in the source or schema examined.
- **NOT FOUND** means searched in the available backend sources and not implemented there.
- **UNKNOWN** means not established by the available source or the read-only checks.

### Important checkout-state note

The current checkout contains uncommitted backend edits to the auth and mobile permission flow. This document describes **current working-tree source**, not just committed `HEAD`. Comparing the tracked baseline with the current files shows that the working tree:

- adds mobile permission booleans to `client: "mobile"` organization-user login responses and `/mobile/bootstrap`, while preserving the prior Web login response shape;
- requires `mobile-app.login` when the request explicitly identifies as `client: "mobile"`; omitted or unknown client behavior is unchanged from the committed baseline;
- enforces both capabilities on mobile attendance operations, including for roles that otherwise have a generic permission bypass.
- adds authentication, `user-permission.edit` authorization, and target-organization validation to permission writes so callers cannot self-grant mobile capabilities; unrelated User Master routes and permission reads remain unguarded.

No additional implementation edits were made in this task.

## 1. Architecture overview

The backend is an Express application. `backend/src/app.ts` mounts the router tree at `/api`, then the not-found and error handlers. `backend/src/routes/index.ts` mounts:

- `/auth` → `backend/src/modules/auth/auth.routes.ts`
- `/mobile` → `backend/src/modules/mobile/mobile.routes.ts`
- `/users` → `backend/src/modules/users/users.routes.ts`
- `/profile` → `backend/src/modules/profile/profile.routes.ts`
- `/labour-attendance` → `backend/src/modules/labour-attendance/labourAttendance.routes.ts`
- `/labour-staff` → `backend/src/modules/labourstaff/labourstaff.routes.ts`

The backend uses SQL repositories with `pg` and PostgreSQL. There is no ORM model layer for these features. TypeScript interfaces describe response/payload shapes; SQL schema files and repository queries define persisted data.

**VERIFIED:** Web payroll attendance and mobile punch attendance are separate record systems:

- `labour_attendance` is the web attendance/overtime/payment-entry table.
- `mobile_labour_attendance` is the mobile check-in/out table.

The web attendance repository reads mobile records as a reporting/payment-compatible projection, but mobile punch operations themselves write/read `mobile_labour_attendance`.

## 2. User Permission module

### Web UI and permission codes

The page is `src/pages/masters/UserPermissionPage.tsx`. It loads roles, organization users, and available permission options. A selected role filters the visible user list; role selection does not make the selected user's permissions inherit from that role. The page retrieves permissions by selected user ID, stores the selected code list in local React state, and saves it through `setUserPermissions(selectedUserId, selectedCodes)`.

The capabilities come from `backend/src/modules/users/permissions.ts`:

| UI label | Exact permission code |
|---|---|
| Mobile App Login | `mobile-app.login` |
| Mobile App Labour Attendance | `mobile-app.labour-attendance` |

These are returned in the `capabilities` collection from `GET /api/users/permission-options`; they are separate from the regular module × action permission grid.

### Permission APIs

The routes in `backend/src/modules/users/users.routes.ts` are mounted at `/api/users`.

| Method and endpoint | Handler and behavior | Body / response |
|---|---|---|
| `GET /api/users` | `listUsersHandler`; resolves organization from `organizationId` query or `x-organization-id`, then lists users | Response is the returned user array |
| `GET /api/users/permission-options` | `getPermissionOptionsHandler` | Returns `{ "modules": [...], "actions": [...], "capabilities": [...] }` |
| `GET /api/users/:id/permissions` | `getUserPermissionsHandler` → `getUserPermissions` → `getUserPermissionsRepo` | Returns a `string[]` of permission codes |
| `PUT /api/users/:id/permissions` | `setUserPermissionsHandler` → `setUserPermissions` → `setUserPermissionsRepo` | Body `{ "permissions": ["mobile-app.login", "mobile-app.labour-attendance"] }`; returns the saved permission code array |

The web API client is `src/services/usersservices/users.service.ts`. `getUserPermissions` calls the GET endpoint; `setUserPermissions` sends the JSON body above. The User Permission page invokes the save from its `handleSave` method.

### Persistence, relationships, and defaults

**VERIFIED:** Both capability selections are persisted as rows in:

```text
user_permissions.user_id
user_permissions.permission_code
```

There are no dedicated `mobile_app_login` or `mobile_app_labour_attendance` database columns. A capability is enabled when the row for that exact code exists for the user; absent row means disabled.

The DDL is `db/user_permissions.sql`:

- `user_permissions.id` is the primary key.
- `user_id` is a foreign key to `organization_users(id)` with `ON DELETE CASCADE`.
- `(user_id, permission_code)` is unique.
- `idx_user_permissions_user` indexes `user_id`.
- There is no organization ID on `user_permissions`; the organization relationship is via `organization_users.organization_id`.

`organization_users.id` is the organization-user primary key. It has `organization_id` referencing `organizations(id)`. The `user_permissions.user_id` FK points to this `id`, not to the separate `organization_users.user_id` column.

`setUserPermissionsRepo` uses a transaction: it deletes all current permission rows for the provided user ID, inserts the supplied unique codes, commits, and then reads back the codes. The FK and unique key provide database integrity. The repository itself accepts a target user ID; the permission-write route now requires `user-permission.edit` and verifies that the active target user belongs to the caller's organization (superadmins must provide `x-organization-id`).

### Role and new-user behavior

- **VERIFIED:** Permission storage is per user, not automatically inherited from the user's role. Role selection on the web page is a user-list filter.
- **VERIFIED:** `createUser` calls `assignAllPermissionsRepo`, which grants every regular module/action code from `getAllPermissionCodes()`.
- **VERIFIED:** `getAllPermissionCodes()` iterates `PERMISSION_MODULES × PERMISSION_ACTIONS`. Mobile capabilities are not modules/actions in that list, so new users do not receive either mobile capability from this default assignment.
- **VERIFIED:** `getUserPermissionsRepo` has a special case for role `OWNER` that returns all regular module/action codes, not the separate mobile capabilities. As a result, this endpoint's OWNER special case does not represent mobile capability rows; the current mobile authorization code nevertheless checks the capability rows directly.
- Branch relationships exist separately through `user_branches`; permissions themselves are not branch-scoped.

### Did the Web UI persist permissions?

**VERIFIED from code:** The page sends the selected user ID and permission-code array to the PUT endpoint; the repository atomically writes exactly those codes for that user ID.

**VERIFIED from a read-only query against the configured database:** There are 9 active organization users across 5 organizations. Permission combinations found were:

| `mobile-app.login` | `mobile-app.labour-attendance` | Active users |
|---|---|---:|
| false | false | 6 |
| true | false | 1 |
| false | true | 2 |
| true | true | 0 |

One organization has more than one permission profile. The configured database currently has no active organization-user email duplicates. The query returned only counts; it did not print user IDs, organization IDs, credentials, or tokens.

**UNKNOWN:** The database inspection does not establish which specific user an administrator intended to configure because no target user was specified. It does establish that the distinct permission values are persisted as per-user code rows, including an attendance-only state.

## 3. Login and authentication

### Login route and flow

`POST /api/auth/login` is registered in `backend/src/modules/auth/auth.routes.ts`, handled by `loginHandler` in `auth.controller.ts`, and implemented by `loginService` in `auth.service.ts`.

Request type `LoginPayload` (`backend/src/modules/auth/auth.types.ts`):

```json
{
  "email": "user@example.com",
  "password": "<user-supplied password>",
  "client": "mobile"
}
```

`client` is optional and typed as `"web" | "mobile"`. Only an exact `"mobile"` value activates mobile login gating. The login route does not require an existing token.

Flow for organization users:

1. Normalize email to lowercase and verify non-empty email/password.
2. Look for an active super user first; for `client: "mobile"`, a valid super-user login is rejected.
3. Otherwise find an active organization user by email and verify the password using bcrypt.
4. For a mobile client, query the two current mobile flags using the selected `organization_users.id` and `organization_id`.
5. Require `mobile_app_login === true` before issuing a mobile session.
6. Update last login, construct user response, load the user's permission codes for JWT claims, sign the token, and create an `auth_sessions` row.

The user lookup in `findOrgUserByEmail` is by active email and uses `LIMIT 1`. The current database has no duplicate active emails, but `organization_users` defines a non-unique email index rather than a unique email constraint. If duplicate active email accounts are later allowed, login identity selection is potentially ambiguous.

### Current mobile login response

The handler returns:

```json
{
  "success": true,
  "message": "Login successful",
  "user": {
    "id": "<organization_users.id>",
    "username": "user@example.com",
    "full_name": "Display Name",
    "role": "Labour",
    "is_super_admin": false,
    "organization_id": "<organization UUID>",
    "mobile_app_login": true,
    "mobile_app_labour_attendance": true
  },
  "token": "<signed token>",
  "tokenId": "<session UUID>",
  "expiresAt": 1790000000
}
```

The identifiers, token, and expiry above are illustrative placeholders. Do not hardcode the sample booleans: actual values come from `user_permissions`.

**Current JSON paths for mobile logins:**

- User ID: `user.id`
- Username: `user.username`
- Full name: `user.full_name`
- Role: `user.role`
- Organization ID: `user.organization_id`
- Mobile App Login: `user.mobile_app_login`
- Mobile App Labour Attendance: `user.mobile_app_labour_attendance`

Both capability values are booleans from PostgreSQL `BOOL_OR(...)`, with `COALESCE(..., FALSE)`.

**Important client distinction:** `src/services/authservices/auth.service.ts` is the web client and sends `client: "web"`. Its local TypeScript response mapping currently does not include mobile fields. Flutter clients calling the backend with `client: "mobile"` receive the backend's mobile response fields; the web client mapping is not the Flutter contract.

### Committed baseline versus current working tree

**VERIFIED by comparing `HEAD` with the current uncommitted source:**

- At committed `HEAD`, the mobile login predicate checked whether either `mobile-app.login` **or** `mobile-app.labour-attendance` existed, and the response user object did not contain either boolean. This explains the original missing-field symptom in that baseline.
- The current working tree separately queries both flags and returns them under `user`; it requires `mobile-app.login` for mobile login.
- Because these changes are uncommitted, deployment behavior depends on whether this working-tree code is deployed.

The committed-baseline successful login response user shape was:

```json
{
  "success": true,
  "message": "Login successful",
  "user": {
    "id": "<user ID>",
    "username": "user@example.com",
    "full_name": "Display Name",
    "role": "Labour",
    "is_super_admin": false,
    "organization_id": "<organization UUID>"
  },
  "token": "<signed token>",
  "tokenId": "<session UUID>",
  "expiresAt": 1790000000
}
```

There were no `user.mobile_app_login` or `user.mobile_app_labour_attendance` paths in that response.

### Token/session behavior

`generateAuthToken` in `backend/src/modules/auth/auth.token.ts` creates an HS256-signed token with `sub`, `username`, `role`, `isSuperAdmin`, `organizationId`, `permissions`, `jti`, `iat`, and `exp`. The TTL is eight hours. `createAuthSession` stores token ID, user ID, and expiry in `auth_sessions`. `verifyAuthToken` verifies signature/expiry and checks that the session is still active.

The full permission-code list is placed inside the JWT's `permissions` claim for organization users. The two named booleans are part of the mobile login JSON `user` object; they are not separate root-level login fields.

Error handling goes through `backend/src/middleware/errorHandler.ts`:

- Missing credentials: `400`.
- Invalid credentials: `401`.
- Mobile login permission disabled: `403`, message `Mobile app access is not enabled for this user.`
- App errors are serialized as `{ "status": "error", "message": "...", "details": null }`.

## 4. Mobile bootstrap, profile, and session APIs

### `GET /api/mobile/bootstrap`

Route: `backend/src/modules/mobile/mobile.routes.ts`; handler: `getMobileBootstrapHandler`; service: `getMobileBootstrap`; repositories: `getMobileBootstrapRepo` and `getMobileAppPermissions`.

Request:

```http
GET /api/mobile/bootstrap
Authorization: Bearer [access-token]
```

The handler verifies the bearer token and active auth session, then passes only `claims.sub` into the bootstrap service. The repo fetches the active user and their organization/branch data by that user ID. The service gets the two permission values for that same user ID and the organization ID from the fetched user. The handler returns `403` if current `mobile_app_login` is false.

Successful response:

```json
{
  "success": true,
  "user": {
    "id": "<organization_users.id>",
    "username": "user@example.com",
    "full_name": "Display Name",
    "email": "user@example.com",
    "role": "Labour",
    "mobile_app_login": true,
    "mobile_app_labour_attendance": false
  },
  "organization": {
    "id": "<organization UUID>",
    "organization_name": "Example Organization"
  },
  "branches": [
    {
      "id": "<active assigned branch UUID>",
      "branch_code": "BR-01",
      "branch_name": "Main Branch",
      "status": "ACTIVE",
      "is_default": true
    }
  ],
  "default_branch_id": "<branch UUID or null>"
}
```

Branches are based on the authenticated user's `user_branches` assignments and active branches in that user's organization. Permissions are re-read from the database rather than derived from request-supplied user/org IDs or stale JWT booleans.

### Current-user profile

`GET /api/profile/me` is registered in `backend/src/modules/profile/profile.routes.ts`. `getProfileHandler` resolves identity from the verified bearer token and returns the account profile from `organization_users` for org users. It returns `id`, username, full name, role, org ID, email, mobile number, profile picture, and user type. It does **not** return either mobile capability boolean.

### Refresh and restoration

- **NOT FOUND:** No refresh-token endpoint or token-refresh route exists in `auth.routes.ts`.
- **VERIFIED:** Token restoration can be followed by `GET /api/mobile/bootstrap`; this retrieves current user flags and branches from the database. If mobile login access has been revoked, bootstrap returns `403`.
- **VERIFIED:** Login and bootstrap use the same boolean names and the same permission-source helper. Bootstrap and attendance route authorization re-read database flags so permission changes take effect for those operations even when the token itself remains valid.
- **VERIFIED:** Tokens expire after eight hours. `POST /api/auth/logout` revokes the auth session using the bearer token; the successful response is `{ "success": true, "message": "Logout successful" }`.
- **UNKNOWN:** No Flutter token-refresh or session-restoration implementation is included in this repository.

### User permission administration APIs and exposure

The `PUT /users/:id/permissions` route now requires a valid session, `user-permission.edit` (or the existing privileged-role bypass), and an active target in the caller's organization. The `/users` list, detail/create/update/delete, permission-options, and per-user permission-read routes still attach no route-level authentication or authorization. Permission writes therefore cannot be used anonymously to self-grant mobile capabilities, but User Master and permission-read exposure remains a separate pre-existing security gap.

## 5. Labour Attendance architecture

### Web payroll/payment attendance

Frontend: `src/pages/transactions/LabourAttendancePage.tsx`; API service: `src/services/labourattendance.service.ts`; routes/controller/repository/types: `backend/src/modules/labour-attendance/`.

The web screen loads labour-master rows and web attendance rows. It supports attendance/payment entry, overtime and loading amounts, grouped payment status, edit/delete, and report display. Its route permission codes include `labour-attendance.read/create/edit/delete/approve`; the details report route uses `labour-attendance-report.read`.

Web endpoint inventory:

| Method and endpoint | Purpose; controller method | Scope / body summary |
|---|---|---|
| `GET /api/labour-attendance` | `listLabourAttendanceHandler` | Requires org ID from `organizationId` query or `x-organization-id`; combines web records and mobile attendance projection |
| `GET /api/labour-attendance/details` | `listLabourAttendanceDetailsHandler` | Requires org ID; optional `x-branch-id`; returns mobile attendance report projection |
| `POST /api/labour-attendance` | `createLabourAttendanceHandler` | Single attendance payload or `{ "records": [...] }`; controller requires `labour_name` and `attendance_date` |
| `PUT /api/labour-attendance/:id` | `updateLabourAttendanceHandler` | Updates payroll attendance payload for org-scoped ID |
| `PATCH /api/labour-attendance/group/:groupId/status` | `updateLabourAttendanceGroupStatusHandler` | Body `{ "status": "Approved" }`; any non-Approved input is normalized to `"Draft"` |
| `DELETE /api/labour-attendance/group/:groupId` | `deleteLabourAttendanceGroupHandler` | Deletes a payment group (or row with matching ID when group is null) |
| `DELETE /api/labour-attendance/:id` | `deleteLabourAttendanceHandler` | Deletes one org-scoped payroll attendance row |

The payroll payload is defined by `LabourAttendancePayload` in `labourAttendance.types.ts`. It has `labour_id`, `labour_name`, `type`, `attendance_date`, `shift`, optional `in_time`, `out_time`, `hours`, overtime fields, loading amounts, and `payment_group_id`. The repository calculates `ot_hours = morning_ot + evening_ot` and `total_ot_amount = ot_hours * ot_rate + loading_10_tons_amount + loading_20_tons_amount`. Its default web times are `"09:00"` and `"18:00"` strings; this is not a mobile punch clock.

### Mobile punch attendance

Routes in `backend/src/modules/mobile/mobile.routes.ts`:

| Method and endpoint | Handler | Behavior |
|---|---|---|
| `GET /api/mobile/labour-attendance` | `listMobileAttendanceHandler` | Lists mobile attendance for the user's organization, optionally filtered by `x-branch-id` |
| `POST /api/mobile/labour-attendance` | `createMobileAttendanceHandler` | Creates a mobile check-in |
| `PATCH /api/mobile/labour-attendance/:id/checkout` | `checkoutMobileAttendanceHandler` | Closes an open attendance record owned by the authenticated user |

There is **no** dedicated current-day or current-user attendance API. The GET list takes no query parameters and returns organization-wide rows (optionally branch-filtered), so filtering client-side does not protect other users' rows from being returned.

Check-in request:

```http
POST /api/mobile/labour-attendance
Authorization: Bearer [access-token]
x-branch-id: <assigned active branch UUID>
Content-Type: application/json
```

```json
{ "labour_name": "Name stored on this attendance row" }
```

`createMobileAttendanceHandler` obtains `user_id` from `claims.sub`; it does not accept a `user_id` or `labour_id` from the request. It validates a non-empty `labour_name` of at most 200 characters and a valid branch UUID. The repository inserts `labour_name`, authenticated user ID, org ID, and validated branch ID. The database generates `attendance_date` with `CURRENT_DATE` and `in_time` with `CURRENT_TIMESTAMP`; the client does not supply these timestamps.

Checkout request:

```http
PATCH /api/mobile/labour-attendance/<attendance UUID>/checkout
Authorization: Bearer [access-token]
```

No body. The repository updates only when `id` matches, `user_id = claims.sub`, and `out_time IS NULL`. It sets `out_time = CURRENT_TIMESTAMP`, computes `total_working_hours` as elapsed database time in hours rounded to two decimals, and sets `updated_at` to the current database timestamp. A missing/non-open/not-owned row returns `404`.

The mobile record type contains `id`, `labour_name`, `user_id`, `attendance_date`, `in_time`, `out_time`, `total_working_hours`, `is_working`, `organization_id`, and `branch_id`. `is_working` is derived as `out_time === null`; there is no stored attendance-status column in the mobile table.

The current response envelopes are:

```json
{
  "success": true,
  "data": [
    {
      "id": "<attendance UUID>",
      "labour_name": "Name stored on this row",
      "user_id": "<organization_users.id>",
      "attendance_date": "<database DATE JSON value>",
      "in_time": "<database TIMESTAMPTZ JSON value>",
      "out_time": null,
      "total_working_hours": 0,
      "organization_id": "<organization UUID>",
      "branch_id": "<branch UUID>",
      "is_working": true
    }
  ]
}
```

This is the list response shape; the check-in and check-out responses use the same row shape in a single `data` object rather than an array. The repository does not explicitly format mobile timestamps as local clock strings.

### Existing mobile authorization and validation

`requireModulePermission('mobile-app', 'labour-attendance')` protects all three attendance routes. In the current working tree it reads current permission rows for the token user and token organization and requires **both** `mobile-app.login` and `mobile-app.labour-attendance`. This mobile-specific check is made before the middleware's normal OWNER/super-admin bypass. The mobile handlers additionally reject super-admin accounts for list and check-in.

Check-in branch validation uses `resolveAssignedBranchRepo`: branch assignment must exist for the token user; branch must be active and in the user's organization; the organization user must be active. The organization and branch stored in the attendance row come from this resolved database record, not from client-provided IDs.

Checkout checks attendance-row ownership by user ID, but does not check current branch assignment, current organization status, or same-day date.

## 6. Database structures and employee mapping

### Permission tables

| Table | Relevant fields | Relationship |
|---|---|---|
| `organization_users` | `id` UUID PK, `organization_id`, username/email/full_name/role/status; also has a separate `user_id` column | `organization_id` → organization; mobile JWT subject is `id` |
| `user_permissions` | `id` UUID PK, `user_id`, `permission_code`, `created_at` | `user_id` → `organization_users.id`; code row presence is enabled state |
| `user_branches` | `user_id`, `branch_id`, `is_default` | maps users to branches, independent of permissions |

### Attendance tables

| Table | Main fields | Purpose and relation |
|---|---|---|
| `labour_attendance` | `id TEXT` PK; `labour_id TEXT`; `labour_name`; `attendance_date DATE`; string `in_time/out_time`; hours/OT/loading/payment columns; nullable `organization_id` | Web payroll/attendance entry. No declared labour-master FK in `db/labour_attendance.sql`; no unique constraint on labour/date. |
| `mobile_labour_attendance` | `id UUID` PK; `labour_name VARCHAR(200)`; `user_id UUID`; `attendance_date DATE`; `in_time/out_time TIMESTAMPTZ`; `total_working_hours NUMERIC(10,2)`; `organization_id UUID`; `branch_id UUID`; created/updated timestamps | Mobile punch record. `user_id` FK to organization user, organization and branch FKs. Indexes on `(organization_id, branch_id, attendance_date)` and `(user_id, attendance_date)`. No per-day/open-session unique constraint. |
| `labours` | `id TEXT` PK; labour name, gender, contact, address, schedule, OT/loading rates, status, org ID, created date | Labour master used by web payroll entry. No organization-user foreign key or mapping field in the checked-in schema. |

### User-to-labour mapping

**NOT FOUND:** There is no mapping table or FK from `organization_users` to `labours`. `mobile_labour_attendance.user_id` points to the account, while `labour_attendance.labour_id` is text and has no declared FK in its SQL definition. Mobile check-in stores `labour_name` from the POST body without resolving it from the authenticated profile or labour master.

The token reliably identifies one `organization_users.id`, but the backend cannot infer a matching labour-master record from the source schema. Do not use display name, username, or email as an implicit employee key.

## 7. Current business rules versus requested navigation

The rule currently implemented in the working tree is:

| Mobile App Login | Mobile App Labour Attendance | Backend result |
|---|---|---|
| enabled | enabled | Login permitted; attendance APIs permitted |
| enabled | disabled | Login permitted; attendance APIs denied |
| disabled | enabled | Login denied; attendance APIs denied |
| disabled | disabled | Login denied; attendance APIs denied |

The backend returns both flags at login and bootstrap so Flutter can choose a dashboard. Server-side route middleware remains authoritative; changing client navigation alone is not authorization.

**NOT FOUND:** The Cocoper web backend does not implement a Flutter dashboard redirect. Redirecting users with both flags to the Labour Attendance dashboard and login-only users to the normal dashboard is client-side navigation logic.

## 8. Security findings

### Verified safeguards

- Mobile login checks current `mobile-app.login` permission for the active organization user.
- Login and bootstrap flags are loaded by exact organization user ID and organization ID.
- Bootstrap identity is selected from token `sub`; caller cannot supply another user ID.
- Mobile attendance operations require both mobile capabilities in the current database.
- Check-in user, organization, and branch values come from token/validated branch assignment, not user ID/org ID body values.
- Check-out updates only a record owned by the authenticated user and only while open.
- Password hash is selected internally for authentication and is not returned in the login response. Login logs user ID, username, and token ID but not password or token value.

### Gaps and unknowns

1. **Remaining User Master authorization — VERIFIED GAP IN ROUTING:** the permission-write route is now authenticated, permission-checked, and target-organization-scoped. Other User Master routes and the per-user permission-read route remain unguarded, exposing user data and CRUD operations; resolve these separately without broadening the mobile fix.
2. **Attendance history confidentiality — VERIFIED GAP:** mobile GET filters by organization and optional branch but not current user ID. It can return other users' names and attendance rows within that scope.
3. **Client-controlled attendance name — VERIFIED GAP:** check-in name is accepted from the request body, not derived from a verified profile or labour mapping.
4. **Duplicate punch-in — VERIFIED GAP:** no query or database constraint prevents multiple check-ins per day or multiple open records.
5. **Role semantics — VERIFIED:** Neither mobile capability is inferred from role name. The current mobile-specific middleware requires explicit permission rows even for OWNER/super-admin; login rejects mobile super-user login.
6. **Organization and email ambiguity — VERIFIED source condition / UNKNOWN actual risk:** email lookup has no unique email constraint and uses `LIMIT 1`. Current configured DB query found zero duplicate active email groups, but future duplicates could make login account selection ambiguous.
7. **Permission freshness — VERIFIED:** mobile attendance authorization and bootstrap re-read DB flags. The JWT also contains a permissions list that can become stale, but those mobile endpoints do not use that JWT list for the two capability decisions.
8. **Web attendance organization-scope mismatch — VERIFIED IN SOURCE:** The `labour-attendance` controller accepts `organizationId` query first, then the `x-organization-id` header. The generic permission middleware only compares `x-organization-id` with the token organization; it does not inspect the query parameter. A non-super user with the module permission can submit an organization ID in the query while omitting the header, and the source does not bind that query scope to the token organization. Review this before relying on the web attendance APIs for tenant isolation.

## 9. API integration matrix

| Requirement | Existing API | Exists? | Permission enforced? | Flutter integration status |
|---|---|---:|---|---|
| Mobile login | `POST /api/auth/login` with `client: "mobile"` | Yes | Requires `mobile-app.login` in current source | Use response `user.mobile_app_login` and `user.mobile_app_labour_attendance` |
| Mobile permission retrieval | Login response; `GET /api/mobile/bootstrap` | Yes | Login requires login flag; bootstrap requires valid active token and current login flag | Current working tree returns both bools under `user` |
| Bootstrap permissions | `GET /api/mobile/bootstrap` | Yes | Bearer/session check; denies if login flag false | Call after login and on session restoration |
| Current-day attendance | None | **No** | N/A | Existing list requires client-side filter and exposes scoped rows |
| Employee check-in | `POST /api/mobile/labour-attendance` | Yes | Both mobile flags | `labour_name` body and assigned `x-branch-id`; server timestamps |
| Employee check-out | `PATCH /api/mobile/labour-attendance/:id/checkout` | Yes | Both mobile flags; record owner + open status | Use returned attendance UUID |
| Attendance history | `GET /api/mobile/labour-attendance` | Yes | Both mobile flags; organization/optional branch only | Not self-only; avoid treating client filter as security |
| User-to-labour mapping | None found | **No** | N/A | No reliable labour-master ID/profile lookup from token |
| Permission save/read | `GET/PUT /api/users/:id/permissions` | Yes | PUT requires `user-permission.edit` and target-organization match; GET remains unguarded | Web permission writes send bearer and organization headers; secure reads separately |
| Token refresh | None found | **No** | N/A | Token expires in 8 hours; bootstrap is a current permission/profile reload, not refresh |

## 10. Flutter integration contract (existing APIs only)

1. Call login with `client: "mobile"`.
2. If login returns `403`, do not establish a mobile session. If successful:
   - `mobile_app_login == false` is not expected in a successful mobile login (server denies it).
   - If both flags are true, route to the Labour Attendance dashboard.
   - If login is true and attendance false, route to the normal dashboard.
3. Store the token using the mobile app's secure storage. Do not log it.
4. On app restart/session restoration, call `GET /api/mobile/bootstrap` with the stored session credential. Use its refreshed booleans and profile; if `403`, clear/disable the mobile session and return to login.
5. For attendance calls, send the stored bearer credential in the `Authorization` header. Check-in also requires `x-branch-id`; use an active branch from bootstrap.
6. Check-in request body currently requires only `{ "labour_name": "<string>" }`; this name is not authenticated employee identity.
7. Check attendance list with branch and client-filter `user_id` to display current user's records, but be aware the network response includes other users in scope.
8. Checkout path uses the attendance record UUID. Successful checkout returns the updated row with server-generated checkout time and hours.
9. There is no refresh-token endpoint. Call `POST /api/auth/logout` with the stored bearer credential, then clear local token state.

Example flag selection after a successful login:

```text
if user.mobile_app_login && user.mobile_app_labour_attendance:
    open Labour Attendance dashboard
else if user.mobile_app_login:
    open normal mobile dashboard
else:
    reject / return to login
```

This is a client navigation recommendation. Backend enforcement is already applied to login and attendance endpoints as described above.

## 11. Recommended changes (not existing functionality)

The following are recommendations only; they have not been implemented by this analysis:

1. Add authentication, authorization, and organization scoping to User Permission assignment/retrieval and the remaining User Master routes.
2. Add an explicit organization-user ↔ labour-master mapping if the product requires employee identity; resolve the name/ID server-side rather than accepting `labour_name` as identity.
3. Add a self-only attendance-state/history endpoint that filters by token user ID, date, and organization on the server.
4. Enforce duplicate open/same-day punch rules in a transaction and, if appropriate, with a database uniqueness constraint/partial unique index.
5. Specify timezone/date serialization for mobile attendance responses.
6. Define policy for already issued sessions after login permission is revoked. Current bootstrap and attendance requests enforce current flags; other token consumers may follow their own route checks.
7. If email remains the login key, define and enforce its uniqueness semantics or use another unambiguous account identifier.

## 12. Relevant source and schema map

- User permission UI: `src/pages/masters/UserPermissionPage.tsx`
- User permission web API client: `src/services/usersservices/users.service.ts`
- Permission definitions: `backend/src/modules/users/permissions.ts`
- Permission routes/controller/service/repository: `backend/src/modules/users/users.routes.ts`, `users.controller.ts`, `users.service.ts`, `users.repository.ts`
- Login route/controller/service/repository/types: `backend/src/modules/auth/auth.routes.ts`, `auth.controller.ts`, `auth.service.ts`, `auth.repository.ts`, `auth.types.ts`
- JWT/session: `backend/src/modules/auth/auth.token.ts`, `auth.session.ts`
- Mobile routes/controller/service/repositories/types: `backend/src/modules/mobile/mobile.routes.ts`, `mobile.controller.ts`, `mobile.service.ts`, `mobile.repository.ts`, `mobileAttendance.repository.ts`, `mobile.types.ts`, `mobileAttendance.types.ts`
- Permission middleware: `backend/src/middleware/modulePermission.ts`
- Profile route/controller/repository: `backend/src/modules/profile/profile.routes.ts`, `profile.controller.ts`, `profile.repository.ts`
- Web attendance routes/controller/repository/types: `backend/src/modules/labour-attendance/labourAttendance.routes.ts`, `labourAttendance.controller.ts`, `labourAttendance.repository.ts`, `labourAttendance.types.ts`
- Labour master routes and data: `backend/src/modules/labourstaff/`, `db/labour_master.sql`
- Permission schema: `db/user_permissions.sql`, `db/organization_users.sql`, `db/user_branches.sql`
- Attendance schema: `db/labour_attendance.sql`, `db/mobile_labour_attendance.sql`

## 13. Validation performed

- **VERIFIED:** Inspected current source for auth, user permissions, bootstrap, middleware, mobile attendance, web attendance, profile, and relevant schema.
- **VERIFIED:** Read-only database aggregate found 9 active organization users with the permission combinations shown above, across 5 organizations; one organization has multiple combinations. No active duplicate email groups were found.
- **NOT TESTED:** Authenticated HTTP login/bootstrap/check-in calls were not executed. No test credentials were supplied; no database rows were modified.
- No source, database schema, APIs, runtime configuration, or prior documentation were modified as part of this analysis.
