/**
 * Monthly Profit Comparison saved worksheet — one row per (organization_id, business_unit_id).
 * Lines use report_section_master keyed by menus.menu_id (same pattern as ebitda_saved_report.sql).
 *
 * Section codes: REVENUE_DATA, COGS, OPERATING_EXPENSES
 * Default menu_code: MN013034 — add Analytics → Finance → Monthly Profit Comparison menu before seeding.
 *
 * Prerequisites: report_section_master, public.menus, organizations, business_units, chart_of_accounts.
 */

-- Section headings (requires menus.menu_code = MN013034)
INSERT INTO public.report_section_master (menu_id, section_code, name_en, sort_order)
SELECT m.menu_id, v.section_code, v.name_en, v.sort_order
FROM public.menus m
CROSS JOIN (
  VALUES
    ('REVENUE_DATA', 'Revenue', 1),
    ('COGS', 'COGS', 2),
    ('OPERATING_EXPENSES', 'Operating Expenses', 3)
) AS v(section_code, name_en, sort_order)
WHERE m.menu_code = 'MN013034'
ON CONFLICT (menu_id, section_code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Header
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_profit_saved_report (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL,
  business_unit_id   UUID NOT NULL,
  date_from          DATE,
  date_to            DATE,
  currency_code      VARCHAR(8),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT monthly_profit_saved_report_org_bu_uniq UNIQUE (organization_id, business_unit_id),
  CONSTRAINT monthly_profit_saved_report_org_fk
    FOREIGN KEY (organization_id) REFERENCES public.organizations (id) ON DELETE CASCADE,
  CONSTRAINT monthly_profit_saved_report_bu_fk
    FOREIGN KEY (business_unit_id) REFERENCES public.business_units (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_monthly_profit_saved_report_bu
  ON public.monthly_profit_saved_report (business_unit_id);

-- ---------------------------------------------------------------------------
-- Lines (accounts per section_master)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_profit_saved_line (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id         UUID NOT NULL REFERENCES public.monthly_profit_saved_report (id) ON DELETE CASCADE,
  section_master_id BIGINT NOT NULL REFERENCES public.report_section_master (id) ON DELETE RESTRICT,
  account_id        UUID,
  account_code      VARCHAR(64),
  account_name      VARCHAR(512),
  line_order        INT NOT NULL DEFAULT 0,
  CONSTRAINT monthly_profit_saved_line_account_fk
    FOREIGN KEY (account_id) REFERENCES public.chart_of_accounts (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_monthly_profit_saved_line_report
  ON public.monthly_profit_saved_line (report_id, section_master_id, line_order);

-- ---------------------------------------------------------------------------
-- Helper: month-wise net for one account (posted journals)
-- Sign matches General Ledger (debit - credit) for asset/liability/expense accounts.
-- Income accounts only are negated so P&L-style revenue displays positive (same as Profit & Loss report).
-- p_revenue_style is ignored when account_id is set; kept for API compatibility.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_account_amounts_by_month(
  p_account_id UUID,
  p_business_unit_id UUID,
  p_org_id UUID,
  p_date_from DATE,
  p_date_to DATE,
  p_revenue_style BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_result JSONB;
  v_account_type TEXT;
BEGIN
  IF p_account_id IS NULL OR p_business_unit_id IS NULL OR p_date_from IS NULL OR p_date_to IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT LOWER(TRIM(COALESCE(coa.account_type, '')))
  INTO v_account_type
  FROM public.chart_of_accounts coa
  WHERE coa.id = p_account_id
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'month_start', sub.month_start,
        'month_label', sub.month_label,
        'amount', sub.amount
      )
      ORDER BY sub.month_start
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM (
    SELECT
      DATE_TRUNC('month', je.transaction_date)::date AS month_start,
      TO_CHAR(DATE_TRUNC('month', je.transaction_date), 'Mon') AS month_label,
      ROUND(
        SUM(
          CASE
            WHEN v_account_type IN ('income', 'revenue') THEN
              -(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0))
            ELSE
              COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0)
          END
        )::numeric,
        4
      ) AS amount
    FROM journal_entry_lines jel
    INNER JOIN journal_entries je ON je.id = jel.journal_id
    WHERE jel.account_id = p_account_id
      AND je.business_unit_id = p_business_unit_id
      AND (p_org_id IS NULL OR je.org_id = p_org_id)
      AND LOWER(COALESCE(je.status, '')) = 'posted'
      AND je.transaction_date >= p_date_from
      AND je.transaction_date <= p_date_to
    GROUP BY DATE_TRUNC('month', je.transaction_date)
  ) sub;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

-- ---------------------------------------------------------------------------
-- Helper: auto taxes from expense accounts (name/code heuristics)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_monthly_profit_taxes_by_month(
  p_organization_id UUID,
  p_business_unit_id UUID,
  p_date_from DATE,
  p_date_to DATE
)
RETURNS JSONB
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'month_start', sub.month_start,
        'month_label', sub.month_label,
        'amount', sub.amount
      )
      ORDER BY sub.month_start
    ),
    '[]'::jsonb
  )
  FROM (
    SELECT
      DATE_TRUNC('month', je.transaction_date)::date AS month_start,
      TO_CHAR(DATE_TRUNC('month', je.transaction_date), 'Mon') AS month_label,
      ROUND(
        SUM(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0))::numeric,
        4
      ) AS amount
    FROM journal_entry_lines jel
    INNER JOIN journal_entries je ON je.id = jel.journal_id
    INNER JOIN chart_of_accounts coa ON coa.id = jel.account_id
    WHERE je.org_id = p_organization_id
      AND je.business_unit_id = p_business_unit_id
      AND LOWER(COALESCE(je.status, '')) = 'posted'
      AND coa.is_group = FALSE
      AND je.transaction_date >= p_date_from
      AND je.transaction_date <= p_date_to
      AND LOWER(coa.account_type) IN ('expenses', 'expense')
      AND (
        LOWER(coa.name_en) LIKE '%tax%'
        OR LOWER(coa.code) LIKE '%tax%'
      )
    GROUP BY DATE_TRUNC('month', je.transaction_date)
  ) sub;
