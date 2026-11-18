/**
 * File: backend/src/finance/departments.controller.ts
 * Purpose: Express route handlers for Departments CRUD operations
 */

import express from 'express'
import { DatabaseService } from '../database/database.service.js'
import { DepartmentsRepository } from './departments.repository.js'
import { DepartmentsService, DepartmentPayload } from './departments.service.js'

let service: DepartmentsService | null = null

async function getService(): Promise<DepartmentsService> {
  if (!service) {
    try {
      const db = new DatabaseService()
      const repository = new DepartmentsRepository(db)
      service = new DepartmentsService(repository)
      console.log('[Departments Controller] Service initialized successfully')
    } catch (err: any) {
      console.error('[Departments Controller] Failed to initialize service:', err?.message || err)
      throw new Error('Database service initialization failed: ' + err?.message)
    }
  }
  return service
}

/**
 * GET /finance/departments - Get all departments
 */
export const listDepartments = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Departments Controller] GET / - listDepartments called')
    const { org_id, business_unit_id } = req.query
    const svc = await getService()
    const departments = await svc.getAllDepartments(
      org_id as string,
      business_unit_id as string
    )
    res.json({ data: departments, status: 'success' })
  } catch (err: any) {
    console.error('[Departments Controller] listDepartments error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get departments', status: 'error' })
  }
}

/**
 * GET /finance/departments/:id - Get single department
 */
export const getDepartment = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const { id } = req.params
    console.log('[Departments Controller] GET /:id -', id)
    const svc = await getService()
    const department = await svc.getDepartmentById(id)
    res.json({ data: department, status: 'success' })
  } catch (err: any) {
    console.error('[Departments Controller] getDepartment error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get department', status: 'error' })
  }
}

/**
 * POST /finance/departments - Create new department
 */
export const createDepartment = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Departments Controller] POST / - createDepartment called')
    const payload: DepartmentPayload = req.body
    const svc = await getService()
    const department = await svc.createDepartment(payload)
    res.status(201).json({ data: department, status: 'success' })
  } catch (err: any) {
    console.error('[Departments Controller] createDepartment error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to create department', status: 'error' })
  }
}

/**
 * PUT /finance/departments/:id - Update department
 */
export const updateDepartment = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const { id } = req.params
    console.log('[Departments Controller] PUT /:id -', id)
    const payload: Partial<DepartmentPayload> = req.body
    const svc = await getService()
    const department = await svc.updateDepartment(id, payload)
    res.json({ data: department, status: 'success' })
  } catch (err: any) {
    console.error('[Departments Controller] updateDepartment error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to update department', status: 'error' })
  }
}

/**
 * DELETE /finance/departments/:id - Delete department
 */
export const deleteDepartment = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const { id } = req.params
    console.log('[Departments Controller] DELETE /:id -', id)
    const svc = await getService()
    await svc.deleteDepartment(id)
    res.json({ data: { id }, status: 'success' })
  } catch (err: any) {
    console.error('[Departments Controller] deleteDepartment error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to delete department', status: 'error' })
  }
}

/**
 * GET /finance/departments/next-code - Get next auto-generated code
 */
export const getNextCode = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Departments Controller] GET /next-code')
    const { org_id } = req.query
    const svc = await getService()
    const code = await svc.getNextCode(org_id as string)
    res.json({ code, status: 'success' })
  } catch (err: any) {
    console.error('[Departments Controller] getNextCode error:', err?.message || err)
    res.status(500).json({ error: err?.message || 'Failed to get next code', status: 'error' })
  }
}
