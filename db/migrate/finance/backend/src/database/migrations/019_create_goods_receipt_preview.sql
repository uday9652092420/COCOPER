-- FUNCTION: public.goods_receipt_preview(character varying, bigint)
-- DROP FUNCTION IF EXISTS public.goods_receipt_preview(character varying, bigint);

CREATE OR REPLACE FUNCTION public.goods_receipt_preview(
    p_grn_id character varying,
    menu_id bigint DEFAULT NULL::bigint
)
    RETURNS TABLE(
        invoice_id character varying,
        invoice_no character varying,
        invoice_date text,
        customer_id character varying,
        customer_name character varying,
        customer_name_ar character varying,
        customer_vat_no character varying,
        customer_country character varying,
        customer_full_address character varying,
        customer_full_address_ar character varying,
        customer_po_box character varying,
        customer_po_box_ar character varying,
        business_unit_id character varying,
        business_unit_name character varying,
        business_unit_name_ar character varying,
        business_unit_vat_no character varying,
        branch_name character varying,
        currency character varying,
        status character varying,
        company_name_en character varying,
        company_name_ar text,
        reports_logo text,
        reports_footer text,
        title_en character varying,
        title_ar character varying,
        invoice_type text,
        transaction_type text,
        invoice_date_time text,
        subtotal numeric,
        discount_amount numeric,
        taxable_amount numeric,
        tax_rate numeric,
        total_tax numeric,
        total_due numeric,
        notes text,
        zatca_qr_code text,
        sales_order_no character varying,
        item_code character varying,
        item_name_en character varying,
        item_name_ar character varying,
        uom character varying,
        quantity numeric,
        unit_price numeric,
        line_discount numeric,
        line_taxable numeric,
        line_tax_rate numeric,
        line_tax_amount numeric,
        line_total numeric,
        warehouse_name character varying,
        item_notes text,
        -- ✅ GRN-specific fields (direct, no repurposing)
        ordered_qty numeric,
        received_qty numeric,
        rejected_qty numeric
    )
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
    ROWS 1000
