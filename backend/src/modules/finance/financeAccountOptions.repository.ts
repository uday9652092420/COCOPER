import { pool } from "../../config/db.js";

export type FinanceAccountType = "Assets" | "Liabilities";

export interface FinanceAccountOption {
  id: string;
  code: string;
  name: string;
}

type AssignedAccountSource = 'suppliers' | 'customers';

export async function listFinanceAccountHierarchyOptionsRepo(
  organizationId: string,
  accountType: FinanceAccountType,
  matchPatterns: readonly string[],
  assignedAccountSource?: AssignedAccountSource,
): Promise<FinanceAccountOption[]> {
  const patterns = matchPatterns.map((pattern) => `%${pattern}%`);
  const assignedAccountCondition = assignedAccountSource
    ? `OR EXISTS (
         SELECT 1
         FROM public.${assignedAccountSource} assigned
         WHERE assigned.organization_id = $1
           AND assigned.${assignedAccountSource === 'suppliers' ? 'account_id' : 'account_receivable_id'} = account.id
       )`
    : '';
  const { rows } = await pool.query(
    `
    WITH RECURSIVE account_hierarchy AS (
      SELECT account.id, account.organization_id, account.sub_type, account.id AS root_id
      FROM finance_accounts account
      WHERE account.organization_id = $1
        AND account.account_type = $2
        AND account.sub_type IN ('Group', 'Sub Group')
        AND account.is_active = TRUE
        AND (
          account.name ILIKE ANY($3::text[])
          OR COALESCE(account.description, '') ILIKE ANY($3::text[])
        )

      UNION

      SELECT child.id, child.organization_id, child.sub_type, parent.root_id
      FROM finance_accounts child
      JOIN account_hierarchy parent
        ON parent.id = child.parent_id
       AND parent.organization_id = child.organization_id
      WHERE child.organization_id = $1
        AND child.account_type = $2
        AND child.is_active = TRUE
    )
    SELECT account.id, account.code, account.name
    FROM finance_accounts account
    WHERE account.organization_id = $1
      AND (
        (
          account.account_type = $2
          AND account.sub_type = 'Account'
          AND account.is_active = TRUE
          AND NOT EXISTS (
            SELECT 1
            FROM finance_accounts child
            WHERE child.organization_id = account.organization_id
              AND child.parent_id = account.id
          )
          AND (
            account.id IN (
              SELECT id
              FROM account_hierarchy
              WHERE id <> root_id
            )
            OR (
              NOT EXISTS (SELECT 1 FROM account_hierarchy)
              AND (
                account.name ILIKE ANY($3::text[])
                OR COALESCE(account.description, '') ILIKE ANY($3::text[])
              )
            )
          )
        )
        ${assignedAccountCondition}
      )
    ORDER BY account.code
    `,
    [organizationId, accountType, patterns],
  );

  return rows;
}
