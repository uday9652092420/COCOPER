# COCOPER Reports API & Functionalities Documentation

## 1. Project Overview

The web client is a React/TypeScript single-page application using hash-based routing. The backend is an Express/TypeScript API using PostgreSQL. API base URLs are configured in `src/config/api.ts`; the local fallback is `http://localhost:4004/api`. The backend mounts its routes under `/api`.

The reports are not implemented as a single report subsystem. Most report pages combine general transaction list endpoints with master-data endpoints and calculate filters, running balances, totals, and exports in React. Two report-specific backend reads are present:

- Profit & Loss stock valuation: `GET /api/profit-loss/stock-snapshot`.
- Labour Attendance Details: `GET /api/labour-attendance/details`.

The remaining reports either compose CRUD/list APIs or (Outstanding) use mock data. No server-side report pagination/filtering or report export endpoints were found.

## 2. Complete Reports Inventory

| Report | Web route | Sidebar | API endpoint(s) used | Method(s) | UI filters | Export | Mobile readiness |
|---|---|---|---|---|---|---|---|
| Purchase Register | `#/reports/purchase-register` | Yes | `/purchase-invoices`, `/suppliers`, `/branches` | GET | Search, supplier, branch, from/to dates | Frontend XLS, print/browser PDF | PARTIAL |
| Sales Register | `#/reports/sales-register` | Yes | `/direct-sales`, `/customers`, `/branches` | GET | Search, customer, customer type, branch, from/to dates | Frontend XLS, print/browser PDF | PARTIAL |
| Supplier Statement | `#/reports/supplier-statement` | Yes | `/suppliers`, `/purchase-invoices`, `/supplier-payments` | GET | Supplier, from/to dates | Frontend XLS, print/browser PDF | PARTIAL |
| Customer Statement | `#/reports/customer-statement` | Yes | `/customers`, `/direct-sales`, `/customer-receipts` | GET | Customer, from/to dates | Frontend XLS, print/browser PDF | PARTIAL |
| Labour Attendance Details | `#/reports/labour-attendance` | Yes | `/labour-attendance/details` | GET | None | Print; Excel/PDF unavailable | PARTIAL |
| Pending Dispatch | `#/reports/pending-dispatch` | Yes | `/loading-dispatch`, `/customers` | GET | Customer, displayed status, from/to dates | Frontend XLS, print/browser PDF, per-dispatch print | PARTIAL |
| Profit & Loss Statement | `#/reports/profit-loss` | Yes | `/direct-sales`, `/purchase-invoices`, `/cash-bank-expenses`, `/profit-loss/stock-snapshot` | GET | From/to dates | Frontend XLS, print/browser PDF | PARTIAL |
| Outstanding Report | `#/reports/outstanding` | **No** | None; imports static mock arrays | None | None | Toast-only mock actions | MISSING |

The seven sidebar items are defined in `src/components/layout/Sidebar.tsx`. `src/App.tsx` also defines the Outstanding route guarded by the `outstanding` permission, although the report is not included in the sidebar's `reportItems`. A search across all report pages and route definitions found no other report page.

## 3. Frontend Navigation and Component Mapping

| Report | Component | Router guard |
|---|---|---|
| Purchase Register | `src/pages/reports/PurchaseRegisterPage.tsx` | `PermissionGuard module="purchase-register"` |
| Sales Register | `src/pages/reports/SalesRegisterPage.tsx` | `PermissionGuard module="sales-register"` |
| Supplier Statement | `src/pages/reports/SupplierStatementPage.tsx` | `PermissionGuard module="supplier-statement"` |
| Customer Statement | `src/pages/reports/CustomerStatementPage.tsx` | `PermissionGuard module="customer-statement"` |
| Labour Attendance Details | `src/pages/reports/LabourAttendanceReportPage.tsx` | `PermissionGuard module="labour-attendance-report"` |
| Pending Dispatch | `src/pages/reports/PendingDispatchReportPage.tsx` | `PermissionGuard module="pending-dispatch"` |
| Profit & Loss Statement | `src/pages/reports/ProfitLossStatementPage.tsx` | `PermissionGuard module="profit-loss"` |
| Outstanding Report | `src/pages/reports/OutstandingReportPage.tsx` | `PermissionGuard module="outstanding"` |

These route guards and permission visibility determine access in the web UI. They do not create server endpoints or guarantee API authorization by themselves.

## 4. Backend API Inventory

### Report data APIs and permissions

| Report | Endpoint | Controller / handler | Service | Repository / query | Required permission |
|---|---|---|---|---|---|
| Purchase Register | `GET /api/purchase-invoices` | `listPurchaseInvoicesHandler` in `purchaseInvoice.controller.ts` | `listPurchaseInvoices` in `purchaseInvoice.service.ts` | `listPurchaseInvoicesRepo` in `purchaseInvoice.repository.ts` | `purchase-invoice.read` |
| Sales Register | `GET /api/direct-sales` | `listDirectSalesHandler` in `directSale.controller.ts` | No separate service; controller calls repository | `listDirectSales` in `directSale.repository.ts` | `sales.read` |
| Supplier Statement | `GET /api/purchase-invoices`, `GET /api/supplier-payments`, supplier list | Purchase handler above; `listSupplierPaymentsHandler`; `listSuppliersHandler` | Purchase service; supplier-payment handler has inline query; supplier master service | Purchase repository; supplier payment SQL in controller; supplier repository | `purchase-invoice.read`, `supplier-payment.read`; supplier master route has no module permission middleware |
| Customer Statement | `GET /api/direct-sales`, `GET /api/customer-receipts`, customer list | `listDirectSalesHandler`, `listCustomerReceiptsHandler`, `listCustomersHandler` | Receipt service requires organization header; direct sales called directly | Direct sale repository; customer receipt repository; customer repository | `sales.read`, `customer-receipt.read`; customer master route has no module permission middleware |
| Labour Attendance Details | `GET /api/labour-attendance/details` | `listLabourAttendanceDetailsHandler` | No separate service | Calls `listMobileAttendanceRepo` in `mobileAttendance.repository.ts` | `labour-attendance-report.read` |
| Pending Dispatch | `GET /api/loading-dispatch`, customer list | `listLoadingDispatches`; `listCustomersHandler` | No dispatch service | `listLoadingDispatchesRepo`; customer repository | `loading-dispatch.read`; customer master route has no module permission middleware |
| Profit & Loss | `GET /api/profit-loss/stock-snapshot` plus transaction reads | `getProfitLossStockSnapshotHandler`; other list handlers above and `listCashBankExpensesHandler` | Stock handler calls repository directly; cash bank has service | `getProfitLossStockSnapshot`; `listCashBankExpenses`; purchase/direct sale repositories | `profit-loss.read`, `sales.read`, `purchase-invoice.read`, `cash-bank-expense.read` |
| Outstanding Report | No API | None | None | No database query; `src/mock/db.ts` fixture imports | Web route guard only; no report API permission check possible |

