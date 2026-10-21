# Loading & Dispatch API Documentation

## Scope and evidence

This document describes the current source implementation, not a proposed API. The live backend is mounted under `/api`; the `loading_dispatch` / `loading_dispatch_items` SQL script and the localStorage mock are legacy/unwired alternatives and are called out separately. Unless otherwise stated, source references are relative to the repository root.

Primary implementation: `backend/src/modules/loading-dispatch/`, mounted by `backend/src/routes/index.ts`; schema is also initialized in `backend/src/config/db.ts` and defined by `db/19_loading_dispatch_entries.sql`.

## 1. Module Architecture

### Request flow

```text
Web or Flutter client
  -> POST/GET/PATCH/DELETE /api/loading-dispatch...
  -> Express app JSON parser and /api router
  -> loadingDispatch.routes.ts permission middleware
  -> loadingDispatch.controller.ts (organization resolution, response envelope)
  -> loadingDispatch.repository.ts (parameterized PostgreSQL queries)
  -> loading_dispatch_entries + loading_dispatch_entry_lines
```

There is **no separate Loading & Dispatch service class**. The controller calls the repository directly. Types in `loadingDispatch.types.ts` express compile-time payload shapes only; the module has no runtime/Zod validation.

### Components and responsibilities

| Component | File | Behavior |
|---|---|---|
| Express app | `backend/src/app.ts` | Enables CORS, parses JSON (15 MB limit), mounts API routes at `/api`. |
| Route registration | `backend/src/routes/index.ts` | Mounts the module at `/loading-dispatch`, making the effective prefix `/api/loading-dispatch`. |
| Module routes | `backend/src/modules/loading-dispatch/loadingDispatch.routes.ts` | Registers list, save/upsert, status, and delete operations, each guarded by a module permission. |
| Controller | `backend/src/modules/loading-dispatch/loadingDispatch.controller.ts` | Resolves organization from query `organizationId` or `x-organization-id`; formats `{success,data}` / `{success:false,message}` responses. |
| Repository | `backend/src/modules/loading-dispatch/loadingDispatch.repository.ts` | Lists joined header/line data; transactionally upserts a header and replaces all its lines; updates status; deletes header. |
| Payload types | `backend/src/modules/loading-dispatch/loadingDispatch.types.ts` | `LoadingDispatchPayload` and `LoadingDispatchLine`. Not runtime validation. |
| Frontend service | `src/services/loadingdispatch.service.ts` | Calls API, unwraps `data`, and translates UI `warehouseId` to API `branchId`. |
| Frontend page | `src/pages/transactions/LoadingDispatchPage.tsx` | Loads master lists and all dispatches, performs search/pagination locally, and offers create/edit/view/approve/dispatch/delete/print/export UI actions. |

The codebase also contains a mock API under `src/api/loadingDispatch/` backed by localStorage, but the Loading & Dispatch page imports `src/services/loadingdispatch.service.ts`; the mock handlers are not the page's current persistence path.

## 2. API Endpoint Inventory

`{BASE_API}` is the configured API base URL and includes `/api` (web default for local development: `http://localhost:4004/api`). All routes below are appended to that base.

### A. Saved Loading & Dispatch

| Operation | Method and route | Implementation | Actual support |
|---|---|---|---|
| Get all dispatches | `GET /loading-dispatch` | `listLoadingDispatches` → `listLoadingDispatchesRepo` | Yes; returns all records in the selected organization, newest header first. |
| Paginated list | — | — | **NOT IMPLEMENTED.** Web downloads all rows, then slices 15 per page client-side. |
| Search/filter by customer, dispatch no., lorry, driver, mobile | — | — | **NOT IMPLEMENTED server-side.** Web client locally searches dispatch number, customer display name, lorry, driver, and mobile. |
| Filter by branch/status | — | — | **NOT IMPLEMENTED.** No matching query parameters or repository predicates. |
| Individual dispatch detail | `GET /loading-dispatch/:id` | — | **NOT IMPLEMENTED.** No route or controller. The list response contains line details, so web opens the selected in-memory record. |
| Refresh/reload | `GET /loading-dispatch` | Frontend `loadRecords` → `getLoadingDispatches` | Yes; same full-list request, no refresh-specific endpoint. |

### B. Create New Dispatch

