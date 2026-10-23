# Mobile Labour Attendance API

All endpoints are under `/api/mobile`. Requests require:

```http
Authorization: Bearer <session-token>
Content-Type: application/json
```

Use `Authorization: Bearer <access-token>`; `******` in the header example
above is a redaction placeholder, not a literal value. The token must belong to
an active organization user with both `mobile-app.login`
and `mobile-app.labour-attendance` permissions. Attendance requests use the
required `x-branch-id` header, except `GET /attendance-branches`, which returns
only the caller's assigned active branches. The server validates the branch
against the authenticated user's organization and `user_branches` assignment on
every attendance request.

The user-to-labour mapping is configured by an authorized administrator in User
Master. Do not send `user_id`, `organization_id`, `labour_id`, labour name,
branch coordinates, or geofence radius as authoritative identity/configuration.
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
    "business_date": "2026-10-23",
    "status": "NOT_CHECKED_IN",
    "attendance": null
  }
}
```

After check-in, `status` is `CHECKED_IN` and `attendance` contains the open
record. After check-out, `status` is `CHECKED_OUT` and `attendance` contains the
closed record.

## Check in

```http
POST /api/mobile/labour-attendance/check-in
x-branch-id: <assigned-active-branch-uuid>
```

When geofencing is enabled, send device GPS as evidence:

```json
{ "latitude": 17.385, "longitude": 78.4867 }
```

Coordinates are required and validated only when the selected branch's
server-stored geofence is enabled. The server calculates distance from the
stored branch coordinates and radius; coordinates sent by the client cannot
change that configuration. With geofencing disabled, the body can be empty.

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

When geofencing is enabled, the body is the same latitude/longitude object as
check-in. The server finds the authenticated user's open attendance for the
selected branch and current business date; no attendance ID or labour identity
is accepted from the client.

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
| `403` | `MOBILE_PERMISSION_REQUIRED`, `ORGANIZATION_SCOPE_DENIED`, `BRANCH_NOT_ASSIGNED`, `LABOUR_LINK_REQUIRED`, `GEOFENCE_VIOLATION` | Permission, tenant, assignment, labour mapping, or location rejected |
| `404` | `CHECK_IN_NOT_FOUND`, `ATTENDANCE_NOT_FOUND` | No check-in/open record for this action |
| `409` | `ATTENDANCE_ALREADY_RECORDED`, `ATTENDANCE_ALREADY_CHECKED_OUT`, `ATTENDANCE_DATA_CONFLICT` | Duplicate action or conflicting existing data requiring review |
| `422` | `BRANCH_ID_REQUIRED`, `VALIDATION_ERROR` | Missing/invalid branch or coordinates |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected server failure |

Coordinates outside the allowed latitude/longitude range return `422`. Valid
coordinates beyond the configured radius return `403 GEOFENCE_VIOLATION`.
Geofence checks apply on both check-in and check-out.

## State transitions

```text
NOT_CHECKED_IN --check-in--> CHECKED_IN --check-out--> CHECKED_OUT
```

There is no second check-in for that labour/branch/business date. Check-out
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
