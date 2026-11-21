CREATE TABLE IF NOT EXISTS public.supplier_receipts (
  id TEXT PRIMARY KEY,
  receipt_no TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT,
  receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_mode TEXT NOT NULL DEFAULT 'Invoice by Invoice',
  invoice_no TEXT,
  amount NUMERIC NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  remarks TEXT,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  attachment_names TEXT,
  attachment_files TEXT,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_receipts_org_number
  ON public.supplier_receipts (organization_id, receipt_no);

CREATE INDEX IF NOT EXISTS idx_supplier_receipts_supplier_id
  ON public.supplier_receipts (organization_id, supplier_id);

CREATE INDEX IF NOT EXISTS idx_supplier_receipts_date
  ON public.supplier_receipts (organization_id, receipt_date);