AS $BODY$
BEGIN
  RETURN QUERY
  SELECT
    gr.id::VARCHAR,
    gr.grn_number::VARCHAR,
    TO_CHAR(gr.received_date, 'YYYY-MM-DD'),
    ''::VARCHAR,                                            -- customer_id
    COALESCE(s.name, '')::VARCHAR,                           -- customer_name (supplier name)
    ''::VARCHAR,                                             -- customer_name_ar
    COALESCE(s.trn_number, '')::VARCHAR,                     -- customer_vat_no (supplier tax reg)
    COALESCE(bu.country, '')::VARCHAR,                       -- customer_country
    ''::VARCHAR,                                             -- customer_full_address
    ''::VARCHAR,                                             -- customer_full_address_ar
    CONCAT_WS(', ',                                          -- customer_po_box (BU address EN)
      NULLIF(bu.building_no, ''),
      NULLIF(bu.street_name, ''),
      NULLIF(bu.district, ''),
      NULLIF(bu.city, ''),
      NULLIF(bu.postal_code, '')
    )::VARCHAR,
    NULLIF(                                                   -- customer_po_box_ar (BU address AR)
      CONCAT_WS(', ',
        NULLIF(bu.building_no, ''),
        NULLIF(bu.street_ar, ''),
        NULLIF(bu.district_ar, ''),
        NULLIF(bu.postal_code, '')
      ),
      ''
    )::VARCHAR,
    gr.business_unit_id::VARCHAR,
    COALESCE(bu.name, '')::VARCHAR,                          -- business_unit_name
    COALESCE(bu.name_ar, '')::VARCHAR,                       -- business_unit_name_ar
    COALESCE(bu.vat_number, '')::VARCHAR,                    -- business_unit_vat_no
    COALESCE(wh.name, '')::VARCHAR,                          -- branch_name (warehouse name)
    COALESCE(os.base_currency, 'SAR')::VARCHAR(3),            -- currency
    COALESCE(gr.status, 'Pending')::VARCHAR(32),             -- status
    COALESCE(bu.name, '')::VARCHAR,                          -- company_name_en
    COALESCE(bu.name_ar, '')::TEXT,                          -- company_name_ar
    COALESCE(bu.reports_logo, '')::TEXT,
    COALESCE(bu.reports_footer, '')::TEXT,
    'Goods Receipt Note'::VARCHAR,                            -- title_en
    'إشعار استلام البضائع'::VARCHAR,                          -- title_ar
    ''::TEXT,                                                 -- invoice_type (delivery note ref - not stored in DB)
    'grn',                                                    -- transaction_type
    TO_CHAR(gr.received_date, 'YYYY-MM-DD'),                 -- invoice_date_time (also received date)
    COALESCE(gri_sum.subtotal, 0)::NUMERIC(18,2),            -- subtotal (received_qty * unit_cost)
    0::NUMERIC(18,2) AS discount_amount,
    COALESCE(gri_sum.subtotal, 0)::NUMERIC(18,2) AS taxable_amount,
    0::NUMERIC(5,2) AS tax_rate,
    0::NUMERIC(18,2) AS total_tax,
    COALESCE(gri_sum.subtotal, 0)::NUMERIC(18,2) AS total_due,
    ''::TEXT,                                                 -- notes
    ''::TEXT AS zatca_qr_code,
    COALESCE(po.po_number, '')::VARCHAR AS sales_order_no,   -- Reference PO number
    -- Item fields
    COALESCE(gri.product_code, '')::VARCHAR AS item_code,
    COALESCE(gri.product_name, gri.description, '')::VARCHAR AS item_name_en,
    ''::VARCHAR AS item_name_ar,
    COALESCE(gri.uom, '')::VARCHAR AS uom,
    COALESCE(gri.quantity, 0)::NUMERIC(18,2) AS quantity,              -- ordered quantity (generic)
    COALESCE(gri.unit_cost, 0)::NUMERIC(18,2) AS unit_price,           -- unit cost
    0::NUMERIC(18,2) AS line_discount,                                   -- NOT USED by GRN — use received_qty instead
    0::NUMERIC(18,2) AS line_taxable,                                    -- NOT USED by GRN — use rejected_qty instead
    0::NUMERIC(5,2) AS line_tax_rate,
    0::NUMERIC(18,2) AS line_tax_amount,
    (COALESCE(gri.received_quantity, 0) * COALESCE(gri.unit_cost, 0))::NUMERIC(18,2) AS line_total,
    COALESCE(wh.name, '')::VARCHAR AS warehouse_name,
    COALESCE(gri.description, '')::TEXT AS item_notes,
    -- ✅ GRN-specific fields (direct column names — NOT repurposed from generic)
    COALESCE(gri.quantity, 0)::NUMERIC(18,2) AS ordered_qty,
    COALESCE(gri.received_quantity, 0)::NUMERIC(18,2) AS received_qty,
    COALESCE(gri.rejected_quantity, 0)::NUMERIC(18,2) AS rejected_qty
  FROM goods_receipt gr
  LEFT JOIN business_units bu ON gr.business_unit_id = bu.id
  LEFT JOIN organization_settings os ON bu.org_id = os.org_id
  LEFT JOIN supplier s ON gr.supplier_id = s.id
  LEFT JOIN warehouses wh ON gr.warehouse_id = wh.id
  LEFT JOIN purchase_order po ON gr.po_id = po.id
  LEFT JOIN goods_receipt_item gri ON gri.grn_id = gr.id
  LEFT JOIN LATERAL (
    SELECT SUM(COALESCE(gri2.received_quantity, 0) * COALESCE(gri2.unit_cost, 0)) AS subtotal
    FROM goods_receipt_item gri2
    WHERE gri2.grn_id = gr.id
  ) gri_sum ON true
  WHERE gr.id::VARCHAR = p_grn_id
  ORDER BY gr.id, gri.id;
END;
$BODY$;

ALTER FUNCTION public.goods_receipt_preview(character varying, bigint)
    OWNER TO myuser;