`backend/src/modules/register/register.routes.ts` is an organization-registration endpoint (`POST /api/auth/register`), **not** a Purchase or Sales Register report API.

### Common API request conventions

- All routes below are relative to the configured API base (normally ending `/api`).
- Web API helpers send `Authorization: Bearer <token>` and, when selected, `x-organization-id`. See `src/utils/apiHeaders.ts`.
- JSON bodies are not used for report reads. Query parameters for the report filters are not sent, except `fromDate` and `toDate` on the Profit & Loss stock snapshot request.
- No report endpoint in this inventory accepts page, limit, sort, search, supplier/customer, branch, item, or status query parameters.
- A normal authorization failure from `requireModulePermission` is HTTP 401 `{ "success": false, "message": "Authentication is required." }`; permission or organization mismatch is HTTP 403 `{ "success": false, "message": "..." }`.
- Several APIs use different success and error envelopes. The exact examples are below. Routes using `AppError` flow through `backend/src/middleware/errorHandler.ts` and generally return `{ "status":"error", "message":"...", "details": ... }`. Some direct controllers instead return `{ "success":false, "message":"..." }`.

## 5. Report-Wise API Specifications

### Purchase Register

**Endpoint:** `GET {API}/purchase-invoices`
**Handler chain:** `listPurchaseInvoicesHandler` → `listPurchaseInvoices` → `listPurchaseInvoicesRepo`.
**Permission:** `purchase-invoice.read`.

Headers: `Authorization: Bearer <token>` and `x-organization-id: <organization UUID>`. No request body. The handler accepts optional `organizationId` query or `x-organization-id`; if no organization is resolved, repository lists all organizations. The web sends the organization header.

No date, supplier, branch, search, sort, or pagination parameters are consumed. The web loads the complete result and applies all report filters locally.

The response is a **bare JSON array**, not a `{success,data}` wrapper. Fields are projected by the repository:

```json
[
  {
    "id": "pi-1",
    "createdAt": "2026-10-19 10:15:00",
    "invoiceNo": "PIN-001",
    "organizationId": "org-uuid",
    "supplierId": "supplier-1",
    "branchId": "branch-uuid",
    "purchaseOrderId": null,
    "invoiceDate": "2026-10-19",
    "mode": "tonage",
    "loadingCost": 0,
    "marketCess": 0,
    "bagsAndSticks": 0,
    "freight": 0,
    "grandTotal": 12500,
    "outstandingAmount": 12500,
    "status": "Approved",
    "supplierPaymentReceiptStatus": false,
    "lines": [
      {
        "id": "pi-line-1",
        "itemId": "item-1",
        "quantityTons": 2,
        "discount": 0,
        "piecesPercentage": 0,
        "pieces": 100,
        "baseCost": 0,
        "actualQuantity": 100,
        "purchaseCost": 125,
        "purchaseAmount": 12500
      }
    ]
  }
]
```

The property set and aliases are from `PI_SELECT`; optional database values can be null, and numeric database values may be serialized as JSON numbers or numeric strings depending on pg type parsing. This is an illustrative shape, not a promise that every optional value is populated. Errors from the route are sent to global error middleware; e.g.:

```json
{"status":"error","message":"Failed to list purchase invoices","details":{"cause":"..."}}
```

The actual failure message can vary; `cause` details are not guaranteed to serialize.

### Sales Register

**Endpoint:** `GET {API}/direct-sales`
**Handler:** `listDirectSalesHandler` → `listDirectSales` in `directSale.repository.ts`.
**Permission:** `sales.read`.

Headers: bearer token and `x-organization-id`. No body, pagination, or date/filter parameters. Organization is resolved from query `organizationId` first, then header. With neither, repository lists all organizations.

Success is a **bare array**:

```json
[
  {
    "id": "ds-1",
    "invoice_no": "DS-0001",
    "directSaleNo": "DS-0001",
    "salesOrderNo": null,
    "organizationId": "org-uuid",
    "branchId": "branch-uuid",
    "customerId": "customer-1",
    "createdAt": "2026-10-19 10:15:00",
    "customerType": "Local",
    "invoiceDate": "2026-10-19",
    "invoiceTotal": 15000,
    "customerReceiptStatus": false,
    "approved": true,
    "charges": {"gunnyBags": 0, "transportation": 0, "loadingCharges": 0},
    "mode": "tonage",
    "quantity": 100,
    "lines": [
      {
        "id": "dsl-1",
        "itemId": "item-1",
        "quantity": 100,
        "discount": 0,
        "piecesPercentage": 0,
        "pieces": 100,
        "baseCost": 0,
        "actualQuantity": 100,
        "salesPrice": 150,
        "salesAmount": 15000
      }
    ],
    "gunnyBags": []
  }
]
```

Fields are from the repository query. Where `invoice_no` has an old timestamp-style format, the repository synthesizes `directSaleNo` using organization name prefix plus a row number; otherwise `directSaleNo` equals `invoice_no`. Errors are forwarded as global `{status:"error",message,details?}` envelopes.

### Supplier Statement source APIs

1. `GET {API}/suppliers` → `listSuppliersHandler`; organization query/header; no module permission middleware on the supplier master routes. Success `{ "success":true, "data":[...] }`. The statement uses `id`, `name`, `code`, and `organization_id`.
2. `GET {API}/purchase-invoices` → contract in Purchase Register; the report uses `supplierId`, `invoiceDate`, `invoiceNo`, `grandTotal`, `createdAt`, `id`.
3. `GET {API}/supplier-payments` → `listSupplierPaymentsHandler`; permission `supplier-payment.read`. Organization resolved from query or header; if omitted, SQL predicate allows all rows. Success:

```json
{
  "success": true,
  "data": [
    {
      "id": "sp-1",
      "paymentNumber": "SP-01",
      "supplierId": "supplier-1",
      "supplierName": "Supplier A",
      "date": "2026-10-19",
      "invoiceMode": "Invoice by Invoice",
      "paymentMode": "Bank",
      "amount": 5000,
      "purchaseInvoiceId": "pi-1",
      "remarks": null,
      "attachmentNames": null,
      "attachmentFiles": null,
      "approved": true,
      "organizationId": "org-uuid",
      "createdAt": "2026-10-19T10:15:00.000Z"
    }
  ]
}
```

**No request parameters** for date/supplier filtering or paging. Error from the payment list controller is HTTP 400 `{ "success":false, "message":"..." }`.

### Customer Statement source APIs

1. `GET {API}/customers` → `listCustomersHandler`, customer master service/repository. Organization query/header; no module permission middleware on customer master routes. Success `{success:true,data:[...]}`; statement uses `id`, `name`, `type`, `status`.
2. `GET {API}/direct-sales` → Sales Register API, permission `sales.read`. Statement uses sale ID/number/date/total/approval/org/created timestamp.
3. `GET {API}/customer-receipts` → `listCustomerReceiptsHandler` → `getCustomerReceiptsService` → `listCustomerReceiptsRepo`; permission `customer-receipt.read`. This service **requires `x-organization-id` specifically** (query parameter alone is not sufficient). No request body, date/customer query, or paging.

Success:

```json
{
  "success": true,
  "data": [
    {
      "id": "rcpt-1",
      "receipt_no": "RCP-01",
      "customer_id": "customer-1",
      "customer_name": "Customer A",
      "receipt_date": "2026-10-19",
      "invoice_mode": "Invoice by Invoice",
      "invoice_no": "DS-0001",
      "amount": 5000,
      "payment_mode": "Cash",
      "remarks": null,
      "approved": true,
      "organization_id": "org-uuid",
      "created_at": "2026-10-19 10:15:00"
    }
  ]
}
```

Error is HTTP 400 `{ "success":false, "message":"Organization is required to access customer receipts." }` for a missing organization header; other query errors are also wrapped as HTTP 400 by the controller.

### Labour Attendance Details

**Endpoint:** `GET {API}/labour-attendance/details`
**Handler:** `listLabourAttendanceDetailsHandler` → `listMobileAttendanceRepo` (under `modules/mobile/mobileAttendance.repository.ts`).
**Permission:** `labour-attendance-report.read`.

Headers: bearer token, `x-organization-id` required by handler; optional `x-branch-id`. The report service sends both via web helpers. Query `organizationId` is also accepted by the handler, but the route permission middleware only checks a supplied org header against claims. No body, date filter, page, sort, search, or staff filter.

Success:

```json
{
  "success": true,
  "data": [
    {
      "id": "attendance-uuid",
      "labour_name": "Temporary Labour",
      "user_id": "user-uuid",
      "attendance_date": "2026-10-19",
      "in_time": "2026-10-19T03:30:00.000Z",
      "out_time": null,
      "total_working_hours": 0,
      "is_working": true,
      "organization_id": "org-uuid",
      "branch_id": "branch-uuid",
      "source": "mobile"
    }
  ]
}
```

The query filters by `organization_id`, and by `branch_id` only if `x-branch-id` is present; order is attendance date descending then in-time descending. The handler does not verify that the supplied branch is assigned to the requesting user. Errors from the report handler are `{success:false,message}`; permission middleware may instead return 401/403.

### Pending Dispatch source APIs

1. `GET {API}/loading-dispatch` → `listLoadingDispatches` / `listLoadingDispatchesRepo`, permission `loading-dispatch.read`. Requires bearer token and organization via header or `organizationId` query. Success `{success:true,data:[...]}` with header and nested `lines[]` data; see `LOADING_DISPATCH_API_DOCUMENTATION.md` for its source-derived full response schema. No filters or pagination.
2. `GET {API}/customers` → customer master API described above. Used only to resolve displayed customer names.

No dedicated Pending Dispatch endpoint exists. No request parameters are sent for report filtering.

### Profit & Loss Statement source APIs

The frontend loads:

- `GET {API}/direct-sales` (permission `sales.read`; bare array).
- `GET {API}/purchase-invoices` (permission `purchase-invoice.read`; bare array).
- `GET {API}/cash-bank-expenses` (permission `cash-bank-expense.read`; `{success:true,data:[...]}`).
- `GET {API}/profit-loss/stock-snapshot?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD` (permission `profit-loss.read`).

The stock snapshot request requires valid `fromDate` and `toDate` strings matching `YYYY-MM-DD`; it has no request body and takes organization from `x-organization-id` or the verified token claim. Its successful response is:

```json
{
  "success": true,
  "data": {
    "openingUnits": 100,
    "openingAmount": 12000,
    "closingUnits": 90,
    "closingAmount": 10800
  }
}
```

The numbers above illustrate the actual keys and numeric types; values are sourced from the database. Invalid/missing dates return HTTP 400:

```json
{"success":false,"message":"Valid fromDate and toDate values are required."}
```

Other caught calculation failures also return HTTP 400 `{success:false,message}`. Transaction list endpoints have no report date parameters; they return entire organization lists and the frontend date-filters those in memory.

`GET /cash-bank-expenses` requires `cash-bank-expense.read`; organization header is required by service. Its response fields include `id`, `organizationId`, `branchId`, `branch`, `date`, `paymentMode`, `transactionType`, `amount`, `description`, `attachments`, `approved`, and `createdAt`.

### Outstanding Report

There is no request. `OutstandingReportPage.tsx` reads fixed arrays `purchaseInvoices`, `supplierPayments`, `suppliers`, `directSales`, and `customers` from `src/mock/db.ts`. The exported/printed actions only display mock toasts. There is no successful API response shape to document.

## 6. Request and Response JSON Examples

Report reads are GET requests without body. Representative cURL invocations:

