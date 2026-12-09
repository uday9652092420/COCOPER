import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { resolveRequestOrganizationScope } from '../../utils/requestScope.js';
import type { Request } from 'express';
import {
  provisionDefaultPurchaseChargeAccounts,
  provisionPurchaseChargeAccountMappings,
} from './defaultPurchaseChargeMappings.js';
import { decimalToUnits, requiredText, unitsToDecimal, validDate, validateAllocationAmount, validateJournalLines, type JournalLineInput } from './finance.validation.js';
import {
  buildParentAccountOptionsQuery,
  validateParentAccountSelection,
  type FinanceAccountHierarchyRecord,
  type FinanceAccountScope,
  type FinanceAccountSubType,
} from './finance.accountHierarchy.js';
import {
  ensurePurchaseInvoiceSchema,
  postPurchaseInvoiceStockRepo,
} from '../purchase-invoices/purchaseInvoice.repository.js';

type FinanceScope = { organizationId: string; userId: string; isElevated: boolean };
type ChartAccountParentRow = FinanceAccountHierarchyRecord & {
  legacyId: string;
  legacyLevelNo: number | null;
};

const CHART_ACCOUNT_CODE_RANGES = {
  Assets: { prefix: 'AS', start: 1000, end: 2999 },
  Liabilities: { prefix: 'LB', start: 3000, end: 4999 },
  Equity: { prefix: 'EQ', start: 5000, end: 5999 },
  Income: { prefix: 'IN', start: 6000, end: 6999 },
  Expenses: { prefix: 'EX', start: 7000, end: 8999 },
  'Other Accounts': { prefix: 'OA', start: 9000, end: 9999 },
} as const;

async function getScope(req: Request, bodyOrganizationId?: unknown): Promise<FinanceScope> {
  const { organizationId, claims } = await resolveRequestOrganizationScope(req, bodyOrganizationId);
  return {
    organizationId,
    userId: claims.sub,
    isElevated: claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER',
  };
}

async function getInrCurrencyId(organizationId: string): Promise<string> {
  const { rows } = await pool.query(
    `SELECT id FROM finance_currencies
     WHERE organization_id = $1 AND code = 'INR' AND is_active = TRUE`,
    [organizationId],
  );
  if (!rows.length) throw new AppError('INR is not configured for this organization.', 409);
  return rows[0].id;
}

async function assertBranchAccess(
  scope: FinanceScope,
  branchId: string | null | undefined,
  client?: PoolClient,
): Promise<void> {
  if (!branchId) return;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(branchId)) {
    throw new AppError('Branch ID is invalid.', 400);
  }
  const query = client ? client.query.bind(client) : pool.query.bind(pool);
  const { rows } = await query(
    `SELECT b.id
     FROM branches b
     WHERE b.id = $1 AND b.organization_id = $2
       AND (
         $3::boolean = TRUE
         OR EXISTS (
           SELECT 1
           FROM user_branches ub
           JOIN organization_users ou
             ON ou.id = ub.user_id AND ou.organization_id = ub.organization_id
           WHERE ub.branch_id = b.id AND ub.organization_id = b.organization_id
             AND ub.user_id = $4 AND LOWER(ou.status) = 'active'
         )
       )
     LIMIT 1`,
    [branchId, scope.organizationId, scope.isElevated, scope.userId],
  );
  if (!rows.length) throw new AppError('Branch access is not allowed.', 403);
}

async function getAccessibleBranchIds(
  req: Request,
  scope: FinanceScope,
  queryValue?: unknown,
  bodyValue?: unknown,
  client?: PoolClient,
  ignoreHeaderBranch = false,
): Promise<string[] | null> {
  const branchId = ignoreHeaderBranch
    ? (typeof queryValue === 'string' && queryValue ? queryValue : typeof bodyValue === 'string' && bodyValue ? bodyValue : null)
    : resolveBranchId(req, queryValue, bodyValue);
  if (branchId) {
    await assertBranchAccess(scope, branchId, client);
    return [branchId];
  }
  if (scope.isElevated) return null;

  const query = client ? client.query.bind(client) : pool.query.bind(pool);
  const { rows } = await query(
    `SELECT b.id
     FROM branches b
     JOIN user_branches ub
       ON ub.branch_id = b.id AND ub.organization_id = b.organization_id
     JOIN organization_users ou
       ON ou.id = ub.user_id AND ou.organization_id = ub.organization_id
     WHERE b.organization_id = $1 AND ub.user_id = $2 AND LOWER(ou.status) = 'active'
     ORDER BY b.id`,
    [scope.organizationId, scope.userId],
  );
  return rows.map((row) => row.id);
}

async function assertJournalBranchAccess(
  scope: FinanceScope,
  branchId: string | null | undefined,
  client: PoolClient,
): Promise<void> {
  if (!branchId && !scope.isElevated) {
    throw new AppError('Branch access is not allowed.', 403);
  }
  await assertBranchAccess(scope, branchId, client);
}

function resolveBranchId(req: Request, queryValue?: unknown, bodyValue?: unknown): string | null {
  const queryBranchId = typeof queryValue === 'string' && queryValue ? queryValue : null;
  const bodyBranchId = typeof bodyValue === 'string' && bodyValue ? bodyValue : null;
  const headerBranchId = req.header('x-branch-id') || null;
  const explicitBranchId = bodyBranchId ?? queryBranchId;
  if (explicitBranchId && headerBranchId && explicitBranchId !== headerBranchId) {
    throw new AppError('Branch context does not match the selected branch.', 403);
  }
  return explicitBranchId ?? headerBranchId;
}

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function assertOpenPeriod(client: PoolClient, organizationId: string, date: string): Promise<void> {
  const { rows } = await client.query(
    `SELECT status FROM finance_periods
     WHERE organization_id = $1 AND $2::date BETWEEN start_date AND end_date
     ORDER BY start_date DESC LIMIT 1`,
    [organizationId, date],
  );
  if (rows[0]?.status === 'Closed') {
    throw new AppError('This financial period is closed.', 409, undefined, 'FINANCE_PERIOD_CLOSED');
  }
}

async function nextVoucherNumber(
  client: PoolClient,
  organizationId: string,
  prefixDefault = 'JV',
  useConfiguredPrefix = true,
): Promise<string> {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`coa:${organizationId}`]);
  let prefix = prefixDefault;
  if (useConfiguredPrefix) {
    const { rows: settings } = await client.query(
      'SELECT voucher_prefix FROM finance_settings WHERE organization_id = $1',
      [organizationId],
    );
    prefix = String(settings[0]?.voucher_prefix || prefixDefault);
  }
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(NULLIF(substring(voucher_number FROM length($2) + 1), '')::bigint), 0) + 1 AS next
     FROM finance_journals WHERE organization_id = $1 AND voucher_number LIKE $2 || '%'`,
    [organizationId, `${prefix}-`],
  );
  return `${prefix}-${String(rows[0].next).padStart(6, '0')}`;
}

async function insertJournalLines(
  client: PoolClient,
  organizationId: string,
  journalId: string,
  lines: JournalLineInput[],
): Promise<void> {
  for (const [index, line] of lines.entries()) {
    await client.query(
      `INSERT INTO finance_journal_lines
         (organization_id, journal_id, line_number, account_id, branch_id, cost_center, narration,
          debit, credit, tax_category_id, taxable_amount, tax_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9::numeric, $10, $11::numeric, $12::numeric)`,
      [organizationId, journalId, index + 1, line.accountId, line.branchId, line.costCenter,
        line.narration ?? '', line.debit, line.credit, line.taxCategoryId ?? null,
        line.taxableAmount ?? '0', line.taxAmount ?? '0'],
    );
  }
}

function getFiscalYearPeriods(startDate: string, endDate: string) {
  const periods: Array<{ periodNumber: number; periodName: string; startDate: string; endDate: string }> = [];
  let cursor = new Date(`${startDate}T00:00:00.000Z`);
  const finalDate = new Date(`${endDate}T00:00:00.000Z`);
  while (cursor <= finalDate) {
    const monthEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0));
    const periodEnd = monthEnd < finalDate ? monthEnd : finalDate;
    periods.push({
      periodNumber: periods.length + 1,
      periodName: cursor.toLocaleString('en', { month: 'short', timeZone: 'UTC' }) + ` ${cursor.getUTCFullYear()}`,
      startDate: cursor.toISOString().slice(0, 10),
      endDate: periodEnd.toISOString().slice(0, 10),
    });
    cursor = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth(), periodEnd.getUTCDate() + 1));
  }
  if (periods.length > 13) throw new AppError('A financial year cannot contain more than thirteen periods.', 400);
  return periods;
}

export async function listAccounts(req: Request) {
  const { organizationId } = await getScope(req);
  return withTransaction(async (client) => {
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`coa:${organizationId}`],
    );
    const { rows: businessUnits } = await client.query(
      `SELECT unit.id
       FROM public.business_units unit
       WHERE unit.org_id = $1
         AND (
           (
             SELECT COUNT(DISTINCT account.code)
             FROM public.chart_of_accounts account
             WHERE account.org_id = unit.org_id
               AND account.business_unit_id = unit.id
               AND account.code = ANY(ARRAY['EX8205', 'EX8206', 'EX8207', 'EX8208'])
           ) < 4
           OR (
             SELECT COUNT(DISTINCT account.code)
             FROM public.finance_accounts account
             WHERE account.organization_id = unit.org_id
               AND account.code = ANY(ARRAY['EX8205', 'EX8206', 'EX8207', 'EX8208'])
           ) < 4
         )
       ORDER BY unit.id`,
      [organizationId],
    );
    for (const businessUnit of businessUnits) {
      await provisionDefaultPurchaseChargeAccounts(client, businessUnit.id, organizationId);
      await client.query(
        'SELECT public.fn_create_default_account_mappings($1::uuid)',
        [businessUnit.id],
      );
      await provisionPurchaseChargeAccountMappings(client, businessUnit.id);
    }

    const { rows } = await client.query(
      `SELECT id, code, name, account_type AS "accountType", sub_type AS "subType",
              parent_id AS "parentId",
              COALESCE(NULLIF(finance_accounts.description, ''), (
                SELECT NULLIF(legacy.description, '')
                FROM public.chart_of_accounts legacy
                WHERE legacy.org_id = finance_accounts.organization_id
                  AND legacy.code = finance_accounts.code
                ORDER BY legacy.business_unit_id NULLS FIRST, legacy.id
                LIMIT 1
              ), '') AS description,
              is_active AS "isActive",
              EXISTS (
                SELECT 1 FROM public.chart_of_accounts legacy
                WHERE legacy.org_id = finance_accounts.organization_id
                  AND legacy.code = finance_accounts.code
                  AND legacy.is_cloned_from_template = TRUE
              ) AS "isClonedFromTemplate"
       FROM finance_accounts WHERE organization_id = $1 ORDER BY code`,
      [organizationId],
    );
    return rows;
  });
}

export async function listChartAccountParentOptions(req: Request) {
  const { organizationId } = await getScope(req);
  const requestedBusinessUnitId = validateAccountId(req.query.businessUnitId, 'Business Unit ID');
  const accountType = validateAccountType(req.query.accountType);
  const subType = validateAccountSubType(req.query.subType);
  const businessUnitId = await resolveChartBusinessUnitId(requestedBusinessUnitId, organizationId);

  const query = buildParentAccountOptionsQuery(subType);
  if (!query) return [];

  const { rows } = await pool.query(query, [organizationId, accountType, businessUnitId]);
  return rows;
}

export async function listTaxCategories(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT id, code, name, rate::text,
            start_date AS "startDate", end_date AS "endDate",
            account_receivable_id AS "accountReceivableId",
            account_payable_id AS "accountPayableId",
            description, is_active AS "isActive"
     FROM finance_tax_categories WHERE organization_id = $1 ORDER BY name`,
    [organizationId],
  );
  return rows;
}

export async function createAccount(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const code = requiredText(data.code, 'Account code', 40);
  const name = requiredText(data.name, 'Account name', 160);
  const accountType = requiredText(data.accountType, 'Account type', 20);
  if (!['Assets', 'Liabilities', 'Equity', 'Income', 'Expenses', 'Other Accounts'].includes(accountType)) {
    throw new AppError('Unsupported account type.', 400);
  }
  const subType = data.subType ? requiredText(data.subType, 'Account subtype', 30) : 'Account';
  if (!['Group', 'Sub Group', 'Account'].includes(subType)) throw new AppError('Unsupported account subtype.', 400);
  const { rows } = await pool.query(
    `INSERT INTO finance_accounts
      (organization_id, code, name, account_type, sub_type, parent_id, description)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, code, name, account_type AS "accountType", sub_type AS "subType",
               parent_id AS "parentId", description, is_active AS "isActive"`,
    [organizationId, code, name, accountType, subType, data.parentId || null, String(data.description ?? '')],
  );
  return rows[0];
}

export async function createChartAccount(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.org_id);
  const requestedBusinessUnitId = validateAccountId(data.business_unit_id, 'Business Unit ID');
  const accountType = validateAccountType(data.account_type);
  const subType = validateAccountSubType(data.sub_account_type);
  const accountNumber = Number(data.account_number);
  const range = Object.entries(CHART_ACCOUNT_CODE_RANGES).find(([type]) => type === accountType)?.[1];
  if (!range) throw new AppError('Unsupported account type.', 400);
  if (!Number.isInteger(accountNumber) || accountNumber < range.start || accountNumber > range.end) {
    throw new AppError(
      `Account number must be between ${range.start} and ${range.end} for ${accountType}.`,
      400,
    );
  }

  const code = `${range.prefix}${accountNumber}`;
  const name = requiredText(data.name_en, 'Account name', 160);
  const description = String(data.description ?? '');
  const isActive = data.is_active ?? true;
  if (typeof isActive !== 'boolean') {
    throw new AppError('Account active status must be a boolean.', 400);
  }
  const parentId = data.parent_id === null || data.parent_id === undefined
    ? null
    : validateAccountId(data.parent_id, 'Parent Account ID');
  const scope: FinanceAccountScope = { organizationId, accountType };

  try {
    return await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`coa:${organizationId}`]);
      const businessUnitId = await resolveChartBusinessUnitId(
        requestedBusinessUnitId,
        organizationId,
        client,
      );

      const loadParent = async (id: string): Promise<ChartAccountParentRow | null> => {
        const { rows } = await client.query(
          `SELECT account.id,
                  account.organization_id AS "organizationId",
                  account.account_type AS "accountType",
                  account.sub_type AS "subType",
                  account.parent_id AS "parentId",
                  (account.is_active AND legacy.is_active) AS "isActive",
                  legacy.id AS "legacyId",
                  legacy.level_no AS "legacyLevelNo"
           FROM finance_accounts account
           JOIN public.chart_of_accounts legacy
             ON legacy.org_id = account.organization_id
            AND legacy.business_unit_id = $3
            AND legacy.code = account.code
           WHERE account.id = $1 AND account.organization_id = $2
           FOR UPDATE OF account, legacy`,
          [id, organizationId, businessUnitId],
        );
        return rows[0] ?? null;
      };

      const loadParentChain = async (id: string): Promise<ChartAccountParentRow[]> => {
        const chain: ChartAccountParentRow[] = [];
        const visited = new Set<string>();
        let nextId: string | null = id;
        while (nextId && !visited.has(nextId)) {
          visited.add(nextId);
          const ancestor = await loadParent(nextId);
          if (!ancestor) break;
          chain.push(ancestor);
          nextId = ancestor.parentId;
        }
        return chain;
      };

      const parentRows = parentId ? await loadParentChain(parentId) : [];
      const parentRow = parentRows[0] ?? null;
      const parentChain: FinanceAccountHierarchyRecord[] = parentRows.map((row) => ({
        id: row.id,
        organizationId: row.organizationId,
        accountType: row.accountType,
        subType: row.subType,
        parentId: row.parentId,
        isActive: row.isActive === true,
      }));
      const hierarchyError = validateParentAccountSelection(
        subType,
        scope,
        parentChain,
        parentId,
      );
      if (hierarchyError) throw new AppError(hierarchyError, 400);

      const { rows } = await client.query(
        `INSERT INTO finance_accounts
          (organization_id, code, name, account_type, sub_type, parent_id, description, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, code, name, account_type AS "accountType", sub_type AS "subType",
                   parent_id AS "parentId", description, is_active AS "isActive"`,
        [organizationId, code, name, accountType, subType, parentId, description, isActive],
      );

      await client.query(
        `INSERT INTO public.chart_of_accounts (
           org_id, business_unit_id, code, name_en, name_ar, account_type, parent_id,
           is_group, is_active, coa_template_id, is_cloned_from_template,
           is_manually_created, description, level_no, created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8, NULL, FALSE, TRUE, $9, $10, NOW(), NOW())`,
        [
          organizationId,
          businessUnitId,
          code,
          name,
          accountType,
          parentRow?.legacyId ?? null,
          subType !== 'Account',
          isActive,
          description,
          parentRow ? Number(parentRow.legacyLevelNo ?? 1) + 1 : 1,
        ],
      );

      return rows[0];
    });
  } catch (error) {
    throwAccountConstraintError(error);
  }
}

function validateAccountType(value: unknown): string {
  const accountType = requiredText(value, 'Account type', 20);
  if (!['Assets', 'Liabilities', 'Equity', 'Income', 'Expenses', 'Other Accounts'].includes(accountType)) {
    throw new AppError('Unsupported account type.', 400);
  }
  return accountType;
}

function validateAccountSubType(value: unknown): FinanceAccountSubType {
  const subType = value ? requiredText(value, 'Account subtype', 30) : 'Account';
  if (subType === 'Group' || subType === 'Sub Group' || subType === 'Account') return subType;
  throw new AppError('Unsupported account subtype.', 400);
}

function validateAccountId(value: unknown, label: string): string {
  const id = requiredText(value, label, 64);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new AppError(`${label} is invalid.`, 400);
  }
  return id;
}

async function resolveChartBusinessUnitId(
  requestedBusinessUnitId: string,
  organizationId: string,
  client?: PoolClient,
): Promise<string> {
  const query = client ? client.query.bind(client) : pool.query.bind(pool);
  const { rows } = await query(
    `SELECT COALESCE(
              (
                SELECT business_unit.id
                FROM public.business_units business_unit
                WHERE (business_unit.id = $1 OR business_unit.org_id = $1)
                  AND business_unit.org_id = $2
                LIMIT 1
              ),
              organization.id
            ) AS id
     FROM public.organizations organization
     WHERE organization.id = $2
       AND UPPER(organization.status) = 'ACTIVE'
       AND (
         $1 = $2
         OR EXISTS (
           SELECT 1
           FROM public.business_units business_unit
           WHERE (business_unit.id = $1 OR business_unit.org_id = $1)
             AND business_unit.org_id = $2
         )
       )
     LIMIT 1`,
    [requestedBusinessUnitId, organizationId],
  );
  if (!rows.length || !rows[0].id) {
    throw new AppError('Business Unit was not found or is inactive in this organization.', 400);
  }
  return String(rows[0].id);
}

function databaseErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

function throwAccountConstraintError(error: unknown): never {
  const code = databaseErrorCode(error);
  if (code === '23505') throw new AppError('An account with this code already exists.', 409, undefined, 'ACCOUNT_CODE_EXISTS');
  if (code === '23503') throw new AppError('This account is referenced by other accounts or financial records and cannot be changed or deleted.', 409, undefined, 'ACCOUNT_IN_USE');
  throw error;
}

