# COCOPER Finance Modules — Development Testing and Readiness Audit

**Audit date:** 2026-11-11
**Scope:** Static inspection of the current frontend routes/components, Finance
API routes/controllers/services, active Finance schema migrations, permissions,
and the prepared Finance demo SQL/documentation.
**Database status:** Not connected. No SQL, seed, migration, API request, build,
or browser-authenticated workflow was executed. Seed totals below are expected
values from the script, not values retrieved from a database.

## Executive summary

The application has an active Organization-scoped Finance API in
`backend/src/modules/finance/finance.routes.ts`, backed by Finance migrations
42–44. Its tenant context is resolved from the authenticated request; a
selected Branch is separately checked against `user_branches` (with the
super-admin/owner exception). This follows the Organization / Branch / User
architecture.

The sidebar routes do not consistently use that API. Several routed pages are
the copied Finance-migration UI and still expect Business Units, Cost Centers,
old journal/report shapes, or old endpoints. The active API has no Opening
Balance or Petty Cash workflow. Thus the existence of an API endpoint or a
seeded row does not establish that its sidebar screen works.

**No module is verified end-to-end in a running development environment.**
Safe immediate tests are limited to read-only navigation/API checks after
preflight and data availability. Do not attempt write/post/delete tests on the
legacy/incompatible screens until their route-to-API contract is confirmed.

### Readiness terms

- **Partially connected:** An active API exists and some UI calls it, but the
  screen, payload, CRUD surface, or scope behavior is incomplete or unverified.
- **API contract incompatible:** The routed UI uses a different legacy endpoint,
  entity model, or response contract from the active Finance API.
- **Backend/API missing:** No matching active workflow endpoint/schema exists.
- **Requires existing master data:** The endpoint exists, but meaningful testing
  depends on tenant-owned accounts, periods, currencies, VAT, parties, or
  branches.
- **Further verification required:** Static inspection is insufficient to
  confirm the UI runtime, endpoint response, or data.

## Module-by-module inventory

Frontend routes below are nested under the application HashRouter; e.g.
`/finance/transactions/journal-entry` is `/#/finance/transactions/journal-entry`.
“API” names are backend paths under the configured `/api` base unless noted.

