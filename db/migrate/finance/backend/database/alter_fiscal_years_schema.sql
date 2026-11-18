/**
 * File: backend/database/alter_fiscal_years_schema.sql
 * Purpose: ALTER commands to add new columns to fiscal_years and accounting_periods tables
 * Note: Using ALTER instead of DROP/CREATE to preserve foreign key references
 */

-------------------------------------------------------------------------------
-- 1. ALTER fiscal_years TABLE - Add business unit tracking columns
-------------------------------------------------------------------------------

-- Add business_unit_id column
ALTER TABLE fiscal_years
ADD COLUMN IF NOT EXISTS business_unit_id UUID;

-- Add business_unit_name column
ALTER TABLE fiscal_years
ADD COLUMN IF NOT EXISTS business_unit_name VARCHAR(255);

-- Add created_by column (UUID reference to user)
ALTER TABLE fiscal_years
ADD COLUMN IF NOT EXISTS created_by UUID;

-- Add updated_by column (UUID reference to user)
ALTER TABLE fiscal_years
ADD COLUMN IF NOT EXISTS updated_by UUID;

-- Add updated_at column with default CURRENT_TIMESTAMP
ALTER TABLE fiscal_years
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- Verify created_at exists and has proper default
ALTER TABLE fiscal_years
ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;

-------------------------------------------------------------------------------
-- 2. ALTER accounting_periods TABLE - Add CHECK constraint for status
-------------------------------------------------------------------------------

-- Drop existing CHECK constraint if it exists (PostgreSQL allows this)
ALTER TABLE accounting_periods
DROP CONSTRAINT IF EXISTS accounting_periods_status_check;

-- Add new CHECK constraint for status (Open or Locked only)
ALTER TABLE accounting_periods
ADD CONSTRAINT accounting_periods_status_check 
CHECK (status IN ('Open', 'Locked'));

-- Update any existing 'Closed' status values to 'Open' (optional, for data cleanup)
UPDATE accounting_periods
SET status = 'Open'
WHERE status NOT IN ('Open', 'Locked');

-------------------------------------------------------------------------------
-- 3. Create indexes for better performance
-------------------------------------------------------------------------------

-- Index on fiscal_years.org_id
CREATE INDEX IF NOT EXISTS idx_fiscal_years_org_id ON fiscal_years(org_id);

-- Index on fiscal_years business unit
CREATE INDEX IF NOT EXISTS idx_fiscal_years_business_unit_id ON fiscal_years(org_id, business_unit_id);

-- Index on fiscal_years.year_label
CREATE INDEX IF NOT EXISTS idx_fiscal_years_year_label ON fiscal_years(org_id, year_label);

-- Index on accounting_periods.fiscal_year_id
CREATE INDEX IF NOT EXISTS idx_accounting_periods_fiscal_year_id ON accounting_periods(fiscal_year_id);

-- Index on accounting_periods.status
CREATE INDEX IF NOT EXISTS idx_accounting_periods_status ON accounting_periods(status);

-------------------------------------------------------------------------------
-- 4. Create or replace stored procedures
-------------------------------------------------------------------------------

-- DROP existing functions to recreate them with new columns
DROP FUNCTION IF EXISTS sp_create_fiscal_year CASCADE;
DROP FUNCTION IF EXISTS sp_update_fiscal_year CASCADE;
DROP FUNCTION IF EXISTS sp_list_fiscal_years CASCADE;
DROP FUNCTION IF EXISTS sp_get_fiscal_year CASCADE;
DROP FUNCTION IF EXISTS sp_create_accounting_period CASCADE;
DROP FUNCTION IF EXISTS sp_update_accounting_period CASCADE;

-------------------------------------------------------------------------------
-- CREATE FISCAL YEAR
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
-- UPDATE FISCAL YEAR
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
-- LIST FISCAL YEARS (by org)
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
-- GET FISCAL YEAR (with periods)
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
-- CREATE ACCOUNTING PERIOD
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
-- UPDATE ACCOUNTING PERIOD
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
-- Verify the schema changes
-------------------------------------------------------------------------------
SELECT 'ALTER TABLE commands completed successfully!' as status;

-- Show fiscal_years columns
\d fiscal_years

-- Show accounting_periods columns and constraints
\d accounting_periods