| Operation | Method and route | Implementation / notes |
|---|---|---|
| Create or save dispatch | `POST /loading-dispatch` | `saveLoadingDispatch`; absent `body.id` selects `create` permission. Header and all lines are written in one transaction. |
| Customer dropdown | `GET /customers` | Shared customer master API; response is `{success:true,data:[...]}`. |
| Branch dropdown | `GET /branches` | Shared branch API; returns a bare array, not an envelope. |
| Item/product dropdown | `GET /items` | Shared item master API; returns a bare array. |
| Gunny Bag/Bharthi options | `GET /gunny-bags` | Shared API exists, but current Loading & Dispatch page does **not** call it. The UI accepts free-text `bharthi`. |
| Add multiple loading lines | `POST /loading-dispatch` with `lines[]` | Lines are nested in the same request; there is no line-specific endpoint. |
| Save as Draft | `POST /loading-dispatch` with `dispatchStatus:"Draft"` | Same upsert as normal save. No separate draft route or draft-specific backend behavior. |

### C. Edit Dispatch

| Operation | Method and route | Implementation / notes |
|---|---|---|
| Retrieve existing dispatch | `GET /loading-dispatch` | List includes lines. There is no ID lookup endpoint. |
| Update header; add/update/remove lines; save | `POST /loading-dispatch` with existing `id` | Same save method. Existing child rows are all deleted and recreated from submitted `lines[]`; line IDs supplied by caller are ignored. |
| Save changes | `POST /loading-dispatch` | The UI's edit modal has a “Save Changes” button routed through the draft-save callback; that callback creates a payload with status `Draft`. Thus that particular edit action resets the status to Draft. |

There are no per-line add/update/delete routes and no PATCH/PUT header update route.

### D. View Dispatch

| Operation | Method and route | Implementation / notes |
|---|---|---|
| Retrieve complete dispatch and lines | `GET /loading-dispatch` | Returns the whole organization list with `lines[]` joined into each row. |
| Display customer, lorry, driver, branch, date, item, bharthi, quantities | Same list and shared master APIs | Dispatch response contains IDs and bharthi/quantity values, not joined customer/branch/item names. Client resolves names from dropdown master data. |

### E. Dispatch Status and Other Actions

| Operation | Method and route | Implementation / notes |
|---|---|---|
| Approve/finalize | `PATCH /loading-dispatch/:id/status` with `{"status":"Approved"}` | Requires `loading-dispatch.approve`; status string is not enum-validated. The web “Approve” action sends `Approved`. |
| Dispatch | Same PATCH route with `{"status":"Dispatched","dispatchDate":"YYYY-MM-DD"}` | Web shows “Dispatch” only for an initially `Approved` record and sends `Dispatched`. |
| Other status changes | Same PATCH route | Backend accepts any nonempty status string; omitted/falsy status defaults to `Draft`. No transition rules are enforced. |
| Delete | `DELETE /loading-dispatch/:id` | Requires `loading-dispatch.delete`. Physical SQL `DELETE`, scoped by org; line rows cascade-delete. |
| Print/export | No backend route | Web generates print/Excel/PDF client-side. These are web-only actions, not dispatch API actions. |

There is no backend `Confirmed` transition contract, despite `Confirmed` appearing in some UI status-label styling/type values.

## 3. API Request/Response Documentation

### Common headers and error conventions

Loading & Dispatch endpoints require:

```http
Authorization: Bearer <token>
x-organization-id: <organization UUID>
Content-Type: application/json
```

`Content-Type` is needed for JSON request bodies. The controller requires organization ID from query parameter `organizationId` or header `x-organization-id`; the web service sends the header. `x-branch-id` is not read by the dispatch routes.

The route middleware validates a signed HMAC-SHA256 JWT and active auth session, then checks the requested module permission. `OWNER` and super-admin bypass individual permission lookup. For other users, permissions are looked up in `user_permissions` as `loading-dispatch.<action>`.

Module-controller errors use:

```json
{"success": false, "message": "Organization ID is required"}
```

Typical statuses: 400 missing organization; 401 missing/invalid/expired or inactive-session authentication; 403 organization mismatch or missing permission; 404 status update for an unknown dispatch; 500 database/other controller failure. Database-specific error text may be returned in `message`; exact details depend on PostgreSQL error. Permission middleware's authentication failures use `{success:false,message}`; uncaught global errors use the app-wide `{status:"error",message,...}` format instead. There is no single enforced error schema across all endpoints.

### `GET /loading-dispatch`

**Controller:** `listLoadingDispatches`; **repository:** `listLoadingDispatchesRepo`.

| Input | Required | Type | Meaning |
|---|---:|---|---|
| Header `x-organization-id` or query `organizationId` | Yes (one) | string / UUID | Organization scope. Controller prefers query parameter when both are provided. |
| Other query parameters | — | — | None implemented; paging/search/filter params are ignored. |

Success (`200`):

