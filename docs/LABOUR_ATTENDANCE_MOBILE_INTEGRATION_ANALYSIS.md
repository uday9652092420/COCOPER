# Cocoper Labour Attendance: Mobile Integration Analysis

## Scope and key finding

This analysis follows the current web/backend source and the checked-in SQL scripts. No application code, API, or schema was changed.

There are two different attendance data paths:

1. **Web Labour Attendance / payment entry** uses `labour_attendance`. It records attendance/payment inputs against a labour-master name/ID and is managed in bulk by web users.
2. **Mobile check-in/out** uses `mobile_labour_attendance`. Its `user_id` is the authenticated `organization_users.id`; it does not use the `labours` table or `labour_id`.

The mobile check-in/out endpoints exist and are mounted. They do not currently enforce one check-in per day, map a login to a labour-master record, return only the current user's records, or provide a server-side today filter. `/api/mobile/bootstrap` returns the signed-in **organization user** profile and branch assignments; `/api/profile/me` also returns the authenticated user's organization profile. Neither maps that user to a `labours` record.

API URLs below include the `/api` prefix mounted in `backend/src/app.ts`. The base host comes from deployment configuration; the web client uses `src/config/api.ts`.

## 1. End-to-end implementation map

### Web Labour Attendance screen

`src/pages/transactions/LabourAttendancePage.tsx` loads labour master records and attendance rows in parallel:

```text
GET /api/labour-staff
GET /api/labour-attendance
```

It creates/edits/deletes attendance/payment records through `src/services/labourattendance.service.ts`. The web screen is a bulk attendance and overtime/payment entry grid; it is **not** a check-in/check-out screen.

The frontend service sends JSON and `getOrgHeader()` (Bearer token, and selected `x-organization-id` when set). `src/services/mobileattendance.service.ts` calls the web report endpoint `GET /api/labour-attendance/details`; this is a separate report-shaped read of mobile attendance data, not the mobile self-service API.

### Mobile check-in/out

```text
Flutter/mobile client
  -> POST /api/auth/login (client: "mobile")
  -> GET  /api/mobile/bootstrap
  -> GET  /api/mobile/labour-attendance
  -> POST /api/mobile/labour-attendance          (check-in)
  -> PATCH /api/mobile/labour-attendance/:id/checkout (check-out)
  -> POST /api/auth/logout
```

The backend routes are in `backend/src/modules/mobile/mobile.routes.ts`, mounted under `/mobile` by `backend/src/routes/index.ts`. The handlers are in `backend/src/modules/mobile/mobile.controller.ts`; SQL is in `backend/src/modules/mobile/mobileAttendance.repository.ts`; bootstrap query/business mapping is in `backend/src/modules/mobile/mobile.repository.ts` and `mobile.service.ts`.

### Auth and permission flow

- `POST /api/auth/login` is handled by `backend/src/modules/auth/auth.controller.ts` and `auth.service.ts`.
- A mobile organization-user login must submit `client: "mobile"` and have `mobile-app.login`. The login response returns both mobile capability booleans in `user`, sourced from that user's `user_permissions` rows and scoped to the user's organization. The check is permission-code based, not role-name based.
- Attendance routes use `requireModulePermission('mobile-app', 'labour-attendance')` and require **both** `mobile-app.login` and `mobile-app.labour-attendance` from current database rows. The mobile attendance requirement is not bypassed by the generic OWNER/super-admin permission bypass.
- `GET /api/mobile/bootstrap` re-reads both flags for the authenticated active organization user. It returns the booleans under `user` and denies bootstrap if `mobile_app_login` is false, so the same contract applies after app restart/session restoration.
- Tokens are signed HS256 tokens with an eight-hour expiry and are checked against `auth_sessions` by `verifyAuthToken()` in `backend/src/modules/auth/auth.token.ts` and `auth.session.ts`. Logout deletes the session.
- Permission capabilities and codes are declared in `backend/src/modules/users/permissions.ts`. The User Permission page saves selected **per-user** permission codes (`src/pages/masters/UserPermissionPage.tsx`), filtered by selected role/user; this is not role-based automatic inheritance.

