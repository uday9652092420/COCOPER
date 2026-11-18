/**
 * File: backend/src/finance/departments.repository.ts
 * Purpose: Database access layer for Departments
 */

import { DatabaseService } from '../database/database.service.js'

export interface Department {
  id: string
  org_id: string
  business_unit_id?: string
  code: string
  name: string
  description?: string
  is_active: boolean
  created_at: string
}

export class DepartmentsRepository {
  constructor(private db: DatabaseService) {}

  async getAllDepartments(
    org_id?: string,
    business_unit_id?: string,
    include_inactive: boolean = false
  ): Promise<Department[]> {
    const result = await this.db.query(
      'SELECT * FROM sp_list_departments($1, $2, $3)',
      [org_id || null, business_unit_id || null, include_inactive]
    )
    return result.rows
  }

  async getDepartmentById(id: string): Promise<Department | null> {
    const result = await this.db.query(
      'SELECT * FROM sp_get_department_by_id($1)',
      [id]
    )
    return result.rows[0] || null
  }

  async createDepartment(
    org_id: string,
    name: string,
    business_unit_id: string | null,
    description?: string,
    code?: string,
    is_active: boolean = true
  ): Promise<Department> {
    const result = await this.db.query(
      'SELECT * FROM sp_create_department($1, $2, $3, $4, $5, $6)',
      [org_id, name, business_unit_id || null, code || null, description || null, is_active]
    )
    return result.rows[0]
  }

  async updateDepartment(
    id: string,
    name?: string,
    description?: string,
    is_active?: boolean
  ): Promise<Department> {
    const result = await this.db.query(
      'SELECT * FROM sp_update_department($1, $2, $3, $4)',
      [id, name || null, description || null, is_active !== undefined ? is_active : null]
    )
    return result.rows[0]
  }

  async deleteDepartment(id: string): Promise<boolean> {
    const result = await this.db.query(
      'SELECT * FROM sp_delete_department($1)',
      [id]
    )
    return result.rows[0]?.sp_delete_department || false
  }

  async getNextCode(org_id?: string): Promise<string> {
    const result = await this.db.query(
      'SELECT sp_get_next_department_code($1) as code',
      [org_id || null]
    )
    return result.rows[0]?.code || 'D001'
  }
}
