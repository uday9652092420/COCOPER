import { pool } from '../../config/db.js';

interface DashboardStatsRow {
  suppliers: number | string;
  customers: number | string;
  todaysPurchase: number | string;
  todaysSales: number | string;
  pendingDispatch: number | string;
  customerOutstanding: number | string;
}

interface MonthlyTotalRow {
  month: number | string;
  total: number | string;
}

interface RankedTotalRow {
  name: string;
  total: number | string;
}

export interface SuperAdminDashboardSummary {
  stats: {
    suppliers: number;
    customers: number;
    todaysPurchase: number;
    todaysSales: number;
    pendingDispatch: number;
    customerOutstanding: number;
  };
  monthlyPurchase: number[];
  monthlySales: number[];
  topCustomers: Array<{ name: string; value: number }>;
  topSuppliers: Array<{ name: string; value: number }>;
}

const PURCHASE_DATE = `CASE
  WHEN invoice_date ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN invoice_date::date
  WHEN invoice_date ~ '^\\d{2}/\\d{2}/\\d{4}$' THEN to_date(invoice_date, 'DD/MM/YYYY')
  ELSE NULL
END`;

function monthValues(rows: MonthlyTotalRow[]): number[] {
  const values = Array.from({ length: 12 }, () => 0);
  for (const row of rows) {
    const month = Number(row.month);
    if (month >= 1 && month <= 12) values[month - 1] = Number(row.total) / 1000;
  }
  return values;
}

function rankedValues(rows: RankedTotalRow[]): Array<{ name: string; value: number }> {
  return rows.map((row) => ({ name: row.name, value: Number(row.total) / 1000 }));
}

export async function getSuperAdminDashboardSummary(today: string): Promise<SuperAdminDashboardSummary> {
  const [statsResult, purchaseMonths, salesMonths, customerTotals, supplierTotals] = await Promise.all([
    pool.query<DashboardStatsRow>(
      `SELECT
        (SELECT COUNT(*) FROM suppliers WHERE organization_id IS NOT NULL) AS suppliers,
        (SELECT COUNT(*) FROM customers WHERE organization_id IS NOT NULL) AS customers,
        (SELECT COALESCE(SUM(grand_total), 0)
         FROM purchase_invoices
         WHERE organization_id IS NOT NULL AND (${PURCHASE_DATE}) = $1::date) AS "todaysPurchase",
        (SELECT COALESCE(SUM(total_amount), 0)
         FROM direct_sales
         WHERE organization_id IS NOT NULL AND sale_date = $1::date) AS "todaysSales",
        (SELECT COUNT(*)
         FROM loading_dispatch_entries
         WHERE organization_id IS NOT NULL AND dispatch_status IS DISTINCT FROM 'Dispatched') AS "pendingDispatch",
        (SELECT COALESCE(SUM(total_amount), 0)
         FROM direct_sales
         WHERE organization_id IS NOT NULL AND approved = TRUE)
        -
        (SELECT COALESCE(SUM(amount), 0)
         FROM customer_receipts
         WHERE organization_id IS NOT NULL) AS "customerOutstanding"`,
      [today],
    ),
    pool.query<MonthlyTotalRow>(
      `WITH invoices AS (
        SELECT (${PURCHASE_DATE}) AS invoice_date, grand_total
        FROM purchase_invoices
        WHERE organization_id IS NOT NULL
      )
      SELECT EXTRACT(MONTH FROM invoice_date)::int AS month, SUM(grand_total) AS total
      FROM invoices
      WHERE invoice_date IS NOT NULL
      GROUP BY month`,
    ),
    pool.query<MonthlyTotalRow>(
      `SELECT EXTRACT(MONTH FROM sale_date)::int AS month, SUM(total_amount) AS total
       FROM direct_sales
       WHERE organization_id IS NOT NULL AND sale_date IS NOT NULL
       GROUP BY month`,
    ),
    pool.query<RankedTotalRow>(
      `SELECT c.name, COALESCE(SUM(ds.total_amount), 0) AS total
       FROM customers c
       LEFT JOIN direct_sales ds
         ON ds.customer_id = c.id
        AND ds.organization_id = c.organization_id
       WHERE c.organization_id IS NOT NULL
       GROUP BY c.organization_id, c.id, c.name
       ORDER BY total DESC, c.name ASC
       LIMIT 5`,
    ),
    pool.query<RankedTotalRow>(
      `SELECT s.name, COALESCE(SUM(pi.grand_total), 0) AS total
       FROM suppliers s
       LEFT JOIN purchase_invoices pi
         ON pi.supplier_id = s.id
        AND pi.organization_id = s.organization_id
       WHERE s.organization_id IS NOT NULL
       GROUP BY s.organization_id, s.id, s.name
       ORDER BY total DESC, s.name ASC
       LIMIT 5`,
    ),
  ]);

  const stats = statsResult.rows[0];
  if (!stats) throw new Error('Dashboard summary query returned no result.');

  return {
    stats: {
      suppliers: Number(stats.suppliers),
      customers: Number(stats.customers),
      todaysPurchase: Number(stats.todaysPurchase),
      todaysSales: Number(stats.todaysSales),
      pendingDispatch: Number(stats.pendingDispatch),
      customerOutstanding: Number(stats.customerOutstanding),
    },
    monthlyPurchase: monthValues(purchaseMonths.rows),
    monthlySales: monthValues(salesMonths.rows),
    topCustomers: rankedValues(customerTotals.rows),
    topSuppliers: rankedValues(supplierTotals.rows),
  };
}