export async function updateAccount(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const accountId = validateAccountId(req.params.id, 'Account ID');
  const code = requiredText(data.code, 'Account code', 40);
  const name = requiredText(data.name, 'Account name', 160);
  const accountType = validateAccountType(data.accountType);
  const subType = validateAccountSubType(data.subType);
  const parentId = data.parentId ? validateAccountId(data.parentId, 'Parent account ID') : null;
  const description = String(data.description ?? '');
  const isActive = data.isActive ?? true;
  if (typeof isActive !== 'boolean') throw new AppError('Account active status must be a boolean.', 400);
  if (subType === 'Group' && parentId) {
    throw new AppError('A Group account cannot have a parent account.', 400);
  }
  if (subType !== 'Group' && !parentId) {
    throw new AppError(`A ${subType} account must have a parent account.`, 400);
  }

  try {
    return await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`coa:${organizationId}`]);
      const { rows: accounts } = await client.query(
        `SELECT id, code, account_type AS "accountType", sub_type AS "subType",
                parent_id AS "parentId"
         FROM finance_accounts
         WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [accountId, organizationId],
      );
      const account = accounts[0];
      if (!account) throw new AppError('Account not found.', 404);
      if (parentId === accountId) throw new AppError('An account cannot be its own parent.', 400);

      const { rows: clonedAccounts } = await client.query(
        `SELECT EXISTS (
           SELECT 1 FROM public.chart_of_accounts
           WHERE org_id = $1 AND code = $2 AND is_cloned_from_template = TRUE
         ) AS is_cloned`,
        [organizationId, account.code],
      );
      if (clonedAccounts[0]?.is_cloned && (
        code !== account.code ||
        accountType !== account.accountType ||
        subType !== account.subType ||
        parentId !== (account.parentId ?? null)
      )) {
        throw new AppError('Template account codes and hierarchy cannot be changed.', 409, undefined, 'TEMPLATE_ACCOUNT');
      }

      const { rows: incompatibleChildren } = await client.query(
        `SELECT EXISTS (
           SELECT 1 FROM finance_accounts child
           WHERE child.organization_id = $1 AND child.parent_id = $2
             AND (
               child.account_type <> $3
               OR ($4 = 'Group' AND child.sub_type <> 'Sub Group')
               OR ($4 = 'Sub Group' AND child.sub_type NOT IN ('Account', 'Sub Group'))
               OR $4 = 'Account'
             )
         ) AS has_incompatible_children`,
        [organizationId, accountId, accountType, subType],
      );
      if (incompatibleChildren[0]?.has_incompatible_children) {
        throw new AppError("Update or reassign this account's child accounts before changing its type or subtype.", 409, undefined, 'ACCOUNT_HAS_INCOMPATIBLE_CHILDREN');
      }

      let parentCode: string | null = null;
      if (parentId) {
        const parentChain: Array<FinanceAccountHierarchyRecord & { code: string }> = [];
        const visited = new Set<string>();
        let nextId: string | null = parentId;
        while (nextId && !visited.has(nextId)) {
          visited.add(nextId);
          const parentResult = await client.query<FinanceAccountHierarchyRecord & { code: string }>(
            `SELECT id, code, organization_id AS "organizationId",
                    account_type AS "accountType", sub_type AS "subType",
                    parent_id AS "parentId", is_active AS "isActive"
             FROM finance_accounts
             WHERE id = $1 AND organization_id = $2`,
            [nextId, organizationId],
          );
          const parents: Array<FinanceAccountHierarchyRecord & { code: string }> = parentResult.rows;
          const ancestor: (FinanceAccountHierarchyRecord & { code: string }) | undefined = parents[0];
          if (!ancestor) break;
          parentChain.push(ancestor);
          nextId = ancestor.parentId;
        }
        const parent = parentChain[0];
        if (!parent) throw new AppError('Parent account was not found in this organization.', 400);
        parentCode = parent.code;

        const { rows: cycleCheck } = await client.query(
          `WITH RECURSIVE parent_chain(id, parent_id) AS (
             SELECT id, parent_id FROM finance_accounts
             WHERE id = $1 AND organization_id = $2
             UNION
             SELECT parent.id, parent.parent_id
             FROM finance_accounts parent
             JOIN parent_chain chain ON chain.parent_id = parent.id
             WHERE parent.organization_id = $2
           )
           SELECT EXISTS (SELECT 1 FROM parent_chain WHERE id = $3) AS creates_cycle`,
          [parentId, organizationId, accountId],
        );
        if (cycleCheck[0]?.creates_cycle) throw new AppError('The selected parent would create a circular account hierarchy.', 400);

        const hierarchyError = validateParentAccountSelection(
          subType,
          { organizationId, accountType },
          parentChain,
          parentId,
        );
        if (hierarchyError) throw new AppError(hierarchyError, 400);
      }

      const { rows } = await client.query(
        `UPDATE finance_accounts
         SET code = $3, name = $4, account_type = $5, sub_type = $6,
             parent_id = $7, description = $8, is_active = $9, updated_at = NOW()
         WHERE id = $1 AND organization_id = $2
         RETURNING id, code, name, account_type AS "accountType", sub_type AS "subType",
                   parent_id AS "parentId", description, is_active AS "isActive"`,
        [accountId, organizationId, code, name, accountType, subType, parentId, description, isActive],
      );
      await client.query(
        `UPDATE public.chart_of_accounts legacy
         SET code = $3, name_en = $4, account_type = $5,
             is_group = $6, is_active = $7, description = $8,
             updated_at = NOW(),
             parent_id = CASE WHEN $9::boolean THEN (
               SELECT parent.id
               FROM public.chart_of_accounts parent
               WHERE parent.org_id = $1
                 AND parent.business_unit_id IS NOT DISTINCT FROM legacy.business_unit_id
                 AND parent.code = $10
             ) ELSE legacy.parent_id END
         WHERE legacy.org_id = $1 AND legacy.code = $2`,
        [organizationId, account.code, code, name, accountType, subType !== 'Account', isActive,
          description, parentId !== (account.parentId ?? null), parentCode],
      );
      return rows[0];
    });
  } catch (error) {
    throwAccountConstraintError(error);
  }
}

export async function deleteAccount(req: Request) {
  const { organizationId } = await getScope(req, req.body?.organizationId);
  const accountId = validateAccountId(req.params.id, 'Account ID');

  try {
    return await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`coa:${organizationId}`]);
      const { rows: accounts } = await client.query(
        `SELECT id, code FROM finance_accounts
         WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [accountId, organizationId],
      );
      const account = accounts[0];
      if (!account) throw new AppError('Account not found.', 404);

      const { rows: clonedAccounts } = await client.query(
        `SELECT EXISTS (
           SELECT 1 FROM public.chart_of_accounts
           WHERE org_id = $1 AND code = $2 AND is_cloned_from_template = TRUE
         ) AS is_cloned`,
        [organizationId, account.code],
      );
      if (clonedAccounts[0]?.is_cloned) {
        throw new AppError('Template accounts cannot be deleted.', 409, undefined, 'TEMPLATE_ACCOUNT');
      }

      await client.query(
        `DELETE FROM public.chart_of_accounts
         WHERE org_id = $1 AND code = $2`,
        [organizationId, account.code],
      );
      const { rows } = await client.query(
        `DELETE FROM finance_accounts
         WHERE id = $1 AND organization_id = $2
         RETURNING id`,
        [accountId, organizationId],
      );
      if (!rows.length) throw new AppError('Account not found.', 404);
      return { id: rows[0].id };
    });
  } catch (error) {
    throwAccountConstraintError(error);
  }
}

export async function createJournal(req: Request) {
  const data = req.body ?? {};
  const scope = await getScope(req, data.organizationId);
  const { organizationId, userId } = scope;
  const date = validDate(data.date);
  const parsedLines = validateJournalLines(data.lines, false);
  let branchId = resolveBranchId(req, undefined, data.branchId);
  if (!branchId && !scope.isElevated) {
    const accessibleBranchIds = await getAccessibleBranchIds(req, scope, undefined, undefined);
    if (accessibleBranchIds?.length !== 1) {
      throw new AppError('Select a Branch before creating a journal.', 400);
    }
    branchId = accessibleBranchIds[0];
  }
  const lines = parsedLines.map((line) => ({
    ...line,
    branchId: line.branchId ?? branchId,
  }));
  const journalType = String(data.journalType ?? 'journal-entry');
  const voucherTypes: Record<string, { prefix: string; useConfiguredPrefix: boolean }> = {
    'journal-entry': { prefix: 'JV', useConfiguredPrefix: true },
    'opening-balance': { prefix: 'OB', useConfiguredPrefix: false },
    'petty-cash': { prefix: 'PC', useConfiguredPrefix: false },
  };
  const voucherType = voucherTypes[journalType];
  if (!voucherType) throw new AppError('Unsupported finance journal type.', 400);
  return withTransaction(async (client) => {
    await assertBranchAccess(scope, branchId, client);
    for (const line of lines) {
      const lineBranchId = line.branchId ?? branchId;
      if (lineBranchId !== branchId) {
        throw new AppError('Journal lines must use the selected Branch.', 400);
      }
      await assertBranchAccess(scope, lineBranchId, client);
    }
    await assertOpenPeriod(client, organizationId, date);
    const journalId = randomUUID();
    const voucherNumber = data.voucherNumber
      ? requiredText(data.voucherNumber, 'Voucher number', 80)
      : await nextVoucherNumber(client, organizationId, voucherType.prefix, voucherType.useConfiguredPrefix);
    const { rows } = await client.query(
      `INSERT INTO finance_journals
        (id, organization_id, branch_id, voucher_number, entry_date, reference, description, source_type, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, voucher_number AS "voucherNumber", entry_date AS date,
                 reference, description, status`,
      [journalId, organizationId, branchId, voucherNumber, date,
        String(data.reference ?? ''), String(data.description ?? ''), journalType, userId],
    );
    await insertJournalLines(client, organizationId, journalId, lines);
    return { ...rows[0], lines };
  });
}

type PurchaseInvoiceVoucherSource = {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  grandTotal: string;
  loadingCost: string;
  applyLoadingCostInventory: boolean;
  marketCess: string;
  applyMarketCessInventory: boolean;
  bagsAndSticks: string;
  applyBagsAndSticksInventory: boolean;
  freight: string;
  applyFreightInventory: boolean;
  status: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  branchName: string;
  purchaseOrderId: string | null;
};

type PurchaseInvoiceVoucherLine = JournalLineInput & {
  accountCode: string;
  accountName: string;
};

type PurchaseInvoiceVoucher = {
  id: string | null;
  invoiceId: string;
  invoiceNo: string;
  supplierName: string;
  branchId: string;
  branchName: string;
  voucherNumber: string;
  date: string;
  reference: string;
  description: string;
  status: string;
  canPost: boolean;
  lines: PurchaseInvoiceVoucherLine[];
  debitTotal: string;
  creditTotal: string;
};

async function getPurchaseInvoiceVoucherSource(
  client: PoolClient,
  organizationId: string,
  invoiceId: string,
  lock = false,
): Promise<PurchaseInvoiceVoucherSource | null> {
  const { rows } = await client.query(
    `SELECT pi.id, pi.invoice_no AS "invoiceNo", pi.invoice_date AS "invoiceDate",
            pi.grand_total::text AS "grandTotal", pi.status,
            COALESCE(pi.loading_cost, 0)::text AS "loadingCost",
            COALESCE(pi.apply_loading_cost_inventory, FALSE) AS "applyLoadingCostInventory",
            COALESCE(pi.market_cess, 0)::text AS "marketCess",
            COALESCE(pi.apply_market_cess_inventory, FALSE) AS "applyMarketCessInventory",
            COALESCE(pi.bags_and_sticks, 0)::text AS "bagsAndSticks",
            COALESCE(pi.apply_bags_and_sticks_inventory, FALSE) AS "applyBagsAndSticksInventory",
            COALESCE(pi.freight, 0)::text AS freight,
            COALESCE(pi.apply_freight_inventory, FALSE) AS "applyFreightInventory",
            pi.supplier_id AS "supplierId",
            COALESCE(s.name, pi.supplier_id) AS "supplierName",
            pi.branch_id AS "branchId", COALESCE(b.branch_name, pi.branch_id) AS "branchName",
            pi.purchase_order_id AS "purchaseOrderId"
     FROM purchase_invoices pi
     LEFT JOIN suppliers s ON s.id = pi.supplier_id AND s.organization_id = pi.organization_id
     LEFT JOIN branches b ON b.id::text = pi.branch_id AND b.organization_id = pi.organization_id
     WHERE pi.id = $1 AND pi.organization_id = $2
     ${lock ? 'FOR UPDATE OF pi' : ''}`,
    [invoiceId, organizationId],
  );
  return rows[0] ?? null;
}

function getPurchaseInvoiceVoucherDate(value: string): string {
  const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(value ?? '');
  const isoDate = dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : value;
  return validDate(isoDate, 'Purchase invoice date');
}

async function buildPurchaseInvoiceVoucherPreview(
  client: PoolClient,
  scope: FinanceScope,
  invoice: PurchaseInvoiceVoucherSource,
): Promise<PurchaseInvoiceVoucher> {
  const branchId = requiredText(invoice.branchId, 'Branch', 64);
  const date = getPurchaseInvoiceVoucherDate(invoice.invoiceDate);
  await assertBranchAccess(scope, branchId, client);
  await assertOpenPeriod(client, scope.organizationId, date);

  const amountUnits = decimalToUnits(invoice.grandTotal);
  if (amountUnits <= 0n) {
    throw new AppError('Purchase invoice total must be greater than zero.', 409);
  }
  const amount = unitsToDecimal(amountUnits);
  const charges = [
    { mappingId: 44, name: 'Loading Cost', amount: invoice.loadingCost, applyToInventory: invoice.applyLoadingCostInventory },
    { mappingId: 45, name: 'Market Cess', amount: invoice.marketCess, applyToInventory: invoice.applyMarketCessInventory },
    { mappingId: 46, name: 'Bags & Sticks', amount: invoice.bagsAndSticks, applyToInventory: invoice.applyBagsAndSticksInventory },
    { mappingId: 47, name: 'Freight', amount: invoice.freight, applyToInventory: invoice.applyFreightInventory },
  ].map((charge) => ({ ...charge, amountUnits: decimalToUnits(charge.amount) }));
  const appliedChargeUnits = charges
    .filter((charge) => charge.applyToInventory && charge.amountUnits > 0n)
    .reduce((sum, charge) => sum + charge.amountUnits, 0n);
  const nonInventoryCharges = charges.filter((charge) => !charge.applyToInventory && charge.amountUnits > 0n);
  const nonInventoryChargeUnits = nonInventoryCharges.reduce((sum, charge) => sum + charge.amountUnits, 0n);
  const inventoryUnits = amountUnits - nonInventoryChargeUnits;
  if (inventoryUnits < 0n || appliedChargeUnits > inventoryUnits) {
    throw new AppError('Purchase invoice charges exceed the purchase invoice total.', 409);
  }

  const mappedInventoryAccounts = await getBusinessUnitMappedAccounts(
    client,
    scope.organizationId,
    [4],
  );
  const inventoryAccount = mappedInventoryAccounts.get(4);
  if (!inventoryAccount || inventoryAccount.accountType !== 'Assets') {
    throw new AppError(
      'Select an active Inventory Account in Accounts Mapping before posting this invoice.',
      409,
    );
  }

  const { rows: purchaseAccounts } = await client.query(
    `SELECT credit.id AS "creditAccountId",
            credit.code AS "creditAccountCode", credit.name AS "creditAccountName"
     FROM suppliers supplier
     LEFT JOIN finance_account_mappings mapping
       ON mapping.organization_id = $1
      AND mapping.transaction_type = 'Purchase'
     LEFT JOIN finance_accounts supplier_account
       ON supplier_account.id = supplier.account_id
      AND supplier_account.organization_id = $1
      AND supplier_account.account_type = 'Liabilities'
      AND supplier_account.is_active = TRUE
     JOIN finance_accounts credit
       ON credit.id = COALESCE(supplier_account.id, mapping.credit_account_id)
      AND credit.organization_id = $1
      AND credit.account_type = 'Liabilities'
     WHERE supplier.id = $2 AND supplier.organization_id = $1
       AND credit.is_active = TRUE
     LIMIT 1`,
    [scope.organizationId, invoice.supplierId],
  );
  const purchaseAccount = purchaseAccounts[0];
  if (!purchaseAccount) {
    throw new AppError(
      'Configure an active Accounts Payable account for this supplier or Purchase mapping before posting this invoice.',
      409,
    );
  }
  const mapping = {
    debitAccountId: inventoryAccount.accountId,
    debitAccountCode: inventoryAccount.accountCode,
    debitAccountName: inventoryAccount.accountName,
    creditAccountId: purchaseAccount.creditAccountId,
    creditAccountCode: purchaseAccount.creditAccountCode,
    creditAccountName: purchaseAccount.creditAccountName,
  };

  const chargeAccounts = new Map<number, { accountId: string; accountCode: string; accountName: string }>();
  if (nonInventoryCharges.length > 0) {
    const { rows: businessUnits } = await client.query(
      `SELECT id
       FROM public.business_units
       WHERE org_id = $1
       ORDER BY id
       LIMIT 1`,
      [scope.organizationId],
    );
    if (!businessUnits[0]?.id) {
       throw new AppError('A Business Unit is required to resolve non-inventory charge accounts.', 409);
    }
    await provisionPurchaseChargeAccountMappings(client, String(businessUnits[0].id));
    const { rows: mappedCharges } = await client.query(
      `SELECT mapping.account_mapping_id AS "mappingId",
              account.id AS "accountId", account.code AS "accountCode",
              account.name AS "accountName"
       FROM public.account_mappings mapping
       JOIN public.business_units business_unit
         ON business_unit.id = mapping.business_unit_id
        AND business_unit.org_id = $1
       LEFT JOIN public.chart_of_accounts legacy_account
         ON legacy_account.id = mapping.account_id
        AND legacy_account.business_unit_id = business_unit.id
        AND legacy_account.org_id = $1
        AND COALESCE(legacy_account.is_group, FALSE) = FALSE
        AND COALESCE(legacy_account.is_active, TRUE) = TRUE
       LEFT JOIN public.finance_accounts account
         ON account.organization_id = $1
        AND LOWER(BTRIM(account.code)) = LOWER(BTRIM(legacy_account.code))
       WHERE mapping.business_unit_id = business_unit.id
         AND mapping.account_mapping_id = ANY($2::integer[])`,
       [scope.organizationId, nonInventoryCharges.map((charge) => charge.mappingId)],
    );
    for (const chargeMapping of mappedCharges) {
      if (chargeMapping.accountId) {
        chargeAccounts.set(Number(chargeMapping.mappingId), {
          accountId: chargeMapping.accountId,
          accountCode: chargeMapping.accountCode,
          accountName: chargeMapping.accountName,
        });
      }
    }
    const missingAccount = nonInventoryCharges.find((charge) => !chargeAccounts.has(charge.mappingId));
    if (missingAccount) {
      throw new AppError(
        `Select an active Accounts Mapping account for ${missingAccount.name} before posting this invoice.`,
        409,
      );
    }
  }

  const narration = `Purchase Invoice ${invoice.invoiceNo}`;
  const debitLines: Array<JournalLineInput & { accountCode: string; accountName: string }> = [];
  if (inventoryUnits > 0n) {
    debitLines.push({
      accountId: mapping.debitAccountId,
      branchId,
      narration,
      debit: unitsToDecimal(inventoryUnits),
      credit: '0',
      accountCode: mapping.debitAccountCode,
      accountName: mapping.debitAccountName,
    });
  }
  for (const charge of nonInventoryCharges) {
    const account = chargeAccounts.get(charge.mappingId)!;
    debitLines.push({
      accountId: account.accountId,
      branchId,
      narration: `${narration} - ${charge.name}`,
      debit: unitsToDecimal(charge.amountUnits),
      credit: '0',
      accountCode: account.accountCode,
      accountName: account.accountName,
    });
  }
  const lines = validateJournalLines([
    ...debitLines,
    { accountId: mapping.creditAccountId, branchId, narration, debit: '0', credit: amount },
  ]);
  const voucherNumber = await nextVoucherNumber(client, scope.organizationId);
  return {
    id: null,
    invoiceId: invoice.id,
    invoiceNo: invoice.invoiceNo,
    supplierName: invoice.supplierName,
    branchId,
    branchName: invoice.branchName,
    voucherNumber,
    date,
    reference: invoice.invoiceNo,
    description: `Purchase Invoice through ${invoice.invoiceNo}`,
    status: 'Draft',
    canPost: true,
    lines: [
      ...debitLines.map((line, index) => ({
        ...lines[index],
        accountCode: line.accountCode,
        accountName: line.accountName,
      })),
      {
        ...lines[lines.length - 1],
        accountCode: mapping.creditAccountCode,
        accountName: mapping.creditAccountName,
      },
    ],
    debitTotal: amount,
    creditTotal: amount,
  };
}

