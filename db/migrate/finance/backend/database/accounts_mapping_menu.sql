-- Accounts Mapping Menu Registration
-- This file adds the new "Accounts Mapping" menu item to the application

-- Insert the menu item
INSERT INTO menus (menu_id, root_id, menu_code, menu, parent_id, icon, sort_order, is_active, is_visible)
VALUES (302, 3, 'MN00302', 'Accounts Mapping', 3, 'ArrowRightLeft', 3, true, true)
ON CONFLICT (menu_id) DO UPDATE SET
  icon = 'ArrowRightLeft',
  is_active = true,
  is_visible = true;

-- Register the menu with the registry key for routing
INSERT INTO menu_registry_mapping (menu_code, registry_key)
VALUES ('MN00302', 'accounts-mapping')
ON CONFLICT (menu_code) DO UPDATE SET registry_key = 'accounts-mapping';

-- Verify the menu was created
SELECT * FROM menu_registry_mapping WHERE menu_code = 'MN00302';
