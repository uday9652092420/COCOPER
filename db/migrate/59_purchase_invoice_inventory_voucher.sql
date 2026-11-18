UPDATE finance_journal_lines line
SET account_id = inventory_mapping.credit_account_id
FROM finance_journals journal
JOIN finance_account_mappings inventory_mapping
  ON inventory_mapping.organization_id = journal.organization_id
 AND inventory_mapping.transaction_type = 'Inventory Adjustments'
JOIN finance_accounts inventory_account
  ON inventory_account.id = inventory_mapping.credit_account_id
 AND inventory_account.organization_id = inventory_mapping.organization_id
 AND inventory_account.is_active = TRUE
WHERE line.journal_id = journal.id
  AND line.organization_id = journal.organization_id
  AND journal.source_type = 'purchase-invoice'
  AND journal.status = 'Posted'
  AND line.line_number = 1
  AND line.debit > 0
  AND line.credit = 0
  AND line.account_id <> inventory_mapping.credit_account_id;
