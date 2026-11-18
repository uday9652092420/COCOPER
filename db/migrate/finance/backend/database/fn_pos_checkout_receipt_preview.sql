-- PostgreSQL Function: pos_checkout_receipt_preview
-- Purpose: Dynamic receipt / Simplified Tax Invoice data for POS checkout finalize print
-- Parameter: p_checkout_id (UUID as VARCHAR) — pos_checkout_header.id
--
-- Return/exchange policy: footer row (line_no = 0) joined on business_unit_id;
-- active policy lines aggregated as JSON (line_no > 0).

DROP FUNCTION IF EXISTS public.pos_checkout_receipt_preview(character varying, bigint);

CREATE OR REPLACE FUNCTION public.pos_checkout_receipt_preview(
  p_checkout_id character varying,
  menu_id bigint DEFAULT NULL::bigint
)
RETURNS TABLE (
  checkout_id character varying,
  checkout_code character varying,
  finalized_at text,
  cashier_name character varying,
  business_unit_id character varying,
  business_unit_name character varying,
  business_unit_name_ar character varying,
  business_unit_vat_no character varying,
  business_unit_address_ar text,
  title_en character varying,
  title_ar character varying,
  subtotal numeric,
  discount_amount numeric,
  promotion_amount numeric,
  special_discount numeric,
  special_vat_discount numeric,
  taxable_amount numeric,
  tax_rate numeric,
  total_tax numeric,
  total_due numeric,
  paid_cash numeric,
  paid_debit numeric,
  paid_credit numeric,
  paid_redeem numeric,
  loyalty_message_en text,
  loyalty_message_ar text,
  thank_you_message_en text,
  thank_you_message_ar text,
  return_exchange_policy_json jsonb,
  item_sku character varying,
  item_name_en character varying,
  item_name_ar character varying,
  quantity numeric,
  unit_price numeric,
  line_discount numeric,
  line_vat_rate numeric,
  line_vat_amount numeric,
  line_total numeric
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  RETURN QUERY
  WITH payment_totals AS (
    SELECT
      p.checkout_id,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(p.tender_type)) = 'cash' THEN p.amount_tendered ELSE 0 END), 0) AS cash_amt,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(p.tender_type)) IN ('mada', 'sadad', 'debit') THEN p.amount_tendered ELSE 0 END), 0) AS debit_amt,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(p.tender_type)) IN ('card', 'upi', 'credit') THEN p.amount_tendered ELSE 0 END), 0) AS credit_amt,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(p.tender_type)) IN ('loyalty', 'gift', 'redeem') THEN p.amount_tendered ELSE 0 END), 0) AS redeem_amt
    FROM pos_checkout_payments p
    WHERE p.checkout_id = p_checkout_id::UUID
    GROUP BY p.checkout_id
  ),
  line_gross AS (
    SELECT
      pci.checkout_id,
      COALESCE(SUM(pci.qty * pci.unit_price), 0) AS gross_total
    FROM pos_checkout_items pci
    WHERE pci.checkout_id = p_checkout_id::UUID
    GROUP BY pci.checkout_id
  ),
  policy_lines AS (
    SELECT
      rep.business_unit_id,
      COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'lineNo', rep.line_no,
            'policyTextEn', rep.policy_text_en,
            'policyTextAr', rep.policy_text_ar
          )
          ORDER BY rep.line_no
        ),
        '[]'::jsonb
      ) AS policy_json
    FROM return_exchange_policy_lines rep
    WHERE rep.line_no > 0
      AND rep.is_active = true
      AND rep.business_unit_id = (
        SELECT h2.business_unit_id
        FROM pos_checkout_header h2
        WHERE h2.id::VARCHAR = p_checkout_id
        LIMIT 1
      )
    GROUP BY rep.business_unit_id
  )
  SELECT
    h.id::VARCHAR,
    h.checkout_code::VARCHAR,
    TO_CHAR(COALESCE(h.finalized_at, h.updated_at, h.created_at), 'DD-MM-YYYY HH24:MI:SS'),
    COALESCE(NULLIF(TRIM(u.full_name), ''), NULLIF(TRIM(h.cashier_name), ''), '')::VARCHAR,
    h.business_unit_id::VARCHAR,
    COALESCE(bu.name, '')::VARCHAR,
    COALESCE(bu.name_ar, '')::VARCHAR,
    COALESCE(bu.vat_number, '')::VARCHAR,
    NULLIF(
      CONCAT_WS(', ',
        NULLIF(bu.street_ar, ''),
        NULLIF(bu.district_ar, ''),
        NULLIF(bu.city, '')
      ),
      ''
    )::TEXT,
    'Simplified Tax Invoice'::VARCHAR,
    'فاتورة ضريبية مبسطة'::VARCHAR,
    COALESCE(lg.gross_total, h.subtotal_excl_vat, 0)::NUMERIC(18, 2),
    COALESCE(h.discount_amount, 0)::NUMERIC(18, 2),
    COALESCE(h.discount_amount, 0)::NUMERIC(18, 2),
    0::NUMERIC(18, 2),
    0::NUMERIC(18, 2),
    COALESCE(h.subtotal_excl_vat, 0)::NUMERIC(18, 2),
    CASE
      WHEN COALESCE(h.subtotal_excl_vat, 0) > 0
      THEN ROUND((COALESCE(h.vat_amount, 0) / h.subtotal_excl_vat) * 100, 2)
      ELSE 15.00
    END::NUMERIC(5, 2),
    COALESCE(h.vat_amount, 0)::NUMERIC(18, 2),
    COALESCE(h.grand_total, 0)::NUMERIC(18, 2),
    COALESCE(pt.cash_amt, 0)::NUMERIC(18, 2),
    COALESCE(pt.debit_amt, 0)::NUMERIC(18, 2),
    COALESCE(pt.credit_amt, 0)::NUMERIC(18, 2),
    COALESCE(pt.redeem_amt, 0)::NUMERIC(18, 2),
    COALESCE(rep_footer.loyalty_message_en, '')::TEXT,
    COALESCE(rep_footer.loyalty_message_ar, '')::TEXT,
    COALESCE(rep_footer.thank_you_message_en, '')::TEXT,
    COALESCE(rep_footer.thank_you_message_ar, '')::TEXT,
    COALESCE(pl.policy_json, '[]'::jsonb),
    pci.sku,
    pci.name_en,
    COALESCE(pci.name_ar, pci.name_en),
    COALESCE(pci.qty, 0)::NUMERIC(18, 2),
    COALESCE(pci.unit_price, 0)::NUMERIC(18, 2),
    COALESCE(pci.discount_amount, 0)::NUMERIC(18, 2),
    COALESCE(pci.vat_rate, 15.00)::NUMERIC(5, 2),
    COALESCE(pci.vat_amount, 0)::NUMERIC(18, 2),
    COALESCE(pci.line_total_incl_vat, 0)::NUMERIC(18, 2)
  FROM pos_checkout_header h
  LEFT JOIN business_units bu ON bu.id = h.business_unit_id
  LEFT JOIN users u ON u.id = h.cashier_id
  LEFT JOIN payment_totals pt ON pt.checkout_id = h.id
  LEFT JOIN line_gross lg ON lg.checkout_id = h.id
  LEFT JOIN return_exchange_policy_lines rep_footer
    ON rep_footer.business_unit_id = h.business_unit_id
   AND rep_footer.line_no = 0
  LEFT JOIN policy_lines pl ON pl.business_unit_id = h.business_unit_id
  LEFT JOIN pos_checkout_items pci ON pci.checkout_id = h.id
  WHERE h.id::VARCHAR = p_checkout_id
  ORDER BY pci.line_number ASC NULLS LAST, pci.created_at ASC NULLS LAST;
END;
$BODY$;
