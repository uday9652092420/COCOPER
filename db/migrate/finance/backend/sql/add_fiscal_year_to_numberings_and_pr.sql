-- =============================================================================
-- Add fiscal_year_id to numberings + purchase_requisition
-- Scope document sequencing and PR records per fiscal year.
-- =============================================================================

-- ── Columns ──────────────────────────────────────────────────────────────────
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'numberings' AND column_name = 'fiscal_year_id'
    ) THEN
        ALTER TABLE public.numberings
            ADD COLUMN fiscal_year_id UUID NULL REFERENCES fiscal_years(id) ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'purchase_requisition' AND column_name = 'fiscal_year_id'
    ) THEN
        ALTER TABLE public.purchase_requisition
            ADD COLUMN fiscal_year_id UUID NULL REFERENCES fiscal_years(id) ON DELETE SET NULL;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_numberings_fiscal_year_id ON public.numberings(fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_purchase_requisition_fiscal_year_id ON public.purchase_requisition(fiscal_year_id);

-- ── Drop old numbering unique indexes (recreated with fiscal_year_id) ────────
DROP INDEX IF EXISTS uq_numberings_org_doc_branch_level CASCADE;
DROP INDEX IF EXISTS uq_numberings_org_doc_bu_no_branch CASCADE;
DROP INDEX IF EXISTS uq_numberings_org_doc_orglevel CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_numberings_org_doc_branch_level_fy
    ON public.numberings (org_id, documentid, business_unit_id, branch_id, fiscal_year_id)
    WHERE business_unit_id IS NOT NULL AND branch_id IS NOT NULL AND fiscal_year_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_numberings_org_doc_branch_level_legacy
    ON public.numberings (org_id, documentid, business_unit_id, branch_id)
    WHERE business_unit_id IS NOT NULL AND branch_id IS NOT NULL AND fiscal_year_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_numberings_org_doc_bu_no_branch_fy
    ON public.numberings (org_id, documentid, business_unit_id, fiscal_year_id)
    WHERE business_unit_id IS NOT NULL AND branch_id IS NULL AND fiscal_year_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_numberings_org_doc_bu_no_branch_legacy
    ON public.numberings (org_id, documentid, business_unit_id)
    WHERE business_unit_id IS NOT NULL AND branch_id IS NULL AND fiscal_year_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_numberings_org_doc_orglevel_fy
    ON public.numberings (org_id, documentid, fiscal_year_id)
    WHERE business_unit_id IS NULL AND fiscal_year_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_numberings_org_doc_orglevel_legacy
    ON public.numberings (org_id, documentid)
    WHERE business_unit_id IS NULL AND fiscal_year_id IS NULL;

-- ── sp_get_numberings (add p_fiscal_year_id) ─────────────────────────────────
DROP FUNCTION IF EXISTS public.sp_get_numberings CASCADE;

CREATE OR REPLACE FUNCTION sp_get_numberings(
    p_org_id           UUID,
    p_business_unit_id UUID DEFAULT NULL,
    p_branch_id        UUID DEFAULT NULL,
    p_fiscal_year_id   UUID DEFAULT NULL
)
RETURNS TABLE (
    id              TEXT,
    org_id          UUID,
    documentid      INTEGER,
    document_type   TEXT,
    prefix          TEXT,
    seed_value      TEXT,
    increment_value INTEGER,
    branch_wise     BOOLEAN,
    menu_id         BIGINT,
    is_visible      BOOLEAN,
    fiscal_year_id  UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        m.documentid::TEXT                                                              AS id,
        p_org_id::UUID                                                                  AS org_id,
        m.documentid::INTEGER                                                           AS documentid,
        COALESCE(br.document, bu.document,  org_r.document,  m.document)::TEXT         AS document_type,
        COALESCE(TRIM(br.prefix),  TRIM(bu.prefix),  TRIM(org_r.prefix),  TRIM(m.prefix))::TEXT AS prefix,
        COALESCE(br.seedvalue,     bu.seedvalue,      org_r.seedvalue,     m.seedvalue)::TEXT    AS seed_value,
        COALESCE(br.incrementvalue,bu.incrementvalue, org_r.incrementvalue,m.incrementvalue)::INTEGER AS increment_value,
        COALESCE(br.isbranchwise,  bu.isbranchwise,   org_r.isbranchwise,  FALSE)::BOOLEAN        AS branch_wise,
        COALESCE(br.menu_id,       bu.menu_id,        org_r.menu_id)                              AS menu_id,
        COALESCE(m.is_visible, true)::BOOLEAN                                           AS is_visible,
        COALESCE(br.fiscal_year_id, bu.fiscal_year_id, org_r.fiscal_year_id, p_fiscal_year_id)  AS fiscal_year_id
    FROM public.numberings_meta AS m
    LEFT JOIN public.numberings AS org_r
        ON  org_r.documentid       = m.documentid
        AND org_r.org_id           = p_org_id
        AND org_r.business_unit_id IS NULL
        AND org_r.branch_id        IS NULL
        AND (
            (p_fiscal_year_id IS NOT NULL AND org_r.fiscal_year_id = p_fiscal_year_id)
            OR (p_fiscal_year_id IS NULL AND org_r.fiscal_year_id IS NULL)
        )
    LEFT JOIN public.numberings AS bu
        ON  bu.documentid       = m.documentid
        AND bu.org_id           = p_org_id
        AND bu.business_unit_id = p_business_unit_id
        AND bu.branch_id        IS NULL
        AND (
            (p_fiscal_year_id IS NOT NULL AND bu.fiscal_year_id = p_fiscal_year_id)
            OR (p_fiscal_year_id IS NULL AND bu.fiscal_year_id IS NULL)
        )
    LEFT JOIN public.numberings AS br
        ON  br.documentid       = m.documentid
        AND br.org_id           = p_org_id
        AND br.business_unit_id = p_business_unit_id
        AND br.branch_id        = p_branch_id
        AND (
            (p_fiscal_year_id IS NOT NULL AND br.fiscal_year_id = p_fiscal_year_id)
            OR (p_fiscal_year_id IS NULL AND br.fiscal_year_id IS NULL)
        )
    ORDER BY m.documentid;
END;
$$;

-- ── sp_save_numbering (add p_fiscal_year_id) ─────────────────────────────────
DROP PROCEDURE IF EXISTS public.sp_save_numbering CASCADE;

CREATE OR REPLACE PROCEDURE sp_save_numbering(
    IN p_org_id           UUID,
    IN p_documentid       INTEGER,
    IN p_prefix           TEXT,
    IN p_seedvalue        TEXT,
    IN p_incrementvalue   INTEGER,
    IN p_isbranchwise     BOOLEAN,
    IN p_business_unit_id UUID    DEFAULT NULL,
    IN p_menu_id          BIGINT  DEFAULT NULL,
    IN p_branch_id        UUID    DEFAULT NULL,
    IN p_fiscal_year_id   UUID    DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_document     TEXT;
    v_meta_menu_id BIGINT := NULL;
BEGIN
    SELECT document INTO v_document
    FROM public.numberings_meta
    WHERE documentid = p_documentid;

    IF p_menu_id IS NULL THEN
        BEGIN
            EXECUTE 'SELECT menu_id FROM public.numberings_meta WHERE documentid = $1'
                INTO v_meta_menu_id
                USING p_documentid;
            p_menu_id := v_meta_menu_id;
        EXCEPTION WHEN undefined_column THEN
            NULL;
        END;
    END IF;

    IF p_business_unit_id IS NOT NULL AND p_branch_id IS NOT NULL THEN
        IF EXISTS (
            SELECT 1 FROM public.numberings
            WHERE org_id = p_org_id
              AND documentid = p_documentid
              AND business_unit_id = p_business_unit_id
              AND branch_id = p_branch_id
              AND (
                  (p_fiscal_year_id IS NOT NULL AND fiscal_year_id = p_fiscal_year_id)
                  OR (p_fiscal_year_id IS NULL AND fiscal_year_id IS NULL)
              )
        ) THEN
            UPDATE public.numberings SET
                prefix           = p_prefix,
                seedvalue        = p_seedvalue,
                incrementvalue   = p_incrementvalue,
                isbranchwise     = p_isbranchwise,
                menu_id          = COALESCE(p_menu_id, menu_id)
            WHERE org_id = p_org_id
              AND documentid = p_documentid
              AND business_unit_id = p_business_unit_id
              AND branch_id = p_branch_id
              AND (
                  (p_fiscal_year_id IS NOT NULL AND fiscal_year_id = p_fiscal_year_id)
                  OR (p_fiscal_year_id IS NULL AND fiscal_year_id IS NULL)
              );
        ELSE
            INSERT INTO public.numberings
                (org_id, documentid, document, prefix, seedvalue, incrementvalue, isbranchwise, business_unit_id, branch_id, menu_id, fiscal_year_id)
            VALUES
                (p_org_id, p_documentid, v_document, p_prefix, p_seedvalue, p_incrementvalue, p_isbranchwise, p_business_unit_id, p_branch_id, p_menu_id, p_fiscal_year_id);
        END IF;

    ELSIF p_business_unit_id IS NOT NULL THEN
        IF EXISTS (
            SELECT 1 FROM public.numberings
            WHERE org_id = p_org_id
              AND documentid = p_documentid
              AND business_unit_id = p_business_unit_id
              AND branch_id IS NULL
              AND (
                  (p_fiscal_year_id IS NOT NULL AND fiscal_year_id = p_fiscal_year_id)
                  OR (p_fiscal_year_id IS NULL AND fiscal_year_id IS NULL)
              )
        ) THEN
            UPDATE public.numberings SET
                prefix           = p_prefix,
                seedvalue        = p_seedvalue,
                incrementvalue   = p_incrementvalue,
                isbranchwise     = p_isbranchwise,
                menu_id          = COALESCE(p_menu_id, menu_id)
            WHERE org_id = p_org_id
              AND documentid = p_documentid
              AND business_unit_id = p_business_unit_id
              AND branch_id IS NULL
              AND (
                  (p_fiscal_year_id IS NOT NULL AND fiscal_year_id = p_fiscal_year_id)
                  OR (p_fiscal_year_id IS NULL AND fiscal_year_id IS NULL)
              );
        ELSE
            INSERT INTO public.numberings
                (org_id, documentid, document, prefix, seedvalue, incrementvalue, isbranchwise, business_unit_id, branch_id, menu_id, fiscal_year_id)
            VALUES
                (p_org_id, p_documentid, v_document, p_prefix, p_seedvalue, p_incrementvalue, p_isbranchwise, p_business_unit_id, NULL, p_menu_id, p_fiscal_year_id);
        END IF;

    ELSE
        IF EXISTS (
            SELECT 1 FROM public.numberings
            WHERE org_id = p_org_id
              AND documentid = p_documentid
              AND business_unit_id IS NULL
              AND (
                  (p_fiscal_year_id IS NOT NULL AND fiscal_year_id = p_fiscal_year_id)
                  OR (p_fiscal_year_id IS NULL AND fiscal_year_id IS NULL)
              )
        ) THEN
            UPDATE public.numberings SET
                prefix           = p_prefix,
                seedvalue        = p_seedvalue,
                incrementvalue   = p_incrementvalue,
                isbranchwise     = p_isbranchwise,
                menu_id          = COALESCE(p_menu_id, menu_id)
            WHERE org_id = p_org_id
              AND documentid = p_documentid
              AND business_unit_id IS NULL
              AND (
                  (p_fiscal_year_id IS NOT NULL AND fiscal_year_id = p_fiscal_year_id)
                  OR (p_fiscal_year_id IS NULL AND fiscal_year_id IS NULL)
              );
        ELSE
            INSERT INTO public.numberings
                (org_id, documentid, document, prefix, seedvalue, incrementvalue, isbranchwise, business_unit_id, branch_id, menu_id, fiscal_year_id)
            VALUES
                (p_org_id, p_documentid, v_document, p_prefix, p_seedvalue, p_incrementvalue, p_isbranchwise, NULL, NULL, p_menu_id, p_fiscal_year_id);
        END IF;
    END IF;
END;
$$;

-- ── sp_create_purchase_requisition (add p_fiscal_year_id) ─────────────────────
DROP FUNCTION IF EXISTS sp_create_purchase_requisition CASCADE;

CREATE OR REPLACE FUNCTION sp_create_purchase_requisition(
  p_requested_by TEXT,
  p_department TEXT,
  p_cost_center TEXT,
  p_items JSONB,
  p_date DATE DEFAULT NULL,
  p_priority TEXT DEFAULT 'Medium',
  p_pr_number TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_org_id UUID DEFAULT NULL,
  p_business_unit_id UUID DEFAULT NULL,
  p_created_by TEXT DEFAULT 'system',
  p_fiscal_year_id UUID DEFAULT NULL
)
RETURNS TABLE (
  pr_id INT,
  pr_number TEXT,
  requested_by TEXT,
  department TEXT,
  cost_center TEXT,
  date DATE,
  priority TEXT,
  status TEXT,
  total_amount NUMERIC,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE,
  org_id UUID,
  business_unit_id UUID,
  fiscal_year_id UUID
) AS $$
DECLARE
  v_pr_id INT;
  v_pr_number TEXT;
  v_total_amount NUMERIC(14,2) := 0;
  v_item JSONB;
  v_quantity NUMERIC;
  v_estimated_price NUMERIC;
  v_item_total NUMERIC;
  v_date DATE;
BEGIN
  v_pr_number := COALESCE(p_pr_number, 'PR-' || TO_CHAR(COALESCE(p_date, CURRENT_DATE), 'YY') || '-' || LPAD(nextval('pr_number_seq')::TEXT, 5, '0'));
  v_date := COALESCE(p_date, CURRENT_DATE);

  IF p_requested_by IS NULL OR TRIM(p_requested_by) = '' THEN
    RAISE EXCEPTION 'Requested By is required';
  END IF;
  IF p_department IS NULL OR TRIM(p_department) = '' THEN
    RAISE EXCEPTION 'Department is required';
  END IF;
  IF p_cost_center IS NULL OR TRIM(p_cost_center) = '' THEN
    RAISE EXCEPTION 'Cost Center is required';
  END IF;
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one item is required';
  END IF;

  IF EXISTS (
    SELECT 1 FROM purchase_requisition pr
    WHERE pr.pr_number = v_pr_number
      AND pr.business_unit_id = p_business_unit_id
      AND pr.org_id = p_org_id
  ) THEN
    RAISE EXCEPTION 'PR Number % already exists for this business unit', v_pr_number;
  END IF;

  INSERT INTO purchase_requisition (
    pr_number, requested_by, department, cost_center, date, priority, status,
    total_amount, notes, org_id, business_unit_id, fiscal_year_id, created_at
  ) VALUES (
    v_pr_number, TRIM(p_requested_by), TRIM(p_department), TRIM(p_cost_center),
    v_date, p_priority, 'Pending', 0, p_notes, p_org_id, p_business_unit_id,
    p_fiscal_year_id, NOW()
  ) RETURNING id INTO v_pr_id;

  FOR v_item IN SELECT jsonb_array_elements(p_items)
  LOOP
    v_quantity := (v_item->>'quantity')::NUMERIC;
    v_estimated_price := COALESCE((v_item->>'estimatedPrice')::NUMERIC, 0);
    v_item_total := v_quantity * v_estimated_price;
    v_total_amount := v_total_amount + v_item_total;

    INSERT INTO purchase_requisition_item (
      requisition_id, product_id, product_name, product_code, description,
      quantity, uom, estimated_price, created_at
    ) VALUES (
      v_pr_id,
      NULLIF(TRIM(v_item->>'productId'), '')::UUID,
      NULLIF(TRIM(v_item->>'productName'), ''),
      NULLIF(TRIM(v_item->>'productCode'), ''),
      TRIM(v_item->>'description'),
      v_quantity,
      TRIM(v_item->>'uom'),
      v_estimated_price,
      NOW()
    );
  END LOOP;

  UPDATE purchase_requisition SET total_amount = v_total_amount WHERE id = v_pr_id;

  RETURN QUERY
  SELECT
    v_pr_id, v_pr_number, TRIM(p_requested_by), TRIM(p_department), TRIM(p_cost_center),
    v_date, p_priority, 'Pending'::TEXT, v_total_amount, p_notes,
    NOW(), p_org_id, p_business_unit_id, p_fiscal_year_id;
END;
$$ LANGUAGE plpgsql;

-- ── sp_list_purchase_requisitions (add p_fiscal_year_id filter) ───────────────
DROP FUNCTION IF EXISTS public.sp_list_purchase_requisitions(uuid, uuid, text, text, integer, integer);
DROP FUNCTION IF EXISTS public.sp_list_purchase_requisitions(uuid, uuid, text, text, integer, integer, uuid);

CREATE OR REPLACE FUNCTION public.sp_list_purchase_requisitions(
  p_org_id uuid,
  p_business_unit_id uuid,
  p_status text DEFAULT NULL::text,
  p_priority text DEFAULT NULL::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_fiscal_year_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(
  pr_id integer,
  pr_number text,
  requested_by text,
  department text,
  cost_center text,
  date date,
  priority text,
  status text,
  total_amount numeric,
  created_at timestamp with time zone,
  org_id uuid,
  business_unit_id uuid,
  fiscal_year_id uuid
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  IF p_org_id IS NULL THEN
    RAISE EXCEPTION 'org_id is required';
  END IF;

  IF p_business_unit_id IS NULL THEN
    RAISE EXCEPTION 'business_unit_id is required';
  END IF;

  RETURN QUERY
  SELECT
    pr.id::INT,
    pr.pr_number,
    pr.requested_by,
    pr.department,
    pr.cost_center,
    pr.date,
    pr.priority,
    pr.status,
    pr.total_amount,
    pr.created_at,
    pr.org_id,
    pr.business_unit_id,
    pr.fiscal_year_id
  FROM purchase_requisition pr
  WHERE pr.org_id = p_org_id
    AND pr.business_unit_id = p_business_unit_id
    AND (p_status IS NULL OR pr.status = p_status)
    AND (p_priority IS NULL OR pr.priority = p_priority)
    AND (p_fiscal_year_id IS NULL OR pr.fiscal_year_id = p_fiscal_year_id)
  ORDER BY pr.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$BODY$;
