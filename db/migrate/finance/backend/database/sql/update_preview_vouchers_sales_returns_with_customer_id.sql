-- ============================================================================
-- File: backend/database/sql/update_preview_vouchers_sales_returns_with_customer_id.sql
-- Purpose: Update preview_vouchers_sales_returns function to include customer_id in journal entry lines
-- Date: 2026-04-23
-- Description: Adds customer_id field to voucher_items in preview response
--              customer_id populated ONLY for AR (Accounts Receivable) account lines
--              matching the customer's gl_account_id from customers table
-- ============================================================================

-- DROP FUNCTION IF EXISTS public.preview_vouchers_sales_returns(uuid, uuid);

CREATE OR REPLACE FUNCTION public.preview_vouchers_sales_returns(
    p_sales_returns_id uuid,
    p_fiscal_year_id uuid DEFAULT NULL)
    RETURNS jsonb
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
AS $BODY$
DECLARE
    v_fiscal_year_id uuid := p_fiscal_year_id;
    v_transactional_account_id uuid;
    v_account_id uuid;
    v_branch_id uuid;
    v_business_unit_id uuid;
    v_org_id uuid;
    v_customer_id uuid;
    v_currency text;
    v_transaction_date date;
    v_total_amount numeric(18,2);
    v_invoice_no character varying(64);
    v_vat_account_id uuid;
    v_journal_entries_id uuid;
    v_journal_entries_status character varying(20);
    v_rounding_diff_account_id uuid;
    v_total_debit numeric(18,2);
    v_total_credit numeric(18,2);
    v_sub_total numeric(18,2);
    v_tax_total numeric(18,2);
    v_discount_total numeric(18,2);
    v_diff numeric(18,2);
    vouchers JSONB;
    voucher_items JSONB;

    v_voucher_no varchar(64); --newly added
BEGIN
    -- Get branch, business unit, customer, currency
    SELECT si.branch_id, si.business_unit_id, si.customer_id, si.currency, si.date, 
    (si.total_amount - COALESCE(si.line_discount_total,0) - COALESCE(si.overall_discount,0)),
    si.return_no,si.subtotal,si.tax_total,bu.org_id,COALESCE(si.line_discount_total,0)
    INTO v_branch_id, v_business_unit_id, v_customer_id, v_currency, v_transaction_date, 
    v_total_amount, v_invoice_no,v_sub_total,v_tax_total,v_org_id,v_discount_total
    FROM sales_returns si
    JOIN business_units bu on si.business_unit_id=bu.id
    WHERE si.id = p_sales_returns_id;

IF EXISTS (
    SELECT 1
    FROM journal_entries
    WHERE reference_no = v_invoice_no and business_unit_id=v_business_unit_id and branch_id=v_branch_id
) THEN

    SELECT id,status, voucher_no
    INTO v_journal_entries_id,v_journal_entries_status, v_voucher_no
    FROM journal_entries
    WHERE reference_no = v_invoice_no
    AND business_unit_id=v_business_unit_id AND branch_id=v_branch_id;
    
    -- Build vouchers JSON
    vouchers := jsonb_build_array(
        jsonb_build_object(
            'id',v_journal_entries_id,
            'voucher_id', 1,
            'voucher_no', v_voucher_no,
            'transaction_date', v_transaction_date,
            'voucher_type', 30,
            'branch_id', v_branch_id,
            'branch_name', (SELECT name FROM branches WHERE id = v_branch_id),
            'description', 'Sales Return through ' || v_invoice_no,
            'total_amount', v_total_amount,
            'entry_type','Sales Return',
            'status',v_journal_entries_status,
            'business_unit_id',v_business_unit_id,
            'organization_id',v_org_id
        )
    );

    -- Build voucher_items JSON array - INCLUDES customer_id from journal entry lines
    SELECT jsonb_agg(
           jsonb_build_object(
               'id', jel.id,
               'line_no', 1,
               'voucher_id', 1,
               'account_id', jel.account_id,
               'account_name', jel.memo,
               'currency', v_currency,
               'cost_center_id',NULL,
               'cost_center_name','',
               'debit', jel.debit,
               'credit', jel.credit,
               'customer_id', jel.customer_id
           )
           )
    INTO voucher_items
    FROM journal_entries je
    JOIN journal_entry_lines jel 
         ON jel.journal_id = je.id
    WHERE je.reference_no = v_invoice_no
    AND je.business_unit_id = v_business_unit_id 
    AND je.branch_id = v_branch_id;