async function getSavedPurchaseInvoiceVoucher(
  client: PoolClient,
  organizationId: string,
  invoice: PurchaseInvoiceVoucherSource,
): Promise<PurchaseInvoiceVoucher | null> {
  const { rows: journals } = await client.query(
    `SELECT id, voucher_number AS "voucherNumber",
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS date, reference,
            description, status
     FROM finance_journals
     WHERE organization_id = $1 AND source_type = 'purchase-invoice' AND source_id = $2
     LIMIT 1`,
    [organizationId, invoice.id],
  );
  const journal = journals[0];
  if (!journal) return null;

  const { rows: storedLines } = await client.query(
    `SELECT line.account_id AS "accountId", account.code AS "accountCode",
            account.name AS "accountName", line.branch_id AS "branchId",
            line.cost_center AS "costCenter", line.narration,
            line.debit::text AS debit, line.credit::text AS credit
     FROM finance_journal_lines line
     JOIN finance_accounts account
       ON account.id = line.account_id AND account.organization_id = line.organization_id
     WHERE line.journal_id = $1 AND line.organization_id = $2
     ORDER BY line.line_number`,
    [journal.id, organizationId],
  );
  const totals = storedLines.reduce(
    (result, line) => ({
      debit: result.debit + decimalToUnits(line.debit),
      credit: result.credit + decimalToUnits(line.credit),
    }),
    { debit: 0n, credit: 0n },
  );
  return {
    id: journal.id,
    invoiceId: invoice.id,
    invoiceNo: invoice.invoiceNo,
    supplierName: invoice.supplierName,
    branchId: invoice.branchId,
    branchName: invoice.branchName,
    voucherNumber: journal.voucherNumber,
    date: journal.date,
    reference: journal.reference,
    description: journal.description,
    status: journal.status,
    canPost: journal.status === 'Draft',
    lines: storedLines,
    debitTotal: unitsToDecimal(totals.debit),
    creditTotal: unitsToDecimal(totals.credit),
  };
}

export async function getPurchaseInvoiceVoucher(req: Request) {
  const scope = await getScope(req);
  const invoiceId = requiredText(req.params.id, 'Purchase invoice ID', 80);
  return withTransaction(async (client) => {
    const invoice = await getPurchaseInvoiceVoucherSource(client, scope.organizationId, invoiceId);
    if (!invoice) throw new AppError('Purchase invoice not found.', 404);
    await assertBranchAccess(scope, invoice.branchId, client);
    const savedVoucher = await getSavedPurchaseInvoiceVoucher(client, scope.organizationId, invoice);
    if (savedVoucher) return savedVoucher;
    if (invoice.status !== 'Approved' && invoice.status !== 'Posted') {
      throw new AppError('Only approved purchase invoices can be posted.', 409);
    }
    return buildPurchaseInvoiceVoucherPreview(client, scope, invoice);
  });
}

export async function postPurchaseInvoiceVoucher(req: Request) {
  const scope = await getScope(req);
  const { organizationId, userId } = scope;
  const invoiceId = requiredText(req.params.id, 'Purchase invoice ID', 80);
  await ensurePurchaseInvoiceSchema();
  return withTransaction(async (client) => {
    const invoice = await getPurchaseInvoiceVoucherSource(client, organizationId, invoiceId, true);
    if (!invoice) throw new AppError('Purchase invoice not found.', 404);
    await assertBranchAccess(scope, invoice.branchId, client);

    const savedVoucher = await getSavedPurchaseInvoiceVoucher(client, organizationId, invoice);
    if (savedVoucher) {
      if (savedVoucher.status !== 'Posted') {
        throw new AppError('The purchase invoice already has an unposted voucher.', 409);
      }
      if (invoice.status !== 'Posted') {
        await client.query(
          `UPDATE purchase_invoices SET status = 'Posted'
           WHERE id = $1 AND organization_id = $2`,
          [invoiceId, organizationId],
        );
      }
      await postPurchaseInvoiceStockRepo(client, {
        id: invoice.id,
        invoiceNo: invoice.invoiceNo,
        organizationId,
        branchId: invoice.branchId,
        invoiceDate: invoice.invoiceDate,
        purchaseOrderId: invoice.purchaseOrderId,
      });
      return savedVoucher;
    }
    if (invoice.status !== 'Approved' && invoice.status !== 'Posted') {
      throw new AppError('Only approved purchase invoices can be posted.', 409);
    }

    const preview = await buildPurchaseInvoiceVoucherPreview(client, scope, invoice);
    const journalId = randomUUID();
    const { rows: journals } = await client.query(
      `INSERT INTO finance_journals
         (id, organization_id, branch_id, voucher_number, entry_date, reference, description,
          status, source_type, source_id, created_by, posted_by, posted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Posted', 'purchase-invoice', $8, $9, $9, NOW())
       RETURNING id`,
      [journalId, organizationId, preview.branchId, preview.voucherNumber, preview.date,
        preview.reference, preview.description, invoiceId, userId],
    );
    const journalLines = validateJournalLines(preview.lines);
    await insertJournalLines(client, organizationId, journalId, journalLines);
    const { rows: updatedInvoices } = await client.query(
      `UPDATE purchase_invoices SET status = 'Posted'
       WHERE id = $1 AND organization_id = $2 AND status IN ('Approved', 'Posted')
       RETURNING id`,
      [invoiceId, organizationId],
    );
    if (!updatedInvoices.length) {
      throw new AppError('Purchase invoice status changed before posting.', 409);
    }
    await postPurchaseInvoiceStockRepo(client, {
      id: invoice.id,
      invoiceNo: invoice.invoiceNo,
      organizationId,
      branchId: invoice.branchId,
      invoiceDate: invoice.invoiceDate,
      purchaseOrderId: invoice.purchaseOrderId,
    });
    return { ...preview, id: journals[0].id, status: 'Posted', canPost: false };
  });
}

type DirectSaleVoucherSource = {
  id: string;
  directSaleNo: string;
  invoiceDate: string;
  totalAmount: string;
  loadingCharges: string;
  applyLoadingChargesToCustomer: boolean;
  approved: boolean;
  customerId: string;
  customerName: string;
  branchId: string;
  branchName: string;
};

type DirectSaleVoucherLine = JournalLineInput & {
  accountCode: string;
  accountName: string;
};

type DirectSaleVoucher = {
  id: string | null;
  saleId: string;
  directSaleNo: string;
  customerName: string;
  branchId: string;
  branchName: string;
  voucherNumber: string;
  date: string;
  reference: string;
  description: string;
  status: string;
  canPost: boolean;
  lines: DirectSaleVoucherLine[];
  debitTotal: string;
  creditTotal: string;
};

async function getDirectSaleVoucherSource(
  client: PoolClient,
  organizationId: string,
  saleId: string,
  lock = false,
): Promise<DirectSaleVoucherSource | null> {
  const { rows } = await client.query(
    `SELECT ds.id, ds.invoice_no AS "directSaleNo",
            TO_CHAR(ds.sale_date, 'YYYY-MM-DD') AS "invoiceDate",
            ds.total_amount::text AS "totalAmount", ds.approved,
            COALESCE(ds.loading_charges, 0)::text AS "loadingCharges",
            COALESCE(ds.apply_loading_charges_to_customer, TRUE) AS "applyLoadingChargesToCustomer",
            ds.customer_id AS "customerId",
            COALESCE(NULLIF(TRIM(c.name), ''), ds.customer_id::text) AS "customerName",
            ds.branch_id AS "branchId",
            COALESCE(b.branch_name, ds.branch_id::text) AS "branchName"
     FROM direct_sales ds
     LEFT JOIN customers c
       ON c.id = ds.customer_id AND c.organization_id = ds.organization_id
     LEFT JOIN branches b
       ON b.id::text = ds.branch_id::text AND b.organization_id = ds.organization_id
     WHERE ds.id = $1 AND ds.organization_id = $2
     ${lock ? 'FOR UPDATE OF ds' : ''}`,
    [saleId, organizationId],
  );
  return rows[0] ?? null;
}

async function getBusinessUnitMappedAccounts(
  client: PoolClient,
  organizationId: string,
  mappingIds: number[],
): Promise<Map<number, {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
}>> {
  const { rows: businessUnits } = await client.query(
    `SELECT id
     FROM public.business_units
     WHERE org_id = $1
     ORDER BY id
     LIMIT 1`,
    [organizationId],
  );
  if (!businessUnits[0]?.id) {
    throw new AppError('A Business Unit is required to resolve account mappings.', 409);
  }

  const { rows: mappedAccounts } = await client.query(
    `SELECT mapping.account_mapping_id AS "mappingId",
            account.id AS "accountId", account.code AS "accountCode",
            account.name AS "accountName", account.account_type AS "accountType"
     FROM public.account_mappings mapping
     JOIN public.business_units business_unit
       ON business_unit.id = mapping.business_unit_id
      AND business_unit.org_id = $1
     JOIN public.chart_of_accounts legacy_account
       ON legacy_account.id = mapping.account_id
      AND legacy_account.business_unit_id = business_unit.id
      AND legacy_account.org_id = $1
      AND COALESCE(legacy_account.is_group, FALSE) = FALSE
      AND COALESCE(legacy_account.is_active, TRUE) = TRUE
     JOIN public.finance_accounts account
       ON account.organization_id = $1
      AND LOWER(BTRIM(account.code)) = LOWER(BTRIM(legacy_account.code))
      AND account.is_active = TRUE
     WHERE mapping.business_unit_id = $2
       AND mapping.account_mapping_id = ANY($3::integer[])`,
    [organizationId, businessUnits[0].id, mappingIds],
  );
  return new Map(mappedAccounts.map((account) => [Number(account.mappingId), account]));
}

async function getDirectSaleInventoryCost(
  client: PoolClient,
  organizationId: string,
  sale: DirectSaleVoucherSource,
): Promise<bigint> {
  const { rows } = await client.query(
    `SELECT COALESCE(
              SUM(COALESCE(item.qty, 0) * COALESCE(sales_ledger.rate, branch_stock.base_cost, 0)),
              0
            )::text AS cost
     FROM direct_sales sale
     JOIN direct_sale_items item
       ON item.direct_sale_id = sale.id
     LEFT JOIN item_stock_ledger sales_ledger
       ON sales_ledger.organization_id = sale.organization_id
      AND sales_ledger.branch_id::text = sale.branch_id::text
      AND sales_ledger.item_id = item.item_id
      AND sales_ledger.source_id = sale.id
      AND sales_ledger.stock_type = 'Sales'
     LEFT JOIN item_branch_stock branch_stock
       ON branch_stock.organization_id = sale.organization_id
      AND branch_stock.branch_id::text = sale.branch_id::text
      AND branch_stock.item_id = item.item_id
     WHERE sale.id = $1 AND sale.organization_id = $2`,
    [sale.id, organizationId],
  );
  return decimalToUnits(rows[0]?.cost ?? '0');
}

async function buildDirectSaleVoucherPreview(
  client: PoolClient,
  scope: FinanceScope,
  sale: DirectSaleVoucherSource,
): Promise<DirectSaleVoucher> {
  const branchId = requiredText(sale.branchId, 'Branch', 64);
  const date = validDate(sale.invoiceDate, 'Direct sale date');
  await assertBranchAccess(scope, branchId, client);
  await assertOpenPeriod(client, scope.organizationId, date);

  const amountUnits = decimalToUnits(sale.totalAmount);
  if (amountUnits <= 0n) {
    throw new AppError('Direct sale total must be greater than zero.', 409);
  }
  const amount = unitsToDecimal(amountUnits);
  const { rows: receivables } = await client.query(
    `SELECT receivable.id AS "debitAccountId", receivable.code AS "debitAccountCode",
            receivable.name AS "debitAccountName"
     FROM customers customer
     LEFT JOIN finance_account_mappings sales_mapping
       ON sales_mapping.organization_id = customer.organization_id
      AND sales_mapping.transaction_type = 'Sales'
     JOIN finance_accounts receivable
       ON receivable.id = COALESCE(customer.account_receivable_id, sales_mapping.debit_account_id)
      AND receivable.organization_id = customer.organization_id
     WHERE customer.id = $2 AND customer.organization_id = $1
       AND receivable.is_active = TRUE
     LIMIT 1`,
    [scope.organizationId, sale.customerId],
  );
  const receivable = receivables[0];
  if (!receivable) {
    throw new AppError(
      'Configure an active customer receivable account before posting this direct sale.',
      409,
    );
  }

  const loadingUnits = decimalToUnits(sale.loadingCharges);
  const loadingIsNotBilled = !sale.applyLoadingChargesToCustomer && loadingUnits > 0n;
  const mappingIds = [7, 2, 4];
  if (loadingIsNotBilled) mappingIds.push(44);
  const accountsByMappingId = await getBusinessUnitMappedAccounts(
    client,
    scope.organizationId,
    mappingIds,
  );
  const salesAccount = accountsByMappingId.get(7);
  if (!salesAccount) {
    throw new AppError('Select an active Default Sales Account in Accounts Mapping before posting this direct sale.', 409);
  }
  const loadingAccount = loadingIsNotBilled ? accountsByMappingId.get(44) : undefined;
  if (loadingIsNotBilled && !loadingAccount) {
    throw new AppError('Select an active Loading Cost account in Accounts Mapping before posting this direct sale.', 409);
  }
  const costOfGoodsAccount = accountsByMappingId.get(2);
  const inventoryAccount = accountsByMappingId.get(4);
  if (!costOfGoodsAccount || !inventoryAccount) {
    throw new AppError('Select active Cost of Goods Sold and Inventory accounts in Accounts Mapping before posting this direct sale.', 409);
  }
  const inventoryCostUnits = await getDirectSaleInventoryCost(client, scope.organizationId, sale);

  const narration = `Direct Sale ${sale.directSaleNo}`;
  const draftLines: Array<JournalLineInput & { accountCode: string; accountName: string }> = [
    { accountId: receivable.debitAccountId, branchId, narration, debit: amount, credit: '0',
      accountCode: receivable.debitAccountCode, accountName: receivable.debitAccountName },
  ];
  if (loadingIsNotBilled && loadingAccount) {
    draftLines.push({
      accountId: loadingAccount.accountId,
      branchId,
      narration: `${narration} - Loading Cost`,
      debit: unitsToDecimal(loadingUnits),
      credit: '0',
      accountCode: loadingAccount.accountCode,
      accountName: loadingAccount.accountName,
    });
  }
  draftLines.push({
    accountId: costOfGoodsAccount.accountId,
    branchId,
    narration: `${narration} - Cost of Goods Sold`,
    debit: unitsToDecimal(inventoryCostUnits),
    credit: '0',
    accountCode: costOfGoodsAccount.accountCode,
    accountName: costOfGoodsAccount.accountName,
  });
  const salesCreditUnits = amountUnits + (loadingIsNotBilled ? loadingUnits : 0n);
  draftLines.push({
    accountId: salesAccount.accountId,
    branchId,
    narration,
    debit: '0',
    credit: unitsToDecimal(salesCreditUnits),
    accountCode: salesAccount.accountCode,
    accountName: salesAccount.accountName,
  });
  draftLines.push({
    accountId: inventoryAccount.accountId,
    branchId,
    narration: `${narration} - Inventory`,
    debit: '0',
    credit: unitsToDecimal(inventoryCostUnits),
    accountCode: inventoryAccount.accountCode,
    accountName: inventoryAccount.accountName,
  });
  const postingLineIndexes: number[] = [];
  const postingLines: JournalLineInput[] = [];
  draftLines.forEach((line, index) => {
    if (decimalToUnits(line.debit) === 0n && decimalToUnits(line.credit) === 0n) return;
    postingLineIndexes.push(index);
    postingLines.push(line);
  });
  const validatedPostingLines = validateJournalLines(postingLines);
  let postingIndex = 0;
  const lines = draftLines.map((line, index) => {
    if (!postingLineIndexes.includes(index)) return line;
    const validatedLine = validatedPostingLines[postingIndex++];
    return {
      ...validatedLine,
      accountCode: line.accountCode,
      accountName: line.accountName,
    };
  });
  const totalUnits = amountUnits + (loadingIsNotBilled ? loadingUnits : 0n) + inventoryCostUnits;
  return {
    id: null,
    saleId: sale.id,
    directSaleNo: sale.directSaleNo,
    customerName: sale.customerName,
    branchId,
    branchName: sale.branchName,
    voucherNumber: await nextVoucherNumber(client, scope.organizationId),
    date,
    reference: sale.directSaleNo,
    description: `Direct Sale through ${sale.directSaleNo}`,
    status: 'Draft',
    canPost: true,
    lines: lines.map((line, index) => ({
      ...line,
      accountCode: draftLines[index].accountCode,
      accountName: draftLines[index].accountName,
    })),
    debitTotal: unitsToDecimal(totalUnits),
    creditTotal: unitsToDecimal(totalUnits),
  };
}