## 2. API endpoint inventory

| Method and endpoint | Purpose / handler | Auth and headers | Parameters/body | Response |
|---|---|---|---|---|
| `POST /api/auth/login` | Login; `loginHandler` → `loginService` | No token; `Content-Type: application/json` | Body described in §3 | `200`: `{ success, message, user, token, tokenId, expiresAt }`; failure uses common error response |
| `POST /api/auth/logout` | Revoke current session; `logoutHandler` | `Authorization: Bearer <token>` | No body | `200`: `{ success: true, message: "Logout successful" }` |
| `GET /api/mobile/bootstrap` | Current organization-user profile, branch list, and current mobile capability booleans; `getMobileBootstrapHandler` | Valid Bearer token and current `mobile-app.login` | No query/body | `200`: bootstrap structure in §5, including booleans under `user` |
| `GET /api/profile/me` | Authenticated account profile; `getProfileHandler` | Valid Bearer token (handler verifies it) | No query/body | `200`: profile object with `id`, `username`, `full_name`, `role`, `organization_id`, `email`, `mobile_no`, `profile_picture`, `user_type`; not a labour-master profile |
| `GET /api/users/permission-options` | Permission screen options; `getPermissionOptionsHandler` | No route-level middleware shown | No query/body | `200`: `{ modules, actions, capabilities }`; capabilities include `mobile-app.labour-attendance` |
| `GET /api/users/:id/permissions` | Read selected user's permissions; `getUserPermissionsHandler` | No route-level middleware shown | Path user ID | `200`: `string[]` permission codes |
| `PUT /api/users/:id/permissions` | Replace selected user's permissions; `setUserPermissionsHandler` | No route-level middleware shown | Path user ID; body `{ "permissions": ["mobile-app.labour-attendance"] }` | `200`: updated `string[]` permission codes |
| `GET /api/mobile/labour-attendance` | List mobile attendance; `listMobileAttendanceHandler` | Bearer token; `x-branch-id` optional | No query/body; optional branch header | `200`: `{ success: true, data: MobileAttendanceRecord[] }`; returns all rows in the user's organization, optionally branch-filtered |
| `POST /api/mobile/labour-attendance` | Check-in; `createMobileAttendanceHandler` | Bearer token; required `x-branch-id`; JSON content type | Body `{ "labour_name": string }` | `201`: `{ success: true, data: MobileAttendanceRecord }` |
| `PATCH /api/mobile/labour-attendance/:id/checkout` | Check-out; `checkoutMobileAttendanceHandler` | Bearer token | Path `id` is attendance UUID; no body | `200`: `{ success: true, data: MobileAttendanceRecord }` |
| `GET /api/labour-attendance` | Web attendance/payment list; `listLabourAttendanceHandler` | Bearer token + `labour-attendance.read` (OWNER/super admin bypass); `x-organization-id` or query `organizationId` | Query `organizationId` optional to handler but ultimately required; no body | `200`: `{ success: true, data: [...] }`; combines web rows and mobile rows |
| `GET /api/labour-attendance/details` | Mobile attendance report rows; `listLabourAttendanceDetailsHandler` | Bearer token + `labour-attendance-report.read`; organization header or query; `x-branch-id` optional | Query `organizationId` optional to handler but ultimately required; optional branch header | `200`: `{ success: true, data: [...] }`; selected mobile rows projected into report fields |
| `POST /api/labour-attendance` | Web create (single or batch); `createLabourAttendanceHandler` | Bearer token + `labour-attendance.create`; organization header/query | Single payload or `{ "records": [payload, ...] }` | `201`: `{ success: true, data: [createdRow, ...] }` |
| `PUT /api/labour-attendance/:id` | Web edit; `updateLabourAttendanceHandler` | Bearer token + `labour-attendance.edit`; organization header/query | Path ID and one `LabourAttendancePayload` | `200`: `{ success: true, data: row }`; `404` if not found in organization |
| `PATCH /api/labour-attendance/group/:groupId/status` | Web payment group status; `updateLabourAttendanceGroupStatusHandler` | Bearer token + `labour-attendance.approve`; organization header/query | Body `{ "status": "Approved" }` or other value (other values become `"Draft"`) | `200`: `{ success: true, data: rows }` |
| `DELETE /api/labour-attendance/group/:groupId` | Delete web attendance/payment group; `deleteLabourAttendanceGroupHandler` | Bearer token + `labour-attendance.delete`; organization header/query | Path group ID; no body | `200`: `{ success: true, data: boolean }` |
| `DELETE /api/labour-attendance/:id` | Delete web attendance row; `deleteLabourAttendanceHandler` | Bearer token + `labour-attendance.delete`; organization header/query | Path ID; no body | `200`: `{ success: true }`; `404` if not found in organization |