$$;

-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.fn_get_monthly_profit_saved_report(uuid, uuid);
DROP FUNCTION IF EXISTS public.fn_get_monthly_profit_saved_report(uuid, uuid, bigint);
DROP FUNCTION IF EXISTS public.fn_get_monthly_profit_saved_report(uuid, uuid, date, date, bigint);

CREATE OR REPLACE FUNCTION public.fn_get_monthly_profit_saved_report(
  p_organization_id UUID,
  p_business_unit_id UUID,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL,
  p_menu_id BIGINT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_report RECORD;
  v_lines JSONB := '[]'::jsonb;
  v_menu_id BIGINT;
  v_line RECORD;
  v_months JSONB;
  v_revenue_style BOOLEAN;
  v_elem JSONB;
  v_grid JSONB := '[]'::jsonb;
  v_taxes JSONB := '[]'::jsonb;
  v_month_keys TEXT[];
  v_ms DATE;
  v_me DATE;
  v_cur DATE;
  v_key TEXT;
  v_rev NUMERIC;
  v_cogs NUMERIC;
  v_opex NUMERIC;
  v_tax NUMERIC;
  v_net NUMERIC;
  v_margin NUMERIC;
  v_rev_map JSONB := '{}'::jsonb;
  v_cogs_map JSONB := '{}'::jsonb;
  v_opex_map JSONB := '{}'::jsonb;
  v_tax_map JSONB := '{}'::jsonb;
  v_sec_code TEXT;
  v_amt NUMERIC;
  v_rev_total NUMERIC := 0;
  v_cogs_total NUMERIC := 0;
  v_opex_total NUMERIC := 0;
BEGIN
  v_menu_id := p_menu_id;
  IF v_menu_id IS NULL THEN
    SELECT m.menu_id INTO v_menu_id
    FROM public.menus m
    WHERE m.menu_code = 'MN013034'
    LIMIT 1;
  END IF;

  SELECT
    r.id,
    r.organization_id,
    r.business_unit_id,
    r.date_from,
    r.date_to,
    r.currency_code,
    r.created_at,
    r.updated_at
  INTO v_report
  FROM public.monthly_profit_saved_report r
  WHERE r.organization_id = p_organization_id
    AND r.business_unit_id = p_business_unit_id
  LIMIT 1;

  v_ms := COALESCE(p_date_from, v_report.date_from);
  v_me := COALESCE(p_date_to, v_report.date_to);

  IF NOT FOUND THEN
    IF v_ms IS NOT NULL AND v_me IS NOT NULL THEN
      v_taxes := public.fn_monthly_profit_taxes_by_month(
        p_organization_id, p_business_unit_id, v_ms, v_me
      );
      FOR v_elem IN SELECT * FROM jsonb_array_elements(v_taxes)
      LOOP
        v_key := (v_elem->>'month_start');
        v_tax_map := v_tax_map || jsonb_build_object(v_key, COALESCE((v_elem->>'amount')::numeric, 0));
      END LOOP;

      v_cur := DATE_TRUNC('month', v_ms)::date;
      WHILE v_cur <= DATE_TRUNC('month', v_me)::date
      LOOP
        v_key := to_char(v_cur, 'YYYY-MM-DD');
        v_rev := 0;
        v_cogs := 0;
        v_opex := 0;
        v_tax := COALESCE((v_tax_map->>v_key)::numeric, 0);
        v_net := v_rev - (v_cogs + v_opex + v_tax);
        v_margin := 0;
        v_grid := v_grid || jsonb_build_array(
          jsonb_build_object(
            'month_start', v_key,
            'month', TO_CHAR(v_cur, 'Mon'),
            'revenue', v_rev,
            'cogs', v_cogs,
            'operating_expenses', v_opex,
            'taxes', v_tax,
            'net_profit', v_net,
            'profit_margin_pct', v_margin
          )
        );
        v_cur := (v_cur + INTERVAL '1 month')::date;
      END LOOP;
    END IF;

    RETURN jsonb_build_object(
      'found', FALSE,
      'lines', '[]'::jsonb,
      'grid', COALESCE(v_grid, '[]'::jsonb),
      'taxes_by_month', COALESCE(v_taxes, '[]'::jsonb)
    );
  END IF;

  IF v_menu_id IS NOT NULL THEN
    FOR v_line IN
      SELECT
        l.id AS line_id,
        l.account_id,
        l.account_code,
        l.account_name,
        l.line_order,
        s.section_code,
        s.sort_order AS section_sort
      FROM public.monthly_profit_saved_line l
      INNER JOIN public.report_section_master s ON s.id = l.section_master_id
      WHERE l.report_id = v_report.id
        AND s.menu_id = v_menu_id
        AND l.account_id IS NOT NULL
      ORDER BY s.sort_order, l.line_order, l.id
    LOOP
      v_sec_code := UPPER(v_line.section_code);
      v_months := '[]'::jsonb;
      IF v_ms IS NOT NULL AND v_me IS NOT NULL THEN
        v_months := public.fn_account_amounts_by_month(
          v_line.account_id,
          p_business_unit_id,
          p_organization_id,
          v_ms,
          v_me,
          FALSE
        );
      END IF;

      v_amt := COALESCE((
        SELECT SUM((m->>'amount')::numeric)
        FROM jsonb_array_elements(v_months) m
      ), 0);

      v_lines := v_lines || jsonb_build_array(
        jsonb_build_object(
          'section_code', v_line.section_code,
          'account_id', v_line.account_id,
          'account_code', v_line.account_code,
          'account_name', v_line.account_name,
          'line_order', v_line.line_order,
          'month_amounts', v_months,
          'period_total', v_amt
        )
      );

      IF v_sec_code = 'REVENUE_DATA' THEN
        v_rev_total := v_rev_total + v_amt;
      ELSIF v_sec_code = 'COGS' THEN
        v_cogs_total := v_cogs_total + v_amt;
      ELSIF v_sec_code = 'OPERATING_EXPENSES' THEN
        v_opex_total := v_opex_total + v_amt;
      END IF;

      IF v_ms IS NOT NULL AND v_me IS NOT NULL THEN
        FOR v_elem IN SELECT * FROM jsonb_array_elements(v_months)
        LOOP
          v_key := v_elem->>'month_start';
          v_amt := COALESCE((v_elem->>'amount')::numeric, 0);
          IF v_sec_code = 'REVENUE_DATA' THEN
            v_rev_map := v_rev_map || jsonb_build_object(
              v_key, COALESCE((v_rev_map->>v_key)::numeric, 0) + v_amt
            );
          ELSIF v_sec_code = 'COGS' THEN
            v_cogs_map := v_cogs_map || jsonb_build_object(
              v_key, COALESCE((v_cogs_map->>v_key)::numeric, 0) + v_amt
            );
          ELSIF v_sec_code = 'OPERATING_EXPENSES' THEN
            v_opex_map := v_opex_map || jsonb_build_object(
              v_key, COALESCE((v_opex_map->>v_key)::numeric, 0) + v_amt
            );
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END IF;

  IF v_ms IS NOT NULL AND v_me IS NOT NULL THEN
    v_taxes := public.fn_monthly_profit_taxes_by_month(
      p_organization_id, p_business_unit_id, v_ms, v_me
    );
    FOR v_elem IN SELECT * FROM jsonb_array_elements(v_taxes)
    LOOP
      v_key := v_elem->>'month_start';
      v_tax_map := v_tax_map || jsonb_build_object(
        v_key, COALESCE((v_elem->>'amount')::numeric, 0)
      );
    END LOOP;

    v_cur := DATE_TRUNC('month', v_ms)::date;
    WHILE v_cur <= DATE_TRUNC('month', v_me)::date
    LOOP
      v_key := to_char(v_cur, 'YYYY-MM-DD');
      v_rev := COALESCE((v_rev_map->>v_key)::numeric, 0);
      v_cogs := COALESCE((v_cogs_map->>v_key)::numeric, 0);
      v_opex := COALESCE((v_opex_map->>v_key)::numeric, 0);
      v_tax := COALESCE((v_tax_map->>v_key)::numeric, 0);
      v_net := v_rev - (v_cogs + v_opex + v_tax);
      v_margin := CASE WHEN v_rev <> 0 THEN (v_net / v_rev) * 100 ELSE 0 END;

      v_grid := v_grid || jsonb_build_array(
        jsonb_build_object(
          'month_start', v_key,
          'month', TO_CHAR(v_cur, 'Mon'),
          'revenue', v_rev,
          'cogs', v_cogs,
          'operating_expenses', v_opex,
          'taxes', v_tax,
          'net_profit', v_net,
          'profit_margin_pct', ROUND(v_margin::numeric, 2)
        )
      );
      v_cur := (v_cur + INTERVAL '1 month')::date;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'found', TRUE,
    'report', jsonb_build_object(
      'id', v_report.id,
      'organization_id', v_report.organization_id,
      'business_unit_id', v_report.business_unit_id,
      'date_from', v_ms,
      'date_to', v_me,
      'currency_code', v_report.currency_code,
      'created_at', v_report.created_at,
      'updated_at', v_report.updated_at
    ),
    'lines', v_lines,
    'grid', v_grid,
    'taxes_by_month', COALESCE(v_taxes, '[]'::jsonb),
    'section_totals', jsonb_build_object(
      'REVENUE_DATA', v_rev_total,
      'COGS', v_cogs_total,
      'OPERATING_EXPENSES', v_opex_total
    )
  );