| Module | Frontend route / routed page | Backend API and permission | Scope, CRUD and readiness | Next action |
|---|---|---|---|---|
| Chart of Accounts | `/finance/transactions/chart-of-accounts` → migrated `ChartOfAccountsPage` | `GET /finance/accounts`, `POST /finance/accounts`; `finance-transactions` read/create. No active Finance `PUT`/`DELETE` account route. | API list is Organization-scoped; account CRUD screen also loads/filters legacy Business Units. **Partially connected; requires accounts.** Edit/delete in UI do not have matching active Finance endpoints. | Restrict testing to list/tree/search and a non-persistent read. Confirm `POST` payload mapping before creating. Add/confirm update/deactivate endpoints before CRUD testing. |
| Opening Balance | `/finance/transactions/opening-balance` → migrated `OpeningBalancePage` | UI calls `/finance/opening-balance` CRUD methods; no such route in active `finance.routes.ts`. Active journal API is not Opening Balance CRUD. `finance-transactions` route guard. | Screen expects Business Unit, Cost Center and opening-balance workflow entities. Active Finance schema has no compatible Opening Balance entity/API. **Backend/API missing; contract incompatible.** | Do not test save/edit/delete/post. Design an Organization/Branch-scoped workflow and explicit journal posting contract first. |
| Journal Entries | `/finance/transactions/journal-entry` → migrated `JournalEntryPage` | Active API: `GET/POST /finance/journals`, `POST /finance/journals/:id/post`, `POST /finance/journals/:id/reverse`; read/create/approve on `finance-transactions`. Routed page uses `journalEntryProcApi` and legacy BU/workflow model. | Active journal tables are Organization-owned; journals/lines can have Branch, and branch access is enforced when a branch is supplied. API validates lines, period, and posting/budget rules. UI/API mapping is not established. **API contract incompatible; requires accounts and open periods.** | Read-only test the routed page first. Do not post through the legacy screen. Connect/verify the page with `/finance/journals` before end-to-end journal testing. |
| Petty Cash | `/finance/transactions/petty-cash` → migrated `PettyCashEntryPage` | UI calls petty-cash entry and approval workflow services; no active petty-cash route/table in Finance API/migrations 42–44. `finance-transactions` route guard. | UI expects BU and maker/approver workflow. No compatible active data model/API. **Backend/API missing.** | Do not create or approve. Specify and implement the workflow against Organization/Branch/User before testing. |
| Invoice Allocation | `/finance/transactions/invoice-allocation` → migrated `InvoiceAllocationPage` | Active narrow API: `GET /finance/allocations?accountType=AP|AR`, `POST /finance/allocations`; `finance-transactions` read/edit. Routed page calls legacy `invoiceAllocationApi`, includes BU/currency/credits/advances/returns/journal adjustments and batch state. | Active endpoint supports approved AP invoices + recorded Finance AP payments and non-cancelled AR sales + eligible invoice-by-invoice receipts. Allocation table is Organization-scoped without Branch. **API contract incompatible with full legacy screen; requires invoices/payments/receipts.** | Do not test legacy advanced allocation scenarios. First verify or wire the simple AP/AR subset to the active endpoint; then test same-party validation, available balance, over-allocation rejection, and repeat allocation. |
| Period Close | `/finance/transactions/period-close` → migrated `PeriodClosePage` | Active API: `GET /finance/periods`, `POST /finance/periods`, `POST /finance/periods/:id/close`; read/create/approve on `finance-transactions`. Routed page uses `closeAccountingYear` and trial-balance/year-close contract. | Active close is period-level, Organization-scoped, refuses close when Draft journals remain. UI appears to be fiscal-year close and has a different API contract. **Partially connected / incompatible.** | Test period listing only if it calls active Finance API. Do not execute close from the legacy year-close UI until the intended workflow is approved and mapped. |
| Budget | `/finance/transactions/budget` → migrated `BudgetPage` | Active API: `GET/POST /finance/budgets`, copy, submit, approve, reject, and `GET /finance/budgets/:budgetId/actual`; `finance-transactions` / `finance-reports`. Routed page calls legacy `budgetsApi` and BU-specific form. Active API has no update/delete budget route. | Active records are Organization-scoped. Demo supplies one Draft budget and 12 lines; active budget actuals use Posted journals. **API contract incompatible; requires accounts/periods.** | Do not assume the routed page is using active demo budget. Verify list response binding; use active API for draft creation/status transitions; do not test edit/delete through the old page. |
| AP Payments | `/finance/accounts-payable/payments` → migrated `PaymentsPage` | Separate API: `/accounts-payable-payments` GET, lookups, next number, invoices, POST; read/create permission `accounts-payable-payments`. Finance allocation also reads `finance_ap_payments` rows with status `Recorded`. | Distinct from legacy Supplier Payments; API has no edit/delete route. Routed component imports a legacy supplier payment service and has comments describing mock bill data. Demo rows target `finance_ap_payments`, not proof that the routed page can display them. **Partially connected; requires supplier, currency, Branch, and API verification.** | Verify response source and that created rows are stored in the table consumed by active allocation. Keep create tests non-production and use a disposable demo supplier. |
| Receipt Voucher | `/finance/transactions/receipt-voucher` → migrated `PaymentsReceivedPage` | `/customer-receipts` GET/POST/PUT/approve/DELETE; `customer-receipt` read/create/edit/approve/delete. | Organization-scoped receipts; active receipt table has no Branch column. The routed page contains a finance-posting placeholder/mock indication; receipt CRUD is not proof of journal posting. **Partially connected; requires customer.** | Test receipt draft/list CRUD only after confirming API payload/status. Do not claim or test GL posting as successful until a real posting endpoint is verified. |
| Bank/Cash Accounts | `/finance/masters/bank-cash-accounts` → migrated `BankAccountsPage` | Active Finance API has `GET/POST/PUT/DELETE /finance/bank-accounts`; read/edit/delete on `bank-cash-accounts`. | Active backend CRUD is Organization-scoped and validates currency/account links. Routed page imports `../../services/bankAccountsApi`, whose target is absent in this checkout. **Further verification required / likely unresolved frontend import.** | Verify module resolution/build and wire the routed page to the existing Finance API before any CRUD test. |
| Accounts Mapping | `/finance/accounts-mapping` → migrated `AccountsMappingPage` | Active Finance API: `GET/PUT /finance/account-mappings`; read/edit `accounts-mapping`. | Active mappings are Organization-scoped. Routed page expects BU mapping grid and imports `../../services/api/accountsMappingApi`, not present in this checkout. Active API saves mappings as a list and replaces the organization’s mapping set. **API contract incompatible / likely unresolved frontend import.** | Verify module resolution and connect the page to active Organization-scoped mapping API. Confirm empty/missing mapping defaults and replacement semantics before saving. |
| VAT Categories | `/finance/masters/vat-categories` → `FinanceModulePage` | `GET /finance/tax-categories`, `POST /finance/tax-categories`; read alias `vat-categories`, create/edit through `finance-settings`/VAT alias. | Organization-scoped list and create/upsert are connected. New-category form posts an empty hidden `code`; active API requires a code. Existing edit can preserve a code. **Partially connected; create validation will fail without a code.** | Safe to test list/search/empty/error. Do not test new category save until code generation/input is resolved. Verify update and delete behavior (no delete endpoint). |
| Finance Settings | `/finance/settings` → migrated `FinanceSettingsPage` | `GET/POST/PUT /finance/fiscal-years`; read/edit `finance-settings`. The active settings API also has `GET /finance/masters` and `PUT /finance/settings`, but the routed fiscal-year adapter does not represent every preference. | Fiscal-year list/create/edit maps to `finance_periods`; active settings are Organization-wide. No fiscal-year delete. **Partially connected; requires existing periods and no conflicting journal activity for date edits.** | Test read and date-overlap validation. Do not assume base currency, voucher prefix, approval settings or all Finance preferences are covered by this page. |
| General Ledger | `/finance/reports/general-ledger` → migrated `GeneralLedgerPage` | `GET /finance/reports/general-ledger`; `finance-reports` read. Its API adapter calls the active endpoint. | Active SQL filters to Posted journals and supports Organization, Branch, account, date and cost-center query filter. Page also uses legacy COA store/BU selection. Adapter’s requested `limit`/`offset` are not sent; API returns full result set. **Partially connected; requires posted journals/accounts.** | Safely test read-only filters and compare each row to Posted journal lines. Check pagination/performance and branch assignment visibility; do not rely on page size as server pagination. |
| Trial Balance | `/finance/reports/trial-balance` → migrated `TrialBalanceReport` | Active API supports `GET /finance/reports/trial-balance`; `finance-reports` read. Routed report uses the legacy `trialBalanceApi`, BU filters and legacy account store. | Active report uses Posted journals. The routed adapter/response contract is not verified against the active report response. **API contract incompatible / requires further verification.** | Do not certify totals from the screen. Verify it calls the active endpoint, then reconcile debit/credit totals to journal lines. |
| Profit & Loss | `/finance/reports/profit-loss` → migrated `ProfitLossReport` | Active API supports `GET /finance/reports/profit-loss`; `finance-reports` read. Routed report uses legacy `profitLossApi`, BU/fiscal-year filtering. | Active report aggregates Posted lines by account and date. Routed response mapping is unverified. **API contract incompatible / requires further verification.** | Verify date contract and compare account totals with Posted journal lines before acceptance. |
| Balance Sheet | `/finance/reports/balance-sheet` → migrated `BalanceSheetReport` | Active API supports `GET /finance/reports/balance-sheet`; `finance-reports` read. Routed report uses legacy `getBalanceSheet(orgId, { businessUnitId, dateTo })`. | Active report is Organization/Branch aware and aggregates Posted entries; old component expects legacy response fields and BU. **API contract incompatible.** | Do not trust report totals until service path and response shape are checked against active endpoint. Test as-of date and branch only after wiring. |
| Tax Summary | `/finance/reports/tax-summary` → migrated `TaxSummaryReport` | Active API supports `GET /finance/reports/tax-summary`; `finance-reports` read. Routed page uses legacy `taxStore` and B2B/B2C selector. | Active SQL sums taxable/tax amounts on Posted journal lines by active VAT category; no B2B/B2C model. **API contract incompatible.** | Test VAT-category totals only after binding to the active API. Do not test or report B2B/B2C classification as supported. |
| Profitability Analysis | `/finance/reports/profitability-analysis` → migrated `ProfitabilityAnalysisReport` | Active API supports `GET /finance/reports/profitability-analysis`; `finance-reports` read. Routed UI loads product/item sales and COGS through legacy data sources. | Active endpoint groups Posted Finance ledger amounts by cost-center value; it does not return the product/item fields the UI renders. **API contract incompatible.** | Decide the intended report definition. Do not treat active aggregate response as item profitability; align endpoint/data contract before report testing. |
| AP Aging | `/reports/ap-aging` → `AccountsPayableDashboardPage` | Active API: `GET /finance/aging/ap`; `finance-reports` read with `supplier-statement` alias. Routed page uses `AP_ENDPOINTS`/legacy dashboards. | Active aging reads approved purchase invoices, due dates and outstanding balances; Organization and optional Branch are supported. UI-to-active API binding is not established. **Partially connected / requires further verification.** | Verify actual request/response and branch filters. Then reconcile unpaid/partial/paid demo AP scenarios by invoice due date. |
| AR Aging | `/reports/ar-aging` → `ARAgingReportPage` | Active API: `GET /finance/aging/ar`; `finance-reports` read with `customer-statement` alias. Routed page is a legacy AR Aging component. | Active aging reads non-cancelled direct sales and outstanding balances; Organization and optional Branch are supported. UI-to-active API binding is not established. **Partially connected / requires further verification.** | Verify actual request/response and branch filters. Then reconcile unpaid/partial/paid demo AR scenarios by due date. |