```bash
curl -H "Authorization: Bearer <token>" \
     -H "x-organization-id: <organization-uuid>" \
     "<API_BASE>/purchase-invoices"

curl -H "Authorization: Bearer <token>" \
     -H "x-organization-id: <organization-uuid>" \
     "<API_BASE>/direct-sales"

curl -H "Authorization: Bearer <token>" \
     -H "x-organization-id: <organization-uuid>" \
     "<API_BASE>/supplier-payments"

curl -H "Authorization: Bearer <token>" \
     -H "x-organization-id: <organization-uuid>" \
     "<API_BASE>/customer-receipts"

curl -H "Authorization: Bearer <token>" \
     -H "x-organization-id: <organization-uuid>" \
     -H "x-branch-id: <branch-uuid>" \
     "<API_BASE>/labour-attendance/details"

curl -H "Authorization: Bearer <token>" \
     -H "x-organization-id: <organization-uuid>" \
     "<API_BASE>/loading-dispatch"

curl -G -H "Authorization: Bearer <token>" \
     -H "x-organization-id: <organization-uuid>" \
     --data-urlencode "fromDate=2026-10-01" \
     --data-urlencode "toDate=2026-10-19" \
     "<API_BASE>/profit-loss/stock-snapshot"
```

`<API_BASE>` includes the `/api` prefix. cURL examples are illustrative requests using the source-defined header and query names. `GET /suppliers`, `/customers`, and `/branches` are additional shared master lookups; their schemas are summarized above and they use the same base and org headers.

## 7. Report-Wise Business Logic

### Purchase Register

- Data source is every invoice returned by `GET /purchase-invoices`; `PI_SELECT` LEFT JOINs `purchase_invoices pi` to `purchase_invoice_items pii` on `pi.id = pii.purchase_invoice_id`, groups by invoice ID, and JSON-aggregates line values by line creation time.
- Supplier and branch display names are resolved in the browser from separate supplier and branch lists; there are no joins for those labels in the purchase query.
- If an organization is selected, the frontend additionally retains only `invoice.organizationId === selectedOrganizationId`.
- Search is substring matching on invoice number, supplier name, and branch name. Supplier and branch IDs and date interval are also applied on the client.
- Sorting is invoice date ascending, then invoice number using numeric-aware locale comparison. Date helper accepts `DD/MM/YYYY` or whatever Date can parse; invalid date is treated as timestamp zero.
- Amount per row is `grandTotal`; total is sum of filtered `grandTotal` values. No report-specific opening/closing balance or amount recalculation.

### Sales Register

- Data is every direct sale from `GET /direct-sales`; backend joins customers to derive `customerType`, organizations to generate a display sale number when needed, direct sale items to aggregate `quantity` and JSON `lines`, and correlated subquery reads direct-sale gunny bag rows.
- Customer and branch names are resolved from separate master API results; sale branch is `branchId ?? warehouseId`.
- Client retains selected organization, then filters search text over customer name, branch name and directSaleNo; it also filters customer ID, type, branch and date range.
- Sort: invoice date ascending only.
- Table Amount is `invoiceTotal`; report total is sum of filtered `invoiceTotal`.
- The page does not filter on `approved`; all returned direct sales are eligible for the register.

### Supplier Statement

- Combines scoped purchase invoice rows with supplier payments from three complete API results. Supplier list is client-filtered by selected organization.
- Rows for a selected supplier are filtered to the selected supplier ID. Purchases contribute `purchase = grandTotal`; payments contribute `payment = amount`.
- Date range is applied **before** computing running balance. Each included row updates `balance += purchase - payment`, starting at zero for the visible interval; there is no fetched/computed opening balance before `fromDate`.
- Sort attempts to anchor payments linked to purchase invoices to that invoice's date/created timestamp/ID; standalone payments use their own values. Final tie-breaker is voucher. Same anchor purchase precedes payment.
- `totalPurchase` and `totalPayment` are sums of filtered visible rows; closing balance is last running balance. No approval filter is applied to payments.
- API/store values are not joined by backend as a statement. Payment `purchaseInvoiceId` links to the purchase row only in the client.

### Customer Statement

- Combines organization-filtered direct sales with organization-filtered customer receipt list.
- Sales are included only when `approved === true`; receipts are not filtered by `approved`.
- Sales amount is `invoiceTotal`; receipt amount is `amount`. Date range is applied before the cumulative balance; balance starts at zero for the selected date window and updates as `balance += sales - receipt`. There is no opening balance.
- Sort is date ascending, then `createdAt` ascending; same-date receipt is ordered before sale; voucher is final numeric-aware tie-breaker.
- Voucher is `directSaleNo ?? invoiceNo ?? id` for sales and `receipt_no` for receipts.
- Totals are sums of visible sales and receipts; closing balance is last running balance.

### Labour Attendance Details

- Report is mobile-source-only. Handler calls `listMobileAttendanceRepo`, which reads `mobile_labour_attendance` with `organization_id = $1` and optional `branch_id = $2`; order by `attendance_date DESC, in_time DESC`.
- No join is made to labour master or user table; name comes from `labour_name`.
- `total_working_hours` is normalized to a number by the repository and rendered with `.toFixed(2)`. There is no attendance calculation in this report handler; check-in/checkout workflow stores the total. The endpoint marks `is_working` based on `out_time === null`.
- The web report does not include regular web labour attendance rows. The separate labour payments list API does merge web and mobile rows, but this detail report does not use that list.

### Pending Dispatch

- Reads complete organization-scoped dispatch entries with nested lines and separately loads customers for name display. No customer join in dispatch query.
- Display status maps exactly `dispatchStatus === "Dispatched"` to `Dispatched`; **every other backend status** (Draft, Approved, Confirmed, arbitrary values) is rendered as `Pending`.
- Date filter uses `dispatchDate || lines[0]?.date || ""`. From/to dates are inclusive string comparisons after normalization to ISO; malformed date input normalizes to empty and behaves as no date filter.
- Status filter default is Pending; options are All, Pending, Dispatched. Customer/date/status filters are all client-side. Count is number of header records, not line quantity.
- Table has dispatch number, customer name, lorry, driver, driver mobile, displayed status. A separate per-row print view contains line dates/items/Bharthi/quantity/loaded/pending where available.

### Profit & Loss Statement

The frontend calculates the statement from API-supplied transaction lists and a database stock snapshot:

