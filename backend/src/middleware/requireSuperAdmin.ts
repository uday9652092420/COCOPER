import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken } from '../modules/auth/auth.token.js';
import { AppError } from '../utils/AppError.js';

export async function requireSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authorization = req.header('authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    const claims = token ? await verifyAuthToken(token) : null;

    if (!claims) throw new AppError('Authentication is required.', 401);
    if (!claims.isSuperAdmin) throw new AppError('Super-admin access is required.', 403);

    next();
  } catch (error) {
    next(error);
  }
}