The route definitions for the web endpoints are in `backend/src/modules/labour-attendance/labourAttendance.routes.ts`. The `/details` route is registered before other routes. Controller error responses in this module generally use `{ success: false, message }`; mobile/auth `AppError`s pass through `backend/src/middleware/errorHandler.ts` as `{ status: "error", message, details }`. The permission middleware returns `{ success: false, message }` with `401` or `403`.

### Adjacent web lookup endpoint used by attendance UI

`LabourAttendancePage.tsx` also calls `GET /api/labour-staff` through `src/services/labourstaffservices/labour.service.ts`. It requires organization scope (`x-organization-id` or `organizationId` query in the controller), returns `{ success: true, data: LabourStaff[] }`, and reads `labours`. The service has `GET /api/labour-staff/:id` as a single-record lookup. These are labour-master lookups, not attendance/check-in endpoints; neither establishes a relation to the authenticated organization user.

### Web create/update payload

`LabourAttendancePayload` in `backend/src/modules/labour-attendance/labourAttendance.types.ts`:

```json
{
  "labour_id": "LABOUR_MASTER_ID",
  "labour_name": "Labour name",
  "type": "Regular",
  "attendance_date": "YYYY-MM-DD",
  "shift": "Morning",
  "in_time": "09:00",
  "out_time": "18:00",
  "hours": 9,
  "morning_ot": 0,
  "evening_ot": 0,
  "ot_rate": 150,
  "loading_10_tons_amount": 0,
  "loading_20_tons_amount": 0,
  "payment_group_id": "optional-group-id"
}
```

This is the type contract, not full runtime validation. The create controller specifically requires non-empty `labour_name` and `attendance_date`; other values are passed through and repository defaults are applied for omitted optional values. `type` is `"Regular" | "Temporary"` and `shift` is `"Morning" | "Evening" | "Night" | "Both"` at the TypeScript type level.

## 3. Mobile login and permission behavior