### API permission summary

`finance.routes.ts` guards the active API independently of the page route:

- `finance-transactions`: accounts/journals/periods/budgets/allocation;
- `finance-reports`: finance reports, aging and budget actuals;
- `finance-settings`: fiscal years, currencies and finance settings;
- `accounts-mapping`, `bank-cash-accounts`, and `vat-categories` for their
  respective masters;
- `accounts-payable-payments` for the separate AP payment API;
- `customer-receipt` for receipt CRUD and approval.

Direct page guards use these same module names in several places, but legacy
pages also call their own permission hooks. Verify both the page guard and the
endpoint permission for each role; a visible sidebar item alone is not proof
that a role can call or mutate the API.

## Functional test plan

Perform these checks only in the selected development Organization after the
user-approved preflight/seed process. These are manual test steps, not results.

### Common checks for each module

1. **Navigation/loading:** open its route from the Finance sidebar and directly
   by URL. Verify correct title, no console/import error, and correct empty,
   loading and error states.
2. **List/response mapping:** inspect the actual network request and response;
   confirm response fields map to visible rows and the active Organization.
   Record endpoint/status/result manually. No API responses were retrieved in
   this audit.
3. **Filter/search/pagination:** use a no-match search, a known demo code, date
   range and Branch filter where present. Check reset behavior and page count;
   verify filtering does not reveal other Organizations or unassigned Branches.
