import { Item, ItemBranchStock, ItemBranchStockInput, ItemCreateDTO } from "./item.types.js";

import {
  createItemRepo,
  updateItemRepo,
  deleteItemRepo,
  listItemsRepo,
  getItemByIdRepo,
  getNextItemCodeRepo,
  checkItemUsageRepo,
  listItemBranchStockRepo,
  replaceItemBranchStockRepo,
} from "./item.repository.js";

/**
 * Create Item
 */
export async function createItem(
  payload: ItemCreateDTO
): Promise<Item> {
  // Business Rules
  payload.code = String(payload.code).trim();
  payload.name = String(payload.name).trim();
  payload.category = String(payload.category).trim();
  payload.uom = String(payload.uom).trim();
  if (payload.purchase_uom !== undefined) {
    payload.purchase_uom = payload.purchase_uom?.trim() || null;
  }

  return createItemRepo(payload);
}

/**
 * Update Item
 */
export async function updateItem(
  id: string,
  payload: ItemCreateDTO,
  organizationId: string,
): Promise<Item | null> {
  // Business Rules
  payload.code = String(payload.code).trim();
  payload.name = String(payload.name).trim();
  payload.category = String(payload.category).trim();
  payload.uom = String(payload.uom).trim();
  if (payload.purchase_uom !== undefined) {
    payload.purchase_uom = payload.purchase_uom?.trim() || null;
  }

  return updateItemRepo(id, payload, organizationId);
}

/**
 * Delete Item
 */
export async function deleteItem(
  id: string,
  organizationId: string,
): Promise<{ message: string }> {
  // Check whether this item is used in any module
  const used = await checkItemUsageRepo(id, organizationId);

  if (used.length > 0) {
    throw new Error(
      `Item is used in ${used.join(", ")}`
    );
  }

  return deleteItemRepo(id, organizationId);
}

/**
 * Get Item By Id
 */
export async function getItemById(
  id: string,
  organizationId: string,
): Promise<Item | null> {
  return getItemByIdRepo(id, organizationId);
}

/**
 * List All Items (organization-scoped)
 */
export async function listItems(organizationId: string): Promise<Item[]> {
  return listItemsRepo(organizationId);
}

/**
 * Generate Next Item Code (organization-scoped)
 */
export async function getNextItemCode(organizationId: string): Promise<string> {
  return getNextItemCodeRepo(organizationId);
}

export async function listItemBranchStock(itemId: string, organizationId: string): Promise<ItemBranchStock[]> {
  return listItemBranchStockRepo(itemId, organizationId);
}

export async function replaceItemBranchStock(
  itemId: string,
  organizationId: string,
  itemCode: string,
  rows: ItemBranchStockInput[]
): Promise<ItemBranchStock[]> {
  return replaceItemBranchStockRepo(itemId, organizationId, itemCode, rows);
}