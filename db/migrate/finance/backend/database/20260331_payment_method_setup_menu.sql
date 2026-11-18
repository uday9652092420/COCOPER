/**
 * Database Migration: Payment Method Setup Menu Entry
 * Date: 2026-03-31
 * Purpose: Add payment-method-setup menu to the system
 */

-- Insert Payment Method Setup Menu Entry
INSERT INTO menus (
  id,
  code,
  name_en,
  name_ar,
  description_en,
  description_ar,
  module_route,
  icon,
  parent_id,
  position,
  is_active,
  created_by,
  created_at,
  updated_at
)
VALUES (
  34,
  'payment-method-setup',
  'Payment Method Setup',
  'إعداد طرق الدفع',
  'Configure payment methods and map to GL accounts',
  'تكوين طرق الدفع وتعيينها على حسابات الأستاذ',
  '/masters/payment-method-setup',
  'credit-card',
  NULL,
  34,
  TRUE,
  'system',
  NOW(),
  NOW()
)
ON CONFLICT (id) DO NOTHING;

-- Verify insertion
SELECT id, code, name_en, name_ar, position FROM menus WHERE code = 'payment-method-setup';