```json
{
  "success": true,
  "data": [
    {
      "id": "LD-1720000000000",
      "dispatchNumber": "DISP-1234",
      "customerId": "cust-1",
      "lorryNumber": "TN-01-AB-1234",
      "driverName": "Ramesh",
      "driverMobile": "9876543210",
      "dispatchDate": "2026-10-19",
      "dispatchStatus": "Draft",
      "invoiceGenerated": false,
      "lines": [
        {
          "id": "LDL-1720000000000-0",
          "branchId": "branch-uuid",
          "date": "2026-10-19",
          "itemId": "item-1",
          "bharthi": "120",
          "quantity": 50,
          "loadedQuantity": 0,
          "pendingQuantity": 50
        }
      ]
    }
  ]
}
```

Header values are selected as camelCase aliases. Line values are composed by PostgreSQL `json_build_object`; numeric values appear as JSON numbers. `dispatchDate` can be `null` for a record with no persisted date. The line array is `[]` where no lines exist.

### `POST /loading-dispatch`

**Controller:** `saveLoadingDispatch`; **repository:** `saveLoadingDispatchRepo`.

The web caller sends `id`, `dispatchNumber`, `customerId`, `lorryNumber`, `driverName`, `driverMobile`, `dispatchStatus`, `invoiceGenerated`, `dispatchDate`, and `lines[]`. API line property is `branchId`; the web adapter maps UI `warehouseId` to `branchId`. `gunnyBagId` and any client line `id` are not persisted.

Request example (new record with multiple lines):

```json
{
  "id": "D-1720000000000",
  "dispatchNumber": "DISP-1234",
  "customerId": "cust-1",
  "lorryNumber": "TN-01-AB-1234",
  "driverName": "Ramesh",
  "driverMobile": "9876543210",
  "dispatchDate": "2026-10-19",
  "dispatchStatus": "Draft",
  "invoiceGenerated": false,
  "lines": [
    {
      "branchId": "branch-uuid",
      "date": "2026-10-19",
      "itemId": "item-1",
      "bharthi": "120",
      "quantity": 50,
      "loadedQuantity": 0,
      "pendingQuantity": 50
    },
    {
      "branchId": "branch-uuid",
      "date": "2026-10-20",
      "itemId": "item-2",
      "bharthi": "150",
      "quantity": 40
    }
  ]
}
```

The actual line interface is:

| Field | Required by intended TypeScript shape | Type | Persisted behavior |
|---|---:|---|---|
| `id` | No | string | Accepted by type but ignored; backend generates a new ID for every saved line. |
| `branchId` | Yes | string | Stored as `branch_id`; there is no branch ownership/existence check in this module. |
| `date` | Yes | string (date) | Stored as `line_date`; SQL date parsing is the only effective format validation. |
| `itemId` | Yes | string | Stored as `item_id`; no item existence/organization check. |
| `bharthi` | Yes | string | Stored as text; empty string is allowed by the column default if supplied/omitted at SQL level, but payload type expects it. |
| `quantity` | Yes | number | Stored as `NUMERIC`; no positive/range validation in backend. |
| `loadedQuantity` | No | number | Defaults to `0`. |
| `pendingQuantity` | No | number | Defaults to `quantity - loadedQuantity`. An explicitly supplied value is stored as-is. |

Header fields in `LoadingDispatchPayload`: `id?` string, `dispatchNumber` string, `customerId` string, `lorryNumber` string, `driverName` string, `driverMobile` string, `dispatchStatus` string, `dispatchDate?` string, `invoiceGenerated?` boolean, `lines` array. Runtime does not validate these fields. Required database columns, missing arrays, invalid dates, invalid UUID organization IDs, or invalid database values can fail at SQL time.

Success (`200`, including create):

```json
{
  "success": true,
  "data": {
    "id": "D-1720000000000",
    "dispatchNumber": "DISP-1234",
    "customerId": "cust-1",
    "lorryNumber": "TN-01-AB-1234",
    "driverName": "Ramesh",
    "driverMobile": "9876543210",
    "dispatchDate": "2026-10-19",
    "dispatchStatus": "Draft",
    "invoiceGenerated": false,
    "lines": [
      {
        "id": "LDL-1720000000000-0",
        "branchId": "branch-uuid",
        "date": "2026-10-19",
        "itemId": "item-1",
        "bharthi": "120",
        "quantity": 50,
        "loadedQuantity": 0,
        "pendingQuantity": 50
      }
    ]
  }
}
```

The response is selected by ID after the transaction and is **not constrained by organization in that final query**. Error response is `{success:false,message}` with `error.status || 500`; an organization omission gives 400.

