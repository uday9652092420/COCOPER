/**
 * @file branches.controller.ts
 * @description Controller for the User Branches module.
 */

import type { NextFunction, Request, Response } from 'express';
import {
  createBranch as createBranchService,
  deleteBranch as deleteBranchService,
  getBranchById as getBranchByIdService,
  getNextBranchCode as getNextBranchCodeService,
  listMyAssignedBranches as listMyAssignedBranchesService,
  getUserBranches as getUserBranchesService,
  listBranches as listBranchesService,
  setUserBranches as setUserBranchesService,
  updateBranch as updateBranchService,
} from './branches.service.js';
import { AppError } from '../../utils/AppError.js';
import { resolveRequestOrganizationScope } from '../../utils/requestScope.js';

interface BranchParams extends Record<string, string> {
  id: string;
}

export async function listBranchesHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const rows = await listBranchesService(organizationId);
    return res.status(200).json(rows);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to list branches', 500, { cause: error }));
  }
}

export async function listMyAssignedBranchesHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { claims, organizationId } = await resolveRequestOrganizationScope(req);
    const result = await listMyAssignedBranchesService(claims.sub, organizationId);
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to list assigned branches', 500, { cause: error }));
  }
}

export async function getNextBranchCodeHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const code = await getNextBranchCodeService(organizationId);
    return res.status(200).json({ code });
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to generate branch code', 500, { cause: error }));
  }
}

export async function getBranchHandler(
  req: Request<BranchParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const row = await getBranchByIdService(req.params.id, organizationId);
    if (!row) return next(new AppError('Branch not found', 404));
    return res.status(200).json(row);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to retrieve branch', 500, { cause: error }));
  }
}

export async function createBranchHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.body?.branch_name || String(req.body.branch_name).trim() === '') {
    return next(new AppError('Validation failed', 400, { errors: { branch_name: 'Branch name is required' } }));
  }

  try {
    const { organizationId } = await resolveRequestOrganizationScope(req, req.body?.organization_id);

    const created = await createBranchService({
      ...req.body,
    }, organizationId);

    return res.status(201).json(created);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to create branch', 500, { cause: error }));
  }
}

export async function updateBranchHandler(
  req: Request<BranchParams>,
  res: Response,
  next: NextFunction
) {
  if (!req.body?.branch_name || String(req.body.branch_name).trim() === '') {
    return next(new AppError('Validation failed', 400, { errors: { branch_name: 'Branch name is required' } }));
  }

  try {
    const { organizationId } = await resolveRequestOrganizationScope(req, req.body?.organization_id);
    const updated = await updateBranchService(req.params.id, organizationId, req.body);
    if (!updated) return next(new AppError('Branch not found', 404));
    return res.status(200).json(updated);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to update branch', 500, { cause: error }));
  }
}

export async function deleteBranchHandler(
  req: Request<BranchParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const deleted = await deleteBranchService(req.params.id, organizationId);
    if (!deleted) return next(new AppError('Branch not found', 404));
    return res.status(200).json({ message: 'Branch deleted successfully' });
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to delete branch', 500, { cause: error }));
  }
}

interface UserBranchParams extends Record<string, string> {
  userId: string;
}

export async function getUserBranchesHandler(
  req: Request<UserBranchParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const result = await getUserBranchesService(req.params.userId, organizationId);
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to load user branches', 500, { cause: error }));
  }
}

export async function setUserBranchesHandler(
  req: Request<UserBranchParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const branchIds = Array.isArray(req.body?.branchIds) ? req.body.branchIds : [];
    const defaultBranchId = req.body?.defaultBranchId ?? null;

    const { organizationId } = await resolveRequestOrganizationScope(req);
    const result = await setUserBranchesService(
      req.params.userId,
      branchIds,
      defaultBranchId,
      organizationId
    );

    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to save user branches', 500, { cause: error }));
  }
}