4. **Create/edit/delete:** only test actions supported by the active endpoint.
   Use demo-prefixed temporary records where possible; confirm the success
   notice follows a persisted response, refresh the page, then verify the
   persisted result. Confirm delete is blocked for linked records and never
   use existing financial records.
5. **Validation/errors:** submit missing required fields, invalid date/rate,
   unbalanced journal, invalid account/currency, over-allocation and duplicate
   keys. Expect an explicit validation/API error, no success-shaped fallback,
   and no partial mutation.
6. **Tenant/Branch isolation:** use two authorized development Organizations
   if available. Confirm each only sees its own records. For Branch-enabled
   screens, compare an assigned Branch with an unassigned Branch and verify a
   403/empty scoped result as designed. Receipt/allocation tables are
   Organization-only in the active schema; do not claim Branch isolation for
   those rows.
7. **Permissions:** test read-only, create/edit, approve and delete roles.
   Confirm both UI affordances and server enforcement. Check direct API calls
   are denied when permission is missing.
8. **Reports:** reconcile with active Posted journals/source invoice balances,
   not Draft entries or unsupported workflow forms. Verify empty date ranges
   return a truthful empty state.

### Demo-seed scenario checks (expected, not observed)

The seed/README describe 13 demo chart accounts, 3 VAT categories, 2
Bank/Cash accounts, 6 standard mapping types, 12 open periods, a Draft budget
with 12 lines, 3 suppliers, 3 customers, 3 AP and 3 AR invoices, 2 Finance AP
payments, 2 customer receipts, 4 allocations, and 4 Posted journals with 10
lines. Actual counts remain unknown until the approved seed is run and the
read-only verify file is executed.