async function getSavedDirectSaleVoucher(
  client: PoolClient,
  organizationId: string,
  sale: DirectSaleVoucherSource,
): Promise<DirectSaleVoucher | null> {
  const { rows: journals } = await client.query(
    `SELECT id, voucher_number AS "voucherNumber",
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS date, reference,
            description, status
     FROM finance_journals
     WHERE organization_id = $1 AND source_type = 'direct-sale' AND source_id = $2
     LIMIT 1`,
    [organizationId, sale.id],
  );
  const journal = journals[0];
  if (!journal) return null;

  const { rows: storedLines } = await client.query(
    `SELECT line.account_id AS "accountId", account.code AS "accountCode",
            account.name AS "accountName", line.branch_id AS "branchId",
            line.cost_center AS "costCenter", line.narration,
            line.debit::text AS debit, line.credit::text AS credit
     FROM finance_journal_lines line
     JOIN finance_accounts account
       ON account.id = line.account_id AND account.organization_id = line.organization_id
     WHERE line.journal_id = $1 AND line.organization_id = $2
     ORDER BY line.line_number`,
    [journal.id, organizationId],
  );
  const totals = storedLines.reduce(
    (result, line) => ({
      debit: result.debit + decimalToUnits(line.debit),
      credit: result.credit + decimalToUnits(line.credit),
    }),
    { debit: 0n, credit: 0n },
  );
  const mappedAccounts = await getBusinessUnitMappedAccounts(client, organizationId, [2, 4]);
  const displayLines = [...storedLines];
  const costOfGoodsAccount = mappedAccounts.get(2);
  const inventoryAccount = mappedAccounts.get(4);
  if (costOfGoodsAccount && !displayLines.some((line) => line.accountId === costOfGoodsAccount.accountId)) {
    const salesIndex = displayLines.findIndex((line) => decimalToUnits(line.credit) > 0n);
    displayLines.splice(salesIndex < 0 ? displayLines.length : salesIndex, 0, {
      accountId: costOfGoodsAccount.accountId,
      accountCode: costOfGoodsAccount.accountCode,
      accountName: costOfGoodsAccount.accountName,
      branchId: sale.branchId,
      costCenter: null,
      narration: `Direct Sale ${sale.directSaleNo} - Cost of Goods Sold`,
      debit: '0',
      credit: '0',
    });
  }
  if (inventoryAccount && !displayLines.some((line) => line.accountId === inventoryAccount.accountId)) {
    const salesIndex = displayLines.findIndex((line) => decimalToUnits(line.credit) > 0n);
    displayLines.splice(salesIndex < 0 ? displayLines.length : salesIndex + 1, 0, {
      accountId: inventoryAccount.accountId,
      accountCode: inventoryAccount.accountCode,
      accountName: inventoryAccount.accountName,
      branchId: sale.branchId,
      costCenter: null,
      narration: `Direct Sale ${sale.directSaleNo} - Inventory`,
      debit: '0',
      credit: '0',
    });
  }
  return {
    id: journal.id,
    saleId: sale.id,
    directSaleNo: sale.directSaleNo,
    customerName: sale.customerName,
    branchId: sale.branchId,
    branchName: sale.branchName,
    voucherNumber: journal.voucherNumber,
    date: journal.date,
    reference: journal.reference,
    description: journal.description,
    status: journal.status,
    canPost: journal.status === 'Draft',
    lines: displayLines,
    debitTotal: unitsToDecimal(totals.debit),
    creditTotal: unitsToDecimal(totals.credit),
  };
}

export async function getDirectSaleVoucher(req: Request) {
  const scope = await getScope(req);
  const saleId = requiredText(req.params.id, 'Direct sale ID', 80);
  return withTransaction(async (client) => {
    const sale = await getDirectSaleVoucherSource(client, scope.organizationId, saleId);
    if (!sale) throw new AppError('Direct sale not found.', 404);
    await assertBranchAccess(scope, sale.branchId, client);
    const savedVoucher = await getSavedDirectSaleVoucher(client, scope.organizationId, sale);
    if (savedVoucher) return savedVoucher;
    if (!sale.approved) {
      throw new AppError('Only approved direct sales can be posted.', 409);
    }
    return buildDirectSaleVoucherPreview(client, scope, sale);
  });
}

export async function postDirectSaleVoucherInTransaction(
  req: Request,
  client: PoolClient,
  saleId: string,
) {
  const scope = await getScope(req);
  const { organizationId, userId } = scope;
  const sale = await getDirectSaleVoucherSource(client, organizationId, saleId, true);
  if (!sale) throw new AppError('Direct sale not found.', 404);
  await assertBranchAccess(scope, sale.branchId, client);
  if (!sale.approved) {
    throw new AppError('Only approved direct sales can be posted.', 409);
  }

  const savedVoucher = await getSavedDirectSaleVoucher(client, organizationId, sale);
  if (savedVoucher) {
    if (savedVoucher.status !== 'Posted') {
      throw new AppError('The direct sale already has an unposted voucher.', 409);
    }
    return savedVoucher;
  }

  const preview = await buildDirectSaleVoucherPreview(client, scope, sale);
  const journalId = randomUUID();
  const { rows: journals } = await client.query(
    `INSERT INTO finance_journals
       (id, organization_id, branch_id, voucher_number, entry_date, reference, description,
        status, source_type, source_id, created_by, posted_by, posted_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'Posted', 'direct-sale', $8, $9, $9, NOW())
     RETURNING id`,
    [journalId, organizationId, preview.branchId, preview.voucherNumber, preview.date,
      preview.reference, preview.description, saleId, userId],
  );
  const postingLines = preview.lines.filter(
    (line) => decimalToUnits(line.debit) > 0n || decimalToUnits(line.credit) > 0n,
  );
  await insertJournalLines(client, organizationId, journalId, validateJournalLines(postingLines));
  return { ...preview, id: journals[0].id, status: 'Posted', canPost: false };
}

export async function postDirectSaleVoucher(req: Request) {
  const saleId = requiredText(req.params.id, 'Direct sale ID', 80);
  return withTransaction((client) => postDirectSaleVoucherInTransaction(req, client, saleId));
}

export async function listJournals(req: Request) {
  const scope = await getScope(req);
  const { organizationId } = scope;
  const branchIds = await getAccessibleBranchIds(
    req,
    scope,
    req.query.branchId,
    undefined,
    undefined,
    !req.query.branchId,
  );
  const sourceType = req.query.sourceType ? requiredText(req.query.sourceType, 'Journal source type', 40) : null;
  const { rows } = await pool.query(
    `SELECT j.id, j.voucher_number AS "voucherNumber",
            TO_CHAR(j.entry_date, 'YYYY-MM-DD') AS date, j.reference,
            j.description, j.status, j.branch_id AS "branchId", j.source_type AS "sourceType",
            CASE
              WHEN j.source_type = 'purchase-invoice' THEN 'Purchase Invoice'
              WHEN j.source_type = 'journal-entry' THEN 'Journal Entry'
              WHEN j.source_type = 'petty-cash' THEN 'Petty Cash'
              WHEN j.source_type = 'opening-balance' OR j.voucher_number LIKE 'OB-%' THEN 'Opening Balance'
              ELSE INITCAP(REPLACE(COALESCE(j.source_type, 'journal-entry'), '-', ' '))
            END AS "entryType",
            COALESCE(SUM(l.debit), 0)::text AS amount,
            COALESCE(SUM(l.debit), 0)::text AS debit,
            COALESCE(SUM(l.credit), 0)::text AS credit
     FROM finance_journals j
     LEFT JOIN finance_journal_lines l ON l.journal_id = j.id AND l.organization_id = j.organization_id
     WHERE j.organization_id = $1
       AND ($2::uuid[] IS NULL OR j.branch_id = ANY($2))
       AND (
         $3::text IS NULL
         OR j.source_type = $3
         OR ($3 = 'opening-balance' AND j.voucher_number LIKE 'OB-%')
         OR ($3 = 'petty-cash' AND j.voucher_number ILIKE 'PC-%')
       )
     GROUP BY j.id ORDER BY j.entry_date DESC, j.created_at DESC LIMIT 500`,
    [organizationId, branchIds, sourceType],
  );
  return rows;
}

type JournalPartyInfo = {
  partyName: string;
  partyAccountId: string;
};

async function getJournalPartyInfo(
  sourceType: string | null | undefined,
  sourceId: string | null | undefined,
  organizationId: string,
): Promise<JournalPartyInfo | null> {
  if (!sourceId) return null;

  let query: string | null = null;
  switch (sourceType) {
    case 'supplier-payment':
      query = `SELECT
        CASE WHEN COALESCE(payment.party_type, 'Supplier') = 'Customer'
          THEN COALESCE(NULLIF(TRIM(customer.name), ''), NULLIF(TRIM(payment.supplier_name), ''), payment.customer_id)
          ELSE COALESCE(NULLIF(TRIM(supplier.name), ''), NULLIF(TRIM(payment.supplier_name), ''), payment.supplier_id)
        END AS "partyName",
        CASE WHEN COALESCE(payment.party_type, 'Supplier') = 'Customer'
          THEN COALESCE(customer.account_receivable_id, sales_mapping.debit_account_id)
          ELSE COALESCE(supplier.account_id, purchase_mapping.credit_account_id)
        END AS "partyAccountId"
        FROM supplier_payments payment
        LEFT JOIN suppliers supplier
          ON supplier.id = payment.supplier_id AND supplier.organization_id = payment.organization_id
        LEFT JOIN customers customer
          ON customer.id = payment.customer_id AND customer.organization_id = payment.organization_id
        LEFT JOIN finance_account_mappings sales_mapping
          ON sales_mapping.organization_id = payment.organization_id
         AND sales_mapping.transaction_type = 'Sales'
        LEFT JOIN finance_account_mappings purchase_mapping
          ON purchase_mapping.organization_id = payment.organization_id
         AND purchase_mapping.transaction_type = 'Purchase'
        WHERE payment.id = $1 AND payment.organization_id = $2`;
      break;
    case 'customer-receipt':
      query = `SELECT
        COALESCE(NULLIF(TRIM(customer.name), ''), NULLIF(TRIM(receipt.customer_name), ''), receipt.customer_id) AS "partyName",
        COALESCE(customer.account_receivable_id, mapping.debit_account_id) AS "partyAccountId"
        FROM customer_receipts receipt
        LEFT JOIN customers customer
          ON customer.id = receipt.customer_id AND customer.organization_id = receipt.organization_id
        LEFT JOIN finance_account_mappings mapping
          ON mapping.organization_id = receipt.organization_id AND mapping.transaction_type = 'Sales'
        WHERE receipt.id = $1 AND receipt.organization_id = $2`;
      break;
    case 'supplier-receipt':
      query = `SELECT
        COALESCE(NULLIF(TRIM(supplier.name), ''), NULLIF(TRIM(receipt.supplier_name), ''), receipt.supplier_id) AS "partyName",
        COALESCE(supplier.account_id, mapping.credit_account_id) AS "partyAccountId"
        FROM supplier_receipts receipt
        LEFT JOIN suppliers supplier
          ON supplier.id = receipt.supplier_id AND supplier.organization_id = receipt.organization_id
        LEFT JOIN finance_account_mappings mapping
          ON mapping.organization_id = receipt.organization_id AND mapping.transaction_type = 'Purchase'
        WHERE receipt.id = $1 AND receipt.organization_id = $2`;
      break;
    case 'purchase-invoice':
      query = `SELECT
        COALESCE(NULLIF(TRIM(supplier.name), ''), invoice.supplier_id::text) AS "partyName",
        COALESCE(supplier.account_id, mapping.credit_account_id) AS "partyAccountId"
        FROM purchase_invoices invoice
        LEFT JOIN suppliers supplier
          ON supplier.id = invoice.supplier_id AND supplier.organization_id = invoice.organization_id
        LEFT JOIN finance_account_mappings mapping
          ON mapping.organization_id = invoice.organization_id AND mapping.transaction_type = 'Purchase'
        WHERE invoice.id::text = $1 AND invoice.organization_id = $2`;
      break;
    case 'direct-sale':
      query = `SELECT
        COALESCE(NULLIF(TRIM(customer.name), ''), sale.customer_id::text) AS "partyName",
        COALESCE(customer.account_receivable_id, mapping.debit_account_id) AS "partyAccountId"
        FROM direct_sales sale
        LEFT JOIN customers customer
          ON customer.id = sale.customer_id AND customer.organization_id = sale.organization_id
        LEFT JOIN finance_account_mappings mapping
          ON mapping.organization_id = sale.organization_id AND mapping.transaction_type = 'Sales'
        WHERE sale.id::text = $1 AND sale.organization_id = $2`;
      break;
    default:
      return null;
  }

  const { rows } = await pool.query(query, [sourceId, organizationId]);
  return rows[0]?.partyName && rows[0]?.partyAccountId
    ? { partyName: rows[0].partyName, partyAccountId: rows[0].partyAccountId }
    : null;
}

export async function getJournal(req: Request) {
  const scope = await getScope(req);
  const journalId = requiredText(req.params.id, 'Journal ID', 64);
  const { rows } = await pool.query(
    `SELECT journal.id, journal.organization_id AS "organizationId",
            journal.branch_id AS "branchId", branch.branch_name AS "branchName",
            business_unit.name AS "businessUnitName",
            journal.voucher_number AS "voucherNumber",
            TO_CHAR(journal.entry_date, 'YYYY-MM-DD') AS date,
            journal.reference, journal.description, journal.status,
            journal.source_type AS "sourceType", journal.source_id AS "sourceId",
            journal.created_at AS "createdAt"
     FROM finance_journals journal
     LEFT JOIN branches branch
       ON branch.id = journal.branch_id AND branch.organization_id = journal.organization_id
     LEFT JOIN business_units business_unit
       ON business_unit.id = journal.organization_id AND business_unit.org_id = journal.organization_id
     WHERE journal.id = $1 AND journal.organization_id = $2
     LIMIT 1`,
    [journalId, scope.organizationId],
  );
  const journal = rows[0];
  if (!journal) throw new AppError('Journal not found.', 404);
  if (!journal.branchId && !scope.isElevated) {
    throw new AppError('Branch access is not allowed.', 403);
  }
  await assertBranchAccess(scope, journal.branchId);

  const partyInfo = await getJournalPartyInfo(
    journal.sourceType,
    journal.sourceId,
    scope.organizationId,
  );
  const { rows: lines } = await pool.query(
    `SELECT line.id, line.account_id AS "accountId", account.code AS "accountCode",
            account.name AS "accountName", line.branch_id AS "branchId",
            line.cost_center AS "costCenterId", line.narration, line.debit::text AS debit,
            line.credit::text AS credit, line.tax_category_id AS "taxCategoryId",
            line.taxable_amount::text AS "taxableAmount", line.tax_amount::text AS "taxAmount"
     FROM finance_journal_lines line
     JOIN finance_accounts account
       ON account.id = line.account_id AND account.organization_id = line.organization_id
     WHERE line.journal_id = $1 AND line.organization_id = $2
     ORDER BY line.line_number`,
    [journalId, scope.organizationId],
  );
  return {
    ...journal,
    lines: lines.map((line) => ({
      ...line,
      partyName: partyInfo && line.accountId === partyInfo.partyAccountId
        ? partyInfo.partyName
        : null,
    })),
  };
}

