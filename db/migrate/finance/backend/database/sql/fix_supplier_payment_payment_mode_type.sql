-- File: backend/database/sql/fix_supplier_payment_payment_mode_type.sql
-- Purpose: Ensure payment_mode column is VARCHAR for consistency with stored procedures
-- ============================================
-- FIX: AP Module - Change supplier_payment.payment_mode from TEXT to VARCHAR
--
-- Reason: The stored procedure returns payment_mode as VARCHAR, but the table defines it as TEXT.
-- This causes type mismatch error 42804 when querying the function.
--
-- Date: 2026-02-19
-- ============================================

BEGIN;

-- Change payment_mode column type from TEXT to VARCHAR(50)
ALTER TABLE IF EXISTS supplier_payment
ALTER COLUMN payment_mode SET DATA TYPE VARCHAR(50);

COMMIT;
