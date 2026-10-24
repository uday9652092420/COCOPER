-- Versioned replacement for legacy schema changes previously run by
-- backend/src/config/db.ts on every application startup.
-- Keep these statements additive and data-preserving.

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_id UUID PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at
  ON auth_sessions (expires_at);

CREATE TABLE IF NOT EXISTS loading_dispatch_entries (
  id TEXT PRIMARY KEY,
  dispatch_number TEXT NOT NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL,
  lorry_number TEXT NOT NULL DEFAULT '',
  driver_name TEXT NOT NULL DEFAULT '',
  driver_mobile TEXT NOT NULL DEFAULT '',
  dispatch_date DATE,
  dispatch_status TEXT NOT NULL DEFAULT 'Draft',
  invoice_generated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS loading_dispatch_entry_lines (
  id TEXT PRIMARY KEY,
  dispatch_id TEXT NOT NULL REFERENCES loading_dispatch_entries(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL,
  line_date DATE NOT NULL,
  item_id TEXT NOT NULL,
  bharthi TEXT NOT NULL DEFAULT '',
  quantity NUMERIC NOT NULL DEFAULT 0,
  loaded_quantity NUMERIC NOT NULL DEFAULT 0,
  pending_quantity NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_loading_dispatch_entries_org
  ON loading_dispatch_entries (organization_id);
CREATE INDEX IF NOT EXISTS idx_loading_dispatch_entry_lines_dispatch
  ON loading_dispatch_entry_lines (dispatch_id);
ALTER TABLE loading_dispatch_entries
  ADD COLUMN IF NOT EXISTS dispatch_date DATE;

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Local',
  state TEXT,
  address TEXT,
  mobile TEXT,
  whatsapp TEXT,
  contact_person TEXT,
  contact_person1 TEXT,
  contact_no1 TEXT,
  contact_person2 TEXT,
  contact_no2 TEXT,
  contact_person3 TEXT,
  contact_no3 TEXT,
  credit_limit NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Active',
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  created_at DATE DEFAULT CURRENT_DATE
);
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS contact_person TEXT,
  ADD COLUMN IF NOT EXISTS contact_person1 TEXT,
  ADD COLUMN IF NOT EXISTS contact_no1 TEXT,
  ADD COLUMN IF NOT EXISTS contact_person2 TEXT,
  ADD COLUMN IF NOT EXISTS contact_no2 TEXT,
  ADD COLUMN IF NOT EXISTS contact_person3 TEXT,
  ADD COLUMN IF NOT EXISTS contact_no3 TEXT,
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Active',
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS created_at DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS mobile TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp TEXT,
  ADD COLUMN IF NOT EXISTS code TEXT,
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS type TEXT;

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS street VARCHAR(255);
CREATE UNIQUE INDEX IF NOT EXISTS uq_organizations_email
  ON organizations (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_organization_code
  ON customers (organization_id, code)
  WHERE organization_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_organization_code
  ON suppliers (organization_id, code)
  WHERE organization_id IS NOT NULL;

ALTER TABLE roles
  ADD COLUMN IF NOT EXISTS is_system_role BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS uq_owner_role_per_organization
  ON roles (organization_id)
  WHERE is_system_role = TRUE AND role_name = 'OWNER';
CREATE INDEX IF NOT EXISTS idx_organization_users_email
  ON organization_users (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS uq_organization_users_email
  ON organization_users (LOWER(email))
  WHERE email IS NOT NULL;

ALTER TABLE sales_orders
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Draft',
  ADD COLUMN IF NOT EXISTS sales_invoice_status BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE purchase_orders
  ADD COLUMN IF NOT EXISTS branch_id TEXT,
  ADD COLUMN IF NOT EXISTS purchase_order_invoice_status BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE purchase_invoices
  ADD COLUMN IF NOT EXISTS purchase_order_id TEXT
    REFERENCES purchase_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Draft',
  ADD COLUMN IF NOT EXISTS outstanding_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS supplier_payment_receipt_status BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS item_branch_stock (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  item_code TEXT NOT NULL,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  branch_name TEXT NOT NULL,
  stock NUMERIC NOT NULL DEFAULT 0 CHECK (stock >= 0),
  pieces NUMERIC NOT NULL DEFAULT 0 CHECK (pieces >= 0),
  base_cost NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (organization_id, item_id, branch_id)
);
ALTER TABLE item_branch_stock
  ADD COLUMN IF NOT EXISTS pieces NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS base_cost NUMERIC NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS item_stock_ledger (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  transaction_date DATE NOT NULL,
  in_quantity_stock NUMERIC,
  out_quantity_stock NUMERIC,
  rate NUMERIC NOT NULL DEFAULT 0,
  stock_type TEXT NOT NULL CHECK (stock_type IN ('Purchase', 'Sales')),
  source_id TEXT NOT NULL,
  source_number TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (stock_type = 'Purchase' AND in_quantity_stock IS NOT NULL AND out_quantity_stock IS NULL)
    OR
    (stock_type = 'Sales' AND out_quantity_stock IS NOT NULL AND in_quantity_stock IS NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_item_stock_ledger_source_item_type
  ON item_stock_ledger (source_id, item_id, stock_type);
CREATE INDEX IF NOT EXISTS idx_item_stock_ledger_scope_date
  ON item_stock_ledger (organization_id, branch_id, item_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_item_branch_stock_org_item
  ON item_branch_stock (organization_id, item_id);

CREATE TABLE IF NOT EXISTS gunny_bag_branch_stock (
  id TEXT PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  gunny_bag_id TEXT NOT NULL REFERENCES gunny_bags(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  stock NUMERIC NOT NULL DEFAULT 0 CHECK (stock >= 0),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (gunny_bag_id, branch_id)
);
CREATE INDEX IF NOT EXISTS idx_gunny_bag_branch_stock_bag
  ON gunny_bag_branch_stock (gunny_bag_id);
ALTER TABLE items
  ADD COLUMN IF NOT EXISTS branch_wise_stock NUMERIC NOT NULL DEFAULT 0;

ALTER TABLE direct_sales
  ADD COLUMN IF NOT EXISTS organization_id UUID,
  ADD COLUMN IF NOT EXISTS branch_id UUID,
  ADD COLUMN IF NOT EXISTS sales_order_no TEXT,
  ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS outstanding_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS customer_receipt_status BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS gunny_bags_total NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS transportation_charges NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loading_charges NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'tonage';
ALTER TABLE direct_sales
  ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at::timestamp,
  ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE direct_sale_items
  ADD COLUMN IF NOT EXISTS discount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS actual_quantity NUMERIC NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS direct_sale_gunny_bags (
  id TEXT PRIMARY KEY,
  direct_sale_id TEXT NOT NULL REFERENCES direct_sales(id) ON DELETE CASCADE,
  gunny_bag_id TEXT NOT NULL REFERENCES gunny_bags(id),
  bag_bharthi TEXT,
  bharthi_type_id TEXT REFERENCES gunny_bag_bharthi_types(id),
  quantity NUMERIC NOT NULL DEFAULT 0,
  rate NUMERIC NOT NULL DEFAULT 0,
  amount NUMERIC NOT NULL DEFAULT 0
);
ALTER TABLE direct_sale_gunny_bags
  ADD COLUMN IF NOT EXISTS bag_bharthi TEXT;

CREATE TABLE IF NOT EXISTS customer_receipts (
  id TEXT PRIMARY KEY,
  receipt_no TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT,
  receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_mode TEXT NOT NULL DEFAULT 'Invoice by Invoice',
  invoice_no TEXT,
  amount NUMERIC NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  remarks TEXT,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE customer_receipts
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS receipt_date DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS invoice_mode TEXT NOT NULL DEFAULT 'Invoice by Invoice',
  ADD COLUMN IF NOT EXISTS invoice_no TEXT,
  ADD COLUMN IF NOT EXISTS amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_mode TEXT NOT NULL DEFAULT 'Cash',
  ADD COLUMN IF NOT EXISTS remarks TEXT,
  ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS attachment_names TEXT,
  ADD COLUMN IF NOT EXISTS attachment_files TEXT,
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE customer_receipts
  ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at::timestamp,
  ALTER COLUMN created_at SET DEFAULT CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_receipts_org_receipt_no
  ON customer_receipts (organization_id, receipt_no)
  WHERE organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customer_receipts_customer_id
  ON customer_receipts (customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_receipts_date
  ON customer_receipts (receipt_date);

CREATE TABLE IF NOT EXISTS supplier_payments (
  id TEXT PRIMARY KEY,
  payment_number TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invoice_mode TEXT NOT NULL DEFAULT 'Invoice by Invoice',
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  amount NUMERIC NOT NULL DEFAULT 0,
  purchase_invoice_id TEXT,
  remarks TEXT,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE supplier_payments
  ADD COLUMN IF NOT EXISTS attachment_names TEXT,
  ADD COLUMN IF NOT EXISTS attachment_files TEXT,
  ADD COLUMN IF NOT EXISTS invoice_mode TEXT NOT NULL DEFAULT 'Invoice by Invoice',
  ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_payments_org_number
  ON supplier_payments (organization_id, payment_number)
  WHERE organization_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS cash_bank_expenses (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Cash', 'Bank', 'UPI')),
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('Expenses', 'Income')),
  amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL DEFAULT '',
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cash_bank_expenses_org_date
  ON cash_bank_expenses (organization_id, expense_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_bank_expenses_branch
  ON cash_bank_expenses (organization_id, branch_id);
ALTER TABLE cash_bank_expenses
  ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
                           