### Login request

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{
  "email": "worker@example.com",
  "password": "user-supplied-password",
  "client": "mobile"
}
```

`client` can be `"web"` or `"mobile"` in the backend payload type; only the exact `"mobile"` value activates mobile login permission checking. For organization users the backend requires `user_permissions.permission_code = 'mobile-app.login'`. The selected role is not checked. Super-user login follows its separate credential path and is not eligible for mobile login because it has no organization-user capability rows.

Successful response shape (user keys are the backend's snake_case shape):

```json
{
  "success": true,
  "message": "Login successful",
  "user": {
    "id": "<organization_users.id>",
    "username": "worker@example.com",
    "full_name": "Worker Name",
    "role": "Labour",
    "is_super_admin": false,
    "organization_id": "<organization UUID>",
    "mobile_app_login": true,
    "mobile_app_labour_attendance": true
  },
  "token": "<signed bearer token>",
  "tokenId": "<session UUID>",
  "expiresAt": 1790000000
}
```

`expiresAt` is generated from the current epoch plus eight hours; the example value is illustrative. These two values are actual JSON booleans in successful mobile logins. Permission booleans are not included in the normal web login response. The JWT claim contains the permission list, but mobile route authorization and bootstrap read the current database permissions rather than trusting a stale claim.

Login failure when `mobile-app.login` is absent is `403`. A user with login enabled and attendance disabled can log in and use non-attendance mobile screens, while attendance APIs deny access. A user with attendance enabled but login disabled is denied mobile login. Both capabilities are independent user permission rows.

### Permission storage

The User Permission screen displays `Mobile App Labour Attendance`, whose permission code is exactly:

```text
mobile-app.labour-attendance
```

It is stored as a `user_permissions` row keyed by `user_id` and `permission_code`. The relevant table has unique `(user_id, permission_code)` and an FK to `organization_users(id)`. The UI `PUT /api/users/:id/permissions` saves selected codes. Note that `backend/src/modules/users/users.routes.ts` shows no route-level authentication/authorization middleware for that permission-management API; no global auth middleware is mounted in `backend/src/app.ts`. Deployment-level protection is not established by these source files.

## 4. Check-in implementation

### Request

```http
POST /api/mobile/labour-attendance
Authorization: Bearer <token>
x-branch-id: <assigned-active-branch UUID>
Content-Type: application/json
```

```json
{
  "labour_name": "Worker Name"
}
```

The only request-body field accepted by the handler is `labour_name` (extra fields are ignored). `x-branch-id` is mandatory and must match the UUID format accepted by `isUuid()`. `labour_name` is trimmed, required, and limited to 200 characters.

### Source behavior

`createMobileAttendanceHandler`:

1. Validates the token/session, takes the authenticated user ID from `claims.sub`.
2. Rejects super-admin accounts and claims with no organization ID.
3. Resolves `x-branch-id` through `user_branches` + `branches`, requiring the branch to belong to the user's organization and be active, and the organization user to be active.
4. Calls `createMobileAttendanceRepo(claims.sub, resolvedOrganizationId, resolvedBranchId, labourName)`.
5. The insert supplies only `labour_name`, `user_id`, `organization_id`, and `branch_id`. PostgreSQL generates `id`, `attendance_date` (`CURRENT_DATE`), and `in_time` (`CURRENT_TIMESTAMP`); `out_time` is null and `total_working_hours` is 0 by defaults.
6. The repository computes `is_working` as `out_time === null`.

Thus labour **user ID** comes from the token and cannot be changed by posting a different ID, but the labour **name** comes from the request body and is not verified against the user's profile or the labour master. The timestamp/date are database-server generated, not client supplied.

### Successful response shape

```json
{
  "success": true,
  "data": {
    "id": "<attendance UUID>",
    "labour_name": "Worker Name",
    "user_id": "<authenticated organization_users.id>",
    "attendance_date": "<database DATE serialized as JSON>",
    "in_time": "<database TIMESTAMPTZ serialized as JSON>",
    "out_time": null,
    "total_working_hours": 0,
    "organization_id": "<organization UUID>",
    "branch_id": "<assigned branch UUID>",
    "is_working": true
  }
}
```

The response contract comes from `MobileAttendanceRecord` and the `RETURNING` list in the repository. PostgreSQL `DATE`/`TIMESTAMPTZ` values are returned without explicit `TO_CHAR` formatting on this endpoint; the precise JSON representation depends on the database driver/session timezone serialization. Do not assume the report endpoint's formatted `HH:MM` values are returned here.

### Duplicate/day rules

No service-side query checks whether the user already has an open record or already checked in that day. The mobile table has no unique constraint for `(user_id, attendance_date)` or open check-ins. As written, multiple check-ins on the same day—and multiple simultaneous open records—are possible.

## 5. Check-out implementation

### Request

```http
PATCH /api/mobile/labour-attendance/<attendance UUID>/checkout
Authorization: Bearer <token>
```

No request body or branch header is used.

### Source behavior

`checkoutMobileAttendanceHandler` validates the path UUID, then `checkoutMobileAttendanceRepo` executes an update constrained by all of:

- `id = attendanceId`
- `user_id = claims.sub`
- `out_time IS NULL`

It sets `out_time = CURRENT_TIMESTAMP`, computes `total_working_hours` from database timestamps as rounded hours to two decimal places, and updates `updated_at = CURRENT_TIMESTAMP`. If no row matches, the handler returns `404` (`Open attendance record not found`). This prevents a second successful checkout of an already checked-out record and prevents a user from checking out another user's record.

There is no required same-day check, branch check, organization check, or check-in existence lookup beyond the matching open row. A prior-day open record can be checked out. Working time is calculated at checkout only; no live duration is returned while open.

### Successful response shape

```json
{
  "success": true,
  "data": {
    "id": "<same attendance UUID>",
    "labour_name": "Worker Name",
    "user_id": "<authenticated organization_users.id>",
    "attendance_date": "<same database DATE serialization>",
    "in_time": "<database TIMESTAMPTZ serialized as JSON>",
    "out_time": "<database TIMESTAMPTZ serialized as JSON>",
    "total_working_hours": 8.5,
    "organization_id": "<organization UUID>",
    "branch_id": "<branch UUID>",
    "is_working": false
  }
}
```

Multiple sessions per day are not blocked by the backend. Each check-in creates a separate row; check-out updates only the supplied open row belonging to that user.

## 6. Attendance reads and dashboard implications

`GET /api/mobile/labour-attendance` scopes rows by `claims.organizationId`, and optionally by `x-branch-id`. It validates an optional branch header against the caller's active assigned branch. It does **not** filter by `user_id` or today's date and accepts no query parameters. Consequently:

- The Flutter app can identify its own rows by matching `row.user_id` to `bootstrap.user.id`.
- Today's records must be filtered client-side from the returned `attendance_date`.
- The current API returns other users' attendance rows in the same organization/selected branch to this mobile client. Client-side filtering does not prevent that data from being exposed over the network.
- An organization-level response without `x-branch-id` includes all branches' rows.

The web's `GET /api/labour-attendance/details` is not a replacement self-service endpoint. It is guarded by `labour-attendance-report.read`, requires an organization scope, optionally filters by `x-branch-id`, and maps mobile rows to `{ id, labour_name, user_id, attendance_date, in_time, out_time, total_working_hours, is_working, organization_id, branch_id, source: "mobile" }`.

The general web `GET /api/labour-attendance` combines:

- `labour_attendance` rows (`source: "web"`, `branch_id: null`)
- `mobile_labour_attendance` rows (`source: "mobile"`, `labour_id: null`, `type: "Temporary"`, `shift: "Both"`, payment fields synthesized for reporting)

That combined list is a payroll/reporting compatibility projection. It is not the same response contract as the mobile self-service API.

## 7. Profile and identity mapping

### Existing mapping

`mobile_labour_attendance.user_id` references `organization_users.id`; the repository inserts the authenticated `claims.sub` into this column. `claims.sub` is created from the authenticated organization-user ID during login.

The `labours` table is a separate labour-master table. It has labour name/contact/status and organization fields, but there is no `organization_user_id`, user mapping table, or FK between `labours` and `organization_users`. The web payroll table's `labour_id` is text and is not declared as a DB foreign key in the checked-in attendance SQL.

### Profile retrieval

`GET /api/mobile/bootstrap` is the existing endpoint to retrieve the logged-in organization-user identity:

```json
{
  "success": true,
  "user": {
    "id": "<organization_users.id>",
    "username": "worker@example.com",
    "full_name": "Worker Name",
    "email": "worker@example.com",
    "role": "Labour",
    "mobile_app_login": true,
    "mobile_app_labour_attendance": true
  },
  "organization": {
    "id": "<organization UUID>",
    "organization_name": "Organization Name"
  },
  "branches": [
    {
      "id": "<assigned branch UUID>",
      "branch_code": "BR-1",
      "branch_name": "Main Branch",
      "status": "ACTIVE",
      "is_default": true
    }
  ],
  "default_branch_id": "<branch UUID or null>"
}
```

This endpoint requires a valid token, active organization user, and current `mobile-app.login`. It returns the organization-user profile and both current capability booleans, not a `labours` row. There is no dedicated endpoint to resolve the authenticated account to a labour-master profile.

## 8. Database mapping and constraints

| Table | Key columns / relations | Constraints and role |
|---|---|---|
| `mobile_labour_attendance` | `id UUID` PK; `labour_name`; `user_id UUID`; `attendance_date DATE`; `in_time`, `out_time TIMESTAMPTZ`; `total_working_hours NUMERIC(10,2)`; `organization_id UUID`; `branch_id UUID`; `created_at`, `updated_at TIMESTAMPTZ` | `user_id` FK → `organization_users(id)` `ON DELETE RESTRICT`; `organization_id` FK → `organizations(id)` `ON DELETE CASCADE`; `branch_id` FK → `branches(id)` `ON DELETE RESTRICT`. Indexes `(organization_id, branch_id, attendance_date)` and `(user_id, attendance_date)`. No unique attendance-per-day/open-row constraint. |
| `labour_attendance` | `id TEXT` PK; `labour_id TEXT`; `labour_name`; `attendance_date DATE`; `in_time`, `out_time` text; `hours`, `morning_ot`, `evening_ot`, `ot_hours`, rates/amounts; `organization_id UUID`; payment group/status/timestamps | `db/labour_attendance.sql` defines indexes on `attendance_date`, `labour_id`, `payment_group_id`; no unique constraint preventing repeated labour/date records. The backup dump has a `status` enum column and additional older attendance columns that are not in the current create script/repository select list (schema drift). |
| `labours` | `id TEXT` PK; `labour_name`; gender/contact/address; schedule/overtime/loading amounts; status; `organization_id UUID`; `created_at DATE` | Labour master used by the web screen. Organization index, plus name/status/contact indexes; no unique name constraint in the SQL and no FK to organization users. |
| `organization_users` | `id UUID` PK; separate `user_id UUID`; username/email/full_name/role/status; `organization_id UUID`; `branch_id`; created/updated/last login | Mobile attendance references `id`, not the separate `user_id` column. Organization FK and unique username; status check; index by organization/status/email/username. |
| `user_branches` | `id UUID` PK; `user_id`; `branch_id`; `is_default`; timestamps | FKs to `organization_users(id)` and `branches(id)`; unique `(user_id, branch_id)`; partial unique index allows at most one default branch per user. |
| `branches` | `id UUID` PK; `organization_id`; code/name/status/address/contact; timestamps | Organization FK and organization index. Mobile scope query additionally requires active branch, matching branch/org and active user. |
| `user_permissions` | `id UUID` PK; `user_id`; `permission_code`; `created_at` | FK to `organization_users(id)`; unique `(user_id, permission_code)`; index on user. Stores `mobile-app.labour-attendance`. |
| `auth_sessions` | `token_id`, `user_id`, `expires_at` (session table used by token verifier) | Login creates a session; token validation checks it; logout removes it. Not an attendance table. |

The mobile attendance table definition is in `db/mobile_labour_attendance.sql` and matches the table definition in `backup-2-10-2026.sql`. It defines `DEFAULT CURRENT_DATE` for date, `DEFAULT CURRENT_TIMESTAMP` for check-in and created/updated timestamps, and zero as the default duration. There are only PK/FK constraints; no database `CHECK` constraints for checkout order, duration, same-day attendance, or user/branch/org consistency as a composite key. The repository's branch resolver enforces the relevant user/branch/org combination at check-in time.

## 9. Flutter integration mapping and sample

### Recommended screen call sequence

1. Login with `client: "mobile"`. If the backend returns `403`, show the returned message and do not navigate to attendance. Do not infer access merely from role `"Labour"`.
2. Read `user.mobile_app_login` and `user.mobile_app_labour_attendance` from the login response; navigate to the attendance dashboard only when both are true. A login-only user may proceed to other mobile screens.
3. Store the token securely (secure storage recommended; no storage mechanism is dictated by the API).
4. Call `GET /api/mobile/bootstrap` with Bearer token on startup/session restoration. It returns the same current database-backed flags. Display `user.full_name`; if null/empty, use `user.username`. Use `default_branch_id` or require a branch selection from `branches`.
5. Call `GET /api/mobile/labour-attendance` with Bearer token and `x-branch-id`.
6. Filter by `user_id == bootstrap.user.id`, then by today's date. If one open record exists, show its `in_time`, disable check-in, enable check-out. If there is no open record, show check-in. If there are multiple open records, the backend's duplicate policy is missing; avoid silently choosing an arbitrary record.
7. Check in by POSTing `labour_name` and branch header. For the UI, use the bootstrap profile name, but be aware the backend accepts any body name and currently does not validate it against the authenticated profile.
8. Check out by PATCHing the created attendance `id`; update the local state from the response.
9. Logout using `POST /api/auth/logout`, then clear local token/profile state.

### Dart API sample

This sample uses `package:http/http.dart` and `dart:convert`; adapt `baseApiUrl` and transport/storage to the Flutter application's existing network layer. It reflects existing endpoints only.

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;

class CocoperMobileApi {
  CocoperMobileApi(this.baseApiUrl, {http.Client? client})
      : client = client ?? http.Client();

  final String baseApiUrl; // API base includes /api
  final http.Client client;

  Uri _uri(String path) => Uri.parse('$baseApiUrl$path');

  Map<String, String> _authHeaders(String token) => {
        'Authorization': 'Bearer $token',
        'Accept': 'application/json',
      };

  dynamic _decode(http.Response response) {
    final body = response.body.isEmpty ? null : jsonDecode(response.body);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = body is Map<String, dynamic>
          ? (body['message']?.toString() ?? 'Request failed')
          : 'Request failed (${response.statusCode})';
      throw Exception(message);
    }
    return body;
  }

  Future<Map<String, dynamic>> login({
    required String email,
    required String password,
  }) async {
    final response = await client.post(
      _uri('/auth/login'),
      headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
      body: jsonEncode({
        'email': email,
        'password': password,
        'client': 'mobile',
      }),
    );
    return _decode(response) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> fetchBootstrap(String token) async {
    final response = await client.get(
      _uri('/mobile/bootstrap'),
      headers: _authHeaders(token),
    );
    return _decode(response) as Map<String, dynamic>;
  }

  Future<List<Map<String, dynamic>>> fetchAttendance({
    required String token,
    required String branchId,
  }) async {
    final response = await client.get(
      _uri('/mobile/labour-attendance'),
      headers: {
        ..._authHeaders(token),
        'x-branch-id': branchId,
      },
    );
    final body = _decode(response) as Map<String, dynamic>;
    return (body['data'] as List<dynamic>)
        .cast<Map<String, dynamic>>();
  }

  Future<Map<String, dynamic>> checkIn({
    required String token,
    required String branchId,
    required String labourName,
  }) async {
    final response = await client.post(
      _uri('/mobile/labour-attendance'),
      headers: {
        ..._authHeaders(token),
        'Content-Type': 'application/json',
        'x-branch-id': branchId,
      },
      body: jsonEncode({'labour_name': labourName}),
    );
    return _decode(response) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> checkOut({
    required String token,
    required String attendanceId,
  }) async {
    final response = await client.patch(
      _uri('/mobile/labour-attendance/$attendanceId/checkout'),
      headers: _authHeaders(token),
    );
    return _decode(response) as Map<String, dynamic>;
  }

  Future<void> logout(String token) async {
    final response = await client.post(
      _uri('/auth/logout'),
      headers: _authHeaders(token),
    );
    _decode(response);
  }
}
```

