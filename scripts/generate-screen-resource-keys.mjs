import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const ts = require('../backend/node_modules/typescript/lib/typescript.js')
const sourceRoot = path.resolve('src')
const outputPath = path.join(sourceRoot, 'i18n', 'screenResourceKeys.generated.ts')

const screens = {
  dashboard: 'pages/Dashboard/DashboardPage.tsx',
  organization: 'pages/masters/OrganizationMasterPage.tsx',
  roles: 'pages/masters/RolesMasterPage.tsx',
  users: 'pages/masters/UserMasterPage.tsx',
  'user-permission': 'pages/masters/UserPermissionPage.tsx',
  branches: 'pages/masters/BranchesMasterPage.tsx',
  'branch-master': 'pages/masters/BranchMasterPage.tsx',
  uom: 'pages/masters/UomMasterPage.tsx',
  item: 'pages/masters/ItemMasterPage.tsx',
  gunnybag: 'pages/masters/GunnyBagMasterPage.tsx',
  supplier: 'pages/masters/SupplierMasterPage.tsx',
  customer: 'pages/masters/CustomerMasterPage.tsx',
  labour: 'pages/masters/LabourMasterPage.tsx',
  bagpurchase: 'pages/masters/BagPurchasePage.tsx',
  'purchase-order': 'pages/transactions/PurchaseOrderPage.tsx',
  'purchase-invoice': 'pages/transactions/PurchaseInvoicePage.tsx',
  'sales-order': 'pages/transactions/SalesOrderPage.tsx',
  sales: 'pages/transactions/DirectSalesPage.tsx',
  'loading-dispatch': 'pages/transactions/LoadingDispatchPage.tsx',
  'customer-receipt': 'pages/transactions/CustomerReceiptPage.tsx',
  'supplier-payment': 'pages/transactions/SupplierPaymentPage.tsx',
  'labour-attendance': 'pages/transactions/LabourAttendancePage.tsx',
  'cash-bank-expense': 'pages/transactions/CashBankExpensePage.tsx',
  'purchase-register': 'pages/reports/PurchaseRegisterPage.tsx',
  'sales-register': 'pages/reports/SalesRegisterPage.tsx',
  'supplier-statement': 'pages/reports/SupplierStatementPage.tsx',
  'customer-statement': 'pages/reports/CustomerStatementPage.tsx',
  'labour-attendance-report': 'pages/reports/LabourAttendanceReportPage.tsx',
  'pending-dispatch': 'pages/reports/PendingDispatchReportPage.tsx',
  'profit-loss': 'pages/reports/ProfitLossStatementPage.tsx',
  outstanding: 'pages/reports/OutstandingReportPage.tsx',
}

function resolveImport(fromFile, specifier) {
  if (!specifier.startsWith('.')) return null
  const basePath = path.resolve(path.dirname(fromFile), specifier)
  const candidates = ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts']
  for (const suffix of candidates) {
    const candidate = `${basePath}${suffix}`
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
  }
  return null
}

function collectScreenKeys(entryFile) {
  const keys = new Set()
  const visited = new Set()

  function visit(filePath) {
    if (!filePath || visited.has(filePath)) return
    const relativePath = path.relative(sourceRoot, filePath).replace(/\\/g, '/')
    if (!relativePath.startsWith('pages/') && !relativePath.startsWith('components/common/')) return
    visited.add(filePath)

    const source = ts.createSourceFile(
      filePath,
      fs.readFileSync(filePath, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    )

    function walk(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 't' &&
        node.arguments.length > 0
      ) {
        const key = node.arguments[0]
        if (ts.isStringLiteral(key) || ts.isNoSubstitutionTemplateLiteral(key)) keys.add(key.text)
      }

      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        visit(resolveImport(filePath, node.moduleSpecifier.text))
      }

      ts.forEachChild(node, walk)
    }

    walk(source)
  }

  visit(path.join(sourceRoot, entryFile))
  return [...keys].sort()
}

const resourceKeys = Object.fromEntries(
  Object.entries(screens).map(([screenCode, entryFile]) => [screenCode, collectScreenKeys(entryFile)]),
)
const json = JSON.stringify(resourceKeys, null, 2).replace(/[\u007f-\uffff]/g, (character) =>
  `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
)

fs.writeFileSync(
  outputPath,
  `export const screenResourceKeys: Record<string, string[]> = ${json}\n`,
)
console.log(`Generated screen resource keys for ${Object.keys(resourceKeys).length} screens.`)