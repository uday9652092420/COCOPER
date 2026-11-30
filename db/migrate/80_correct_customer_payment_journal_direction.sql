BEGIN;

UPDATE public.finance_journal_lines AS line
SET debit = line.credit,
    credit = line.debit
FROM public.finance_journals AS journal
JOIN public.supplier_payments AS payment
  ON payment.id = journal.source_id
 AND payment.organization_id = journal.organization_id
WHERE line.journal_id = journal.id
  AND line.organization_id = journal.organization_id
  AND line.line_number IN (1, 2)
  AND journal.source_type = 'supplier-payment'
  AND journal.status = 'Posted'
  AND payment.approved = TRUE
  AND COALESCE(payment.party_type, 'Supplier') = 'Customer'
  AND EXISTS (
    SELECT 1
    FROM public.finance_journal_lines AS customer_line
    WHERE customer_line.journal_id = journal.id
      AND customer_line.organization_id = journal.organization_id
      AND customer_line.line_number = 1
      AND customer_line.debit = payment.amount
      AND customer_line.credit = 0
  )
  AND EXISTS (
    SELECT 1
    FROM public.finance_journal_lines AS bank_line
    WHERE bank_line.journal_id = journal.id
      AND bank_line.organization_id = journal.organization_id
      AND bank_line.line_number = 2
      AND bank_line.debit = 0
      AND bank_line.credit = payment.amount
  );

COMMIT;