export async function updateJournal(req: Request) {
  const scope = await getScope(req, req.body?.organizationId);
  const { organizationId } = scope;
  const journalId = requiredText(req.params.id, 'Journal ID', 64);
  const data = req.body ?? {};
  const date = validDate(data.date);
  const parsedLines = validateJournalLines(data.lines, false);

  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, branch_id AS "branchId", voucher_number AS "voucherNumber",
              entry_date AS date, reference, description, status,
              source_type AS "sourceType"
       FROM finance_journals
       WHERE id = $1 AND organization_id = $2
       FOR UPDATE`,
      [journalId, organizationId],
    );
    const journal = rows[0];
    if (!journal) throw new AppError('Journal not found.', 404);
    await assertJournalBranchAccess(scope, journal.branchId, client);
    if (journal.status !== 'Draft') {
      throw new AppError('Only a draft journal can be edited.', 409, undefined, 'JOURNAL_NOT_EDITABLE');
    }
    if (data.journalType && data.journalType !== journal.sourceType) {
      throw new AppError('Journal source type cannot be changed.', 400);
    }

    const branchId = resolveBranchId(req, undefined, data.branchId ?? journal.branchId);
    const lines = parsedLines.map((line) => ({
      ...line,
      branchId: line.branchId ?? branchId,
    }));
    for (const line of lines) {
      const lineBranchId = line.branchId ?? branchId;
      if (lineBranchId !== branchId) {
        throw new AppError('Journal lines must use the selected Branch.', 400);
      }
      await assertBranchAccess(scope, lineBranchId, client);
    }
    await assertOpenPeriod(client, organizationId, date);

    const { rows: updatedRows } = await client.query(
      `UPDATE finance_journals
       SET branch_id = $3, entry_date = $4, reference = $5, description = $6
       WHERE id = $1 AND organization_id = $2
       RETURNING id, organization_id AS "organizationId", branch_id AS "branchId",
                 voucher_number AS "voucherNumber", entry_date AS date, reference,
                 description, status, source_type AS "sourceType",
                 created_at AS "createdAt"`,
      [journalId, organizationId, branchId, date, String(data.reference ?? ''), String(data.description ?? '')],
    );
    await client.query(
      'DELETE FROM finance_journal_lines WHERE journal_id = $1 AND organization_id = $2',
      [journalId, organizationId],
    );
    await insertJournalLines(client, organizationId, journalId, lines);
    return { ...updatedRows[0], lines };
  });
}

export async function postJournal(req: Request) {
  const scope = await getScope(req);
  const { organizationId, userId } = scope;
  const journalId = requiredText(req.params.id, 'Journal ID', 64);
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, branch_id AS "branchId", entry_date, status FROM finance_journals
       WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [journalId, organizationId],
    );
    const journal = rows[0];
    if (!journal) throw new AppError('Journal not found.', 404);
    await assertJournalBranchAccess(scope, resolveBranchId(req, undefined, journal.branchId), client);
    if (journal.status !== 'Draft') throw new AppError('Only a draft journal can be posted.', 409, undefined, 'JOURNAL_ALREADY_POSTED');
    await assertOpenPeriod(client, organizationId, journal.entry_date.toISOString?.().slice(0, 10) ?? String(journal.entry_date).slice(0, 10));
    const { rows: totals } = await client.query(
      `SELECT COUNT(*) AS line_count, SUM(debit) AS debit, SUM(credit) AS credit
       FROM finance_journal_lines WHERE journal_id = $1 AND organization_id = $2`,
      [journalId, organizationId],
    );
    if (
      Number(totals[0].line_count) < 2
      || decimalToUnits(totals[0].debit ?? '0') <= 0n
      || decimalToUnits(totals[0].debit ?? '0') !== decimalToUnits(totals[0].credit ?? '0')
    ) {
      throw new AppError('Journal debit and credit totals must be equal and greater than zero.', 409, undefined, 'JOURNAL_NOT_BALANCED');
    }
    const { rows: budgetOverruns } = await client.query(
      `SELECT a.code AS "accountCode", a.name AS "accountName",
              bl.cost_center AS "costCenter", bl.period_start AS "periodStart",
              bl.amount::text AS budget,
              COALESCE((
                SELECT SUM(prior.debit - prior.credit)
                FROM finance_journal_lines prior
                JOIN finance_journals pj ON pj.id = prior.journal_id
                  AND pj.organization_id = prior.organization_id
                WHERE prior.organization_id = $1 AND prior.account_id = line.account_id
                  AND COALESCE(prior.cost_center, '') = bl.cost_center
                  AND pj.status IN ('Posted', 'Reversed')
                  AND pj.entry_date >= bl.period_start
                  AND pj.entry_date < bl.period_start + INTERVAL '1 month'
              ), 0)::text AS actual,
              (line.debit - line.credit)::text AS pending
       FROM finance_journal_lines line
       JOIN finance_accounts a ON a.id = line.account_id AND a.organization_id = line.organization_id
       JOIN finance_budget_lines bl ON bl.organization_id = line.organization_id
         AND bl.account_id = line.account_id
         AND bl.period_start = date_trunc('month', $2::date)::date
         AND bl.cost_center = COALESCE(line.cost_center, '')
       JOIN finance_budgets b ON b.id = bl.budget_id AND b.organization_id = bl.organization_id
         AND b.status = 'Approved'
       WHERE line.organization_id = $1 AND line.journal_id = $3
         AND COALESCE((
           SELECT SUM(prior.debit - prior.credit)
           FROM finance_journal_lines prior
           JOIN finance_journals pj ON pj.id = prior.journal_id
             AND pj.organization_id = prior.organization_id
           WHERE prior.organization_id = $1 AND prior.account_id = line.account_id
             AND COALESCE(prior.cost_center, '') = bl.cost_center
             AND pj.status IN ('Posted', 'Reversed')
             AND pj.entry_date >= bl.period_start
             AND pj.entry_date < bl.period_start + INTERVAL '1 month'
         ), 0) + line.debit - line.credit > bl.amount`,
      [organizationId, journal.entry_date, journalId],
    );
    if (budgetOverruns.length && req.body?.confirmBudgetExceeded !== true) {
      throw new AppError(
        'Posting will exceed one or more approved budget limits. Confirm to proceed.',
        409,
        budgetOverruns,
        'BUDGET_LIMIT_EXCEEDED',
      );
    }
    const { rows: updated } = await client.query(
      `UPDATE finance_journals SET status = 'Posted', posted_by = $3, posted_at = NOW()
       WHERE id = $1 AND organization_id = $2 AND status = 'Draft'
       RETURNING id, voucher_number AS "voucherNumber", status, posted_at AS "postedAt"`,
      [journalId, organizationId, userId],
    );
    if (!updated.length) throw new AppError('Journal has already been posted.', 409, undefined, 'JOURNAL_ALREADY_POSTED');
    return updated[0];
  });
}

export async function reverseJournal(req: Request) {
  const scope = await getScope(req);
  const { organizationId, userId } = scope;
  const journalId = requiredText(req.params.id, 'Journal ID', 64);
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, branch_id, voucher_number, entry_date, description, status
       FROM finance_journals WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [journalId, organizationId],
    );
    const original = rows[0];
    if (!original) throw new AppError('Journal not found.', 404);
    await assertJournalBranchAccess(scope, resolveBranchId(req, undefined, original.branch_id), client);
    if (original.status !== 'Posted') throw new AppError('Only a posted journal can be reversed.', 409);
    const { rows: existing } = await client.query(
      `SELECT id FROM finance_journals
       WHERE organization_id = $1 AND reversal_of = $2 LIMIT 1`,
      [organizationId, journalId],
    );
    if (existing.length) throw new AppError('This journal already has a reversal.', 409, undefined, 'JOURNAL_ALREADY_REVERSED');
    const date = validDate(req.body?.date ?? String(original.entry_date).slice(0, 10), 'Reversal date');
    await assertOpenPeriod(client, organizationId, date);
    const { rows: originalLines } = await client.query(
      `SELECT account_id AS "accountId", branch_id AS "branchId", cost_center AS "costCenter",
              narration, tax_category_id AS "taxCategoryId", taxable_amount::text AS "taxableAmount",
              tax_amount::text AS "taxAmount", credit::text AS debit, debit::text AS credit
       FROM finance_journal_lines WHERE journal_id = $1 AND organization_id = $2 ORDER BY line_number`,
      [journalId, organizationId],
    );
    const reversalId = randomUUID();
    const voucherNumber = await nextVoucherNumber(client, organizationId, 'RV');
    await client.query(
      `INSERT INTO finance_journals
        (id, organization_id, branch_id, voucher_number, entry_date, description, status,
         reversal_of, created_by, posted_by, posted_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'Posted', $7, $8, $8, NOW())`,
      [reversalId, organizationId, original.branch_id, voucherNumber, date,
        `Reversal of ${original.voucher_number}`, journalId, userId],
    );
    await insertJournalLines(client, organizationId, reversalId, originalLines);
    return { id: reversalId, voucherNumber, status: 'Posted', reversalOf: journalId };
  });
}

export async function getFinanceReport(req: Request) {
  const scope = await getScope(req);
  const { organizationId } = scope;
  const report = String(req.params.report ?? '');
  const from = req.query.from ? validDate(req.query.from, 'From date') : null;
  const to = req.query.to ? validDate(req.query.to, 'To date') : null;
  const branchIds = await getAccessibleBranchIds(
    req,
    scope,
    req.query.branchId,
    undefined,
    undefined,
    report === 'general-ledger',
  );
  const accountId = req.query.accountId ? String(req.query.accountId) : null;
  const partyId = req.query.partyId ? String(req.query.partyId) : null;
  const costCenterValue = String(req.query.costCenter ?? '').trim();
  if (costCenterValue.length > 120) throw new AppError('Cost center must be at most 120 characters.', 400);
  const costCenter = costCenterValue || null;
  if (from && to && from > to) throw new AppError('From date must not be after to date.', 400);
  if (report === 'general-ledger') {
    const postingStatus = String(req.query.postingStatus ?? 'posted').trim().toLowerCase();
    if (!['posted', 'not-posted', 'all'].includes(postingStatus)) {
      throw new AppError('Posting status must be Posted, Not Posted, or All.', 400);
    }
    const postingStatusClause = postingStatus === 'posted'
      ? "AND j.status = 'Posted'"
      : postingStatus === 'not-posted'
        ? "AND j.status <> 'Posted'"
        : '';
    const parsePageValue = (
      value: unknown,
      label: string,
      fallback: number,
      min: number,
      max: number,
    ): number => {
      if (value === undefined || value === null || value === '') return fallback;
      const text = String(value);
      if (!/^\d+$/.test(text)) throw new AppError(`${label} must be a whole number.`, 400);
      const parsed = Number(text);
      if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
        throw new AppError(`${label} must be between ${min} and ${max}.`, 400);
      }
      return parsed;
    };
    const limit = parsePageValue(req.query.limit, 'Limit', 100, 1, 500);
    const offset = parsePageValue(req.query.offset, 'Offset', 0, 0, 2_147_483_647);
    const { rows } = await pool.query(
      `WITH ledger AS (
         SELECT l.id AS "lineId", j.id AS "journalId", l.line_number AS "lineNumber",
                j.entry_date AS date, j.voucher_number AS "voucherNumber", a.code AS "accountCode",
                a.name AS "accountName", j.description, l.narration, l.debit::text, l.credit::text,
                l.account_id AS "accountId", l.branch_id AS "branchId", j.source_type AS "sourceType",
                j.source_id AS "sourceId", j.reference AS reference,
                (COALESCE(SUM(l.debit + (-l.credit)) OVER (
                  PARTITION BY l.account_id
                  ORDER BY j.entry_date, j.voucher_number, a.code, l.line_number, j.id, l.id
                  ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                ), 0) + l.debit + (-l.credit))::text AS balance
         FROM finance_journal_lines l
         JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id
         JOIN finance_accounts a ON a.id = l.account_id AND a.organization_id = l.organization_id
         WHERE l.organization_id = $1 ${postingStatusClause}
           AND ($4::uuid[] IS NULL OR l.branch_id = ANY($4))
           AND ($5::uuid IS NULL OR l.account_id = $5)
           AND ($6::text IS NULL OR l.cost_center = $6)
           AND (
             $9::text IS NULL
             OR $5::uuid IS NOT NULL
             OR l.account_id = COALESCE(
               (SELECT customer.account_receivable_id
                FROM customers customer
                WHERE customer.id::text = $9
                  AND customer.organization_id = j.organization_id),
               (SELECT mapping.debit_account_id
                FROM finance_account_mappings mapping
                WHERE mapping.organization_id = j.organization_id
                  AND mapping.transaction_type = 'Sales')
             )
           )
           AND ($9::text IS NULL OR
             (
               j.source_type = 'direct-sale'
               AND EXISTS (
                 SELECT 1 FROM direct_sales party_sale
                 WHERE party_sale.id::text = j.source_id::text
                   AND party_sale.organization_id = j.organization_id
                   AND party_sale.customer_id::text = $9
               )
             )
             OR (
               j.source_type = 'customer-receipt'
               AND EXISTS (
                 SELECT 1 FROM customer_receipts party_receipt
                 WHERE party_receipt.id::text = j.source_id::text
                   AND party_receipt.organization_id = j.organization_id
                   AND party_receipt.customer_id::text = $9
               )
             )
             OR (
               j.source_type = 'supplier-payment'
               AND EXISTS (
                 SELECT 1 FROM supplier_payments party_payment
                 WHERE party_payment.id::text = j.source_id::text
                   AND party_payment.organization_id = j.organization_id
                   AND party_payment.party_type = 'Customer'
                   AND party_payment.customer_id::text = $9
               )
             )
           )
       ),
       period_rows AS (
         SELECT * FROM ledger
         WHERE ($2::date IS NULL OR date >= $2)
           AND ($3::date IS NULL OR date <= $3)
       ),
       totals AS (
         SELECT COUNT(*)::integer AS "totalCount",
                COALESCE(SUM(debit::numeric), 0)::text AS "periodTotalDebit",
                COALESCE(SUM(credit::numeric), 0)::text AS "periodTotalCredit",
                COALESCE(SUM(debit::numeric - credit::numeric), 0)::text AS "periodNetChange"
         FROM period_rows
       )
       SELECT page.*, totals."totalCount", totals."periodTotalDebit",
              totals."periodTotalCredit", totals."periodNetChange"
       FROM totals
       LEFT JOIN LATERAL (
         SELECT * FROM period_rows
         ORDER BY date, "voucherNumber", "accountCode", "lineNumber", "journalId", "lineId"
         LIMIT $7 OFFSET $8
       ) page ON TRUE
       ORDER BY page.date NULLS LAST, page."voucherNumber" NULLS LAST,
                page."accountCode" NULLS LAST, page."lineNumber" NULLS LAST,
                page."journalId" NULLS LAST, page."lineId" NULLS LAST`,
      [organizationId, from, to, branchIds, accountId, costCenter, limit, offset, partyId],
    );
    return {
      data: rows.filter((row) => row.accountId !== null),
      total: Number(rows[0]?.totalCount ?? 0),
      period_total_debit: String(rows[0]?.periodTotalDebit ?? '0'),
      period_total_credit: String(rows[0]?.periodTotalCredit ?? '0'),
      period_net_change: String(rows[0]?.periodNetChange ?? '0'),
    };
  }
  if (report === 'tax-summary') {
    const { rows } = await pool.query(
      `SELECT tc.code AS "taxCode", tc.name AS "taxName", tc.rate::text AS "taxRate",
              COALESCE(SUM(CASE WHEN j.reversal_of IS NOT NULL THEN -l.taxable_amount
                                ELSE l.taxable_amount END) FILTER (WHERE j.id IS NOT NULL), 0)::text AS "taxableAmount",
              COALESCE(SUM(CASE WHEN j.reversal_of IS NOT NULL THEN -l.tax_amount
                                ELSE l.tax_amount END) FILTER (WHERE j.id IS NOT NULL), 0)::text AS "taxAmount"
       FROM finance_tax_categories tc
       LEFT JOIN finance_journal_lines l ON l.tax_category_id = tc.id AND l.organization_id = tc.organization_id
       LEFT JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id
         AND j.status = 'Posted'
         AND ($2::date IS NULL OR j.entry_date >= $2)
         AND ($3::date IS NULL OR j.entry_date <= $3)
         AND ($4::uuid[] IS NULL OR l.branch_id = ANY($4))
         AND ($5::text IS NULL OR l.cost_center = $5)
       WHERE tc.organization_id = $1 AND tc.is_active = TRUE
       GROUP BY tc.id HAVING COUNT(j.id) > 0 ORDER BY tc.code`,
      [organizationId, from, to, branchIds, costCenter],
    );
    return rows;
  }
  if (report === 'cash-flow-statement') {
    const { rows } = await pool.query(
      `SELECT a.name AS category,
              COALESCE(SUM(l.debit) FILTER (WHERE j.id IS NOT NULL), 0)::text AS "cashInflow",
              COALESCE(SUM(l.credit) FILTER (WHERE j.id IS NOT NULL), 0)::text AS "cashOutflow",
              (COALESCE(SUM(l.debit) FILTER (WHERE j.id IS NOT NULL), 0)
               - COALESCE(SUM(l.credit) FILTER (WHERE j.id IS NOT NULL), 0))::text AS "netCashFlow",
              ba.id AS "bankAccountId"
       FROM finance_bank_accounts ba
       JOIN finance_accounts a ON a.id = ba.ledger_account_id AND a.organization_id = ba.organization_id
       LEFT JOIN finance_journal_lines l ON l.account_id = a.id AND l.organization_id = a.organization_id
         AND ($4::uuid[] IS NULL OR l.branch_id = ANY($4))
         AND ($5::text IS NULL OR l.cost_center = $5)
       LEFT JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id
         AND j.status = 'Posted'
         AND ($2::date IS NULL OR j.entry_date >= $2)
         AND ($3::date IS NULL OR j.entry_date <= $3)
       WHERE ba.organization_id = $1 AND ba.is_active = TRUE
       GROUP BY ba.id, a.name ORDER BY a.name`,
      [organizationId, from, to, branchIds, costCenter],
    );
    return rows;
  }
  if (report === 'profitability-analysis') {
    const { rows } = await pool.query(
      `SELECT COALESCE(l.cost_center, '') AS "costCenter",
              COALESCE(SUM(CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE 0 END), 0)::text AS revenue,
              COALESCE(SUM(CASE WHEN a.account_type = 'Expenses' THEN l.debit - l.credit ELSE 0 END), 0)::text AS expenses,
              CASE WHEN SUM(CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE 0 END) = 0 THEN NULL
                   ELSE ROUND((
                     SUM(CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE 0 END)
                     - SUM(CASE WHEN a.account_type = 'Expenses' THEN l.debit - l.credit ELSE 0 END)
                   ) / SUM(CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE 0 END) * 100, 2)::text
              END AS "profitMargin"
       FROM finance_journal_lines l
       JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id
       JOIN finance_accounts a ON a.id = l.account_id AND a.organization_id = l.organization_id
       WHERE l.organization_id = $1 AND j.status = 'Posted'
         AND ($2::date IS NULL OR j.entry_date >= $2)
         AND ($3::date IS NULL OR j.entry_date <= $3)
         AND ($4::uuid[] IS NULL OR l.branch_id = ANY($4))
         AND ($5::text IS NULL OR l.cost_center = $5)
       GROUP BY l.cost_center ORDER BY l.cost_center`,
      [organizationId, from, to, branchIds, costCenter],
    );
    return rows;
  }
  if (report === 'profit-loss') {
    const { rows } = await pool.query(
      `WITH bounds AS (
         SELECT COALESCE($2::date, date_trunc('year', CURRENT_DATE)::date) AS start_date,
                COALESCE($3::date, CURRENT_DATE) AS end_date
       )
       SELECT a.id AS "accountId", a.code AS "accountCode", a.name AS "accountName",
              a.account_type AS "accountType", a.sub_type AS "subType",
              a.parent_id AS "parentId",
              COALESCE(SUM(CASE WHEN j.entry_date BETWEEN bounds.start_date AND bounds.end_date
                THEN CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE l.debit - l.credit END ELSE 0 END), 0)::text AS "currentPeriod",
              COALESCE(SUM(CASE WHEN j.entry_date BETWEEN bounds.start_date - INTERVAL '1 year'
                AND bounds.end_date - INTERVAL '1 year'
                THEN CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE l.debit - l.credit END ELSE 0 END), 0)::text AS "previousPeriod",
              (COALESCE(SUM(CASE WHEN j.entry_date BETWEEN bounds.start_date AND bounds.end_date
                THEN CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE l.debit - l.credit END ELSE 0 END), 0)
               - COALESCE(SUM(CASE WHEN j.entry_date BETWEEN bounds.start_date - INTERVAL '1 year'
                AND bounds.end_date - INTERVAL '1 year'
                THEN CASE WHEN a.account_type = 'Income' THEN l.credit - l.debit ELSE l.debit - l.credit END ELSE 0 END), 0))::text AS variance
       FROM finance_accounts a CROSS JOIN bounds
       LEFT JOIN finance_journal_lines l
         ON l.account_id = a.id AND l.organization_id = a.organization_id
        AND a.sub_type = 'Account'
       LEFT JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id
         AND j.status = 'Posted' AND ($4::uuid[] IS NULL OR l.branch_id = ANY($4))
         AND ($5::text IS NULL OR l.cost_center = $5)
       WHERE a.organization_id = $1 AND a.account_type IN ('Income', 'Expenses')
         AND ($6::uuid IS NULL OR a.id = $6)
       GROUP BY a.id ORDER BY a.code`,
      [organizationId, from, to, branchIds, costCenter, accountId],
    );
    const { rows: unpostedRows } = await pool.query(
      `WITH bounds AS (
         SELECT COALESCE($2::date, date_trunc('year', CURRENT_DATE)::date) AS start_date,
                COALESCE($3::date, CURRENT_DATE) AS end_date
       )
       SELECT
         (SELECT COUNT(*)::int
          FROM direct_sales sale CROSS JOIN bounds
          WHERE sale.organization_id = $1 AND sale.approved = TRUE
            AND sale.sale_date BETWEEN bounds.start_date AND bounds.end_date
            AND ($4::uuid[] IS NULL OR sale.branch_id = ANY($4))
            AND NOT EXISTS (
              SELECT 1 FROM finance_journals journal
              WHERE journal.organization_id = sale.organization_id
                AND journal.source_type = 'direct-sale'
                AND journal.source_id = sale.id::text
                AND journal.status IN ('Posted', 'Reversed')
            )) AS sales,
         (SELECT COUNT(*)::int
          FROM purchase_invoices invoice CROSS JOIN bounds
          WHERE invoice.organization_id = $1 AND invoice.status = 'Approved'
            AND CASE
              WHEN invoice.invoice_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN invoice.invoice_date::date
              WHEN invoice.invoice_date ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$'
                THEN to_date(invoice.invoice_date, 'DD/MM/YYYY')
              ELSE NULL
            END BETWEEN bounds.start_date AND bounds.end_date
            AND ($4::text[] IS NULL OR invoice.branch_id = ANY($4::text[]))
            AND NOT EXISTS (
              SELECT 1 FROM finance_journals journal
              WHERE journal.organization_id = invoice.organization_id
                AND journal.source_type = 'purchase-invoice'
                AND journal.source_id = invoice.id::text
                AND journal.status IN ('Posted', 'Reversed')
            )) AS purchases`,
      [organizationId, from, to, branchIds],
    );
    return {
      rows,
      unpostedTransactions: {
        sales: unpostedRows[0].sales,
        purchases: unpostedRows[0].purchases,
      },
    };
  }
  if (report === 'balance-sheet') {
    const { rows } = await pool.query(
      `WITH bounds AS (
         SELECT COALESCE($2::date, CURRENT_DATE) AS end_date
       )
       SELECT a.id AS "accountId", a.code AS "accountCode", a.name AS "accountName",
              a.account_type AS "accountType", a.sub_type AS "subType",
              a.parent_id AS "parentId",
              COALESCE(SUM(CASE WHEN j.entry_date <= bounds.end_date
                THEN CASE WHEN a.account_type = 'Assets' THEN l.debit - l.credit ELSE l.credit - l.debit END
                ELSE 0 END), 0)::text AS "currentBalance",
              COALESCE(SUM(CASE WHEN j.entry_date <= bounds.end_date - INTERVAL '1 year'
                THEN CASE WHEN a.account_type = 'Assets' THEN l.debit - l.credit ELSE l.credit - l.debit END
                ELSE 0 END), 0)::text AS "previousBalance"
       FROM finance_accounts a CROSS JOIN bounds
       LEFT JOIN finance_journal_lines l ON l.account_id = a.id AND l.organization_id = a.organization_id
       LEFT JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id
         AND j.status = 'Posted' AND ($3::uuid[] IS NULL OR l.branch_id = ANY($3))
         AND ($5::text IS NULL OR l.cost_center = $5)
       WHERE a.organization_id = $1 AND a.account_type IN ('Assets', 'Liabilities', 'Equity')
         AND ($4::uuid IS NULL OR a.id = $4)
       GROUP BY a.id ORDER BY a.code`,
      [organizationId, to, branchIds, accountId, costCenter],
    );
    return rows;
  }
  if (!['trial-balance', 'profit-loss', 'balance-sheet'].includes(report)) {
    throw new AppError('Unsupported finance report.', 404);
  }
  const { rows } = await pool.query(
    `SELECT a.id AS "accountId", a.code AS "accountCode", a.name AS "accountName",
            a.account_type AS "accountType", a.sub_type AS "subType",
            a.parent_id AS "parentId",
            opening.balance AS "openingBalance",
            COALESCE(SUM(l.debit) FILTER (
              WHERE j.id IS NOT NULL
                AND ($2::date IS NULL OR j.entry_date >= $2)
                AND ($3::date IS NULL OR j.entry_date <= $3)
            ), 0)::text AS debit,
            COALESCE(SUM(l.credit) FILTER (
              WHERE j.id IS NOT NULL
                AND ($2::date IS NULL OR j.entry_date >= $2)
                AND ($3::date IS NULL OR j.entry_date <= $3)
            ), 0)::text AS credit,
            (COALESCE(SUM(l.debit) FILTER (
               WHERE j.id IS NOT NULL
                 AND ($2::date IS NULL OR j.entry_date >= $2)
                 AND ($3::date IS NULL OR j.entry_date <= $3)
             ), 0)
             - COALESCE(SUM(l.credit) FILTER (
               WHERE j.id IS NOT NULL
                 AND ($2::date IS NULL OR j.entry_date >= $2)
                 AND ($3::date IS NULL OR j.entry_date <= $3)
             ), 0))::text AS balance
     FROM finance_accounts a
     LEFT JOIN finance_journal_lines l ON l.account_id = a.id AND l.organization_id = a.organization_id
     LEFT JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id AND j.status = 'Posted'
       AND ($4::uuid[] IS NULL OR l.branch_id = ANY($4))
       AND ($6::text IS NULL OR l.cost_center = $6)
     LEFT JOIN LATERAL (
       SELECT CASE WHEN COALESCE(SUM(opening_line.debit - opening_line.credit), 0) = 0 THEN '0'
                   ELSE COALESCE(SUM(opening_line.debit - opening_line.credit), 0)::text
              END AS balance
       FROM finance_journal_lines opening_line
       JOIN finance_journals opening_journal
         ON opening_journal.id = opening_line.journal_id
        AND opening_journal.organization_id = opening_line.organization_id
       WHERE opening_line.organization_id = a.organization_id
         AND opening_line.account_id = a.id
         AND opening_journal.status = 'Posted'
         AND $2::date IS NOT NULL
         AND opening_journal.entry_date < $2
         AND ($4::uuid[] IS NULL OR opening_line.branch_id = ANY($4))
         AND ($6::text IS NULL OR opening_line.cost_center = $6)
     ) opening ON TRUE
     WHERE a.organization_id = $1
       AND ($5::uuid IS NULL OR a.id = $5)
       AND ($6::text IS NULL OR EXISTS (
         SELECT 1 FROM finance_journal_lines scoped_line
         JOIN finance_journals scoped_journal
           ON scoped_journal.id = scoped_line.journal_id
          AND scoped_journal.organization_id = scoped_line.organization_id
         WHERE scoped_line.account_id = a.id AND scoped_line.organization_id = a.organization_id
           AND scoped_journal.status = 'Posted'
           AND ($2::date IS NULL OR scoped_journal.entry_date >= $2)
           AND ($3::date IS NULL OR scoped_journal.entry_date <= $3)
           AND ($4::uuid[] IS NULL OR scoped_line.branch_id = ANY($4))
           AND scoped_line.cost_center = $6
       ))
     GROUP BY a.id, opening.balance ORDER BY a.code`,
    [organizationId, from, to, branchIds, accountId, costCenter],
  );
  return rows;
}

export async function getAgingReport(req: Request) {
  const scope = await getScope(req);
  const { organizationId } = scope;
  const type = String(req.params.type);
  const asOf = req.query.asOf ? validDate(req.query.asOf, 'As of date') : new Date().toISOString().slice(0, 10);
  const branchIds = await getAccessibleBranchIds(req, scope, req.query.branchId);
  if (type === 'ap') {
    const { rows } = await pool.query(
      `WITH invoices AS (
         SELECT pi.id, pi.supplier_id AS party_id, COALESCE(s.name, pi.supplier_id) AS party_name,
                COALESCE(pi.due_date, CASE
                  WHEN pi.invoice_date ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN pi.invoice_date::date
                  WHEN pi.invoice_date ~ '^\\d{2}/\\d{2}/\\d{4}$' THEN to_date(pi.invoice_date, 'DD/MM/YYYY')
                  ELSE CURRENT_DATE END) AS due_date,
                COALESCE(pi.outstanding_amount, pi.grand_total, 0)::numeric AS balance,
                pi.invoice_no AS reference
         FROM purchase_invoices pi LEFT JOIN suppliers s
           ON s.id = pi.supplier_id AND s.organization_id = pi.organization_id
         WHERE pi.organization_id = $1
           AND UPPER(COALESCE(pi.status::text, 'APPROVED')) IN ('APPROVED', 'POSTED')
           AND ($3::text[] IS NULL OR pi.branch_id = ANY($3))
       )
       SELECT party_id AS "partyId", party_name AS "partyName",
         SUM(CASE WHEN due_date >= $2::date THEN balance ELSE 0 END)::text AS current,
         SUM(CASE WHEN $2::date - due_date BETWEEN 1 AND 30 THEN balance ELSE 0 END)::text AS "days1To30",
         SUM(CASE WHEN $2::date - due_date BETWEEN 31 AND 60 THEN balance ELSE 0 END)::text AS "days31To60",
         SUM(CASE WHEN $2::date - due_date BETWEEN 61 AND 90 THEN balance ELSE 0 END)::text AS "days61To90",
         SUM(CASE WHEN $2::date - due_date > 90 THEN balance ELSE 0 END)::text AS "daysOver90",
         SUM(balance)::text AS total,
         json_agg(json_build_object('id', id, 'reference', reference, 'dueDate', due_date, 'balance', balance)
           ORDER BY due_date)
           FILTER (WHERE balance > 0) AS invoices
       FROM invoices WHERE balance > 0 GROUP BY party_id, party_name ORDER BY party_name`,
      [organizationId, asOf, branchIds],
    );
    return rows;
  }
  if (type === 'ar') {
    const { rows } = await pool.query(
      `WITH posted_receipts AS (
         SELECT receipt.id, receipt.customer_id, receipt.invoice_no,
                receipt.invoice_mode, receipt.amount::numeric AS amount
         FROM customer_receipts receipt
         JOIN finance_journals receipt_journal
           ON receipt_journal.organization_id = receipt.organization_id
          AND receipt_journal.source_type = 'customer-receipt'
          AND receipt_journal.source_id::text = receipt.id::text
          AND receipt_journal.status = 'Posted'
          AND receipt_journal.entry_date <= $2::date
          AND ($3::uuid[] IS NULL OR receipt_journal.branch_id = ANY($3))
         WHERE receipt.organization_id = $1
       ), direct_receipt_totals AS (
         SELECT customer_id, invoice_no, SUM(amount) AS paid_amount
         FROM posted_receipts
         WHERE invoice_no IS NOT NULL
         GROUP BY customer_id, invoice_no
       ), allocation_totals AS (
         SELECT receipt.customer_id, allocation.invoice_id, SUM(allocation.amount) AS paid_amount
         FROM finance_invoice_allocations allocation
         JOIN posted_receipts receipt
           ON receipt.id::text = allocation.payment_id
          AND receipt.invoice_no IS NULL
         WHERE allocation.organization_id = $1 AND allocation.account_type = 'AR'
           AND allocation.allocated_at < $2::date + INTERVAL '1 day'
         GROUP BY receipt.customer_id, allocation.invoice_id
       ), cumulative_receipt_totals AS (
         SELECT customer_id, SUM(amount) AS paid_amount
         FROM posted_receipts
         WHERE invoice_no IS NULL AND invoice_mode = 'Cumulative'
         GROUP BY customer_id
       ), posted_sales AS (
         SELECT ds.id, ds.customer_id, ds.customer_name, ds.invoice_no,
                ds.sale_date, ds.due_date, ds.created_at, ds.total_amount
         FROM direct_sales ds
         WHERE ds.organization_id = $1
           AND COALESCE(ds.status::text, 'Posted') <> 'Cancelled'
           AND ($3::uuid[] IS NULL OR ds.branch_id = ANY($3))
           AND EXISTS (
             SELECT 1
             FROM finance_journals sales_journal
             WHERE sales_journal.organization_id = ds.organization_id
               AND sales_journal.source_type = 'direct-sale'
               AND sales_journal.source_id::text = ds.id::text
               AND sales_journal.status = 'Posted'
               AND sales_journal.entry_date <= $2::date
               AND ($3::uuid[] IS NULL OR sales_journal.branch_id = ANY($3))
           )
       ), base_invoices AS (
         SELECT sale.id, sale.customer_id AS party_id,
                COALESCE(customer.name, sale.customer_name, sale.customer_id) AS party_name,
                COALESCE(sale.due_date, sale.sale_date) AS due_date,
                sale.sale_date, sale.created_at, sale.invoice_no AS reference,
                GREATEST(
                  COALESCE(sale.total_amount, 0)
                  - COALESCE(direct_receipt.paid_amount, 0)
                  - COALESCE(allocation.paid_amount, 0),
                  0
                )::numeric AS balance_before_cumulative
         FROM posted_sales sale
         LEFT JOIN customers customer
           ON customer.id = sale.customer_id AND customer.organization_id = $1
         LEFT JOIN direct_receipt_totals direct_receipt
           ON direct_receipt.customer_id = sale.customer_id
          AND (direct_receipt.invoice_no = sale.invoice_no OR direct_receipt.invoice_no = sale.id::text)
         LEFT JOIN allocation_totals allocation
           ON allocation.customer_id = sale.customer_id AND allocation.invoice_id = sale.id::text
       ), invoices AS (
         SELECT base.id, base.party_id, base.party_name, base.due_date, base.reference,
                GREATEST(
                  base.balance_before_cumulative
                  - LEAST(
                      base.balance_before_cumulative,
                      GREATEST(
                        COALESCE(cumulative.paid_amount, 0)
                        - COALESCE(SUM(base.balance_before_cumulative) OVER (
                            PARTITION BY base.party_id
                            ORDER BY base.sale_date, base.created_at, base.id
                            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                          ), 0),
                        0
                      )
                    ),
                  0
                )::numeric AS balance
         FROM base_invoices base
         LEFT JOIN cumulative_receipt_totals cumulative
           ON cumulative.customer_id = base.party_id
       )
       SELECT party_id AS "partyId", party_name AS "partyName",
         SUM(CASE WHEN due_date >= $2::date THEN balance ELSE 0 END)::text AS current,
         SUM(CASE WHEN $2::date - due_date BETWEEN 1 AND 30 THEN balance ELSE 0 END)::text AS "days1To30",
         SUM(CASE WHEN $2::date - due_date BETWEEN 31 AND 60 THEN balance ELSE 0 END)::text AS "days31To60",
         SUM(CASE WHEN $2::date - due_date BETWEEN 61 AND 90 THEN balance ELSE 0 END)::text AS "days61To90",
         SUM(CASE WHEN $2::date - due_date > 90 THEN balance ELSE 0 END)::text AS "daysOver90",
         SUM(balance)::text AS total,
         json_agg(json_build_object('id', id, 'reference', reference, 'dueDate', due_date, 'balance', balance)
           ORDER BY due_date) FILTER (WHERE balance > 0) AS invoices
       FROM invoices
       WHERE balance > 0
       GROUP BY party_id, party_name ORDER BY party_name`,
      [organizationId, asOf, branchIds],
    );
    return rows;
  }
  throw new AppError('Unsupported aging report.', 404);
}

export async function createBudget(req: Request) {
  const data = req.body ?? {};
  const { organizationId, userId } = await getScope(req, data.organizationId);
  const name = requiredText(data.name, 'Budget name', 160);
  const fiscalYear = requiredText(data.fiscalYear, 'Fiscal year', 20);
  if (!Array.isArray(data.lines) || !data.lines.length) throw new AppError('Add at least one budget line.', 400);
  return withTransaction(async (client) => {
    const budgetId = randomUUID();
    const { rows } = await client.query(
      `INSERT INTO finance_budgets (id, organization_id, name, fiscal_year, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, fiscal_year AS "fiscalYear", status`,
      [budgetId, organizationId, name, fiscalYear, userId],
    );
    for (const line of data.lines) {
      if (!line || typeof line !== 'object') throw new AppError('Invalid budget line.', 400);
      const periodStart = validDate(line.periodStart, 'Budget period');
      const amount = String(line.amount ?? '');
      if (!/^\d{1,16}(?:\.\d{1,4})?$/.test(amount)) throw new AppError('Budget amounts must be non-negative with at most four fractional digits.', 400);
      await client.query(
        `INSERT INTO finance_budget_lines
          (organization_id, budget_id, period_start, account_id, cost_center, amount)
         VALUES ($1, $2, $3, $4, $5, $6::numeric)`,
        [organizationId, budgetId, periodStart, requiredText(line.accountId, 'Account', 64), String(line.costCenter ?? ''), amount],
      );
    }
    return rows[0];
  });
}

export async function listBudgets(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT b.id, b.name, b.fiscal_year AS "fiscalYear", b.status,
            COALESCE(SUM(l.amount), 0)::text AS amount
     FROM finance_budgets b LEFT JOIN finance_budget_lines l
       ON l.budget_id = b.id AND l.organization_id = b.organization_id
     WHERE b.organization_id = $1
     GROUP BY b.id ORDER BY b.fiscal_year DESC, b.created_at DESC`,
    [organizationId],
  );
  return rows;
}

