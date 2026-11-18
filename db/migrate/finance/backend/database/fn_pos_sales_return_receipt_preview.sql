-- PostgreSQL Function: pos_sales_return_receipt_preview
-- Purpose: Dynamic receipt data for POS sales return print (after submit)
-- Mirrors pos_checkout_receipt_preview structure; tables differ (pos_sales_return_*).
--
-- Parameter: p_return_id (UUID as VARCHAR) — pos_sales_return_header.id
-- Return/exchange policy: footer row (line_no = 0) joined on business_unit_id;
-- active policy lines aggregated as JSON (line_no > 0).

DROP FUNCTION IF EXISTS public.pos_sales_return_receipt_preview(character varying, bigint);

CREATE OR REPLACE FUNCTION public.pos_sales_return_receipt_preview(
  p_return_id character varying,
  menu_id bigint DEFAULT NULL::bigint
)
RETURNS TABLE (
  return_id character varying,
  return_no character varying,
  original_transaction_no character varying,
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
  loyalty_message_en text,
  loyalty_message_ar text,
  thank_you_message_en text,
  thank_you_message_ar text,
  return_exchange_policy_json jsonb,
  item_sku character varying,
  item_name_en character varying,
  item_name_ar character varying,
  sold_qty numeric,
  quantity numeric,
  unit_price numeric,
  line_discount numeric,
  line_vat_rate numeric,
  line_vat_amount numeric,
  return_reason character varying,
  line_total numeric
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  RETURN QUERY
  WITH line_gross AS (
    SELECT
      pri.return_id,
      COALESCE(SUM(pri.return_qty * pri.unit_price), 0) AS gross_total,
      COALESCE(SUM(pri.line_discount), 0) AS discount_total
    FROM pos_sales_return_items pri
    WHERE pri.return_id = p_return_id::UUID
    GROUP BY pri.return_id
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
        SELECT COALESCE(h2.business_unit_id, h2.store_id)
        FROM pos_sales_return_header h2
        WHERE h2.id::VARCHAR = p_return_id
        LIMIT 1
      )
    GROUP BY rep.business_unit_id
  )
  SELECT
    h.id::VARCHAR,
    h.return_no::VARCHAR,
    COALESCE(h.original_transaction_no, '')::VARCHAR,
    TO_CHAR(
      COALESCE(
        h.return_date::TIMESTAMP + COALESCE(h.return_time, h.created_at::TIME),
        h.created_at
      ),
      'DD-MM-YYYY HH24:MI:SS'
    ),
    COALESCE(NULLIF(TRIM(u.full_name), ''), NULLIF(TRIM(h.created_by), ''), '')::VARCHAR,
    COALESCE(h.business_unit_id, h.store_id)::VARCHAR,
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
    'Sales Return Receipt'::VARCHAR,
    'إيصال استرجاع المبيعات'::VARCHAR,
    COALESCE(lg.gross_total, h.return_subtotal, 0)::NUMERIC(18, 2),
    COALESCE(lg.discount_total, 0)::NUMERIC(18, 2),
    0::NUMERIC(18, 2),
    0::NUMERIC(18, 2),
    0::NUMERIC(18, 2),
    COALESCE(h.return_subtotal, 0)::NUMERIC(18, 2),
    CASE
      WHEN COALESCE(h.return_subtotal, 0) > 0
      THEN ROUND((COALESCE(h.vat_reversal, 0) / h.return_subtotal) * 100, 2)
      ELSE 15.00
    END::NUMERIC(5, 2),
    COALESCE(h.vat_reversal, 0)::NUMERIC(18, 2),
    COALESCE(h.net_refund, 0)::NUMERIC(18, 2),
    COALESCE(rep_footer.loyalty_message_en, '')::TEXT,
    COALESCE(rep_footer.loyalty_message_ar, '')::TEXT,
    COALESCE(rep_footer.thank_you_message_en, '')::TEXT,
    COALESCE(rep_footer.thank_you_message_ar, '')::TEXT,
    COALESCE(pl.policy_json, '[]'::jsonb),
    pri.sku,
    pri.item_name,
    COALESCE(pri.item_name, '')::VARCHAR,
    COALESCE(pri.sold_qty, 0)::NUMERIC(18, 2),
    COALESCE(pri.return_qty, 0)::NUMERIC(18, 2),
    COALESCE(pri.unit_price, 0)::NUMERIC(18, 2),
    COALESCE(pri.line_discount, 0)::NUMERIC(18, 2),
    COALESCE(pri.tax_percent, 15.00)::NUMERIC(5, 2),
    COALESCE(pri.tax_amount, 0)::NUMERIC(18, 2),
    pri.return_reason,
    COALESCE(pri.line_total, 0)::NUMERIC(18, 2)
  FROM pos_sales_return_header h
  LEFT JOIN business_units bu ON bu.id = COALESCE(h.business_unit_id, h.store_id)
  LEFT JOIN users u ON u.id = h.cashier_id
  LEFT JOIN line_gross lg ON lg.return_id = h.id
  LEFT JOIN return_exchange_policy_lines rep_footer
    ON rep_footer.business_unit_id = COALESCE(h.business_unit_id, h.store_id)
   AND rep_footer.line_no = 0
  LEFT JOIN policy_lines pl ON pl.business_unit_id = COALESCE(h.business_unit_id, h.store_id)
  LEFT JOIN pos_sales_return_items pri ON pri.return_id = h.id
  WHERE h.id::VARCHAR = p_return_id
  ORDER BY pri.created_at ASC NULLS LAST;
END;
$BODY$;