### `PATCH /loading-dispatch/:id/status`

**Controller:** `updateLoadingDispatchStatus`; **repository:** `updateLoadingDispatchStatusRepo`.

Path `id`: dispatch ID string. Body:

```json
{"status":"Approved","dispatchDate":"2026-10-19"}
```

`status` is optional at runtime; omitted, empty, or other falsy values become `"Draft"`. If supplied it is coerced to string. `dispatchDate` is optional string; if absent, existing date is retained. No status enum or transition/date validation is implemented.

Success (`200`) is `{ "success": true, "data": <dispatch object as shown above> }`. Unknown ID in the selected organization returns `404`:

```json
{"success":false,"message":"Dispatch not found"}
```

The implementation performs a scoped select, then a separate scoped update, then a scoped select; those three statements are not wrapped in a transaction.

### `DELETE /loading-dispatch/:id`

**Controller:** `deleteLoadingDispatch`; **repository:** `deleteLoadingDispatchRepo`.

Path `id`: dispatch ID string; no request body. Organization is required as above.

Success (`200`):

```json
{"success":true,"data":true}
```

When no row matched, the data value is `false` (not a 404). On a matching header, the database FK cascade removes lines. Deletion is physical.

### Related master list APIs

These are shared master APIs used to display/select references. Their routes do not have the Loading & Dispatch permission middleware (see section 5 and section 6).

| Method / route | Controller | Scope inputs | Response |
|---|---|---|---|
| `GET /customers` | `listCustomersHandler` | Optional `organizationId` query or `x-organization-id`; when scope supplied, exact `organization_id` rows only. | `{success:true,data:[{id,code,name,type,state,address,mobile,whatsapp,contact_person,contact_person1,contact_no1,contact_person2,contact_no2,contact_person3,contact_no3,credit_limit,status,organization_id,created_at}]}` |
| `GET /branches` | `listBranchesHandler` | Optional `organizationId` query or `x-organization-id`; when supplied, org rows plus global `organization_id IS NULL`; absent means all branches. | Bare `[{id,organization_id,branch_code,branch_name,address,contact_no,status,created_at,updated_at}]`. |
| `GET /items` | `listItemsHandler` | Optional `organizationId` query or `x-organization-id`; when supplied, exact organization rows (global NULL rows are not included by current query); absent means all. | Bare `[{id,code,name,category,uom,status,organization_id,branch_id,branch_wise_stock,created_at}]`. |
| `GET /gunny-bags` | `listGunnyBagsHandler` | Optional `organizationId` / `x-organization-id`, `branchId` / `x-branch-id`; exact equality predicates when supplied; absent means unscoped. | `{success:true,data:[{...gunnyBagColumns,bharthi_types:[{id,gunny_bag_id,bharthi,stock,created_at}],branch_stock:{[branchId]:stock}}]}`. |

For customers, `type` is returned as stored (master types include `Premium`, `Local`, `Red`); status is also not filtered by the list repository. For branches, no active-status filter is added. For items, no active-status filter is added. The exact types of master table columns are listed where relevant in section 7; this document does not claim that the dispatch module validates their IDs.

## 4. Business Logic

