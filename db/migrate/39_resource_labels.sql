CREATE TABLE IF NOT EXISTS resource_labels (
  id BIGSERIAL PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  screen_code VARCHAR(100) NOT NULL,
  language_code VARCHAR(20) NOT NULL,
  resource_key VARCHAR(500) NOT NULL,
  display_name VARCHAR(500) NOT NULL,
  resource_value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_resource_labels_scope UNIQUE (
    organization_id,
    screen_code,
    language_code,
    resource_key
  )
);

CREATE INDEX IF NOT EXISTS idx_resource_labels_language
  ON resource_labels (organization_id, language_code);