export async function setBudgetStatus(req: Request, status: 'Pending' | 'Approved' | 'Rejected') {
  const { organizationId, userId } = await getScope(req);
  const budgetId = requiredText(req.params.id, 'Budget ID', 64);
  const { rows } = await pool.query(
    `UPDATE finance_budgets SET status = $3,
       approved_by = CASE WHEN $3 = 'Approved' THEN $4 ELSE approved_by END,
       approved_at = CASE WHEN $3 = 'Approved' THEN NOW() ELSE approved_at END,
       updated_at = NOW()
     WHERE id = $1 AND organization_id = $2 AND status IN ('Draft', 'Pending')
     RETURNING id, name, fiscal_year AS "fiscalYear", status`,
    [budgetId, organizationId, status, userId],
  );
  if (!rows.length) throw new AppError('Budget not found or no longer editable.', 409);
  return rows[0];
}

export async function copyBudget(req: Request) {
  const { organizationId, userId } = await getScope(req);
  const sourceId = requiredText(req.params.id, 'Source budget ID', 64);
  const fiscalYear = requiredText(req.body?.fiscalYear, 'Fiscal year', 20);
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO finance_budgets (organization_id, name, fiscal_year, copied_from_id, created_by)
       SELECT organization_id, name || ' (copy)', $3, id, $4 FROM finance_budgets
       WHERE id = $1 AND organization_id = $2
       RETURNING id, name, fiscal_year AS "fiscalYear", status`,
      [sourceId, organizationId, fiscalYear, userId],
    );
    if (!rows.length) throw new AppError('Source budget not found.', 404);
    await client.query(
      `INSERT INTO finance_budget_lines
        (organization_id, budget_id, period_start, account_id, cost_center, amount)
       SELECT organization_id, $3, period_start + INTERVAL '1 year', account_id, cost_center, amount
       FROM finance_budget_lines WHERE budget_id = $1 AND organization_id = $2`,
      [sourceId, organizationId, rows[0].id],
    );
    return rows[0];
  });
}

export async function getBudgetVsActual(req: Request) {
  const scope = await getScope(req);
  const { organizationId } = scope;
  const budgetId = requiredText(req.query.budgetId, 'Budget', 64);
  const branchIds = await getAccessibleBranchIds(req, scope, req.query.branchId);
  const { rows } = await pool.query(
    `SELECT a.id AS "accountId", a.code AS "accountCode", a.name AS "accountName",
            bl.period_start AS "periodStart", bl.cost_center AS "costCenter",
            bl.amount::text AS budget,
         COALESCE(SUM(CASE WHEN a.account_type = 'Income' THEN jl.credit - jl.debit
                           ELSE jl.debit - jl.credit END) FILTER (WHERE j.id IS NOT NULL), 0)::text AS actual,
         (bl.amount - COALESCE(SUM(CASE WHEN a.account_type = 'Income' THEN jl.credit - jl.debit
                                        ELSE jl.debit - jl.credit END) FILTER (WHERE j.id IS NOT NULL), 0))::text AS variance,
         CASE WHEN bl.amount = 0 THEN NULL
              ELSE ROUND(((bl.amount - COALESCE(SUM(CASE WHEN a.account_type = 'Income' THEN jl.credit - jl.debit
                                                          ELSE jl.debit - jl.credit END) FILTER (WHERE j.id IS NOT NULL), 0)) / bl.amount) * 100, 2)::text END AS "variancePercent"
     FROM finance_budget_lines bl
     JOIN finance_accounts a ON a.id = bl.account_id AND a.organization_id = bl.organization_id
     LEFT JOIN finance_journal_lines jl ON jl.account_id = bl.account_id
       AND jl.organization_id = bl.organization_id
       AND COALESCE(jl.cost_center, '') = bl.cost_center
     LEFT JOIN finance_journals j ON j.id = jl.journal_id AND j.organization_id = jl.organization_id
       AND j.status = 'Posted' AND j.entry_date >= bl.period_start
       AND j.entry_date < (bl.period_start + INTERVAL '1 month')
       AND ($3::uuid[] IS NULL OR jl.branch_id = ANY($3))
     WHERE bl.organization_id = $1 AND bl.budget_id = $2
     GROUP BY a.id, bl.id ORDER BY bl.period_start, a.code`,
    [organizationId, budgetId, branchIds],
  );
  return rows;
}

export async function saveCurrency(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const code = requiredText(data.code, 'Currency code', 3).toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) throw new AppError('Currency code must be a three-letter ISO code.', 400);
  if (code !== 'INR') throw new AppError('Finance supports INR only.', 400);
  const { rows } = await pool.query(
    `INSERT INTO finance_currencies (organization_id, code, name, symbol, decimal_places)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (organization_id, code) DO UPDATE SET name = EXCLUDED.name,
       symbol = EXCLUDED.symbol, decimal_places = EXCLUDED.decimal_places, is_active = TRUE
     RETURNING id, code, name, symbol, decimal_places AS "decimalPlaces", is_active AS "isActive"`,
    [organizationId, 'INR', 'Indian Rupee', '₹', 2],
  );
  return rows[0];
}

export async function saveTaxCategory(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const rate = String(data.rate ?? '');
  if (!/^\d{1,3}(?:\.\d{1,6})?$/.test(rate) || Number(rate) > 100) {
    throw new AppError('Tax rate must be between zero and one hundred.', 400);
  }
  const name = requiredText(data.name, 'VAT name', 120);
  const generatedCode = name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const code = (String(data.code ?? '').trim() || generatedCode || `VAT_${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`).slice(0, 40);
  const startDate = validDate(data.startDate, 'Start date');
  const endDate = data.endDate ? validDate(data.endDate, 'End date') : null;
  if (endDate && endDate < startDate) throw new AppError('End date must not be before start date.', 400);
  const accountReceivableId = requiredText(data.accountReceivableId, 'Account receivable', 64);
  const accountPayableId = requiredText(data.accountPayableId, 'Account payable', 64);
  const isActiveValue = data.isActive;
  const isActive = isActiveValue === undefined
    ? true
    : isActiveValue === true || isActiveValue === 'true' || isActiveValue === 'on' || isActiveValue === 'Active';
  if (isActiveValue !== undefined &&
      isActiveValue !== true && isActiveValue !== false && isActiveValue !== 'true' &&
      isActiveValue !== 'false' && isActiveValue !== 'on' && isActiveValue !== 'off' &&
      isActiveValue !== 'Active' && isActiveValue !== 'Inactive') {
    throw new AppError('VAT category status must be Active or Inactive.', 400);
  }
  const { rows } = await pool.query(
    `INSERT INTO finance_tax_categories
       (organization_id, code, name, arabic_name, rate, start_date, end_date,
        account_receivable_id, account_payable_id, description, is_active)
     VALUES ($1, $2, $3, NULL, $4::numeric, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (organization_id, code) DO UPDATE SET
       name = EXCLUDED.name, rate = EXCLUDED.rate,
       start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date,
       account_receivable_id = EXCLUDED.account_receivable_id,
       account_payable_id = EXCLUDED.account_payable_id,
       description = EXCLUDED.description, is_active = EXCLUDED.is_active
     RETURNING id, code, name, rate::text,
       start_date AS "startDate", end_date AS "endDate",
       account_receivable_id AS "accountReceivableId",
       account_payable_id AS "accountPayableId",
       description, is_active AS "isActive"`,
    [
      organizationId,
      requiredText(code, 'VAT code', 40),
      name,
      rate,
      startDate,
      endDate,
      accountReceivableId,
      accountPayableId,
      String(data.description ?? ''),
      isActive,
    ],
  );
  return rows[0];
}

export async function saveBankAccount(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const accountType = requiredText(data.type, 'Account type', 10);
  if (!['Bank', 'Cash'].includes(accountType)) throw new AppError('Account type must be Bank or Cash.', 400);
  const inrCurrencyId = await getInrCurrencyId(organizationId);
  if (requiredText(data.currencyId, 'Currency', 64) !== inrCurrencyId) {
    throw new AppError('Bank and Cash accounts must use INR.', 400);
  }
  const openingBalance = String(data.openingBalance ?? '0');
  if (!/^\d{1,16}(?:\.\d{1,4})?$/.test(openingBalance)) throw new AppError('Opening balance must be non-negative with at most four fractional digits.', 400);
  const isActive = data.isActive === undefined ? true : data.isActive === true;
  if (data.isActive !== undefined && typeof data.isActive !== 'boolean') {
    throw new AppError('Account status must be active or inactive.', 400);
  }
  const { rows } = await pool.query(
    `INSERT INTO finance_bank_accounts
      (organization_id, name, account_type, bank_name, account_number, currency_id, ledger_account_id, opening_balance, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9)
     RETURNING id, name, account_type AS type, bank_name AS "bankName",
       account_number AS "accountNumber", currency_id AS "currencyId",
       ledger_account_id AS "ledgerAccountId", opening_balance::text AS "openingBalance",
       is_active AS "isActive"`,
    [organizationId, requiredText(data.name, 'Account name', 160), accountType,
      String(data.bankName ?? ''), String(data.accountNumber ?? ''),
      inrCurrencyId, data.ledgerAccountId || null, openingBalance, isActive],
  );
  return rows[0];
}

export async function updateBankAccount(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const id = requiredText(req.params.id, 'Bank account ID', 64);
  const accountType = requiredText(data.type, 'Account type', 10);
  if (!['Bank', 'Cash'].includes(accountType)) throw new AppError('Account type must be Bank or Cash.', 400);
  const inrCurrencyId = await getInrCurrencyId(organizationId);
  if (requiredText(data.currencyId, 'Currency', 64) !== inrCurrencyId) {
    throw new AppError('Bank and Cash accounts must use INR.', 400);
  }
  const openingBalance = String(data.openingBalance ?? '0');
  if (!/^\d{1,16}(?:\.\d{1,4})?$/.test(openingBalance)) throw new AppError('Opening balance must be non-negative with at most four fractional digits.', 400);
  if (typeof data.isActive !== 'boolean') throw new AppError('Account status must be active or inactive.', 400);
  const { rows } = await pool.query(
    `UPDATE finance_bank_accounts
     SET name = $3, account_type = $4, bank_name = $5, account_number = $6,
         currency_id = $7, ledger_account_id = $8, opening_balance = $9::numeric,
         is_active = $10
     WHERE id = $1 AND organization_id = $2
     RETURNING id, name, account_type AS type, bank_name AS "bankName",
       account_number AS "accountNumber", currency_id AS "currencyId",
       ledger_account_id AS "ledgerAccountId", opening_balance::text AS "openingBalance",
       is_active AS "isActive"`,
    [id, organizationId, requiredText(data.name, 'Account name', 160), accountType,
      String(data.bankName ?? ''), String(data.accountNumber ?? ''),
      inrCurrencyId, data.ledgerAccountId || null,
      openingBalance, data.isActive],
  );
  if (!rows.length) throw new AppError('Bank account not found.', 404);
  return rows[0];
}

export async function deleteBankAccount(req: Request) {
  const { organizationId } = await getScope(req);
  const id = requiredText(req.params.id, 'Bank account ID', 64);
  try {
    const { rows } = await pool.query(
      `DELETE FROM finance_bank_accounts
       WHERE id = $1 AND organization_id = $2
       RETURNING id`,
      [id, organizationId],
    );
    if (!rows.length) throw new AppError('Bank account not found.', 404);
    return { id: rows[0].id };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error && typeof error === 'object' && 'code' in error && error.code === '23503') {
      throw new AppError('This bank account is in use and cannot be deleted.', 409);
    }
    throw error;
  }
}

export async function listFinanceCurrencies(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT id, code, name, symbol, decimal_places AS "decimalPlaces", is_active AS "isActive"
     FROM finance_currencies WHERE organization_id = $1 AND code = 'INR' AND is_active = TRUE`,
    [organizationId],
  );
  return rows;
}

export async function listBankAccounts(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT ba.id, ba.name, ba.account_type AS type, ba.bank_name AS "bankName",
            ba.account_number AS "accountNumber", ba.currency_id AS "currencyId",
            c.code AS "currencyCode", c.symbol AS "currencySymbol",
            ba.ledger_account_id AS "ledgerAccountId",
            a.code AS "ledgerAccountCode", a.name AS "ledgerAccountName",
            ba.opening_balance::text AS "openingBalance",
            ba.is_active AS "isActive"
     FROM finance_bank_accounts ba
     JOIN finance_currencies c ON c.id = ba.currency_id AND c.organization_id = ba.organization_id AND c.code = 'INR'
     LEFT JOIN finance_accounts a ON a.id = ba.ledger_account_id AND a.organization_id = ba.organization_id
     WHERE ba.organization_id = $1
     ORDER BY ba.name`,
    [organizationId],
  );
  return rows;
}

export async function listFinanceMasters(req: Request) {
  const { organizationId } = await getScope(req);
  const [currencies, taxes, settings, bankAccounts] = await Promise.all([
    pool.query(`SELECT id, code, name, symbol, decimal_places AS "decimalPlaces", is_active AS "isActive"
                FROM finance_currencies WHERE organization_id = $1 AND code = 'INR' AND is_active = TRUE`, [organizationId]),
    pool.query(`SELECT id, code, name, rate::text,
                  start_date AS "startDate", end_date AS "endDate",
                  account_receivable_id AS "accountReceivableId",
                  account_payable_id AS "accountPayableId",
                  description, is_active AS "isActive"
                FROM finance_tax_categories WHERE organization_id = $1 ORDER BY code`, [organizationId]),
    pool.query(`SELECT base_currency_id AS "baseCurrencyId", fiscal_year_start_month AS "fiscalYearStartMonth",
                  voucher_prefix AS "voucherPrefix", decimal_places AS "decimalPlaces", approval_required AS "approvalRequired"
                FROM finance_settings WHERE organization_id = $1`, [organizationId]),
    pool.query(`SELECT id, name, account_type AS type, bank_name AS "bankName",
                  account_number AS "accountNumber", currency_id AS "currencyId",
                  ledger_account_id AS "ledgerAccountId", opening_balance::text AS "openingBalance",
                  is_active AS "isActive"
                FROM finance_bank_accounts ba
                JOIN finance_currencies c ON c.id = ba.currency_id
                  AND c.organization_id = ba.organization_id AND c.code = 'INR'
                WHERE ba.organization_id = $1 ORDER BY ba.name`, [organizationId]),
  ]);
  return { currencies: currencies.rows, taxCategories: taxes.rows, settings: settings.rows[0] ?? null, bankAccounts: bankAccounts.rows };
}

export async function saveFinanceSettings(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const inrCurrencyId = await getInrCurrencyId(organizationId);
  if (data.baseCurrencyId && data.baseCurrencyId !== inrCurrencyId) {
    throw new AppError('Finance base currency must be INR.', 400);
  }
  const startMonth = Number(data.fiscalYearStartMonth ?? 1);
  const decimalPlaces = Number(data.decimalPlaces ?? 2);
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) throw new AppError('Fiscal year start month must be between one and twelve.', 400);
  if (!Number.isInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 4) throw new AppError('Decimal places must be between zero and four.', 400);
  const { rows } = await pool.query(
    `INSERT INTO finance_settings
       (organization_id, base_currency_id, fiscal_year_start_month, voucher_prefix, decimal_places, approval_required)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (organization_id) DO UPDATE SET base_currency_id = EXCLUDED.base_currency_id,
       fiscal_year_start_month = EXCLUDED.fiscal_year_start_month, voucher_prefix = EXCLUDED.voucher_prefix,
       decimal_places = EXCLUDED.decimal_places, approval_required = EXCLUDED.approval_required, updated_at = NOW()
     RETURNING base_currency_id AS "baseCurrencyId", fiscal_year_start_month AS "fiscalYearStartMonth",
       voucher_prefix AS "voucherPrefix", decimal_places AS "decimalPlaces", approval_required AS "approvalRequired"`,
    [organizationId, inrCurrencyId, startMonth,
      requiredText(data.voucherPrefix ?? 'JV', 'Voucher prefix', 20), decimalPlaces, Boolean(data.approvalRequired)],
  );
  return rows[0];
}

export async function saveAccountMappings(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  if (!Array.isArray(data.mappings)) throw new AppError('Mappings must be supplied as a list.', 400);
  return withTransaction(async (client) => {
    const mappings = data.mappings.map((mapping: unknown) => {
      if (!mapping || typeof mapping !== 'object') throw new AppError('Invalid account mapping.', 400);
      const row = mapping as Record<string, unknown>;
      const transactionType = requiredText(row.transactionType, 'Transaction type', 40);
      const debitAccountId = String(row.debitAccountId ?? '').trim();
      const creditAccountId = String(row.creditAccountId ?? '').trim();
      if (Boolean(debitAccountId) !== Boolean(creditAccountId)) {
        throw new AppError('Select both debit and credit accounts, or clear both accounts.', 400);
      }
      return { transactionType, debitAccountId, creditAccountId };
    });
    if (new Set(mappings.map((mapping: { transactionType: string }) => mapping.transactionType)).size !== mappings.length) {
      throw new AppError('Each transaction type can be mapped only once.', 400);
    }
    const selectedAccountIds = [...new Set(mappings.flatMap((mapping: { debitAccountId: string; creditAccountId: string }) =>
      [mapping.debitAccountId, mapping.creditAccountId].filter(Boolean),
    ))];
    if (selectedAccountIds.length) {
      const { rows: systemAccounts } = await client.query(
        `SELECT code
         FROM finance_accounts
         WHERE organization_id = $1
           AND id::text = ANY($2::text[])
           AND code ILIKE 'SYS-%'`,
        [organizationId, selectedAccountIds],
      );
      if (systemAccounts.length) {
        throw new AppError('System-generated accounts cannot be mapped. Select regular Finance accounts instead.', 400);
      }
    }
    if (mappings.length) {
      await client.query(
        `DELETE FROM finance_account_mappings
         WHERE organization_id = $1 AND transaction_type = ANY($2::text[])`,
        [organizationId, mappings.map((mapping: { transactionType: string }) => mapping.transactionType)],
      );
    }
    for (const mapping of mappings) {
      if (!mapping.debitAccountId && !mapping.creditAccountId) continue;
      await client.query(
        `INSERT INTO finance_account_mappings
          (organization_id, transaction_type, debit_account_id, credit_account_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (organization_id, transaction_type) DO UPDATE SET
           debit_account_id = EXCLUDED.debit_account_id,
           credit_account_id = EXCLUDED.credit_account_id, updated_at = NOW()`,
        [organizationId, mapping.transactionType,
          requiredText(mapping.debitAccountId, 'Debit account', 64),
          requiredText(mapping.creditAccountId, 'Credit account', 64)],
      );
    }
    const { rows } = await client.query(
      `SELECT transaction_type AS "transactionType", debit_account_id AS "debitAccountId",
              credit_account_id AS "creditAccountId"
       FROM finance_account_mappings WHERE organization_id = $1 ORDER BY transaction_type`,
      [organizationId],
    );
    return rows;
  });
}

export async function listAccountMappings(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT transaction_type AS "transactionType", debit_account_id AS "debitAccountId",
            credit_account_id AS "creditAccountId"
     FROM finance_account_mappings WHERE organization_id = $1 ORDER BY transaction_type`,
    [organizationId],
  );
  return rows;
}

function validateBusinessUnitId(value: unknown): string {
  const businessUnitId = requiredText(value, 'Business Unit ID', 64);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(businessUnitId)) {
    throw new AppError('Business Unit ID is invalid.', 400);
  }
  return businessUnitId;
}