1. **Dispatch number generation:** There is no backend dispatch-number generator or uniqueness constraint. The web modal invents a display value `DISP-${Date.now() % 10000}`. The API persists the submitted `dispatchNumber`. Backend ID fallback (if `id` is absent) is `LD-${Date.now()}`, but the web UI normally submits its own `D-${Date.now()}` ID.
2. **Customer association:** `customerId` is inserted into `customer_id` as text. There is no customer lookup, foreign key, active-customer check, or organization ownership check in dispatch save.
3. **Branch selection:** Branch is selected independently on each line as `branchId`. It is not a header property. The backend stores text and does not validate branch membership or assignment to the authenticated user. `x-branch-id` is not used by Loading & Dispatch.
4. **Lorry number:** Stored verbatim as `lorry_number`. Database requires a value but defaults it to an empty string; no format/plate validation or normalization exists.
5. **Driver validation:** Driver name and mobile are stored as strings. They default to empty strings in the schema; neither backend nor UI applies format/required validation.
6. **Dates:** Each line date is a PostgreSQL `DATE`. Header `dispatch_date` is set from payload `dispatchDate`, else first line's `date`, else null. The web sets header date to the first line date. API returns dates formatted `YYYY-MM-DD`. There is no timezone conversion or business date validation.
7. **Items:** UI selects item master IDs; backend stores `item_id` text only, with no item existence or branch/organization ownership check.
8. **Gunny Bag/Bharthi:** Dispatch lines persist only `bharthi` text. There is no `gunny_bag_id`/bag type column in the line table. UI has an unused `gunnyBagId` property and offers free-text Bharthi entry; it does not fetch `/gunny-bags`. No Bharthi calculation or stock deduction occurs.
9. **Quantities:** UI's final-save callback prevents quantities `<= 0`; backend has no validation for quantity positivity, loaded quantity bounds, or pending consistency. UI calculates pending as `quantity - loadedQuantity`; repository defaults pending to that expression only when missing. SQL stores all three as `NUMERIC`.
10. **Multiple loading lines:** One POST is used. Inside `BEGIN`/`COMMIT`, repository inserts/upserts header, deletes every existing line for `dispatch_id`, inserts one new row per submitted array element, then returns the selected header with aggregated lines. Errors trigger `ROLLBACK`. This is replace-all semantics, not line-level patching.
11. **Drafts:** Draft is only the persisted text `dispatch_status="Draft"`. It uses the same POST/upsert and same validation (database constraints only); no separate workflow or draft data model exists. UI draft save only checks for selected customer, not line presence/quantity.
12. **Editing drafts:** Web loads all data and edits a row already in memory. POST with the same header ID upserts. Lines are replaced in entirety. “Save Changes” invokes draft save, which sets status to Draft. The API does not restrict edits to draft records or prevent editing approved/dispatched records; the page disables some UI fields for those statuses.
13. **Confirmation/finalization:** No confirm/finalize endpoint or transition rules. Web Approve sends `Approved` to the generic status PATCH; Dispatch sends `Dispatched` only after Approved in the UI. API accepts any status string, including arbitrary values; no inventory, invoice, or external dispatch effects are performed in this repository.
14. **Deletion:** Physical header delete filtered by `(id, organization_id)`. Line rows cascade through `ON DELETE CASCADE`; no soft-delete flag or audit/deletion record.
15. **Tenant / branch scope:** Header rows are scoped by organization in list/status/delete; header carries `organization_id`. There is no header branch ID; a dispatch can contain lines with different branch IDs. Branch, item, and customer IDs are not foreign keys in the dispatch schema, and branch access/assignment is not enforced.

### Transactions and dependencies

- **Save:** Explicit PostgreSQL transaction around upsert header, delete old lines, and insert all replacement lines. The post-commit response read is outside the transaction.
- **Status update:** Select/update/select; no transaction.
- **List / delete:** Each is a single query; header delete invokes FK cascade.
- Save depends on valid organization UUID (FK), non-null header fields, and non-null line fields required by schema. It does not query customer/branch/item/gunny-bag master tables.

## 5. Master Data Dependencies

### Web page dependencies

On page mount, `loadMasterData()` concurrently calls `getCustomers()`, `getBranches()`, and `getItems()`. It reruns on organization scope change. These are shared master APIs, not a dispatch-specific aggregate endpoint.

| Dropdown/reference | API | Filtering | Notes |
|---|---|---|---|
| Customer | `GET /customers` | `organizationId` query or `x-organization-id`; exact organization filter when supplied. | UI displays `name`, saves `id`. Response envelope is `{success,data}`. |
| Branch | `GET /branches` | Org header/query; org branches plus global rows when scoped; all rows if no scope. | UI displays `branch_name`, sends branch ID on every line. Branch list does not filter inactive records or user assignments. |
| Item/product | `GET /items` | Org header/query; exact org rows when supplied; all when omitted. | UI displays `name`, saves ID. No category/status filter. |
| Gunny bag/Bharthi | `GET /gunny-bags` exists | Optional organization and branch query/header scope. | Not invoked by the dispatch page; Bharthi is free text. `gunny_bag_id` / `gunnyBagId` is not part of persisted dispatch payload. |

There is no dedicated Loading & Dispatch master-data endpoint, no dispatch-specific customer/branch/item validation API, and no other dependent master data verified in this flow.

## 6. Authentication and Authorization

### Mechanism

- Authentication uses a signed token labelled JWT, HMAC SHA-256, with an 8-hour expiry. The token is sent as `Authorization: Bearer <token>`.
- Token verification also checks the `auth_sessions` table using token ID (`jti`); logout deletes that active session.
- Login is `POST /api/auth/login`. For an organization user, mobile login requires `client:"mobile"` and `mobile-app.login` permission. Login response includes `token`, `tokenId`, `expiresAt`, and user data. Super-admin login follows its separate existing credentials path.
- Dispatch routes require a valid bearer token and these permissions:
  - GET list: `loading-dispatch.read`
  - POST without ID: `loading-dispatch.create`
  - POST with ID: `loading-dispatch.edit`
  - PATCH status: `loading-dispatch.approve`
  - DELETE: `loading-dispatch.delete`