-- Return both as a JSON object
    RETURN jsonb_build_object(
        'vouchers', vouchers,
        'voucher_items', voucher_items
    );

ELSE

    -- Get customer account
    SELECT c.gl_account_id
    INTO v_account_id
    FROM public.customers c
    WHERE c.id = v_customer_id;

    SELECT account_receivable_id
    INTO v_vat_account_id
    FROM vat_categories
    where business_unit_id=v_business_unit_id
    and vat_name IN ('Standard VAT Rate', 'Standard Rate');

    SELECT get_transaction_account(30,v_branch_id,NULL,v_business_unit_id)
    INTO v_rounding_diff_account_id;

    -- Build vouchers JSON
    vouchers := jsonb_build_array(
        jsonb_build_object(
            'id',NULL,
            'voucher_id', 1,
            'voucher_no', '',
            'transaction_date', v_transaction_date,
            'voucher_type', 30,
            'branch_id', v_branch_id,
            'branch_name', (SELECT name FROM branches WHERE id = v_branch_id),
            'description', 'Sales Return through ' || v_invoice_no,
            'total_amount', v_total_amount,
            'entry_type','Sales Return',
            'status','Draft',
            'business_unit_id',v_business_unit_id,
            'organization_id',v_org_id
        )
    );

    -- Build voucher_items JSON array - NO customer_id field initially
    -- customer_id will be added during final aggregation with CASE WHEN logic
    voucher_items := jsonb_build_array(
        -- Customer total
        jsonb_build_object(
            'id',NULL,
            'line_no', 1,
            'voucher_id', 1,
            'account_id', get_transaction_account(NULL, v_branch_id, v_account_id, v_business_unit_id),
            'account_name', (select name_en from public.chart_of_accounts where id=get_transaction_account(NULL, v_branch_id, v_account_id, v_business_unit_id)),
            'currency', v_currency,
            'cost_center_id',NULL,
            'cost_center_name','',
            'debit', 0,
            'credit', v_total_amount
        ),
        -- Revenue/Sales account
        jsonb_build_object(
            'id',NULL,
            'line_no', 2,
            'voucher_id', 2,
            'account_id', get_transaction_account(7, v_branch_id, NULL, v_business_unit_id),
            'account_name', (select name_en from public.chart_of_accounts where id=get_transaction_account(7, v_branch_id, NULL, v_business_unit_id)),
            'currency', v_currency,
            'cost_center_id',NULL,
            'cost_center_name','',
            'quantity', 1,
            'debit', (SELECT SUM(COALESCE(line_total,0)-COALESCE(tax_amount,0)) FROM sales_return_details WHERE sales_return_id = p_sales_returns_id),
            'credit', 0
        ),
        -- VAT
        jsonb_build_object(
            'id',NULL,
            'line_no', 3,
            'voucher_id', 8,
            'account_id', v_vat_account_id,
            'account_name', (select name_en from public.chart_of_accounts where id=v_vat_account_id),
            'currency', v_currency,
            'cost_center_id',NULL,
            'quantity', 1,
            'debit', (SELECT tax_total FROM sales_returns WHERE id = p_sales_returns_id),
            'credit', 0
        ),
        -- Inventory
        jsonb_build_object(
            'id',NULL,
            'line_no', 4,
            'voucher_id', 3,
            'account_id', get_transaction_account(4, v_branch_id, NULL, v_business_unit_id),
            'account_name', (select name_en from public.chart_of_accounts where id=get_transaction_account(4, v_branch_id, NULL, v_business_unit_id)),
            'currency', v_currency,
            'cost_center_id',NULL,
            'cost_center_name','',
            'quantity', 1,
            'debit', (SELECT SUM(COALESCE(si.quantity,0) * COALESCE(pr.cost_price,0)) 
            FROM sales_return_details si join products pr on si.product_id=pr.id
            WHERE sales_return_id = p_sales_returns_id),
            'credit', 0
        ),
        -- COGS
        jsonb_build_object(
            'line_no', 5,
            'account_id', get_transaction_account(2, v_branch_id, NULL, v_business_unit_id),
            'account_name', (select name_en from public.chart_of_accounts where id=get_transaction_account(2, v_branch_id, NULL, v_business_unit_id)),
            'currency', v_currency,
            'cost_center_id',NULL,
            'cost_center_name','',
            'quantity', 1,
            'debit', 0,
            'credit', (SELECT SUM(COALESCE(si.quantity,0) * COALESCE(pr.cost_price,0)) 
            FROM sales_return_details si join products pr on si.product_id=pr.id
            WHERE sales_return_id = p_sales_returns_id)
        ),
        -- Disoount total
        jsonb_build_object(
            'line_no', 1,
            'voucher_id', 1,
            'account_id', get_transaction_account(14, v_branch_id, NULL, v_business_unit_id),
            'account_name', (select name_en from public.chart_of_accounts where id=get_transaction_account(14, v_branch_id, NULL, v_business_unit_id)),
            'currency', v_currency,
            'cost_center_id',NULL,
            'cost_center_name','',
            'debit', 0,
            'credit', v_discount_total
        )
    );