- `salesAmount`: sum `invoiceTotal` for direct sales whose `invoiceDate` is in range.
- `purchaseAmount`: sum `grandTotal` for purchase invoices in range.
- `salesUnits` / `purchaseUnits`: sum each line's `actualQuantity ?? quantityTons ?? quantity ?? 0`. These unit totals are shown in stock/movement presentation but not in the final monetary P&L rows.
- Cash/bank entries are retained only if `approved` and date is in range. `transactionType === "Income"` amounts add to other income; `"Expenses"` amounts add to expenses.
- `costOfGoodsSold = openingAmount + purchaseAmount - closingAmount`.
- `grossProfit = salesAmount - costOfGoodsSold`.
- `netProfit = grossProfit + otherIncome - expenses`.
- Negative values are displayed in parentheses and P&L currency uses `en-IN`, INR, maximum 2 fractional digits.

The stock snapshot SQL returns:

- opening units/amount and closing units/amount across scoped branch/item inventory.
- `item_stock_ledger` net quantity = `COALESCE(in_quantity_stock,0) - COALESCE(out_quantity_stock,0)`.
- opening ledger movement is through `fromDate - 1`; closing movement through `toDate`.
- item scope is the union of `item_branch_stock` and ledger item groups.
- opening/closing units are the current stock row adjusted by total historical ledger units plus the ledger balance at the respective cutoff.
- opening valuation uses latest Purchase ledger rate on/before `fromDate - 1`, falling back to `item_branch_stock.base_cost`.
- closing valuation uses latest ledger rate of any stock type on/before `toDate`, falling back to base cost.
- stock snapshot applies organization scope (or all orgs if null) but does not filter branch.

The SQL does not receive sales/purchase totals and does not calculate gross/net profit; those calculations are frontend-only.

### Outstanding Report

- Mock suppliers: outstanding = sum of mock purchase invoice `grandTotal` by supplier minus mock supplier payment amount by supplier.
- Mock customers: outstanding = sum of mock direct sale `invoiceTotal` by customer. Code explicitly has no receipt data in its mock database and assumes the full sales amount is outstanding.
- Zero outstanding rows are removed; total outstanding is sum of remaining supplier and customer rows.
- This is not a reliable live financial balance and has no backend counterpart.

## 8. Database Tables and Relationships

Report source queries are described in source code; tables and relationships referenced by those queries:

| Report | Tables queried | Join / relation |
|---|---|---|
| Purchase Register | `purchase_invoices`, `purchase_invoice_items`; plus master list reads `suppliers`, `branches` | `purchase_invoice_items.purchase_invoice_id = purchase_invoices.id`; header groups by `pi.id`. Supplier/branch names resolved client-side. |
| Sales Register | `direct_sales`, `direct_sale_items`, `customers`, `organizations`, `direct_sale_gunny_bags`; plus `branches` / `customers` master reads | `customers.id = ds.customer_id`, `organizations.id = ds.organization_id`, `direct_sale_items.direct_sale_id = ds.id`; correlated bag subquery by direct sale ID. |
| Supplier Statement | `purchase_invoices`, `purchase_invoice_items`, `supplier_payments`, `suppliers` | Purchase invoice to items as above. Client links payment by `purchaseInvoiceId`; supplier selection by IDs. |
| Customer Statement | `direct_sales`, `direct_sale_items`, `customers`, `customer_receipts` | Customer receipts LEFT JOIN customers on customer ID; direct sales LEFT JOIN customer in direct-sale listing. Statement joins transactions client-side by customer ID. |
| Labour Attendance Details | `mobile_labour_attendance` | No joins. Optional branch restriction on `branch_id`. |
| Pending Dispatch | `loading_dispatch_entries`, `loading_dispatch_entry_lines`, `customers` master list | Entry lines grouped by parent dispatch ID; customer names resolved client-side. |
| Profit & Loss | `direct_sales`, `direct_sale_items`, `purchase_invoices`, `purchase_invoice_items`, `cash_bank_expenses`, `branches`, `item_stock_ledger`, `item_branch_stock` | Cash-bank query INNER JOINs branch by branch ID and matching organization; ledger/stock grouped by organization, branch, item. |
| Outstanding | None at runtime | Mock fixture arrays only. |

### Key data fields and indexed filter paths

- Invoice register query uses `purchase_invoices.organization_id`; result sorted by `created_at`, while date filtering uses `invoice_date` in frontend. SQL scripts/dump include organization and invoice-number indexes; historical `purchase_invoice.sql` lists invoice date and supplier indexes. No report-specific compound index guarantees all UI filters.
- Sales list filters organization in SQL and sorts by created time. Dump contains indexes on direct sale organization/customer/approval, customer ID, sale date, and invoice number. `direct_sale_items` index on parent ID is defined in dump.
- Supplier payment list filters organization and sorts created/payment date; dump lists organization, supplier, date, and purchase invoice indexes.
- Customer receipt list filters organization and orders receipt date/created time; SQL files/dump list customer ID, date, and receipt number indexes.
- Attendance details query filters organization and optional branch, ordered attendance date/in-time. Dump lists `idx_mobile_labour_attendance_scope(organization_id,branch_id,attendance_date)` and user/date index.
- Pending dispatch query filters organization and sorts header created time; dump lists organization index and line parent index. No dispatch date/status/customer index was found for this route.
- Stock snapshot uses `item_stock_ledger` scoped by organization and date, grouped by organization/branch/item; dump lists `idx_item_stock_ledger_scope_date(organization_id,branch_id,item_id,transaction_date)` and `item_branch_stock` organization/item index.
- These are source SQL/dump definitions and do not prove which indexes exist in a particular deployed database.

## 9. UI Filters and Functionalities