END;
$$;

-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_upsert_monthly_profit_saved_report(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_org_id       UUID := NULLIF(TRIM(p_payload->>'organization_id'), '')::UUID;
  v_bu_id        UUID := NULLIF(TRIM(p_payload->>'business_unit_id'), '')::UUID;
  v_date_from    DATE := NULLIF(TRIM(p_payload->>'date_from'), '')::DATE;
  v_date_to      DATE := NULLIF(TRIM(p_payload->>'date_to'), '')::DATE;
  v_currency     VARCHAR(8) := NULLIF(LEFT(TRIM(p_payload->>'currency_code'), 8), '');
  v_report_id    UUID;
  v_elem         JSONB;
  v_section_code VARCHAR(64);
  v_menu_id      BIGINT;
  v_line_menu_id BIGINT;
  v_section_id   BIGINT;
  v_account_id   UUID;
  v_line_order   INT := 0;
BEGIN
  IF v_org_id IS NULL OR v_bu_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'message', 'organization_id and business_unit_id are required'
    );
  END IF;

  v_menu_id := NULLIF(TRIM(COALESCE(p_payload->>'menu_id', '')), '')::BIGINT;
  IF v_menu_id IS NULL AND NULLIF(TRIM(COALESCE(p_payload->>'menu_code', '')), '') IS NOT NULL THEN
    SELECT m.menu_id INTO v_menu_id
    FROM public.menus m
    WHERE m.menu_code = TRIM(p_payload->>'menu_code')
    LIMIT 1;
  END IF;
  IF v_menu_id IS NULL THEN
    SELECT m.menu_id INTO v_menu_id
    FROM public.menus m
    WHERE m.menu_code = 'MN013034'
    LIMIT 1;
  END IF;
  IF v_menu_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'message', 'menu_id / menu_code not resolved; add menus row for Monthly Profit (MN013034)'
    );
  END IF;

  INSERT INTO public.monthly_profit_saved_report (
    organization_id,
    business_unit_id,
    date_from,
    date_to,
    currency_code,
    updated_at
  )
  VALUES (v_org_id, v_bu_id, v_date_from, v_date_to, v_currency, NOW())
  ON CONFLICT (organization_id, business_unit_id)
  DO UPDATE SET
    date_from = COALESCE(EXCLUDED.date_from, monthly_profit_saved_report.date_from),
    date_to = COALESCE(EXCLUDED.date_to, monthly_profit_saved_report.date_to),
    currency_code = COALESCE(EXCLUDED.currency_code, monthly_profit_saved_report.currency_code),
    updated_at = NOW()
  RETURNING id INTO v_report_id;

  DELETE FROM public.monthly_profit_saved_line WHERE report_id = v_report_id;

  FOR v_elem IN
    SELECT * FROM jsonb_array_elements(COALESCE(p_payload->'lines', '[]'::jsonb))
  LOOP
    v_section_code := UPPER(TRIM(COALESCE(v_elem->>'section_code', '')));

    v_line_menu_id := NULLIF(TRIM(COALESCE(v_elem->>'menu_id', '')), '')::BIGINT;
    IF v_line_menu_id IS NULL AND NULLIF(TRIM(COALESCE(v_elem->>'menu_code', '')), '') IS NOT NULL THEN
      SELECT m.menu_id INTO v_line_menu_id
      FROM public.menus m
      WHERE m.menu_code = TRIM(v_elem->>'menu_code')
      LIMIT 1;
    END IF;
    IF v_line_menu_id IS NULL THEN
      v_line_menu_id := v_menu_id;
    END IF;

    SELECT s.id INTO v_section_id
    FROM public.report_section_master s
    WHERE s.menu_id = v_line_menu_id
      AND UPPER(s.section_code) = v_section_code
      AND s.is_active = TRUE
    LIMIT 1;

    IF v_section_id IS NULL THEN
      CONTINUE;
    END IF;

    v_account_id := NULLIF(TRIM(COALESCE(v_elem->>'account_id', '')), '')::UUID;
    v_line_order := COALESCE((v_elem->>'line_order')::INT, 0);

    IF v_account_id IS NULL THEN
      CONTINUE;
    END IF;

    INSERT INTO public.monthly_profit_saved_line (
      report_id,
      section_master_id,
      account_id,
      account_code,
      account_name,
      line_order
    )
    VALUES (
      v_report_id,
      v_section_id,
      v_account_id,
      LEFT(TRIM(COALESCE(v_elem->>'account_code', '')), 64),
      LEFT(TRIM(COALESCE(v_elem->>'account_name', '')), 512),
      v_line_order
    );
  END LOOP;

  RETURN jsonb_build_object(
    'success', TRUE,
    'report_id', v_report_id,
    'message', 'Monthly profit comparison saved'
  );
END;
$$;

COMMENT ON TABLE public.monthly_profit_saved_report IS 'One saved Monthly Profit worksheet per organization + business unit.';
COMMENT ON TABLE public.monthly_profit_saved_line IS 'Account lines per report_section_master; replaced on each upsert.';
COMMENT ON FUNCTION public.fn_get_monthly_profit_saved_report(UUID, UUID, DATE, DATE, BIGINT) IS 'Saved header + lines with month_amounts and computed grid.';
COMMENT ON FUNCTION public.fn_upsert_monthly_profit_saved_report(JSONB) IS 'Upserts header and replaces all account lines.';
