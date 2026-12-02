import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { listAllOrganizations } from './organization.service.js';

export async function listAvailableOrganizationsHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    res.status(200).json(await listAllOrganizations());
  } catch (error) {
    next(new AppError('Failed to list organizations.', 500, { cause: error }));
  }
}