| Test | Expected outcome from seed definition |
|---|---|
| COA and master selectors | `DEMO-` accounts are Organization-owned; groups are non-posting parents and posting accounts are selectable. The active API list is Organization-scoped. |
| Account mappings | Six standard mapping types are available after successful seeding; existing mappings must be preserved. Confirm visible choices point to accounts in the same Organization. |
| Fiscal periods | Twelve monthly periods for the demo fiscal year, all `Open`. Period close must be tested only after checking no Draft journals overlap. |
| Budget vs actual | One `DEMO Operating Budget` in `Draft`, with twelve monthly lines at 1,000 each. Active budget actuals must include only Posted journals in each line’s month. |
| AP aging | Three approved invoices: 500 unpaid, 300 total / 200 outstanding, and 200 paid. With the script’s relative dates and due dates, expected open balance is 500 in 90+ days and 200 in the 31–60 day bucket; paid invoice excluded. |
| AR aging | Three Posted sales invoices: 500 unpaid, 300 total / 200 outstanding, and 200 paid. Expected open balance is 500 in 90+ days and 200 in the 31–60 day bucket; paid invoice excluded. |
| Allocation | Four active allocation rows, two AP and two AR, 300 per side. Test only the active narrow API: same party, available payment/receipt, outstanding balance and no over-allocation. |
| General Ledger | Four Posted demo journals, ten lines, each individually balanced. Only Posted journals should contribute. Branch results should match the Branch supplied to the seed. |
| Trial Balance | Demo-only debits and credits each expected to total 835. Compare both totals and per-account signed balances; the check must exclude Draft/Reversed journals according to report rules. |
| Profit & Loss | Demo-only current-period income 400 and expenses 400; demo net result 0. Existing Organization activity can change visible totals. |
| Balance Sheet | Demo-only cash and tax payable balances are expected to be 35 each; report should balance only when the full applicable account set and period rules are used. Existing activity can change visible totals. |
| Tax Summary | Expected demo taxable/tax values by category: 100/0, 100/5, and 200/30. Only Posted journal lines contribute. There is no expected B2B/B2C split. |
| Receipt Voucher and AP Payments | Seed provides two rows each, but this proves only active-table existence. Verify routed pages’ actual read/write endpoints and journal-posting behavior independently. |

