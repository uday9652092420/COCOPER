import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { getSuperAdminDashboardSummary } from './dashboard.repository.js';

export async function getSuperAdminDashboardSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const date = req.query.date;
  if (
    typeof date !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || Number.isNaN(Date.parse(`${date}T00:00:00.000Z`))
    || new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
  ) {
    return next(new AppError('A valid dashboard date is required.', 400));
  }

  try {
    const summary = await getSuperAdminDashboardSummary(date);
    res.status(200).json({ data: summary });
  } catch (error) {
    next(new AppError('Failed to load dashboard summary.', 500, { cause: error }));
  }
}