| Report | Search/filter UI | Mandatory? | Clear / generate | Pagination / sorting | Other UI |
|---|---|---|---|---|---|
| Purchase Register | Submitted text over invoice/supplier/branch; supplier, branch, from/to date | None required; filters optional | SearchFilterPanel Search submits text; its Clear button clears text; other filters apply reactively | 20 rows/page, Previous/Next/page numbers; date asc then invoice no | Refresh; loading row and “No records found”; total purchase amount footer callout |
| Sales Register | Submitted text over customer/branch; customer, type (`Local`,`Red`,`Premium`), branch, from/to date | None | SearchFilterPanel Search submits text; Clear clears text; other filters apply reactively | 20 rows/page; date asc | Refresh; loading/empty row; total sales amount callout |
| Supplier Statement | Supplier, from/to date | Supplier selection required to generate any rows; date optional | Refresh; filters reactive; no dedicated clear button | 15 rows/page; Previous/Next/page buttons; deterministic date/created/anchor/voucher sort | Supplier code badge; totals footer; no explicit empty-state message |
| Customer Statement | Customer, from/to date | Customer selection required to generate rows; date optional | Refresh; filters reactive; no dedicated clear button | 15 rows/page; Previous/Next/page buttons; date/created/type/voucher sort | Customer type/status appears in dropdown; totals footer; no explicit empty-state message |
| Labour Attendance Details | None | None | Refresh | None; backend order only | Loading spinner; empty row message; print; export buttons report unavailable |
| Pending Dispatch | Customer, displayed status, from/to date | None; status defaults Pending | Clear resets customer/date and status to Pending; filters reactive | 15 rows/page, Previous/Next/page numbers; no additional sort in page | Refresh, total header count, print/export; DataGrid row print/detail print |
| Profit & Loss | From/to date | None (defaults to last month through today) | Refresh; date changes reload and recalculate | None | Stock/movement and expense/income summary cards/sections; loading panel |
| Outstanding | None | None | Refresh only shows mock toast | None | Summary table/footer; all data static/mock |

Across report pages there is no column chooser, chart, column sort interaction, or selectable page size. Export handlers generally export filtered records, not only the currently visible page.

## 10. Report Column Definitions

All formatting below is frontend-side unless specified.

| Report | Visible columns / order | Data and formatting | Totals / details |
|---|---|---|---|
| Purchase Register | Date; Invoice No; Supplier; Branch; Amount | Date via shared `formatDate`; amount via shared `formatAmount`; IDs mapped to master names | Total filtered `grandTotal`, formatted currency; no per-page total |
| Sales Register | Date; Customer; Type; Branch; Amount | Date `formatDate`; amount `formatAmount`; branch resolves `branchId ?? warehouseId` | Total filtered `invoiceTotal`; no per-page total |
| Supplier Statement | Date; Voucher; Purchase; Payment; Running Balance | Date `formatDate`; currency `formatCurrency` INR, max two decimals; negative values in parentheses; zero purchase/payment rendered blank | Footer totals purchase/payment and last running balance |
| Customer Statement | Date; Voucher; Sales; Receipt; Running Balance | Same date/currency formatting; zeros in sales/receipt rendered blank | Footer totals sales/receipt and closing balance |
| Labour Attendance Details | Attendance Date; Labour Name; In Time; Out Time; Total Working Hours | Date localized with `toLocaleDateString`; time localized 2-digit hour/minute; hours fixed to 2 decimal places | No totals/footer |
| Pending Dispatch | Dispatch No; Customer; Lorry No; Driver Name; Driver Mobile; Status | IDs resolved to customer names; status remapped to Pending/Dispatched | Footer/callout is count of header records after filters; row print contains line details |
| Profit & Loss | Particulars; Amount (INR) | Number formatted `en-IN`, INR, max 2 decimals; negative values parenthesized in statement | Stock cards show units, implied rate (amount/units), amounts; rows show sales, opening stock, purchases, closing stock, COGS, gross profit, expenses, other income, net profit/loss |
| Outstanding | Type; Code; Name; Outstanding | Type Supplier/Customer; currency via shared formatter | Total outstanding footer; mock only |

No explicit column data-type declarations are used by the report tables; field types originate from API/database data and are described in section 5 and section 8.

## 11. Export and Print Functionalities

No report export API, PDF library, Excel library, or CSV generation implementation was found. Exports are web-only:

| Report | Excel | PDF | Print | Data scope |
|---|---|---|---|---|
| Purchase Register | Builds HTML table and downloads Blob as `application/vnd.ms-excel`, filename `.xls` | Opens HTML in popup and invokes `window.print()`; browser can save as PDF | Same popup print | Full filtered records, independent of current page |
| Sales Register | Same HTML-as-Excel Blob, `.xls` | Browser print-to-PDF | Popup print | Full filtered records |
| Supplier Statement | HTML-as-Excel Blob, `.xls` | Browser print-to-PDF | Popup print | Full statement rows after supplier/date selection, independent of pagination |
| Customer Statement | HTML-as-Excel Blob, `.xls` | Browser print-to-PDF | Popup print | Full statement rows after customer/date selection |
| Labour Attendance Details | Unavailable; toast says export unavailable | Unavailable; toast says export unavailable | `window.print()` current page | Current rendered content |
| Pending Dispatch | HTML table Blob as `.xls` | Reuses print popup for filtered rows | Reuses print popup; separate per-dispatch print includes detail lines | All filtered dispatches, not current page |
| Profit & Loss | HTML table Blob `.xls` of summary particulars/amounts | Browser print-to-PDF | Popup print | Summary rows only, for selected period |
| Outstanding | Toast only (“mock”) | Toast only (“mock”) | Toast only (“mock”) | No file or print output |

The web's “PDF” action does not create a PDF file using a backend or PDF-generation package; it invokes the browser print dialog. Flutter needs native export/printing implementation or a separate export service; no existing backend export can be reused.

## 12. Authentication and Organization Context

- The app uses a signed HMAC-SHA256 token in bearer form. The token has an 8-hour expiry and verification checks the active token ID in `auth_sessions`. Authentication implementation is in `backend/src/modules/auth/auth.token.ts` and `auth.session.ts`.
- Web helpers read persisted token and selected organization in `src/utils/apiHeaders.ts`; selected org is sent as `x-organization-id`.
- Protected transaction/report APIs use `requireModulePermission`; super-admin and `OWNER` role bypass individual permission lookup. Other roles are checked against `user_permissions` for `<module>.<action>`.
- Report endpoint permissions are in section 4. The report pages also have route-level permission guards, but backend checks are required for mobile.
- Organization isolation is not consistent:
  - Purchase invoices, direct sales, supplier payments and dispatch list use organization query/header filters. Missing scope can make some repositories return all rows; payment list explicitly queries all if org is null.
  - Customer receipt list requires `x-organization-id`.
  - Labour attendance report requires org via query or header and filters by it; optional branch header only narrows data.
  - Profit stock snapshot uses header organization or authenticated claim as fallback; query uses `organization_id` and supports null (all organizations).
  - Middleware compares a supplied `x-organization-id` against non-super-admin claims, but generally does not validate a supplied `organizationId` query parameter against claims. A mobile client should send the header, avoid query-based tenant selection, and never infer tenant isolation solely from client-side filtering.
