/**
 * File: backend/src/finance/departments.service.ts
 * Purpose: Business logic layer for Departments
 */

import { DatabaseService } from '../database/database.service.js'
import { DepartmentsRepository, Department } from './departments.repository.js'

export interface DepartmentPayload {
  id?: string
  org_id: string
  business_unit_id?: string
  code?: string
  name: string
  description?: string
  is_active?: boolean
}

export class DepartmentsService {
  constructor(private repository: DepartmentsRepository) {}

  async getAllDepartments(org_id?: string, business_unit_id?: string) {
    try {
      return await this.repository.getAllDepartments(org_id, business_unit_id, false)
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get departments',
        statusCode: 500
      }
    }
  }

  async getDepartmentById(id: string) {
    try {
      const department = await this.repository.getDepartmentById(id)
      if (!department) {
        throw {
          message: 'Department not found',
          statusCode: 404
        }
      }
      return department
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get department',
        statusCode: err?.statusCode || 500
      }
    }
  }

  async createDepartment(payload: DepartmentPayload) {
    try {
      if (!payload.org_id || !payload.name) {
        throw {
          message: 'org_id and name are required',
          statusCode: 400
        }
      }

      // Default is_active to true if not provided
      const is_active = payload.is_active !== false ? true : false

      return await this.repository.createDepartment(
        payload.org_id,
        payload.name,
        payload.business_unit_id || null,
        payload.description,
        payload.code || undefined,
        is_active
      )
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to create department',
        statusCode: err?.statusCode || 500
      }
    }
  }

  async updateDepartment(id: string, payload: Partial<DepartmentPayload>) {
    try {
      return await this.repository.updateDepartment(
        id,
        payload.name,
        payload.description,
        payload.is_active
      )
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to update department',
        statusCode: err?.statusCode || 500
      }
    }
  }

  async deleteDepartment(id: string) {
    try {
      return await this.repository.deleteDepartment(id)
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to delete department',
        statusCode: err?.statusCode || 500
      }
    }
  }

  async getNextCode(org_id?: string) {
    try {
      return await this.repository.getNextCode(org_id)
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get next code',
        statusCode: 500
      }
    }
  }
}
