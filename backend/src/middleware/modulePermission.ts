import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken } from '../modules/auth/auth.token.js';
import { getMobileAppPermissions } from '../modules/auth/auth.repository.js';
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
  'finance-reports',
]);

const LEGACY_FINANCE_READ_PERMISSIONS: Record<string, string[]> = {
  'accounts-payable-payments': ['supplier-payment.read', 'transactions.accounts-payable-payments'],
};

async function hasModulePermission(
  userId: string,
  moduleCode: string,
  action: string,
  organizationId: string | null,
  additionalModuleCodes: string[] = [],
): Promise<boolean> {
  if (moduleCode === 'mobile-app' && action === 'labour-attendance') {
    if (!organizationId) return false;
    const permissions = await getMobileAppPermissions(userId, organizationId);
    return permissions.mobile_app_labour_attendance;
  }

  const permissions = [
    `${moduleCode}.${action}`,
    ...additionalModuleCodes.map((code) => `${code}.${action}`),
  ];
  if (moduleCode === 'sales-order' && action === 'read') {
    // Direct Sales uses the Sales Order list to populate its linked-order selector.
    permissions.push('sales.read');
  }
  if (action === 'read' && LEGACY_REPORT_MODULES.has(moduleCode)) {
    permissions.push('reports.read');
  }
  if (action === 'read' && moduleCode === 'finance-reports') {
    permissions.push('reports.read', 'reports.view');
  }
  if (action === 'read') {
    permissions.push(...(LEGACY_FINANCE_READ_PERMISSIONS[moduleCode] ?? []));
  }

  const result = await pool.query(
    'SELECT 1 FROM user_permissions WHERE user_id = $1 AND permission_code = ANY($2::text[]) LIMIT 1',
    [userId, permissions],
  );
  return Boolean(result.rowCount);
}

export function requireModulePermission(
  moduleCode: string,
  action: string,
  additionalModuleCodes: string[] = [],
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const mobileAttendance = moduleCode === 'mobile-app' && action === 'labour-attendance';
    const deny = (status: number, code: string, message: string) => {
      if (mobileAttendance) {
        res.status(status).json({ success: false, error: { code, message } });
      } else {
        res.status(status).json({ success: false, message });
      }
    };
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
      deny(401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.');
      return;
    }

    const requestedOrganizationId = req.header('x-organization-id');
    if (!claims.isSuperAdmin && requestedOrganizationId && requestedOrganizationId !== claims.organizationId) {
      deny(403, 'ORGANIZATION_SCOPE_DENIED', 'Organization access is not allowed.');
      return;
    }

    if (!mobileAttendance && (claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER')) {
      next();
      return;
    }

    try {
      if (await hasModulePermission(claims.sub, moduleCode, action, claims.organizationId, additionalModuleCodes)) {
        next();
        return;
      }
    } catch (error) {
      next(error);
      return;
    }
    deny(403, 'MOBILE_PERMISSION_REQUIRED', `Permission required: ${moduleCode}.${action}`);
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
    const requiresMobileAttendancePermission = moduleCode === 'mobile-app' && action === 'labour-attendance';
    if (!requiresMobileAttendancePermission && (claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER')) {
      next();
      return;
    }
    if (!await hasModulePermission(claims.sub, moduleCode, action, claims.organizationId)) {
      res.status(403).json({ success: false, message: `Permission required: ${moduleCode}.${action}` });
      return;
    }
    next();
  };
}