- Branch handling is report-specific:
  - Purchase/Sales branch filters are performed in the frontend; list APIs return all branches’ transactions in the organization.
  - Pending Dispatch has no branch filter.
  - Labour details may send `x-branch-id`; repository filters by it but the report handler does not confirm branch assignment.
  - Profit & Loss snapshot aggregates all organization branches; no branch parameter.
- Customer, supplier, and branch master routes used by these pages do not have module permission middleware (frontend navigation may still guard access). Do not rely on their lack of middleware as authorization.

**Flutter recommendation:** request with bearer token and `x-organization-id` for all applicable APIs, including master lookups; follow endpoint permission requirements and session expiry; clear local result/master caches on organization change. Do not send a different organization ID via query. Existing API behavior requires backend scope hardening for a robust tenant boundary.

## 13. Pagination and Performance

- Backend report lists return the full matching organization dataset; no report endpoint has `page`, `limit`, `offset`, cursor, or pagination envelope.
- UI page sizes are constants: 20 for Purchase and Sales Register, 15 for both statements, 15 for Pending Dispatch. They are client-side array slices.
- Date, customer/supplier/branch/status/search filtering and most sorting are client-side. The API list requests still fetch complete histories.
- Purchase invoice and direct sales list endpoints aggregate all child rows using JSON aggregation and group by header; large tenant histories can produce large payloads and memory use.
- Supplier/Customer statements fetch and join client-side transaction datasets rather than a single statement query. Purchase/sales/receipt/payment requests are unpaged.
- Profit & Loss fetches all sales, purchases, and cash/bank entries; only stock snapshot is date-ranged in SQL. Frontend filters transaction lists by date.
- Attendance and dispatch endpoints also return all matching rows; no report date filter is available.
- No SQL N+1 pattern appears in the main report list queries. Some backend update/outstanding recalculation operations do iterate invoices and issue updates, but they are not report-read paths. The report pages use repeated array `.find()` lookups for labels, which can create client-side O(rows × master-list) work.
- Indexes relevant to org/date/parent queries are listed in section 8. Date indexes are missing or not verified for several high-volume paths (especially dispatch and purchase invoice `invoice_date` in the current dump).

Recommended, not implemented: server-side filters/pagination with stable ordering; report aggregation endpoints for statements and P&L; ensure indexes align with actual where/order predicates; limit large list payloads; return selected-period data instead of all historical transaction data; avoid reconstructing running balances from only a page of data.

## 14. Mobile API Readiness Matrix

| Report | Readiness | Why |
|---|---|---|
| Purchase Register | PARTIAL | Existing invoice list and supplier/branch masters can be consumed, but API returns all organization rows with no filters/pagination. UI filtering, sorting, totals, and exports must be reproduced in Flutter. |
| Sales Register | PARTIAL | Existing direct-sale/customer/branch reads provide required data; full list, frontend filters/total, and no paging server-side. |
| Supplier Statement | PARTIAL | APIs expose invoices, payments, suppliers, but no statement endpoint. Flutter must reproduce row composition, date filter, anchor sort, running balance, and totals exactly; org filtering and no pagination are concerns. |
| Customer Statement | PARTIAL | APIs expose sales, receipts, customers, but no statement endpoint. Client must reproduce sales-approved-only rule, receipt inclusion, sorting, range-running balance and totals. |
| Labour Attendance Details | PARTIAL | Report-specific endpoint exists and is mobile-consumable with `data[]`, but it has no date/pagination filters, only mobile attendance, optional branch scoping without branch assignment check, and print-only web behavior. |
| Pending Dispatch | PARTIAL | Dispatch list includes nested lines and customer lookup exists, but no report-specific status/date/customer server filters, pagination, or strict status semantics; UI maps every non-Dispatched status to Pending. |
| Profit & Loss | PARTIAL | Stock snapshot API calculates valuation; other data and final COGS/profit calculations are client-side. The full transaction feeds are unpaged; Flutter must reproduce the exact formula and date scope. |
| Outstanding Report | MISSING | Uses hardcoded/mock arrays and mock actions. No current suitable API or reliable live outstanding aggregation. |

None of the current reports is fully READY if “directly reusable” means server-filtered, paginated, mobile-ready report response. The transaction/stock/attendance APIs are reusable as source data with careful replication of front-end rules.

## 15. Missing APIs and Required Changes

### Missing or incomplete features

1. No live Outstanding Report endpoint or live Outstanding page data.
2. No statement endpoints for supplier/customer running balances.
3. No report-specific purchase/sales register endpoints; general transaction lists only.
4. No server-side filters (dates, IDs, search, status/branch) for register and dispatch lists.
5. No server-side pagination or selectable sorting for relevant lists.
6. No Profit & Loss summary endpoint; only stock valuation is calculated server-side.
7. Attendance details exposes mobile attendance records only; web-entered labour attendance is not in that report.
8. No report export API. Labour Attendance exports are explicitly unavailable; Outstanding export buttons are mock.
9. Missing/uneven tenant scoping risk where no organization is sent, where query organization IDs are accepted, or where authorization middleware validates only the organization header.
10. Attendance branch filter is not checked against user branch assignments in the report handler.

### Suggested changes for planning (not implemented)

- Enforce organization from authenticated claims for organization users and reject mismatched query/header scope consistently.
- Add server-side validated report filters and pagination, with deterministic sort and response pagination metadata.
- Add a customer statement and supplier statement query/endpoint if a single source of truth is preferred; retain current front-end formulas until parity is tested.
- Add an Outstanding data source/definition before implementing that report; current mock arithmetic is not a valid substitute for posted balances/receipts.
- Confirm whether labour attendance report should show mobile-only attendance or both web and mobile records.
- Decide whether export/print is a Flutter responsibility or needs a backend document endpoint.
- Preserve current UI rules when moving calculations: approved-only customer sales; all customer receipts; payment inclusion behavior; P&L approval and date rules; pending status remapping.

## 16. Recommended Flutter Integration Architecture

