/**
 * File: backend/database/insert_payment_terms.sql
 * Purpose: Insert default payment terms into payment_terms table
 * Date: January 27, 2026
 */

-- Clear existing payment terms if any
DELETE FROM public.payment_terms;

-- Insert payment terms
INSERT INTO public.payment_terms (code, name, description, total_days)
VALUES 
  ('7', '7 Days', 'Payment due in 7 days', 7),
  ('7 OR COD', '7 Days or Cash on Delivery', 'Payment due in 7 days or on delivery', 7),
  ('ADV100', '100% Advance', 'Payment in advance (100%)', 0),
  ('COD', 'Cash on Delivery', 'Payment on delivery', 0),
  ('NET15', 'Net 15', 'Payment due in 15 days', 15),
  ('NET30', 'Net 30', 'Payment due in 30 days', 30),
  ('NET40', 'Net 40', 'Payment due in 40 days', 40)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  total_days = EXCLUDED.total_days,
  updated_at = now();

-- Verify insertion
SELECT * FROM public.payment_terms ORDER BY code ASC;