Dates in the seed are relative to its execution date. Aging bucket placement
must be checked against the actual test date and the backend’s exact
boundary convention. Expected values in the table are not asserted DB totals.

## Data integrity and reporting checks

- `finance.service.ts` derives Organization from authenticated request scope and
  parameterizes organization predicates. Branch access is checked through
  `branches` and `user_branches` for explicit/header Branch IDs.
- Finance journals and lines use Organization IDs and composite
  Organization/account/journal foreign keys. A journal post validates lines,
  totals, open period and configured budget checks; report SQL filters to
  `j.status = 'Posted'`.
- Tax Summary, GL, P&L, Balance Sheet and active AP/AR aging all have Posted or
  eligible source-status conditions in the active Finance service. The
  **routed legacy report components are not proven to use these queries**, so
  report correctness cannot be inferred from backend SQL alone.
- The seed intentionally inserts Posted journals in SQL for report scenarios;
  that bypasses API authorization/maker-approver workflows. It is not a
  journal-posting workflow test and must remain development-only.
- Demo `customer_receipts` and allocations have no Branch column. Their
  isolation is Organization scope only; do not promise per-Branch reporting
  for those records.
- `finance_budget_lines` has a legacy required empty `cost_center` text field.
  The prepared seed uses only its blank/default value; it creates no Cost
  Center records or separate module. The Finance API profitability report
  groups by that field, which is not the same contract as the UI’s
  item-profitability report.
- `finance_settings` and existing mappings are not overwritten by the demo
  seed. The seed requires an active base currency for payments and checks
  existing Finance period/account identities before commit.

## Safe-to-test decision

### Safe read-only checks after preflight

- Finance Settings fiscal-year listing (confirm routed call and response);
- Currency listing and VAT-category listing via the active
  `FinanceModulePage`/Finance service;
- Chart of Accounts and General Ledger read-only views, **only after
  confirming the selected Organization and endpoint response**;
- AP/AR Aging and financial reports as read-only smoke tests, but do not
  certify values until the routed page is confirmed to call the active Finance
  endpoint;
- Bank/Cash, Account Mapping, Journal, Budget, AP Payment, Receipt and
  Allocation list screens only after verifying that imports resolve and the
  network request targets the expected active API.

Read-only navigation can be tested now in a logged-in development session.
Meaningful demo-data validation cannot be claimed until preflight and seed have
been approved and executed by the user, followed by the verification queries.

### Do not test as end-to-end workflows before API/UI work

- Opening Balance create/edit/delete/post;
- Petty Cash create/approval/post;
- the full legacy Invoice Allocation scenarios (advances, returns, credit
  notes, journal adjustments and batch semantics);
- Journal Entry through the routed legacy page, until connected to
  `/finance/journals`;
- Period Close through the routed year-close page, until aligned with
  `/finance/periods/:id/close`;
- Budget edit/delete through the legacy page;
- new VAT Category creation until a valid code is provided;
- Bank/Cash and Accounts Mapping screens until their imported service modules
  and active API bindings are verified;
- Receipt Voucher posting to the General Ledger;
- B2B/B2C Tax Summary and product-level Profitability Analysis.

## Recommended implementation order (approval required)

1. Verify frontend module resolution for the routed Finance imports; in
   particular the referenced Bank Accounts and Accounts Mapping service files
   are absent from this checkout.
2. Standardize routed Finance pages on the existing active Organization-scoped
   Finance API without changing the existing UI/design or SaaS scope rules.
3. Resolve missing Opening Balance and Petty Cash API/schema requirements,
   rather than repurposing journal or unrelated endpoints.
4. Align Journal, Period Close, Budget, Allocation, receipt posting and report
   contracts; document supported subsets and missing operations.
5. Add role/tenant/Branch integration tests and report reconciliation tests,
   then validate against approved development demo data.

No source code was changed during this audit. Only this report is a requested
deliverable; no database or application runtime was accessed.
