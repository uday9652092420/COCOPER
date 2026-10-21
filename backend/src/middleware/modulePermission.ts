import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken } from '../modules/auth/auth.token.js';
import { pool } from '../config/db.js';

const LEGACY_REPORT_MODULES = new Set([
  'purchase-register',
  'sales-register',
  'supplier-statement',
  'customer-statement',
  'labour-attendance-report',
  'pending-dispatch',
  'profit-loss',
  'outstanding',
]);

async function hasModulePermission(userId: string, moduleCode: string, action: string): Promise<boolean> {
  const permissions = [`${moduleCode}.${action}`];
  if (action === 'read' && LEGACY_REPORT_MODULES.has(moduleCode)) {
    permissions.push('reports.read');
  }

  const result = await pool.query(
    'SELECT 1 FROM user_permissions WHERE user_id = $1 AND permission_code = ANY($2::text[]) LIMIT 1',
    [userId, permissions],
  );
  return Boolean(result.rowCount);
}

export function requireModulePermission(moduleCode: string, action: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authorization = req.header('authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    let claims;
    try {
      claims = token ? await verifyAuthToken(token) : null;
    } catch (error) {
      next(error);
      return;
    }

    if (!claims) {
      res.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }

    const requestedOrganizationId = req.header('x-organization-id');
    if (!claims.isSuperAdmin && requestedOrganizationId && requestedOrganizationId !== claims.organizationId) {
      res.status(403).json({ success: false, message: 'Organization access is not allowed.' });
      return;
    }

    if (claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER') {
      next();
      return;
    }

    if (!await hasModulePermission(claims.sub, moduleCode, action)) {
      res.status(403).json({ success: false, message: `Permission required: ${moduleCode}.${action}` });
      return;
    }

    next();
  };
}

export function requireModulePermissionForBody(
  moduleCode: string,
  resolveAction: (req: Request) => string,
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const action = resolveAction(req);
    const authorization = req.header('authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    let claims;
    try {
      claims = token ? await verifyAuthToken(token) : null;
    } catch (error) {
      next(error);
      return;
    }
    if (!claims) {
      res.status(401).json({ success: false, message: 'Authentication is required.' });
      return;
    }
    const requestedOrganizationId = req.header('x-organization-id');
    if (!claims.isSuperAdmin && requestedOrganizationId && requestedOrganizationId !== claims.organizationId) {
      res.status(403).json({ success: false, message: 'Organization access is not allowed.' });
      return;
    }
    if (claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER') {
      next();
      return;
    }
    if (!await hasModulePermission(claims.sub, moduleCode, action)) {
      res.status(403).json({ success: false, message: `Permission required: ${moduleCode}.${action}` });
      return;
    }
    next();
  };
}
