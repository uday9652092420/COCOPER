/**
 * File: backend/database/payments_received_schema.sql
 * Purpose: SQL schema for payments_received table (Accounts Receivable payments).
 *
 * Notes:
 * - Development schema; adjust types/indexes when migrating to production DB.
 */

CREATE TABLE IF NOT EXISTS payments_received (
  id VARCHAR(64) PRIMARY KEY,
  payment_no VARCHAR(64) UNIQUE,
  date DATE NOT NULL DEFAULT now(),
  customer_id VARCHAR(64),
  customer_name VARCHAR(255) NOT NULL,
  invoice_id VARCHAR(64),
  method VARCHAR(64), -- e.g. Cash, Bank Transfer, Cheque
  reference VARCHAR(128), -- bank reference / cheque number
  currency CHAR(3) DEFAULT 'AED',
  amount NUMERIC(18,2) DEFAULT 0,
  allocations JSONB DEFAULT '[]'::jsonb, -- optional allocation lines { invoiceId, amount }
  notes TEXT,
  status VARCHAR(32) DEFAULT 'Posted',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_received_customer ON payments_received (customer_name);
CREATE INDEX IF NOT EXISTS idx_payments_received_no ON payments_received (payment_no);