- `OWNER` role and super-admin bypass per-user permission checks. Other users are checked against `user_permissions` by user ID (`claims.sub`) and permission code.

### Organization, branch, and user context

- API does **not** infer the organization in the controller from the authenticated token. It requires `organizationId` query or `x-organization-id` header. The web helper sends the locally selected organization ID and token.
- Middleware compares `x-organization-id` with token organization for non-super-admins if the header is present. The controller prefers query `organizationId`, and middleware does not compare that query value to token claims; **NOT VERIFIED / gap:** query-based scoping is not equivalently bound to the caller's organization by this middleware.
- `x-branch-id` is not consumed by dispatch endpoints. Branches are stored per line in caller-submitted `branchId`; there is no authenticated-user branch assignment check.
- `userId` is used only for permission lookup. No created-by/updated-by user ID is written to dispatch rows.
- Master-list endpoints used by the dispatch UI are not protected by this module's permission middleware. Their organization parameters are optional; do not omit organization context in mobile requests.

### Flutter request guidance

Use the login token as `Authorization: Bearer <token>` on all dispatch calls, send `x-organization-id` on every dispatch/master request, and only send a branch selector for master APIs that consume it (such as `/gunny-bags`). Select the organization from authenticated/session context; do not treat a client-supplied organization ID as authorization. Since current middleware permits query scope that is not checked against claims, backend hardening is recommended before exposing query-based tenant selection to an untrusted mobile client.

## 7. Database Schema and Relationships

### Runtime dispatch tables

The same core definitions appear in `backend/src/config/db.ts`, `db/19_loading_dispatch_entries.sql`, and the database dump. Runtime backend initialization creates the tables and organization/dispatch indexes.

#### `loading_dispatch_entries` — dispatch header

| Column | Type | Null/default | Role |
|---|---|---|---|
| `id` | `TEXT` | PK, required | Dispatch identifier. |
| `dispatch_number` | `TEXT` | required | Client-provided number; not unique. |
| `organization_id` | `UUID` | nullable; FK to `organizations(id) ON DELETE CASCADE` | Tenant scope. |
| `customer_id` | `TEXT` | required | Customer identifier, no FK. |
| `lorry_number` | `TEXT` | required, default `''` | Lorry/vehicle text. |
| `driver_name` | `TEXT` | required, default `''` | Driver name. |
| `driver_mobile` | `TEXT` | required, default `''` | Driver mobile text. |
| `dispatch_date` | `DATE` | nullable | Header date. |
| `dispatch_status` | `TEXT` | required, default `'Draft'` | Unconstrained text. |
| `invoice_generated` | `BOOLEAN` | required, default `FALSE` | Invoice flag; no workflow implemented here. |
| `created_at` | `TIMESTAMPTZ` | required, default `NOW()` | Creation audit timestamp. |

Primary key: `id`. Index: `idx_loading_dispatch_entries_org(organization_id)`. No `updated_at`, soft-delete field, unique dispatch number constraint, or customer/branch FK.

#### `loading_dispatch_entry_lines` — line rows

| Column | Type | Null/default | Role |
|---|---|---|---|
| `id` | `TEXT` | PK, required | Generated line ID. |
| `dispatch_id` | `TEXT` | required; FK to header `id ON DELETE CASCADE` | Parent dispatch. |
| `branch_id` | `TEXT` | required | Branch identifier; no FK. |
| `line_date` | `DATE` | required | Per-line loading date. |
| `item_id` | `TEXT` | required | Item identifier; no FK. |
| `bharthi` | `TEXT` | required, default `''` | Free-text Bharthi value. |
| `quantity` | `NUMERIC` | required, default `0` | Entered quantity. |
| `loaded_quantity` | `NUMERIC` | required, default `0` | Loaded amount. |
| `pending_quantity` | `NUMERIC` | required, default `0` | Pending amount. |
| `created_at` | `TIMESTAMPTZ` | required, default `NOW()` | Creation timestamp; used to order lines. |

Index: `idx_loading_dispatch_entry_lines_dispatch(dispatch_id)`. No `updated_at`, soft-delete field, check constraints, or direct FK to branch/item/gunny-bag. Parent-child relation is one header to many lines. Deleting the header cascades to lines.

### Referenced master tables

These are data sources for client-side labels/selections; there are no FK relationships from dispatch rows to them in the runtime schema.

