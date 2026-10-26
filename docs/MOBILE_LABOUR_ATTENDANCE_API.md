# Mobile Labour Attendance API

All endpoints are under `/api/mobile`. Requests require:

```http
Authorization: Bearer <session-token>
Content-Type: application/json
```

Use `Authorization: Bearer <access-token>`; `******` in the header example
above is a redaction placeholder, not a literal value. The token must belong to
an active organization user with at least one mobile capability:
`mobile-app.login` or `mobile-app.labour-attendance`. The login capability
allows access to the mobile app without granting attendance. The attendance
capability independently allows access to attendance and does not require the
login capability. Attendance requests use the required `x-branch-id` header,
except `GET /attendance-branches`, which returns only the caller's assigned
active branches. The server validates the branch against the authenticated
user's organization and `user_branches` assignment on every attendance request.

An optional user-to-labour mapping may be retained as attendance metadata, but
it is not required to grant mobile attendance access. User Master does not
create or edit this mapping. Do not send `user_id`, `organization_id`,
`labour_id`, labour name, branch coordinates, or geofence radius as
authoritative identity/configuration.
The server resolves the user and labour from the authenticated session and
database. A client-supplied branch ID is only a selection; it must be assigned
and active.

## Assigned attendance branches

```http
GET /api/mobile/attendance-branches
```

Returns the active assigned branch configurations, sorted with the default
branch first and then by name. Multiple assignments are supported. The client
must let the user choose an assigned branch if there is no default and must not
select an arbitrary branch.

```json
{
  "success": true,
  "data": [{
    "organization_id": "organization-uuid",
    "branch_id": "branch-uuid",
    "branch_name": "Warangal Branch",
    "latitude": 17.385,
    "longitude": 78.4867,
    "attendance_radius_meters": 100,
    "attendance_geofence_enabled": true,
    "is_default": true
  }]
}
```

## Today's status

```http
GET /api/mobile/labour-attendance/today
x-branch-id: <assigned-active-branch-uuid>
```

Returns the authenticated user's status for the selected branch and database
`CURRENT_DATE` business date. The business date and timestamp defaults use the
PostgreSQL session's configured date/time zone.

No attendance:

```json
{
  "success": true,
  "data": {
    "branch_id": "branch-uuid",
    "branch_geofence": {
      "enabled": true,
      "latitude": 12.3456,
      "longitude": 78.9012,
      "radius_meters": 100
    },
    "business_date": "2026-10-23",
    "status": "NOT_CHECKED_IN",
    "attendance": null
  }
}
```

`branch_geofence` is read from the same active, assigned branch authorized for
the request. The mobile response maps the persisted branch latitude, longitude,
`attendance_radius_meters`, and `attendance_geofence_enabled` fields to
`latitude`, `longitude`, `radius_meters`, and `enabled`; no coordinates or
radius are inferred or fabricated. The example values are illustrative only.
An unconfigured branch can return `null` coordinates with `enabled: false`.
Check-in and check-out reject disabled geofences, and an enabled geofence with
invalid persisted settings returns `409 BRANCH_GEOFENCE_NOT_CONFIGURED`.

After check-in, `status` is `CHECKED_IN` and `attendance` contains the open
record. After check-out, `status` is `CHECKED_OUT` and `attendance` contains the
closed record.

## Check in

```http
POST /api/mobile/labour-attendance/check-in
x-branch-id: <assigned-active-branch-uuid>
```

Send device GPS as evidence:

```json
{ "latitude": 17.385, "longitude": 78.4867 }
```

Coordinates are required for mobile attendance writes. The selected active
branch must have geofencing enabled, valid coordinates, and a radius between 1
and 5000 meters. The server calculates distance from the server-stored branch
coordinates and radius; coordinates sent by the client cannot change that
configuration. A disabled or incomplete geofence returns
`BRANCH_GEOFENCE_NOT_CONFIGURED`; it never disables server-side location
validation.

Successful response (`201`):

