import { WarehouseCreateDTO, Warehouse } from './warehouse.types.js';
import {
  createWarehouseRepo,
  getWarehouseByIdRepo,
  listWarehousesRepo,
  updateWarehouseRepo,
  checkWarehouseUsageRepo,
deleteWarehouseRepo
} from "./warehouse.repository.js";
import {
  getNextWarehouseCodeRepo,
} from './warehouse.repository.js';

export async function createWarehouse(payload: WarehouseCreateDTO): Promise<Warehouse> {
  // business rules could go here (e.g., normalize code)
  payload.code = String(payload.code).trim();
  payload.name = String(payload.name).trim();
  return createWarehouseRepo(payload);
}

export async function updateWarehouse(
  id: string,
  payload: WarehouseCreateDTO,
  organizationId: string,
): Promise<Warehouse | null> {
  // Business rules
  payload.code = String(payload.code).trim();
  payload.name = String(payload.name).trim();

  return updateWarehouseRepo(id, payload, organizationId);
}

export async function getWarehouseById(id: string, organizationId: string): Promise<Warehouse | null> {
  return getWarehouseByIdRepo(id, organizationId);
}

export async function listWarehouses(organizationId: string): Promise<Warehouse[]> {
  return listWarehousesRepo(organizationId);
}
export async function getNextWarehouseCode(organizationId: string): Promise<string> {
  return getNextWarehouseCodeRepo(organizationId);
}

export async function deleteWarehouse(id: string, organizationId: string) {
  const usedIn = await checkWarehouseUsageRepo(id, organizationId);

  if (usedIn.length > 0) {
    throw new Error(
      `Warehouse is used in: ${usedIn.join(", ")}`
    );
  }

  return deleteWarehouseRepo(id, organizationId);
}