| Table | Relevant columns/types | Relationship and scope |
|---|---|---|
| `customers` | `id TEXT`, `code TEXT`, `name TEXT`, `type TEXT/enum`, optional state/address/mobile/contact fields, `credit_limit NUMERIC`, `status`, `organization_id UUID`, `created_at DATE` | Customer list master; dispatch `customer_id` is plain text without FK. |
| `branches` | `id UUID`, `organization_id UUID`, `branch_code VARCHAR(30)`, `branch_name VARCHAR(150)`, `address VARCHAR(250)`, `contact_no VARCHAR(30)`, `status VARCHAR(20)`, `created_at/updated_at TIMESTAMPTZ` | Line `branch_id` is text, not an FK. Branches may be organization-specific or global (`organization_id NULL`). |
| `items` | `id TEXT`, `code TEXT`, `name TEXT`, optional `category/uom`, `status`, `organization_id UUID`, `branch_id UUID`, `branch_wise_stock NUMERIC`, `created_at DATE` | Line `item_id` is text, not an FK. |
| `gunny_bags` | `id/code/name TEXT`, `size TEXT`, `rate_per_bag NUMERIC`, `opening_stock INTEGER`, `status`, `organization_id UUID`, `branch_id UUID` | No persisted dispatch line relation. |
| `gunny_bag_bharthi_types` | `id TEXT`, `gunny_bag_id TEXT`, `bharthi TEXT`, `stock INTEGER`, `created_at DATE` | FK to `gunny_bags(id)` with cascade in its master schema; not referenced by dispatch lines. |

### Legacy schema not used by these routes

`db/loading_dispatch.sql` and the dump also contain older `loading_dispatch` and `loading_dispatch_items` tables (warehouse, vehicle, totals, enum status, item names/weights). No backend Loading & Dispatch repository query references them. Do not use those old table shapes to build a mobile payload; current API uses `loading_dispatch_entries` and `loading_dispatch_entry_lines`.

## 8. File Upload Functionality

**Unsupported / not present for Loading & Dispatch.** No attachment fields, multipart parser, upload/download endpoint, storage mapping, file type whitelist, or file size rule is present in the module. The app's JSON parser limit is 15 MB, but this is not an attachment feature and does not establish an upload limit.

## 9. Mobile Integration Workflow

Recommended integration using the APIs that exist:

1. Authenticate via `/api/auth/login` with mobile client context; retain token and expiry. Confirm the account is allowed mobile login (`mobile-app.login`).
2. Resolve the organization from authenticated app/session state and send `Authorization` and `x-organization-id` consistently. Do not rely on backend inference.
3. Load `GET /customers`, `GET /branches`, and `GET /items` concurrently with the org header. Handle their differing response shapes (customers wrapped, branches/items bare arrays).
4. If the mobile UX needs curated Bharthi choices, optionally call `GET /gunny-bags` with org and branch context; this API is available but the existing web dispatch UI uses free text and dispatch lines persist only the Bharthi string.
5. Load saved data from `GET /loading-dispatch`. It returns the complete organization list with lines. Implement mobile search and paging locally, or request backend paging/filter APIs as a backend enhancement; no server-side query contract exists.
6. For create, submit one `POST /loading-dispatch` with header and all lines as `lines[]` using `branchId` (not UI `warehouseId`). Include `dispatchNumber`—the backend does not generate one. Use a unique client ID only if the desired upsert semantics are understood; otherwise omission causes backend fallback ID generation.
7. For edits, send the complete intended header and complete line array via the same POST, retaining the header `id`. Because all old lines are replaced, never send only changed lines. The API does not offer individual line update/remove.
8. For view, use the existing list response; there is no `GET /:id`. Resolve customer/branch/item labels from master data, and provide fallback rendering if a master row is missing.
9. For draft, send the same POST with `dispatchStatus:"Draft"`. The server does not enforce draft completeness or protect other statuses from edits.
10. For approval/dispatch, use `PATCH /loading-dispatch/:id/status` with explicit allowed application status. Handle `404` and permissions. Since backend accepts arbitrary values, client-side status allowlisting is prudent but is not a substitute for backend transition validation.
11. For deletion, call `DELETE /loading-dispatch/:id`; treat `data:false` as not found/no-op because the server still returns HTTP 200.
12. Handle network timeout/retry carefully: POST with same ID is an upsert and replaces all lines, so retries with identical full payload are repeatable in intent, but generated line IDs change. Do not automatically retry non-idempotent requests with newly generated IDs. Surface 401/403 distinctly (renew/re-authenticate or explain permission), 400 validation/scope issues, and 5xx as service failures.

## 10. Missing APIs or Backend Gaps

