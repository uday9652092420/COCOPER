/**
 * File: backend/database/payment_terms_schema.sql
 * Purpose: SQL schema for payment terms master table
 * Date: January 13, 2026
 */

-- Create payment_terms table
CREATE TABLE IF NOT EXISTS payment_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  total_days INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_payment_terms_code ON payment_terms (code);
CREATE INDEX IF NOT EXISTS idx_payment_terms_name ON payment_terms (name);

-- Drop existing functions if they exist
DROP FUNCTION IF EXISTS sp_get_all_payment_terms CASCADE;
DROP FUNCTION IF EXISTS sp_get_payment_term_by_id CASCADE;
DROP FUNCTION IF EXISTS sp_create_payment_term CASCADE;
DROP FUNCTION IF EXISTS sp_update_payment_term CASCADE;
DROP FUNCTION IF EXISTS sp_delete_payment_term CASCADE;

-- Get all payment terms
CREATE OR REPLACE FUNCTION sp_get_all_payment_terms()
RETURNS TABLE(
    id UUID,
    code VARCHAR(64),
    name VARCHAR(255),
    description TEXT,
    total_days INTEGER,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
) LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pt.id AS id,
        pt.code AS code,
        pt.name AS name,
        pt.description AS description,
        pt.total_days AS total_days,
        pt.created_at AS created_at,
        pt.updated_at AS updated_at
    FROM public.payment_terms AS pt
    ORDER BY pt.code ASC;
END;
$$;

-- Get single payment term by ID
CREATE OR REPLACE FUNCTION sp_get_payment_term_by_id(p_id UUID)
RETURNS TABLE(
    id UUID,
    code VARCHAR(64),
    name VARCHAR(255),
    description TEXT,
    total_days INTEGER,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
) LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pt.id AS id,
        pt.code AS code,
        pt.name AS name,
        pt.description AS description,
        pt.total_days AS total_days,
        pt.created_at AS created_at,
        pt.updated_at AS updated_at
    FROM public.payment_terms AS pt
    WHERE pt.id = p_id;
END;
$$;

-- Create new payment term
CREATE OR REPLACE FUNCTION sp_create_payment_term(
    p_code VARCHAR(64),
    p_name VARCHAR(255),
    p_description TEXT DEFAULT NULL,
    p_total_days INTEGER DEFAULT 0
)
RETURNS TABLE(
    id UUID,
    code VARCHAR(64),
    name VARCHAR(255),
    description TEXT,
    total_days INTEGER,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
) LANGUAGE plpgsql AS $$
DECLARE
    v_id UUID;
BEGIN
    -- Validate inputs
    IF p_code IS NULL OR LENGTH(TRIM(p_code)) = 0 THEN
        RAISE EXCEPTION 'Payment term code cannot be empty';
    END IF;
    
    IF p_name IS NULL OR LENGTH(TRIM(p_name)) = 0 THEN
        RAISE EXCEPTION 'Payment term name cannot be empty';
    END IF;
    
    -- Check for duplicate code
    IF EXISTS (SELECT 1 FROM public.payment_terms AS pt WHERE pt.code = TRIM(p_code)) THEN
        RAISE EXCEPTION 'Payment term code % already exists', TRIM(p_code);
    END IF;
    
    -- Generate UUID and insert
    v_id := gen_random_uuid();
    INSERT INTO public.payment_terms (
        id, code, name, description, total_days
    )
    VALUES (
        v_id, TRIM(p_code), TRIM(p_name), p_description, p_total_days
    );
    
    -- Return the created payment term
    RETURN QUERY
    SELECT 
        pt.id AS id,
        pt.code AS code,
        pt.name AS name,
        pt.description AS description,
        pt.total_days AS total_days,
        pt.created_at AS created_at,
        pt.updated_at AS updated_at
    FROM public.payment_terms AS pt
    WHERE pt.id = v_id;
END;
$$;

-- Update existing payment term
CREATE OR REPLACE FUNCTION sp_update_payment_term(
    p_id UUID,
    p_code VARCHAR(64) DEFAULT NULL,
    p_name VARCHAR(255) DEFAULT NULL,
    p_description TEXT DEFAULT NULL,
    p_total_days INTEGER DEFAULT NULL
)
RETURNS TABLE(
    id UUID,
    code VARCHAR(64),
    name VARCHAR(255),
    description TEXT,
    total_days INTEGER,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
) LANGUAGE plpgsql AS $$
BEGIN
    -- Validate ID exists
    IF NOT EXISTS (SELECT 1 FROM public.payment_terms WHERE id = p_id) THEN
        RAISE EXCEPTION 'Payment term ID % not found', p_id;
    END IF;
    
    -- Validate inputs if provided
    IF p_name IS NOT NULL AND LENGTH(TRIM(p_name)) = 0 THEN
        RAISE EXCEPTION 'Payment term name cannot be empty';
    END IF;
    
    -- Check for duplicate code (exclude current payment term)
    IF p_code IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.payment_terms AS pt
        WHERE pt.code = TRIM(p_code) AND pt.id != p_id
    ) THEN
        RAISE EXCEPTION 'Payment term code % already exists', TRIM(p_code);
    END IF;
    
    -- Update payment term
    UPDATE public.payment_terms AS pt
    SET 
        code = COALESCE(NULLIF(TRIM(p_code), ''), pt.code),
        name = COALESCE(NULLIF(TRIM(p_name), ''), pt.name),
        description = COALESCE(p_description, pt.description),
        total_days = COALESCE(p_total_days, pt.total_days),
        updated_at = CURRENT_TIMESTAMP
    WHERE pt.id = p_id;
    
    -- Return the updated payment term
    RETURN QUERY
    SELECT 
        pt2.id AS id,
        pt2.code AS code,
        pt2.name AS name,
        pt2.description AS description,
        pt2.total_days AS total_days,
        pt2.created_at AS created_at,
        pt2.updated_at AS updated_at
    FROM public.payment_terms AS pt2
    WHERE pt2.id = p_id;
END;
$$;

-- Delete payment term
CREATE OR REPLACE FUNCTION sp_delete_payment_term(p_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
    -- Validate ID exists
    IF NOT EXISTS (SELECT 1 FROM public.payment_terms WHERE id = p_id) THEN
        RAISE EXCEPTION 'Payment term ID % not found', p_id;
    END IF;
    
    DELETE FROM public.payment_terms WHERE id = p_id;
    RETURN FOUND;
END;
$$;

-- Verify the schema was created
SELECT 'Payment terms table created successfully!' AS status;
SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'payment_terms' ORDER BY ordinal_position;