async function assertBusinessUnitOrganization(
  client: PoolClient,
  businessUnitId: string,
  organizationId: string,
): Promise<string> {
  const { rows } = await client.query(
    `SELECT id FROM public.business_units
     WHERE (id = $1 OR org_id = $1) AND org_id = $2
     LIMIT 1`,
    [businessUnitId, organizationId],
  );
  if (!rows.length) throw new AppError('Business Unit was not found in this organization.', 404);
  return String(rows[0].id);
}

export async function listBusinessUnitAccountMappings(req: Request) {
  const { organizationId } = await getScope(req);
  const businessUnitId = validateBusinessUnitId(req.params.businessUnitId);
  return withTransaction(async (client) => {
    const databaseBusinessUnitId = await assertBusinessUnitOrganization(client, businessUnitId, organizationId);
    await provisionDefaultPurchaseChargeAccounts(client, databaseBusinessUnitId, organizationId);
    const { rows: result } = await client.query(
      'SELECT public.fn_create_default_account_mappings($1::uuid) AS success',
      [databaseBusinessUnitId],
    );
    if (result[0]?.success !== true) {
      throw new AppError('Default account mappings could not be created for this Business Unit.', 500);
    }
    await provisionPurchaseChargeAccountMappings(client, databaseBusinessUnitId);

    const { rows } = await client.query(
      `SELECT mapping.account_mapping_id::text AS account_mapping_id,
              mapping.account_type,
              COALESCE(account.code, '') AS account_code,
              COALESCE(account.name_en, '') AS account_name,
              mapping.account_id::text AS account_id
       FROM public.account_mappings mapping
       LEFT JOIN public.chart_of_accounts account
         ON account.id = mapping.account_id
        AND account.business_unit_id = mapping.business_unit_id
        AND account.org_id = $2
       WHERE mapping.business_unit_id = $1
       ORDER BY mapping.account_mapping_id`,
      [databaseBusinessUnitId, organizationId],
    );
    return rows;
  });
}

export async function listBusinessUnitMappingAccounts(req: Request) {
  const { organizationId } = await getScope(req);
  const businessUnitId = validateBusinessUnitId(req.params.businessUnitId);
  const { rows: units } = await pool.query(
    `SELECT id FROM public.business_units
     WHERE (id = $1 OR org_id = $1) AND org_id = $2
     LIMIT 1`,
    [businessUnitId, organizationId],
  );
  if (!units.length) throw new AppError('Business Unit was not found in this organization.', 404);
  const databaseBusinessUnitId = String(units[0].id);

  const { rows } = await pool.query(
    `SELECT account.id, account.code,
            COALESCE(account.name_en, account.code) AS name,
            account.account_type AS type
     FROM public.chart_of_accounts account
     WHERE account.business_unit_id = $1
       AND account.org_id = $2
       AND COALESCE(account.is_group, FALSE) = FALSE
       AND COALESCE(account.is_active, TRUE) = TRUE
     ORDER BY account.code`,
    [databaseBusinessUnitId, organizationId],
  );
  return rows;
}

export async function updateBusinessUnitAccountMapping(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const businessUnitId = validateBusinessUnitId(req.params.businessUnitId);
  const mappingId = Number(req.params.mappingId);
  if (!Number.isSafeInteger(mappingId) || mappingId <= 0) {
    throw new AppError('Account Mapping ID is invalid.', 400);
  }
  const accountId = validateAccountId(data.accountId, 'Account ID');

  return withTransaction(async (client) => {
    const databaseBusinessUnitId = await assertBusinessUnitOrganization(client, businessUnitId, organizationId);
    const { rows: accounts } = await client.query(
      `SELECT id FROM public.chart_of_accounts
       WHERE id = $1 AND business_unit_id = $2 AND org_id = $3
         AND COALESCE(is_group, FALSE) = FALSE
         AND COALESCE(is_active, TRUE) = TRUE
       LIMIT 1`,
      [accountId, databaseBusinessUnitId, organizationId],
    );
    if (!accounts.length) {
      throw new AppError('Select an active posting account from this Business Unit.', 400);
    }

    const { rows } = await client.query(
      `UPDATE public.account_mappings
       SET account_id = $1
       WHERE business_unit_id = $2 AND account_mapping_id = $3
       RETURNING account_mapping_id::text AS "accountMappingId", account_id::text AS "accountId"`,
      [accountId, databaseBusinessUnitId, mappingId],
    );
    if (!rows.length) throw new AppError('Account Mapping was not found for this Business Unit.', 404);
    return rows[0];
  });
}