1. Build a shared authenticated API client with bearer token, org header, error-envelope parsing, and no silent organization fallback.
2. Make each repository method accurately reflect returned envelope shape: bare arrays for invoices/direct sales, wrapped data for receipts/payments/dispatch/attendance/cash-bank, wrapped master data.
3. Add a tenant-aware cache key and invalidate all report/master data when selected organization or branch changes.
4. Implement client-side equivalents of current filtering/calculation only where the web currently does it, preserving the stated sorting, approval, status, date, and running-balance semantics. Do not duplicate the stock valuation SQL calculation; use `stock-snapshot` values.
5. Use bounded loading and error states, but note existing API full-list behavior. Large datasets will need backend paging before scalable mobile use.
6. Treat report exports as separate native Flutter capabilities; there is no backend export API to call.
7. Do not implement Outstanding against mock formulas as if they represent production balances; the API/business definition must be established first.

## 17. API Testing Examples (Postman/cURL)

Postman setup:

- Base URL: configured backend base ending in `/api`.
- Authorization: Bearer Token, using the token returned by application login.
- Headers: `x-organization-id: <organization UUID>`; add `x-branch-id` only for Labour Attendance Details if branch filtering is required.
- Use GET for all examples. No request body for report calls.

Examples:

```bash
curl -H "Authorization: Bearer <token>" -H "x-organization-id: <org-id>" \
  "<API_BASE>/purchase-invoices"

curl -H "Authorization: Bearer <token>" -H "x-organization-id: <org-id>" \
  "<API_BASE>/direct-sales"

curl -H "Authorization: Bearer <token>" -H "x-organization-id: <org-id>" \
  "<API_BASE>/supplier-payments"

curl -H "Authorization: Bearer <token>" -H "x-organization-id: <org-id>" \
  "<API_BASE>/customer-receipts"

curl -H "Authorization: Bearer <token>" -H "x-organization-id: <org-id>" \
  -H "x-branch-id: <branch-id>" "<API_BASE>/labour-attendance/details"

curl -H "Authorization: Bearer <token>" -H "x-organization-id: <org-id>" \
  "<API_BASE>/loading-dispatch"

curl -G -H "Authorization: Bearer <token>" -H "x-organization-id: <org-id>" \
  --data-urlencode "fromDate=2026-10-01" --data-urlencode "toDate=2026-10-19" \
  "<API_BASE>/profit-loss/stock-snapshot"
```

The dates on the stock snapshot query must be ISO `YYYY-MM-DD`. Adding undocumented `page`, `limit`, search, or filter query parameters will not produce server filtering.

## 18. Source Code File References

### Navigation and report pages

- `src/App.tsx` — route definitions and report permission guards.
- `src/components/layout/Sidebar.tsx` — visible report menu list; Outstanding omitted.
- `src/pages/reports/PurchaseRegisterPage.tsx`
- `src/pages/reports/SalesRegisterPage.tsx`
- `src/pages/reports/SupplierStatementPage.tsx`
- `src/pages/reports/CustomerStatementPage.tsx`
- `src/pages/reports/LabourAttendanceReportPage.tsx`
- `src/pages/reports/PendingDispatchReportPage.tsx`
- `src/pages/reports/ProfitLossStatementPage.tsx`
- `src/pages/reports/OutstandingReportPage.tsx`
- `src/components/common/Toolbar.tsx`, `PaginationControls.tsx`, `SearchFilterPanel.tsx`

### API clients

- `src/config/api.ts` — API base URL.
- `src/utils/apiHeaders.ts` — bearer and organization/branch headers.
- `src/services/purchaseinvoiceservices/purchaseInvoice.service.ts`
- `src/services/directsalesservices/directSale.service.ts`
- `src/services/supplierpaymentservices/supplierPayment.service.ts`
- `src/services/customerservices/customer.service.ts`
- `src/services/supplierservices/supplier.service.ts`
- `src/services/branchesservices/branches.service.ts`
- `src/services/mobileattendance.service.ts`
- `src/services/loadingdispatch.service.ts`
- `src/services/cashbankexpenseservices/cashBankExpense.service.ts`
- `src/services/profitloss.service.ts`

### Backend routes, handlers, and queries

- `backend/src/app.ts`, `backend/src/routes/index.ts` — API prefix and mounted route modules.
- `backend/src/middleware/modulePermission.ts`, `backend/src/middleware/errorHandler.ts` — route authorization and common errors.
- `backend/src/modules/purchase-invoices/purchaseInvoice.routes.ts`, `purchaseInvoice.controller.ts`, `purchaseInvoice.service.ts`, `purchaseInvoice.repository.ts` — purchase list SQL and response.
- `backend/src/modules/direct-sales/directSale.routes.ts`, `directSale.controller.ts`, `directSale.repository.ts` — direct sale list SQL and response.
- `backend/src/modules/supplier-payments/supplierPayment.routes.ts`, `supplierPayment.controller.ts` — payment list query is in controller.
- `backend/src/modules/customer-receipts/customerReceipt.routes.ts`, `customerReceipt.controller.ts`, `customerReceipt.service.ts`, `customerReceipt.repository.ts`.
- `backend/src/modules/labour-attendance/labourAttendance.routes.ts`, `labourAttendance.controller.ts`.
- `backend/src/modules/mobile/mobileAttendance.repository.ts` — mobile attendance query.
- `backend/src/modules/loading-dispatch/loadingDispatch.routes.ts`, `loadingDispatch.controller.ts`, `loadingDispatch.repository.ts`.
- `backend/src/modules/cash-bank-expenses/cashBankExpense.routes.ts`, `cashBankExpense.controller.ts`, `cashBankExpense.service.ts`, `cashBankExpense.repository.ts`.
- `backend/src/modules/profit-loss/profitLoss.routes.ts`, `profitLoss.controller.ts`, `profitLoss.repository.ts`.
- `backend/src/modules/auth/auth.token.ts`, `auth.session.ts` — token creation, verification and active sessions.
- `src/mock/db.ts` — Outstanding report's mock-only data source.
- `db/24_item_stock_ledger.sql`, `db/initial/backup.sql` — stock ledger and index definitions; the database dump is a snapshot, not proof of live deployment state.

### Deliverables summary

**A. Reports Inventory Matrix:** Section 2.
**B. API Mapping Matrix:** Section 4.
**C. UI Functionality Matrix:** Section 9.
**D. Mobile Implementation Dependency Matrix:** Section 14.