For dashboard initialization, compare attendance `user_id` with the bootstrap `user.id`; the latter is `organization_users.id`. Be aware that `attendance_date` is an unformatted PostgreSQL `DATE` on the mobile endpoint; normalize date-only values consistently with the server's date/timezone policy rather than comparing a UTC timestamp's calendar day blindly.

## 10. Missing functionality and security/validation findings

### Gaps for the requested mobile workflow

1. **No labour-master identity mapping.** Attendance `user_id` maps to an organization account, not `labours.id`; the request's `labour_name` is free-form. The app cannot retrieve a corresponding labour-master record from the login token.
2. **No self-only attendance endpoint.** The list endpoint returns all organization (or branch) rows, rather than only the authenticated user's rows.
3. **No server-side today/current-state endpoint.** The list requires client-side date and user filtering.
4. **No duplicate check-in guard.** Multiple same-day or simultaneous open sessions can be inserted.
5. **No role-specific Labour check.** Login and attendance permission logic use permission codes, not a Labour role condition.
6. **No labour-master identity endpoint.** Bootstrap returns organization-user identity and capability flags, but no labour-master mapping.
7. **No explicit attendance status field** in `mobile_labour_attendance`; the API derives `is_working` from whether `out_time` is null. There is no absent/leave/approval state in this mobile table.
8. **No client-facing date/time normalization contract.** Mobile APIs return raw database date/timestamp values; unlike the web details query, they do not format time in `Asia/Kolkata`.