export async function createPeriod(req: Request) {
  const data = req.body ?? {};
  const { organizationId, userId } = await getScope(req, data.organizationId);
  const startDate = validDate(data.startDate, 'Period start');
  const endDate = validDate(data.endDate, 'Period end');
  const periodNumber = Number(data.periodNumber);
  if (!Number.isInteger(periodNumber) || periodNumber < 1 || periodNumber > 13) {
    throw new AppError('Period number must be between one and thirteen.', 400);
  }
  if (startDate > endDate) throw new AppError('Period start must not be after period end.', 400);
  const { rows } = await pool.query(
    `INSERT INTO finance_periods
      (organization_id, fiscal_year, period_number, period_name, start_date, end_date)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, fiscal_year AS "fiscalYear", period_number AS "periodNumber",
       period_name AS "periodName", start_date AS "startDate", end_date AS "endDate", status`,
    [organizationId, requiredText(data.fiscalYear, 'Fiscal year', 20), periodNumber,
      requiredText(data.periodName, 'Period name', 80), startDate, endDate],
  );
  return { ...rows[0], createdBy: userId };
}

export async function listPeriods(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT id, fiscal_year AS "fiscalYear", period_number AS "periodNumber", period_name AS "periodName",
            start_date AS "startDate", end_date AS "endDate", status, closed_at AS "closedAt"
     FROM finance_periods WHERE organization_id = $1 ORDER BY start_date DESC`,
    [organizationId],
  );
  return rows;
}

export async function listFiscalYears(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT fiscal_year AS "fiscalYear", MIN(start_date)::text AS "startDate",
            MAX(end_date)::text AS "endDate", COUNT(*)::int AS "periodCount",
            CASE WHEN BOOL_AND(status = 'Closed') THEN 'Closed' ELSE 'Open' END AS status,
            json_agg(json_build_object(
              'id', id, 'periodNumber', period_number, 'periodName', period_name,
              'startDate', start_date, 'endDate', end_date, 'status', status
            ) ORDER BY start_date) AS periods
     FROM finance_periods
     WHERE organization_id = $1
     GROUP BY fiscal_year
     ORDER BY MIN(start_date) DESC`,
    [organizationId],
  );
  return rows;
}

export async function createFiscalYear(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const fiscalYear = requiredText(data.fiscalYear, 'Financial year name', 20);
  const startDate = validDate(data.startDate, 'Financial year start');
  const endDate = validDate(data.endDate, 'Financial year end');
  if (startDate > endDate) throw new AppError('Financial year start must not be after end.', 400);

  const periods = getFiscalYearPeriods(startDate, endDate);

  return withTransaction(async (client) => {
    const { rows: existing } = await client.query(
      'SELECT 1 FROM finance_periods WHERE organization_id = $1 AND fiscal_year = $2 LIMIT 1',
      [organizationId, fiscalYear],
    );
    if (existing.length) throw new AppError('A financial year with this name already exists.', 409);

    for (const period of periods) {
      await client.query(
        `INSERT INTO finance_periods
          (organization_id, fiscal_year, period_number, period_name, start_date, end_date)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [organizationId, fiscalYear, period.periodNumber, period.periodName, period.startDate, period.endDate],
      );
    }
    return { fiscalYear, startDate, endDate, periodCount: periods.length, status: 'Open' };
  });
}

export async function updateFiscalYear(req: Request) {
  const data = req.body ?? {};
  const { organizationId } = await getScope(req, data.organizationId);
  const currentName = requiredText(req.params.fiscalYear, 'Financial year name', 20);
  const fiscalYear = requiredText(data.fiscalYear, 'Financial year name', 20);
  const startDate = validDate(data.startDate, 'Financial year start');
  const endDate = validDate(data.endDate, 'Financial year end');
  if (startDate > endDate) throw new AppError('Financial year start must not be after end.', 400);
  const periods = getFiscalYearPeriods(startDate, endDate);

  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, period_number AS "periodNumber", start_date AS "startDate",
              end_date AS "endDate", status
       FROM finance_periods
       WHERE organization_id = $1 AND fiscal_year = $2
       ORDER BY period_number FOR UPDATE`,
      [organizationId, currentName],
    );
    if (!rows.length) throw new AppError('Financial year not found.', 404);
    if (rows.some((period) => period.status !== 'Open')) {
      throw new AppError('A financial year can only be edited while all its periods are open.', 409);
    }
    if (rows.length !== periods.length) {
      throw new AppError('Keep the same number of periods when editing a financial year.', 409);
    }

    if (fiscalYear !== currentName) {
      const { rows: duplicate } = await client.query(
        'SELECT 1 FROM finance_periods WHERE organization_id = $1 AND fiscal_year = $2 LIMIT 1',
        [organizationId, fiscalYear],
      );
      if (duplicate.length) throw new AppError('A financial year with this name already exists.', 409);
    }

    const { rows: overlapping } = await client.query(
      `SELECT 1 FROM finance_periods
       WHERE organization_id = $1 AND fiscal_year <> $2
         AND start_date <= $4::date AND end_date >= $3::date
       LIMIT 1`,
      [organizationId, currentName, startDate, endDate],
    );
    if (overlapping.length) throw new AppError('Financial year dates overlap another configured year.', 409);

    const { rows: journals } = await client.query(
      `SELECT 1 FROM finance_journals
       WHERE organization_id = $1
         AND entry_date BETWEEN LEAST($2::date, $4::date) AND GREATEST($3::date, $5::date)
       LIMIT 1`,
      [organizationId, String(rows[0].startDate).slice(0, 10), String(rows.at(-1).endDate).slice(0, 10), startDate, endDate],
    );
    const datesChanged = periods.some((period, index) =>
      period.startDate !== String(rows[index].startDate).slice(0, 10) ||
      period.endDate !== String(rows[index].endDate).slice(0, 10));
    if (journals.length && (fiscalYear !== currentName || datesChanged)) {
      throw new AppError('A financial year with journal activity cannot be renamed or have its dates changed.', 409);
    }

    for (const [index, period] of periods.entries()) {
      await client.query(
        `UPDATE finance_periods
         SET fiscal_year = $1, period_name = $2, start_date = $3, end_date = $4
         WHERE id = $5 AND organization_id = $6 AND status = 'Open'`,
        [fiscalYear, period.periodName, period.startDate, period.endDate, rows[index].id, organizationId],
      );
    }
    return { fiscalYear, startDate, endDate, periodCount: periods.length, status: 'Open' };
  });
}

export async function closePeriod(req: Request) {
  const { organizationId, userId } = await getScope(req);
  const periodId = requiredText(req.params.id, 'Period ID', 64);
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, start_date, end_date, status FROM finance_periods
       WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [periodId, organizationId],
    );
    const period = rows[0];
    if (!period) throw new AppError('Financial period not found.', 404);
    if (period.status === 'Closed') throw new AppError('Financial period is already closed.', 409);
    const { rows: drafts } = await client.query(
      `SELECT COUNT(*)::int AS count FROM finance_journals
       WHERE organization_id = $1 AND status = 'Draft'
         AND entry_date BETWEEN $2 AND $3`,
      [organizationId, period.start_date, period.end_date],
    );
    if (drafts[0].count > 0) throw new AppError('Post or remove draft journals before closing this period.', 409);
    const { rows: result } = await client.query(
      `UPDATE finance_periods SET status = 'Closed', closed_at = NOW(), closed_by = $3
       WHERE id = $1 AND organization_id = $2 AND status = 'Open'
       RETURNING id, status, closed_at AS "closedAt"`,
      [periodId, organizationId, userId],
    );
    return result[0];
  });
}

export async function getAllocationData(req: Request) {
  const { organizationId } = await getScope(req);
  const accountType = String(req.query.accountType ?? '');
  if (!['AP', 'AR'].includes(accountType)) throw new AppError('Account type must be AP or AR.', 400);
  if (accountType === 'AP') {
    const [invoices, payments] = await Promise.all([
      pool.query(
        `SELECT pi.id, pi.invoice_no AS reference, pi.supplier_id AS "partyId",
                COALESCE(s.name, pi.supplier_id) AS "partyName", pi.invoice_date AS date,
                CASE WHEN COALESCE(pi.outstanding_amount, 0) > 0 THEN pi.outstanding_amount
                     WHEN COALESCE(pi.supplier_payment_receipt_status, FALSE) THEN 0
                     ELSE COALESCE(pi.grand_total, 0) END::text AS balance
         FROM purchase_invoices pi
         LEFT JOIN suppliers s ON s.id = pi.supplier_id AND s.organization_id = pi.organization_id
         WHERE pi.organization_id = $1 AND pi.status = 'Approved'
           AND CASE WHEN COALESCE(pi.outstanding_amount, 0) > 0 THEN pi.outstanding_amount
                    WHEN COALESCE(pi.supplier_payment_receipt_status, FALSE) THEN 0
                    ELSE COALESCE(pi.grand_total, 0) END > 0
         ORDER BY pi.invoice_date, pi.created_at`,
        [organizationId],
      ),
      pool.query(
        `SELECT p.id, p.payment_number AS reference, p.supplier_id AS "partyId",
                COALESCE(p.supplier_name, s.name, p.supplier_id) AS "partyName",
                p.payment_date AS date, p.amount::text AS amount, p.created_at AS "createdAt",
                GREATEST(p.amount - COALESCE(SUM(a.amount), 0), 0)::text AS available
         FROM supplier_payments p
         LEFT JOIN suppliers s ON s.id = p.supplier_id AND s.organization_id = p.organization_id
         LEFT JOIN finance_invoice_allocations a ON a.payment_id = p.id AND a.organization_id = p.organization_id
           AND a.account_type = 'AP'
         WHERE p.organization_id = $1 AND p.invoice_mode = 'Invoice by Invoice'
           AND p.purchase_invoice_id IS NULL
         GROUP BY p.id, s.name
         HAVING p.amount - COALESCE(SUM(a.amount), 0) > 0
         UNION ALL
         SELECT p.id::text AS id, p.payment_number AS reference, p.supplier_id AS "partyId",
                COALESCE(p.supplier_name, s.name, p.supplier_id) AS "partyName",
                p.payment_date AS date, p.amount::text AS amount, p.created_at AS "createdAt",
                GREATEST(p.amount - COALESCE(SUM(a.amount), 0), 0)::text AS available
         FROM finance_ap_payments p
         LEFT JOIN suppliers s ON s.id = p.supplier_id AND s.organization_id = p.organization_id
         LEFT JOIN finance_invoice_allocations a ON a.payment_id = p.id::text AND a.organization_id = p.organization_id
           AND a.account_type = 'AP'
         WHERE p.organization_id = $1 AND p.status = 'Recorded'
         GROUP BY p.id, s.name
         HAVING p.amount - COALESCE(SUM(a.amount), 0) > 0
         ORDER BY date, "createdAt"`,
        [organizationId],
      ),
    ]);
    return { invoices: invoices.rows, payments: payments.rows };
  }
  const [invoices, receipts] = await Promise.all([
    pool.query(
      `SELECT ds.id, ds.invoice_no AS reference, ds.customer_id AS "partyId",
              COALESCE(c.name, ds.customer_name, ds.customer_id) AS "partyName",
              ds.sale_date AS date,
              CASE WHEN COALESCE(ds.customer_receipt_status, FALSE) THEN 0
                   WHEN COALESCE(ds.outstanding_amount, 0) > 0 THEN ds.outstanding_amount
                   ELSE COALESCE(ds.total_amount, 0) END::text AS balance
       FROM direct_sales ds
       LEFT JOIN customers c ON c.id = ds.customer_id AND c.organization_id = ds.organization_id
       WHERE ds.organization_id = $1 AND COALESCE(ds.status::text, 'Posted') <> 'Cancelled'
         AND CASE WHEN COALESCE(ds.customer_receipt_status, FALSE) THEN 0
                  WHEN COALESCE(ds.outstanding_amount, 0) > 0 THEN ds.outstanding_amount
                  ELSE COALESCE(ds.total_amount, 0) END > 0
       ORDER BY ds.sale_date, ds.created_at`,
      [organizationId],
    ),
    pool.query(
      `SELECT r.id, r.receipt_no AS reference, r.customer_id AS "partyId",
              COALESCE(r.customer_name, c.name, r.customer_id) AS "partyName",
              r.receipt_date AS date, r.amount::text AS amount,
              GREATEST(r.amount - COALESCE(SUM(a.amount), 0), 0)::text AS available
       FROM customer_receipts r
       LEFT JOIN customers c ON c.id = r.customer_id AND c.organization_id = r.organization_id
       LEFT JOIN finance_invoice_allocations a ON a.payment_id = r.id AND a.organization_id = r.organization_id
         AND a.account_type = 'AR'
       WHERE r.organization_id = $1 AND r.invoice_mode = 'Invoice by Invoice' AND r.invoice_no IS NULL
       GROUP BY r.id, c.name
       HAVING r.amount - COALESCE(SUM(a.amount), 0) > 0
       ORDER BY r.receipt_date, r.created_at`,
      [organizationId],
    ),
  ]);
  return { invoices: invoices.rows, payments: receipts.rows };
}

export async function createInvoiceAllocation(req: Request) {
  const data = req.body ?? {};
  const { organizationId, userId } = await getScope(req, data.organizationId);
  const accountType = String(data.accountType ?? '');
  if (!['AP', 'AR'].includes(accountType)) throw new AppError('Account type must be AP or AR.', 400);
  const invoiceId = requiredText(data.invoiceId, 'Invoice', 64);
  const paymentId = requiredText(data.paymentId, 'Payment or receipt', 64);
  const amount = String(data.amount ?? '');
  return withTransaction(async (client) => {
    let invoiceBalance: string;
    let paymentAmount: string;
    let partyId: string;
    let financeApPaymentId: string | null = null;
    if (accountType === 'AP') {
      const { rows } = await client.query(
        `SELECT supplier_id AS "partyId",
          CASE WHEN COALESCE(outstanding_amount, 0) > 0 THEN outstanding_amount
               WHEN COALESCE(supplier_payment_receipt_status, FALSE) THEN 0
               ELSE COALESCE(grand_total, 0) END::text AS balance
         FROM purchase_invoices WHERE id = $1 AND organization_id = $2
           AND status = 'Approved' FOR UPDATE`,
        [invoiceId, organizationId],
      );
      if (!rows.length) throw new AppError('Open supplier invoice not found.', 404);
      invoiceBalance = rows[0].balance;
      partyId = rows[0].partyId;
      const { rows: paymentRows } = await client.query(
        `SELECT supplier_id AS "partyId", amount::text AS amount
         FROM supplier_payments WHERE id = $1 AND organization_id = $2
           AND invoice_mode = 'Invoice by Invoice' AND purchase_invoice_id IS NULL FOR UPDATE`,
        [paymentId, organizationId],
      );
      if (paymentRows.length) {
        if (paymentRows[0].partyId !== partyId) throw new AppError('Available supplier payment does not match the invoice supplier.', 409);
        paymentAmount = paymentRows[0].amount;
      } else {
        const { rows: apPaymentRows } = await client.query(
          `SELECT supplier_id AS "partyId", amount::text AS amount
           FROM finance_ap_payments
           WHERE id = $1 AND organization_id = $2 AND status = 'Recorded'
           FOR UPDATE`,
          [paymentId, organizationId],
        );
        if (!apPaymentRows.length || apPaymentRows[0].partyId !== partyId) {
          throw new AppError('Available Accounts Payable payment does not match the invoice supplier.', 409);
        }
        paymentAmount = apPaymentRows[0].amount;
        financeApPaymentId = paymentId;
      }
    } else {
      const { rows } = await client.query(
        `SELECT customer_id AS "partyId",
          CASE WHEN COALESCE(customer_receipt_status, FALSE) THEN 0
               WHEN COALESCE(outstanding_amount, 0) > 0 THEN outstanding_amount
               ELSE COALESCE(total_amount, 0) END::text AS balance
         FROM direct_sales WHERE id = $1 AND organization_id = $2
           AND COALESCE(status::text, 'Posted') <> 'Cancelled' FOR UPDATE`,
        [invoiceId, organizationId],
      );
      if (!rows.length) throw new AppError('Open customer invoice not found.', 404);
      invoiceBalance = rows[0].balance;
      partyId = rows[0].partyId;
      const { rows: receiptRows } = await client.query(
        `SELECT customer_id AS "partyId", amount::text AS amount
         FROM customer_receipts WHERE id = $1 AND organization_id = $2
           AND invoice_mode = 'Invoice by Invoice' AND invoice_no IS NULL FOR UPDATE`,
        [paymentId, organizationId],
      );
      if (!receiptRows.length || receiptRows[0].partyId !== partyId) throw new AppError('Available customer receipt does not match the invoice customer.', 409);
      paymentAmount = receiptRows[0].amount;
    }

    const { rows: allocatedPayment } = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::text AS amount FROM finance_invoice_allocations
       WHERE organization_id = $1 AND account_type = $2 AND payment_id = $3`,
      [organizationId, accountType, paymentId],
    );
    const invoiceRemaining = decimalToUnits(invoiceBalance);
    const paymentRemaining = decimalToUnits(paymentAmount) - decimalToUnits(allocatedPayment[0].amount);
    const validAmount = validateAllocationAmount(
      amount,
      unitsToDecimal(paymentRemaining > 0n ? paymentRemaining : 0n),
      unitsToDecimal(invoiceRemaining > 0n ? invoiceRemaining : 0n),
    );

    const { rows } = await client.query(
      `INSERT INTO finance_invoice_allocations
        (organization_id, account_type, invoice_id, payment_id, amount, created_by)
       VALUES ($1, $2, $3, $4, $5::numeric, $6)
       RETURNING id, account_type AS "accountType", invoice_id AS "invoiceId",
         payment_id AS "paymentId", amount::text AS amount, allocated_at AS "allocatedAt"`,
      [organizationId, accountType, invoiceId, paymentId, validAmount, userId],
    );
    const updatedBalance = unitsToDecimal(invoiceRemaining - decimalToUnits(validAmount));
    if (accountType === 'AP') {
      await client.query(
        `UPDATE purchase_invoices SET outstanding_amount = $1::numeric,
           supplier_payment_receipt_status = ($1::numeric = 0)
         WHERE id = $2 AND organization_id = $3`,
        [updatedBalance, invoiceId, organizationId],
      );
      if (financeApPaymentId) {
        await client.query(
          `UPDATE finance_ap_payments
           SET advance_amount = GREATEST(advance_amount - $1::numeric, 0)
           WHERE id = $2 AND organization_id = $3`,
          [validAmount, financeApPaymentId, organizationId],
        );
      }
    } else {
      await client.query(
        `UPDATE direct_sales SET outstanding_amount = $1::numeric,
           customer_receipt_status = ($1::numeric = 0)
         WHERE id = $2 AND organization_id = $3`,
        [updatedBalance, invoiceId, organizationId],
      );
    }
    return rows[0];
  });
}
