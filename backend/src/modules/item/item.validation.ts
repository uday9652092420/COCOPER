import { ItemCreateDTO } from "./item.types.js";

export function validateItemPayload(
  payload: Partial<ItemCreateDTO>
) {
  const errors: Record<string, string> = {};

  if (!payload.code?.trim()) {
    errors.code = "Item code is required";
  }

  if (!payload.name?.trim()) {
    errors.name = "Item name is required";
  }

  if (!payload.category?.trim()) {
    errors.category = "Category is required";
  }

  if (!payload.uom?.trim()) {
    errors.uom = "UOM is required";
  }

  if (
    payload.purchase_uom !== undefined &&
    payload.purchase_uom !== null &&
    typeof payload.purchase_uom !== "string"
  ) {
    errors.purchase_uom = "Purchase UOM must be text";
  }

  if (payload.created_at !== undefined) {
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(payload.created_at);
    if (!dateMatch) {
      errors.created_at = "Created date must use YYYY-MM-DD format";
    } else {
      const [, year, month, day] = dateMatch;
      const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
      if (
        parsed.getUTCFullYear() !== Number(year)
        || parsed.getUTCMonth() !== Number(month) - 1
        || parsed.getUTCDate() !== Number(day)
      ) {
        errors.created_at = "Created date must be a valid calendar date";
      }
    }
  }

  return Object.keys(errors).length ? errors : null;
}
