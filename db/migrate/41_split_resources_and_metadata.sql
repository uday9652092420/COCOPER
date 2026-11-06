CREATE TABLE IF NOT EXISTS resources (
  id BIGSERIAL PRIMARY KEY,
  menu_id VARCHAR(100) NOT NULL,
  language_code VARCHAR(20) NOT NULL,
  resource_key VARCHAR(500) NOT NULL,
  resource_value TEXT NOT NULL DEFAULT '',
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_resources_scope UNIQUE (org_id, menu_id, language_code, resource_key)
);

CREATE TABLE IF NOT EXISTS resources_meta (
  id BIGSERIAL PRIMARY KEY,
  menu_id VARCHAR(100) NOT NULL,
  language_code VARCHAR(20) NOT NULL,
  resource_key VARCHAR(500) NOT NULL,
  resource_value TEXT NOT NULL DEFAULT '',
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  display_name VARCHAR(500) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_resources_meta_scope UNIQUE (org_id, menu_id, language_code, resource_key)
);

CREATE INDEX IF NOT EXISTS idx_resources_org_language
  ON resources (org_id, language_code);

CREATE INDEX IF NOT EXISTS idx_resources_meta_org_language
  ON resources_meta (org_id, language_code);

INSERT INTO resources (org_id, menu_id, language_code, resource_key, resource_value, updated_at)
SELECT organization_id, screen_code, language_code, resource_key, resource_value, updated_at
  FROM resource_labels
ON CONFLICT (org_id, menu_id, language_code, resource_key) DO UPDATE
  SET resource_value = EXCLUDED.resource_value,
      updated_at = GREATEST(resources.updated_at, EXCLUDED.updated_at);

INSERT INTO resources_meta
  (org_id, menu_id, language_code, resource_key, resource_value, display_name, updated_at)
SELECT organization_id, screen_code, language_code, resource_key, resource_value, display_name, updated_at
  FROM resource_labels
ON CONFLICT (org_id, menu_id, language_code, resource_key) DO UPDATE
  SET resource_value = EXCLUDED.resource_value,
      display_name = EXCLUDED.display_name,
      updated_at = GREATEST(resources_meta.updated_at, EXCLUDED.updated_at);

DROP TABLE resource_labels;