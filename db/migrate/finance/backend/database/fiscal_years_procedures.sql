/**
 * File: backend/database/fiscal_years_procedures.sql
 * Purpose: Stored procedures for Fiscal Years and Accounting Periods management
 * 
 * Procedures:
 * - sp_create_fiscal_year
 * - sp_update_fiscal_year
 * - sp_delete_fiscal_year
 * - sp_list_fiscal_years
 * - sp_get_fiscal_year
 * - sp_create_accounting_period
 * - sp_update_accounting_period
 * - sp_delete_accounting_period
 * - sp_list_accounting_periods
 */

-------------------------------------------------------------------------------
-- 1. CREATE FISCAL YEAR
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_create_fiscal_year(
    p_org_id UUID,
    p_year_label VARCHAR,
    p_start_date DATE,
    p_end_date DATE,
    p_business_unit_id UUID DEFAULT NULL,
    p_business_unit_name VARCHAR DEFAULT NULL,
    p_created_by UUID DEFAULT NULL,
    p_is_closed BOOLEAN DEFAULT FALSE
)
RETURNS TABLE(
    id UUID,
    org_id UUID,
    business_unit_id UUID,
    business_unit_name VARCHAR,
    year_label VARCHAR,
    start_date DATE,
    end_date DATE,
    is_closed BOOLEAN,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    -- Insert and immediately return the new row
    RETURN QUERY
    WITH inserted_row AS (
        INSERT INTO fiscal_years (org_id, business_unit_id, business_unit_name, year_label, start_date, end_date, is_closed, created_by, updated_by, created_at, updated_at)
        VALUES (p_org_id, p_business_unit_id, p_business_unit_name, p_year_label, p_start_date, p_end_date, p_is_closed, p_created_by, p_created_by, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING fiscal_years.id, fiscal_years.org_id, fiscal_years.business_unit_id, fiscal_years.business_unit_name,
                  fiscal_years.year_label, fiscal_years.start_date, fiscal_years.end_date, fiscal_years.is_closed, 
                  fiscal_years.created_by, fiscal_years.created_at, fiscal_years.updated_by, fiscal_years.updated_at
    )
    SELECT * FROM inserted_row;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 2. UPDATE FISCAL YEAR
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_update_fiscal_year(
    p_id UUID,
    p_year_label VARCHAR DEFAULT NULL,
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL,
    p_business_unit_id UUID DEFAULT NULL,
    p_business_unit_name VARCHAR DEFAULT NULL,
    p_is_closed BOOLEAN DEFAULT NULL,
    p_updated_by UUID DEFAULT NULL,
    p_updated_at TIMESTAMP DEFAULT NULL
)
RETURNS TABLE(
    id UUID,
    org_id UUID,
    business_unit_id UUID,
    business_unit_name VARCHAR,
    year_label VARCHAR,
    start_date DATE,
    end_date DATE,
    is_closed BOOLEAN,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    -- Update and immediately return the updated row
    RETURN QUERY
    WITH updated_row AS (
        UPDATE fiscal_years
        SET 
            year_label = COALESCE(p_year_label, year_label),
            start_date = COALESCE(p_start_date, start_date),
            end_date = COALESCE(p_end_date, end_date),
            business_unit_id = COALESCE(p_business_unit_id, business_unit_id),
            business_unit_name = COALESCE(p_business_unit_name, business_unit_name),
            is_closed = COALESCE(p_is_closed, is_closed),
            updated_by = COALESCE(p_updated_by, updated_by),
            updated_at = COALESCE(p_updated_at::TIMESTAMP WITH TIME ZONE, CURRENT_TIMESTAMP)
        WHERE fiscal_years.id = p_id
        RETURNING fiscal_years.id, fiscal_years.org_id, fiscal_years.business_unit_id, fiscal_years.business_unit_name,
                  fiscal_years.year_label, fiscal_years.start_date, fiscal_years.end_date, fiscal_years.is_closed, 
                  fiscal_years.created_by, fiscal_years.created_at, fiscal_years.updated_by, fiscal_years.updated_at
    )
    SELECT * FROM updated_row;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 3. DELETE FISCAL YEAR
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_delete_fiscal_year(p_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_count INT;
BEGIN
    DELETE FROM fiscal_years WHERE id = p_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count > 0;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 4. LIST FISCAL YEARS (by org)
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_list_fiscal_years(p_org_id UUID)
RETURNS TABLE(
    id UUID,
    org_id UUID,
    business_unit_id UUID,
    business_unit_name VARCHAR,
    year_label VARCHAR,
    start_date DATE,
    end_date DATE,
    is_closed BOOLEAN,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE,
    period_count INT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        fy.id,
        fy.org_id,
        fy.business_unit_id,
        fy.business_unit_name,
        fy.year_label,
        fy.start_date,
        fy.end_date,
        fy.is_closed,
        fy.created_by,
        fy.created_at,
        fy.updated_by,
        fy.updated_at,
        COUNT(ap.id)::INT AS period_count
    FROM fiscal_years fy
    LEFT JOIN accounting_periods ap ON ap.fiscal_year_id = fy.id
    WHERE fy.org_id = p_org_id
    GROUP BY fy.id, fy.org_id, fy.business_unit_id, fy.business_unit_name, fy.year_label, 
             fy.start_date, fy.end_date, fy.is_closed, fy.created_by, fy.created_at, 
             fy.updated_by, fy.updated_at
    ORDER BY fy.start_date DESC;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 5. GET FISCAL YEAR (with periods)
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_get_fiscal_year(p_id UUID)
RETURNS TABLE(
    id UUID,
    org_id UUID,
    business_unit_id UUID,
    business_unit_name VARCHAR,
    year_label VARCHAR,
    start_date DATE,
    end_date DATE,
    is_closed BOOLEAN,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE,
    periods JSON
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        fy.id,
        fy.org_id,
        fy.business_unit_id,
        fy.business_unit_name,
        fy.year_label,
        fy.start_date,
        fy.end_date,
        fy.is_closed,
        fy.created_by,
        fy.created_at,
        fy.updated_by,
        fy.updated_at,
        COALESCE(
            json_agg(
                json_build_object(
                    'id', ap.id,
                    'period_name', ap.period_name,
                    'start_date', ap.start_date,
                    'end_date', ap.end_date,
                    'status', ap.status
                )
                ORDER BY ap.start_date
            ) FILTER (WHERE ap.id IS NOT NULL),
            '[]'::json
        ) AS periods
    FROM fiscal_years fy
    LEFT JOIN accounting_periods ap ON ap.fiscal_year_id = fy.id
    WHERE fy.id = p_id
    GROUP BY fy.id, fy.org_id, fy.business_unit_id, fy.business_unit_name, fy.year_label, 
             fy.start_date, fy.end_date, fy.is_closed, fy.created_by, fy.created_at, 
             fy.updated_by, fy.updated_at;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 6. CREATE ACCOUNTING PERIOD
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_create_accounting_period(
    p_fiscal_year_id UUID,
    p_period_name VARCHAR,
    p_start_date DATE,
    p_end_date DATE,
    p_status VARCHAR DEFAULT 'Open'
)
RETURNS TABLE(
    id UUID,
    fiscal_year_id UUID,
    period_name VARCHAR,
    start_date DATE,
    end_date DATE,
    status VARCHAR
) AS $$
BEGIN
    -- Validate status
    IF p_status NOT IN ('Open', 'Locked') THEN
        RAISE EXCEPTION 'Invalid status. Must be either "Open" or "Locked"';
    END IF;
    
    -- Insert and immediately return the new row
    RETURN QUERY
    WITH inserted_period AS (
        INSERT INTO accounting_periods (fiscal_year_id, period_name, start_date, end_date, status)
        VALUES (p_fiscal_year_id, p_period_name, p_start_date, p_end_date, p_status)
        RETURNING accounting_periods.id, accounting_periods.fiscal_year_id, accounting_periods.period_name,
                  accounting_periods.start_date, accounting_periods.end_date, accounting_periods.status
    )
    SELECT * FROM inserted_period;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 7. UPDATE ACCOUNTING PERIOD
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_update_accounting_period(
    p_id UUID,
    p_period_name VARCHAR DEFAULT NULL,
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL,
    p_status VARCHAR DEFAULT NULL
)
RETURNS TABLE(
    id UUID,
    fiscal_year_id UUID,
    period_name VARCHAR,
    start_date DATE,
    end_date DATE,
    status VARCHAR
) AS $$
BEGIN
    -- Validate status if provided
    IF p_status IS NOT NULL AND p_status NOT IN ('Open', 'Locked') THEN
        RAISE EXCEPTION 'Invalid status. Must be either "Open" or "Locked"';
    END IF;
    
    -- Update and immediately return the updated row
    RETURN QUERY
    WITH updated_period AS (
        UPDATE accounting_periods
        SET 
            period_name = COALESCE(p_period_name, period_name),
            start_date = COALESCE(p_start_date, start_date),
            end_date = COALESCE(p_end_date, end_date),
            status = COALESCE(p_status, status)
        WHERE accounting_periods.id = p_id
        RETURNING accounting_periods.id, accounting_periods.fiscal_year_id, accounting_periods.period_name,
                  accounting_periods.start_date, accounting_periods.end_date, accounting_periods.status
    )
    SELECT * FROM updated_period;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 8. DELETE ACCOUNTING PERIOD
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_delete_accounting_period(p_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_count INT;
BEGIN
    DELETE FROM accounting_periods WHERE id = p_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count > 0;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 9. LIST ACCOUNTING PERIODS (by fiscal year)
-------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sp_list_accounting_periods(p_fiscal_year_id UUID)
RETURNS TABLE(
    id UUID,
    fiscal_year_id UUID,
    period_name VARCHAR,
    start_date DATE,
    end_date DATE,
    status VARCHAR
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ap.id,
        ap.fiscal_year_id,
        ap.period_name,
        ap.start_date,
        ap.end_date,
        ap.status
    FROM accounting_periods ap
    WHERE ap.fiscal_year_id = p_fiscal_year_id
    ORDER BY ap.start_date;
END;
$$ LANGUAGE plpgsql;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_fiscal_years_org_id ON fiscal_years(org_id);
CREATE INDEX IF NOT EXISTS idx_fiscal_years_business_unit_id ON fiscal_years(org_id, business_unit_id);
CREATE INDEX IF NOT EXISTS idx_fiscal_years_year_label ON fiscal_years(org_id, year_label);
CREATE INDEX IF NOT EXISTS idx_accounting_periods_fiscal_year_id ON accounting_periods(fiscal_year_id);
CREATE INDEX IF NOT EXISTS idx_accounting_periods_status ON accounting_periods(status);

SELECT 'Fiscal Years procedures created successfully!' as status;