### Existing protections

- Signed bearer token, expiry, and active `auth_sessions` validation.
- Every mobile attendance route requires current database permissions `mobile-app.login` and `mobile-app.labour-attendance`, without a role-based bypass.
- Check-in `user_id` is assigned from token claims, not accepted from the body.
- Check-in organization is derived from the user's assigned branch, not from a client organization header/body field.
- Check-in branch must be UUID-valid, assigned to the caller, active, and part of the caller's organization; user must be active.
- Check-out is restricted by both record ID and authenticated user ID and only updates records with `out_time IS NULL`.
- DB foreign keys protect record references to user, organization, and branch.

### Risks to address before production self-service use

- `labour_name` can be forged or changed by altering the POST body. Although an attacker cannot set another `user_id`, records can show another person's name or a misleading display name. Server-side name resolution should come from an explicit user↔labour mapping, not client text.
- List responses expose every record in the caller's organization/selected branch. Filtering those rows in Flutter is a UI convenience, not authorization.
- Multiple open records are possible; checkout only targets the selected row and allows an old open row to be closed later.
- Check-out does not revalidate current branch assignment/active status or constrain the record to today; ownership is still checked by `user_id`.
- The web attendance controller accepts `organizationId` from the query string before the organization header, while `requireModulePermission` checks only `x-organization-id` against a non-super-admin token. The visible controller/middleware code therefore does not establish that query-string organization scope is bound to the token for these routes. Review this scoping path before exposing web attendance endpoints to untrusted clients.
- User permission management routes have no route-level auth middleware in the shown route file and no global auth middleware is mounted in `backend/src/app.ts`; protect administrative permission changes at the API/deployment boundary.

## Source files referenced

- Frontend screen/service: `src/pages/transactions/LabourAttendancePage.tsx`, `src/services/labourattendance.service.ts`, `src/services/mobileattendance.service.ts`
- Backend routes/controllers/repositories/types: `backend/src/modules/labour-attendance/*`, `backend/src/modules/mobile/*`
- Auth and authorization: `backend/src/modules/auth/*`, `backend/src/middleware/modulePermission.ts`, `backend/src/middleware/errorHandler.ts`
- Permissions and profile UI: `backend/src/modules/users/permissions.ts`, `backend/src/modules/users/users.routes.ts`, `backend/src/modules/users/users.repository.ts`, `src/pages/masters/UserPermissionPage.tsx`
- Labour master: `backend/src/modules/labourstaff/*`
- Route mount/API prefix: `backend/src/routes/index.ts`, `backend/src/app.ts`
- Schema: `db/mobile_labour_attendance.sql`, `db/labour_attendance.sql`, `db/labour_master.sql`, `db/organization_users.sql`, `db/user_branches.sql`, `db/user_access.sql`, `db/user_permissions.sql`
