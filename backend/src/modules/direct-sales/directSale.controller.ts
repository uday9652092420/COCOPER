import { NextFunction, Request, Response } from 'express'
import { AppError } from '../../utils/AppError.js'
import { getDirectSaleVoucher, postDirectSaleVoucher } from '../finance/finance.service.js'
import { approveDirectSale, createDirectSale, deleteDirectSale, listDirectSales, updateDirectSale } from './directSale.repository.js'

export async function listDirectSalesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = req.header('x-organization-id')
    if (!organizationId) throw new AppError('Organization ID is required', 400)
    return res.status(200).json(await listDirectSales(organizationId))
  } catch (error) {
    return next(new AppError(error instanceof Error ? error.message : 'Failed to list direct sales', 500, { cause: error }))
  }
}

export async function createDirectSaleHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = req.header('x-organization-id') || req.body.organizationId
    const sale = await createDirectSale({ ...req.body, organizationId })
    return res.status(201).json(sale)
  } catch (error) {
    return next(new AppError(error instanceof Error ? error.message : 'Failed to create direct sale', 400, { cause: error }))
  }
}

export async function updateDirectSaleHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = req.header('x-organization-id') || req.body.organizationId
    const sale = await updateDirectSale(String(req.params.id), { ...req.body, organizationId })
    return res.status(200).json(sale)
  } catch (error) {
    return next(new AppError(error instanceof Error ? error.message : 'Failed to update direct sale', 400, { cause: error }))
  }
}

export async function approveDirectSaleHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = req.header('x-organization-id')
    if (!organizationId) throw new AppError('Organization ID is required', 400)
    return res.status(200).json(await approveDirectSale(String(req.params.id), organizationId))
  } catch (error) {
    return next(new AppError(error instanceof Error ? error.message : 'Failed to approve direct sale', 400, { cause: error }))
  }
}

export async function getDirectSaleVoucherHandler(req: Request, res: Response, next: NextFunction) {
  try {
    return res.status(200).json(await getDirectSaleVoucher(req))
  } catch (error) {
    return next(error)
  }
}

export async function postDirectSaleVoucherHandler(req: Request, res: Response, next: NextFunction) {
  try {
    return res.status(200).json(await postDirectSaleVoucher(req))
  } catch (error) {
    return next(error)
  }
}

export async function deleteDirectSaleHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = req.header('x-organization-id')
    if (!organizationId) throw new AppError('Organization ID is required', 400)
    await deleteDirectSale(String(req.params.id), organizationId)
    return res.status(200).json({ success: true })
  } catch (error) {
    return next(new AppError(error instanceof Error ? error.message : 'Failed to delete direct sale', 400, { cause: error }))
  }
}