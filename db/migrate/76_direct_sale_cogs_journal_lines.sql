WITH direct_sale_costs AS (
  SELECT journal.id AS journal_id,
         journal.organization_id,
         sale.branch_id,
         sale.invoice_no,
         cogs_account.id AS cogs_account_id,
         inventory_account.id AS inventory_account_id,
         ROUND(COALESCE(SUM(
           COALESCE(item.qty, 0)
             * COALESCE(sales_ledger.rate, branch_stock.base_cost, 0)
         ), 0), 4) AS calculated_cost
  FROM finance_journals journal
  JOIN direct_sales sale
    ON sale.id = journal.source_id
   AND sale.organization_id = journal.organization_id
  JOIN public.business_units business_unit
    ON business_unit.org_id = journal.organization_id
   AND business_unit.id = (
     SELECT first_business_unit.id
     FROM public.business_units first_business_unit
     WHERE first_business_unit.org_id = journal.organization_id
     ORDER BY first_business_unit.id
     LIMIT 1
   )
  JOIN public.account_mappings cogs_mapping
    ON cogs_mapping.business_unit_id = business_unit.id
   AND cogs_mapping.account_mapping_id = 2
  JOIN public.chart_of_accounts cogs_legacy_account
    ON cogs_legacy_account.id = cogs_mapping.account_id
   AND cogs_legacy_account.business_unit_id = business_unit.id
   AND cogs_legacy_account.org_id = journal.organization_id
   AND COALESCE(cogs_legacy_account.is_group, FALSE) = FALSE
   AND COALESCE(cogs_legacy_account.is_active, TRUE) = TRUE
  JOIN finance_accounts cogs_account
    ON cogs_account.organization_id = journal.organization_id
   AND LOWER(BTRIM(cogs_account.code)) = LOWER(BTRIM(cogs_legacy_account.code))
   AND cogs_account.is_active = TRUE
  JOIN public.account_mappings inventory_mapping
    ON inventory_mapping.business_unit_id = business_unit.id
   AND inventory_mapping.account_mapping_id = 4
  JOIN public.chart_of_accounts inventory_legacy_account
    ON inventory_legacy_account.id = inventory_mapping.account_id
   AND inventory_legacy_account.business_unit_id = business_unit.id
   AND inventory_legacy_account.org_id = journal.organization_id
   AND COALESCE(inventory_legacy_account.is_group, FALSE) = FALSE
   AND COALESCE(inventory_legacy_account.is_active, TRUE) = TRUE
  JOIN finance_accounts inventory_account
    ON inventory_account.organization_id = journal.organization_id
   AND LOWER(BTRIM(inventory_account.code)) = LOWER(BTRIM(inventory_legacy_account.code))
   AND inventory_account.is_active = TRUE
  LEFT JOIN direct_sale_items item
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
  WHERE journal.source_type = 'direct-sale'
    AND journal.status = 'Posted'
    AND cogs_account.id <> inventory_account.id
  GROUP BY journal.id, journal.organization_id, sale.branch_id, sale.invoice_no,
           cogs_account.id, inventory_account.id
),
existing_cost_lines AS (
  SELECT sale_cost.journal_id,
         sale_cost.organization_id,
         sale_cost.branch_id,
         sale_cost.invoice_no,
         sale_cost.cogs_account_id,
         sale_cost.inventory_account_id,
         COALESCE(SUM(
           CASE WHEN line.account_id = sale_cost.cogs_account_id THEN line.debit ELSE 0 END
         ), 0) AS cogs_debit,
         COALESCE(SUM(
           CASE WHEN line.account_id = sale_cost.inventory_account_id THEN line.credit ELSE 0 END
         ), 0) AS inventory_credit,
         sale_cost.calculated_cost
  FROM direct_sale_costs sale_cost
  LEFT JOIN finance_journal_lines line
    ON line.journal_id = sale_cost.journal_id
   AND line.organization_id = sale_cost.organization_id
  GROUP BY sale_cost.journal_id, sale_cost.organization_id, sale_cost.branch_id,
           sale_cost.invoice_no, sale_cost.cogs_account_id,
           sale_cost.inventory_account_id, sale_cost.calculated_cost
),
repair_candidates AS (
  SELECT existing.journal_id, existing.organization_id, existing.branch_id,
         existing.invoice_no, existing.cogs_account_id AS account_id,
         1 AS line_order,
         COALESCE(NULLIF(existing.cogs_debit, 0),
                  NULLIF(existing.inventory_credit, 0),
                  existing.calculated_cost) AS amount
  FROM existing_cost_lines existing
  WHERE NOT EXISTS (
    SELECT 1
    FROM finance_journal_lines line
    WHERE line.journal_id = existing.journal_id
      AND line.organization_id = existing.organization_id
      AND line.account_id = existing.cogs_account_id
  )
  UNION ALL
  SELECT existing.journal_id, existing.organization_id, existing.branch_id,
         existing.invoice_no, existing.inventory_account_id AS account_id,
         2 AS line_order,
         COALESCE(NULLIF(existing.cogs_debit, 0),
                  NULLIF(existing.inventory_credit, 0),
                  existing.calculated_cost) AS amount
  FROM existing_cost_lines existing
  WHERE NOT EXISTS (
    SELECT 1
    FROM finance_journal_lines line
    WHERE line.journal_id = existing.journal_id
      AND line.organization_id = existing.organization_id
      AND line.account_id = existing.inventory_account_id
  )
),
numbered_lines AS (
  SELECT candidate.*,
         (COALESCE(last_line.line_number, 0)
           + ROW_NUMBER() OVER (
               PARTITION BY candidate.journal_id ORDER BY candidate.line_order
             ))::smallint AS line_number
  FROM repair_candidates candidate
  LEFT JOIN (
    SELECT journal_id, MAX(line_number) AS line_number
    FROM finance_journal_lines
    GROUP BY journal_id
  ) last_line ON last_line.journal_id = candidate.journal_id
  WHERE candidate.amount > 0
)
INSERT INTO finance_journal_lines (
  organization_id, journal_id, line_number, account_id, branch_id,
  narration, debit, credit
)
SELECT organization_id, journal_id, line_number, account_id, branch_id,
       'Direct Sale ' || invoice_no
         || CASE line_order WHEN 1 THEN ' - Cost of Goods Sold' ELSE ' - Inventory' END,
       CASE line_order WHEN 1 THEN amount ELSE 0 END,
       CASE line_order WHEN 2 THEN amount ELSE 0 END
FROM numbered_lines
ON CONFLICT (journal_id, line_number) DO NOTHING;