1. **No server-side pagination/search/filtering:** list returns all rows. No filters by customer, dispatch number, lorry, driver, mobile, branch, or status.
2. **No `GET /loading-dispatch/:id`:** detail is only accessible through full list.
3. **No server-generated dispatch number:** client generates one and the database does not enforce uniqueness.
4. **No runtime payload validation:** no required/format/range checks for IDs, dates, phone, quantities, status, or nested lines; constraints fail late in PostgreSQL.
5. **No customer/branch/item master integrity:** no FKs or cross-tenant validation for `customer_id`, line `branch_id`, or `item_id`; no user branch authorization.
6. **No constrained status workflow:** any status string may be written; no confirm endpoint, transition guard, or server-side draft/edit rules.
7. **No true line-level mutations:** every save deletes/recreates all lines. Submitted line IDs are ignored.
8. **No Gunny Bag foreign key/stock handling:** only free-text Bharthi is persisted; UI does not load the existing gunny-bag API. `gunnyBagId` is discarded.
9. **Tenant-scope inconsistency:** dispatch query accepts `organizationId` from query before header, while permission middleware only checks organization header against token. Missing header plus arbitrary query organization is not bound to claims in the current code. Also, POST's `ON CONFLICT(id) DO UPDATE` does not constrain the existing row by organization or update/verify its `organization_id`; its line deletion is by ID alone. This differs from the scoped list/status/delete paths.
10. **Master APIs have inconsistent response and scope behavior:** customer list is wrapped, branches/items are bare arrays, gunny bags are wrapped. Missing org context can result in unscoped lists; branches include global records when scoped, while items do not.
11. **Status write not transactional:** status repository performs separate read/update/read operations.
12. **No audit trail beyond creation timestamps:** no `updated_at`, changed-by, confirmation timestamp, or soft delete.
13. **No attachment support.**
14. **Legacy schema ambiguity:** older `loading_dispatch` / `loading_dispatch_items` scripts do not match the actual route repository. Current runtime routes use the `*_entries` tables.
15. **Frontend inconsistencies:** local UI paging/search only; no branch/status filter. The modal's “Save Changes” action saves as Draft. UI types include statuses like Confirmed but the backend does not define those statuses. UI date/header and line state is partly client-driven.

Recommended backend changes before relying on mobile integration for production-critical operations: bind organization scope to authenticated claims for query and header inputs; scope upsert/line replacement to the tenant; validate related master IDs and branch assignment; add request validation and status-transition rules; implement stable server paging/search and a detail route if needed; document/generate dispatch numbers and define idempotency; decide whether gunny-bag IDs/stock and attachments are part of the intended workflow.

## 11. Recommended Flutter API Integration Sequence

1. `POST /auth/login` with `{email,password,client:"mobile"}`; store bearer token securely and keep `expiresAt`.
2. Establish active organization and attach `x-organization-id` on every dispatch/master call.
3. Parallel-load customers, branches, items; optionally gunny bags if mobile UX should replace the web's free-text Bharthi.
4. `GET /loading-dispatch`; retain the returned full records and nested lines. Apply local filtering/pagination until a backend list query contract exists.
5. Create: submit complete header + `lines[]` to POST. Use ISO dates, numeric quantities and backend naming (`branchId`).
6. Edit: POST the full replacement aggregate using the existing header ID and every surviving line. Do not assume line-level patch semantics.
7. View: use the list row's complete nested details; no separate detail call exists.
8. Draft: POST with status Draft. Treat this as a normal upsert, not a protected draft workflow.
9. Approve/dispatch: PATCH status with an explicitly selected status. Expect 403 if `loading-dispatch.approve` is absent.
10. Delete: DELETE by ID; verify returned `data` boolean.
11. On scope/auth changes, clear cached records and masters, then reload under the new organization. Avoid showing data from a previous tenant while requests are pending.
12. Until backend gaps are addressed, add client-side safeguards for positive quantities, allowed status transitions, complete line arrays, and reasonable retry behavior—but recognize these do not replace server-side validation or tenant enforcement.

### Readiness summary

The existing backend is **partially ready, not fully ready** for Flutter integration. It supports authenticated organization-scoped list, aggregate save/upsert, status update, and physical delete, and shared master APIs can populate basic dropdowns. A mobile client can call those existing APIs using the contracts documented here. However, it must account for non-paginated full-list behavior, no detail route, no backend number generation/validation, replace-all line saves, status and tenant-scope gaps, lack of branch/master integrity checks, and the fact that Gunny Bag/Bharthi options are not part of the current dispatch flow. Production readiness depends on whether these documented limitations are acceptable or are addressed in backend work.