/* ---------------------------------------------------------
   GROUP VOUCHER ITEMS BY ACCOUNT
----------------------------------------------------------*/

WITH items AS (
    SELECT
        obj,
        (obj->>'account_id')::uuid AS account_id,
        (obj->>'account_name')     AS account_name,
        COALESCE((obj->>'debit')::numeric,0)  AS debit,
        COALESCE((obj->>'credit')::numeric,0) AS credit
    FROM jsonb_array_elements(voucher_items) obj
),

grouped AS (

 	/* DEBIT SIDE */
    SELECT
        account_id,
        account_name,
        '',
        SUM(debit) AS debit,
        0::numeric AS credit
    FROM items
    WHERE debit > 0
    GROUP BY account_id,account_name

    UNION ALL

	/* CREDIT SIDE */
    SELECT
        account_id,
        account_name,
        '',
        0::numeric AS debit,
        SUM(credit) AS credit
    FROM items
    WHERE credit > 0
    GROUP BY account_id,account_name
),

numbered AS (
    SELECT *,
           row_number() OVER () AS line_no
    FROM grouped
)

SELECT jsonb_agg(
    jsonb_build_object(
        'id',NULL,
        'line_no',line_no,
        'voucher_id',1,
        'account_id',account_id,
        'account_name',account_name,
		'currency',v_currency,
        'cost_center_id',NULL,
        'cost_center_name','',
        'debit',debit,
        'credit',credit,
        'customer_id', CASE WHEN account_id = get_transaction_account(NULL, v_branch_id, v_account_id, v_business_unit_id) THEN v_customer_id ELSE NULL END
    )
)
INTO voucher_items
FROM numbered;

/* ---------------------------------------------------------
   CHECK ROUNDING DIFFERENCE
----------------------------------------------------------*/

SELECT
    COALESCE(SUM((x->>'debit')::numeric),0),
    COALESCE(SUM((x->>'credit')::numeric),0)
INTO v_total_debit,v_total_credit
FROM jsonb_array_elements(voucher_items) x;

v_diff := v_total_debit - v_total_credit;

/* ---------------------------------------------------------
   ADD ROUNDING ENTRY IF DIFFERENCE EXISTS
----------------------------------------------------------*/
IF v_diff <> 0 THEN

    voucher_items := voucher_items || jsonb_build_array(

        jsonb_build_object(
            'id',NULL,
            'line_no',999,
            'voucher_id',1,
            'account_id',v_rounding_diff_account_id,
            'account_name',(SELECT name_en FROM chart_of_accounts WHERE id=v_rounding_diff_account_id),
            'currency',v_currency,
            'cost_center_id',NULL,
            'cost_center_name','',

            /* IF DEBIT > CREDIT → ADD CREDIT */
            'debit', CASE WHEN v_diff < 0 THEN abs(v_diff) ELSE 0 END,

            /* IF CREDIT > DEBIT → ADD DEBIT */
            'credit', CASE WHEN v_diff > 0 THEN abs(v_diff) ELSE 0 END,
            'customer_id', NULL
        )

    );

END IF;

    -- Return both as a JSON object
    RETURN jsonb_build_object(
        'vouchers', vouchers,
        'voucher_items', voucher_items
    );
    
END IF;

END;
$BODY$;

ALTER FUNCTION public.preview_vouchers_sales_returns(uuid)
    OWNER TO myuser;
