INSERT INTO user_permissions (user_id, permission_code)
SELECT id, permission_code
FROM organization_users
CROSS JOIN (VALUES ('resources.read'), ('resources.edit')) AS resource_permissions(permission_code)
WHERE UPPER(role) = 'ADMIN'
  AND LOWER(status) = 'active'
ON CONFLICT (user_id, permission_code) DO NOTHING;