```json
{
  "success": true,
  "data": {
    "branch_id": "branch-uuid",
    "business_date": "2026-10-23",
    "status": "CHECKED_IN",
    "attendance": {
      "id": "attendance-uuid",
      "labour_id": "LABS1",
      "labour_name": "Worker Name",
      "user_id": "organization-user-uuid",
      "attendance_date": "2026-10-23",
      "in_time": "2026-10-23T08:00:00.000Z",
      "out_time": null,
      "total_working_hours": 0,
      "is_working": true,
      "organization_id": "organization-uuid",
      "branch_id": "branch-uuid"
    }
  }
}
```

Only one mobile attendance record per mapped labour, branch, and business date
is accepted. Check-in is serialized per authenticated user/branch/business
date; a unique database index provides the final concurrency guard. A previous
same-day record, whether open or closed, prevents another check-in.

## Check out

```http
POST /api/mobile/labour-attendance/check-out
x-branch-id: <assigned-active-branch-uuid>
```

The body is the same latitude/longitude object as check-in. The server finds
the authenticated user's open attendance for the selected branch and current
business date; no attendance ID or labour identity is accepted from the client.

Successful response (`200`) has the same wrapper and attendance fields as
check-in, with `status: "CHECKED_OUT"`, `out_time` set, and
`is_working: false`.

## Attendance history

```http
GET /api/mobile/labour-attendance
x-branch-id: <assigned-active-branch-uuid>
```

Returns only the authenticated user's records for the selected assigned branch
and linked labour, ordered newest first:

```json
{ "success": true, "data": [ /* MobileAttendanceRecord[] */ ] }
```

The endpoint does not accept user, labour, organization, or branch query
parameters. Historical rows whose `labour_id` is null remain visible only to
the same authenticated `user_id`; the API does not backfill their labour IDs.

## Error responses

All mobile attendance endpoint errors use this shape:

```json
{
  "success": false,
  "error": {
    "code": "GEOFENCE_VIOLATION",
    "message": "Device location is outside the assigned branch attendance geofence"
  }
}
```

| HTTP | Example codes | Meaning |
|---|---|---|
| `400` | `INVALID_REQUEST` | Malformed request |
| `401` | `AUTHENTICATION_REQUIRED` | Missing, expired, or invalid session |
| `403` | `MOBILE_PERMISSION_REQUIRED`, `ORGANIZATION_SCOPE_DENIED`, `BRANCH_NOT_ASSIGNED`, `GEOFENCE_VIOLATION` | Permission, tenant, branch assignment, or location rejected |
| `404` | `CHECK_IN_NOT_FOUND`, `ATTENDANCE_NOT_FOUND` | No check-in/open record for this action |
| `409` | `BRANCH_INACTIVE`, `BRANCH_GEOFENCE_NOT_CONFIGURED`, `ATTENDANCE_ALREADY_RECORDED`, `ATTENDANCE_ALREADY_CHECKED_OUT`, `ATTENDANCE_DATA_CONFLICT` | Inactive/unconfigured branch, duplicate action, or conflicting data requiring review |
| `422` | `BRANCH_ID_REQUIRED`, `VALIDATION_ERROR` | Missing/invalid branch or coordinates |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected server failure |

Coordinates outside the allowed latitude/longitude range return `422`. Valid
coordinates beyond the configured radius return `403 GEOFENCE_VIOLATION`.
Geofence checks apply on both check-in and check-out. A mobile attendance row is
associated with the authenticated `organization_users.id`; a valid active
same-organization labour link is retained as optional metadata. If no valid
labour link exists, the account's full name (or username) is recorded as the
display name. Attendance access requires the `mobile-app.labour-attendance`
capability, an active organization user, and an active assigned branch.
`mobile-app.login` is not required for attendance.

## State transitions

```text
NOT_CHECKED_IN --check-in--> CHECKED_IN --check-out--> CHECKED_OUT
```

There is no second check-in for that user/branch/business date. Check-out
without an open record returns `404`; repeated or concurrent check-out does not
modify a closed row. If legacy rows cause ambiguous current-day state, the API
returns `409 ATTENDANCE_DATA_CONFLICT` for administrator review instead of
choosing or repairing a record.

## Deprecated compatibility routes

The prior check-in route remains temporarily available:

```http
POST /api/mobile/labour-attendance
```

It uses the same authenticated identity, branch header, geofence rules, and
duplicate guard, ignores client-supplied labour identity, returns the legacy
`{ "success": true, "data": MobileAttendanceRecord }` shape, and includes
`Deprecation: true` and a successor `Link` header.

The prior record-ID check-out route remains temporarily available:

```http
PATCH /api/mobile/labour-attendance/:id/checkout
```

It only closes an open row owned by the authenticated user, whose branch is
still assigned and active; geofence checks still apply. It returns the legacy
attendance-record response and includes deprecation/successor headers. Migrate
clients to the canonical `POST /check-out` route.

## UAT migration and verification

The labour link is the existing nullable `organization_users.labour_id` field.
Migration 27 introduced it, the one-login-per-labour unique index, branch
geofences, and attendance integrity indexes. Migration 31 adds a composite
foreign key for the user-to-labour organization relationship. Migration 32
adds composite foreign keys for mobile-attendance labour and branch references.
The API and User Master enforce active labour selection; no names, phone
numbers, or branch assignments are used to infer a mapping.

UAT migration status must be checked before deployment. This is a read-only
status query; preserve the migration history and let the numbered migration
runner skip any version already recorded:

```sql
SELECT version, executed_at
FROM schema_migrations
WHERE version IN (
  '31_labour_mapping_organization_constraint.sql',
  '32_mobile_attendance_organization_constraints.sql'
)
ORDER BY version;
```

Before a UAT upgrade, run this read-only preflight query. It must return no
rows; do not repair results by choosing arbitrary labour records:

```sql
SELECT 'organization_user_labour' AS record_type,
       ou.id::text AS record_id, ou.organization_id::text AS organization_id,
       ou.labour_id AS related_id, l.organization_id::text AS related_organization_id
FROM organization_users ou
LEFT JOIN labours l ON l.id = ou.labour_id
WHERE ou.labour_id IS NOT NULL
  AND (l.id IS NULL OR l.organization_id IS DISTINCT FROM ou.organization_id)
UNION ALL
SELECT 'attendance_labour', a.id::text, a.organization_id::text,
       a.labour_id, l.organization_id::text
FROM mobile_labour_attendance a
LEFT JOIN labours l ON l.id = a.labour_id
WHERE a.labour_id IS NOT NULL
  AND (l.id IS NULL OR l.organization_id IS DISTINCT FROM a.organization_id)
UNION ALL
SELECT 'attendance_branch', a.id::text, a.organization_id::text,
       a.branch_id::text, b.organization_id::text
FROM mobile_labour_attendance a
LEFT JOIN branches b ON b.id = a.branch_id
WHERE b.id IS NULL OR b.organization_id IS DISTINCT FROM a.organization_id;
```

Deployment order:

1. Back up UAT and confirm the preflight query returns no rows.
2. Deploy the approved backend/frontend release through the UAT deployment
   workflow. From the UAT environment directory it runs `bash deploy.sh`, which
   starts the database, applies pending migrations via
   `docker compose --profile tools run --rm migrate`, then starts the
   application. Never run `deploy_fresh.sql` against UAT.
3. In User Permission, grant `mobile-app.labour-attendance` to allow attendance
   access. `mobile-app.login` is independently optional and permits the mobile
   app without Labour Attendance. In the user-branch assignment screen, confirm
   the correct active branch is assigned. A labour-master mapping is optional.
4. In Branch Master, have an administrator verify the actual coordinates and
   radius for the assigned branch, then enable its geofence. Do not copy
   coordinates from another branch.
5. Run the verification query below and confirm every returned predicate is
   true before retesting Flutter.

This parameterized read-only query verifies permissions, explicit mapping,
organization match, user/branch activity, and the configured geofence without
hardcoding database IDs:

```sql
\set login_email 'REPLACE_WITH_UAT_VERIFIED_BUNNY_LOGIN_EMAIL'
\set organization_code 'REPLACE_WITH_UAT_VERIFIED_ORGANIZATION_CODE'
\set attendance_branch 'Warangal Branch'

SELECT ou.username, ou.email, ou.status AS user_status,
       o.organization_code, o.organization_name,
       ou.labour_id, l.labour_name, l.status AS labour_status,
       (l.id IS NOT NULL AND l.organization_id = ou.organization_id) AS labour_organization_matches,
       b.id AS branch_id, b.branch_code, b.branch_name, ub.is_default,
       b.status AS branch_status,
       b.latitude, b.longitude, b.attendance_radius_meters,
       b.attendance_geofence_enabled,
       COALESCE(BOOL_OR(up.permission_code = 'mobile-app.login'), FALSE) AS mobile_login_allowed,
       COALESCE(BOOL_OR(up.permission_code = 'mobile-app.labour-attendance'), FALSE) AS labour_attendance_allowed
FROM organization_users ou
JOIN organizations o ON o.id = ou.organization_id
LEFT JOIN labours l ON l.id = ou.labour_id
LEFT JOIN user_branches ub
  ON ub.user_id = ou.id AND ub.organization_id = ou.organization_id
LEFT JOIN branches b
  ON b.id = ub.branch_id
 AND b.organization_id = ou.organization_id
 AND b.branch_name = :'attendance_branch'
LEFT JOIN user_permissions up ON up.user_id = ou.id
WHERE LOWER(ou.email) = LOWER(:'login_email')
  AND o.organization_code = :'organization_code'
GROUP BY ou.id, o.id, l.id, b.id, ub.is_default;
```

For attendance access, verify an active user, `labour_attendance_allowed =
true`, the assigned active Warangal Branch, and non-null valid coordinates
with geofencing enabled. `mobile_login_allowed` is not required for attendance,
and a labour-master association is optional. The repository does not have a
separate labour-to-branch column: branch authorization is derived from
`user_branches` for the authenticated organization-user.

For rollback, do not delete or clear mappings, branches, geofence settings, or
attendance rows. Roll back application code only if necessary; the additive
composite constraints may remain. If they must be removed after review, drop
only the named constraints
`organization_users_labour_organization_fkey`,
`mobile_attendance_labour_organization_fkey`, and
`mobile_attendance_branch_organization_fkey`. Keep `organization_users.labour_id`
and the unique index so administrator-created mappings are preserved; retain
all attendance records.

The mobile request contract currently documents `latitude` and `longitude`
only. Repository code has no GPS accuracy field or threshold, so the server
cannot validate horizontal accuracy without a coordinated client contract and
an approved maximum-accuracy policy. Coordinate range and branch-distance
checks remain server-side; do not treat GPS accuracy as validated today.

## Flutter retest

After the verification query succeeds and the released services are healthy:

1. Sign out/in on the Flutter app to obtain a current authenticated session.
2. Call `GET /api/mobile/bootstrap` and confirm mobile attendance access is
   available.
3. Call `GET /api/mobile/attendance-branches`; select the verified Warangal
   branch from the returned assigned branches. Use its returned `branch_id` as
   `x-branch-id`, not a client-invented ID.
4. Call `GET /api/mobile/labour-attendance/today`. Confirm `business_date` and
   the current status; an unmapped account must not be treated as a valid
   labour.
5. If the status is `NOT_CHECKED_IN`, use the device's current GPS coordinates
   to call `POST /api/mobile/labour-attendance/check-in`. Confirm the response
   has `CHECKED_IN`, the verified labour ID, organization, and selected branch.
6. Call `GET /api/mobile/labour-attendance/today` again and verify the same
   attendance row is returned. Check out from an actual in-geofence location
   using `POST /api/mobile/labour-attendance/check-out`, then confirm
   `CHECKED_OUT` and a non-null `out_time`.
7. Confirm a location outside the branch geofence is rejected with
   `GEOFENCE_VIOLATION`; do not spoof coordinates. A second same-day check-in
   must return `ATTENDANCE_ALREADY_RECORDED`.

Check-in/check-out writes attendance. For UAT, coordinate the test with the
business owner and use an approved test account or an approved test day; do not
create or alter production attendance for verification. If today's status is
already checked in/out, do not repeat the writes.
