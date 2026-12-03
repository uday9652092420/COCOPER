CREATE OR REPLACE FUNCTION public.finance_provision_default_accounts(p_organization_id UUID)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.business_units bu
    WHERE bu.id = p_organization_id
      AND bu.org_id = p_organization_id
  ) THEN
    RAISE EXCEPTION
      'Finance defaults require the Organization Business Unit mapping for %.',
      p_organization_id;
  END IF;
END;
$$;

UPDATE public.coa_template_accounts
SET parent_code = NULL
WHERE parent_code ILIKE 'SYS-%';

DELETE FROM public.coa_template_accounts
WHERE code ILIKE 'SYS-%';

UPDATE public.finance_accounts child
SET parent_id = NULL
FROM public.finance_accounts parent
WHERE child.parent_id = parent.id
  AND child.organization_id = parent.organization_id
  AND parent.code ILIKE 'SYS-%';

DELETE FROM public.finance_account_mappings mapping
WHERE EXISTS (
  SELECT 1
  FROM public.finance_accounts account
  WHERE account.id = mapping.debit_account_id
    AND account.organization_id = mapping.organization_id
    AND account.code ILIKE 'SYS-%'
)
OR EXISTS (
  SELECT 1
  FROM public.finance_accounts account
  WHERE account.id = mapping.credit_account_id
    AND account.organization_id = mapping.organization_id
    AND account.code ILIKE 'SYS-%'
);

UPDATE public.finance_bank_accounts bank
SET ledger_account_id = NULL
FROM public.finance_accounts account
WHERE bank.ledger_account_id = account.id
  AND bank.organization_id = account.organization_id
  AND account.code ILIKE 'SYS-%';

UPDATE public.finance_tax_categories category
SET account_receivable_id = NULL
FROM public.finance_accounts account
WHERE category.account_receivable_id = account.id
  AND category.organization_id = account.organization_id
  AND account.code ILIKE 'SYS-%';

UPDATE public.finance_tax_categories category
SET account_payable_id = NULL
FROM public.finance_accounts account
WHERE category.account_payable_id = account.id
  AND category.organization_id = account.organization_id
  AND account.code ILIKE 'SYS-%';

UPDATE public.suppliers supplier
SET account_id = NULL
FROM public.finance_accounts account
WHERE supplier.account_id = account.id
  AND supplier.organization_id = account.organization_id
  AND account.code ILIKE 'SYS-%';

UPDATE public.customers customer
SET account_receivable_id = NULL
FROM public.finance_accounts account
WHERE customer.account_receivable_id = account.id
  AND customer.organization_id = account.organization_id
  AND account.code ILIKE 'SYS-%';

UPDATE public.finance_accounts
SET is_active = FALSE,
    updated_at = NOW()
WHERE code ILIKE 'SYS-%';

DELETE FROM public.finance_accounts account
WHERE account.code ILIKE 'SYS-%'
  AND NOT EXISTS (
    SELECT 1
    FROM public.finance_journal_lines line
    WHERE line.account_id = account.id
      AND line.organization_id = account.organization_id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.finance_budget_lines line
    WHERE line.account_id = account.id
      AND line.organization_id = account.organization_id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.finance_accounts child
    WHERE child.parent_id = account.id
      AND child.organization_id = account.organization_id
  );

UPDATE public.chart_of_accounts child
SET parent_id = NULL
FROM public.chart_of_accounts parent
WHERE child.parent_id = parent.id
  AND child.org_id = parent.org_id
  AND parent.code ILIKE 'SYS-%';

UPDATE public.chart_of_accounts
SET is_active = FALSE,
    updated_at = NOW()
WHERE code ILIKE 'SYS-%';

UPDATE public.account_mappings mapping
SET account_id = NULL
FROM public.chart_of_accounts account
WHERE mapping.account_id = account.id
  AND account.code ILIKE 'SYS-%';
