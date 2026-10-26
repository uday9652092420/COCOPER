import type { NextFunction, Request, Response } from 'express';
import { getMobileAppPermissions } from '../modules/auth/auth.repository.js';
import { verifyAuthToken } from '../modules/auth/auth.token.js';

function isMobileAttendancePath(path: string): boolean {
  return path === '/mobile/attendance-branches' ||
    path === '/mobile/labour-attendance' ||
    path.startsWith('/mobile/labour-attendance/');
}

export async function requireMobileAppCapability(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authorization = req.header('authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    const claims = token ? await verifyAuthToken(token) : null;

    if (!claims || claims.client !== 'mobile') {
      next();
      return;
    }

    if (
      req.path === '/health' ||
      req.path === '/auth/login' ||
      req.path === '/auth/logout' ||
      req.path === '/mobile/bootstrap' ||
      isMobileAttendancePath(req.path)
    ) {
      next();
      return;
    }

    const requestedOrganizationId = req.header('x-organization-id');
    if (
      !claims.organizationId ||
      (requestedOrganizationId && requestedOrganizationId !== claims.organizationId)
    ) {
      res.status(403).json({
        success: false,
        error: {
          code: 'ORGANIZATION_SCOPE_DENIED',
          message: 'Organization access is not allowed.',
        },
      });
      return;
    }

    const permissions = await getMobileAppPermissions(claims.sub, claims.organizationId);
    if (!permissions.mobile_app_login) {
      res.status(403).json({
        success: false,
        error: {
          code: 'MOBILE_PERMISSION_REQUIRED',
          message: 'Mobile App Login permission is required.',
        },
      });
      return;
    }

    next();
  } catch (error) {
    next(error);
  }
}
