import type { NextFunction, Request, Response } from 'express';
import { verifyAuthToken, type AuthTokenClaims } from '../modules/auth/auth.token.js';
import { AppError } from './AppError.js';

export interface RequestOrganizationScope {
  claims: AuthTokenClaims;
  organizationId: string;
}

type ScopedRequest = Pick<Request, 'header' | 'query'> & { body?: unknown };

export async function resolveRequestOrganizationScope(
  req: ScopedRequest,
  bodyOrganizationId?: unknown,
): Promise<RequestOrganizationScope> {
  const authorization = req.header('authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  const claims = token ? await verifyAuthToken(token) : null;
  if (!claims) throw new AppError('Authentication is required.', 401);

  const body = req.body && typeof req.body === 'object'
    ? req.body as Record<string, unknown>
    : undefined;
  const candidates = [
    req.query.organizationId,
    req.query.organization_id,
    req.query.orgId,
    req.query.org_id,
    req.header('x-organization-id'),
    body?.organizationId,
    body?.organization_id,
    body?.orgId,
    body?.org_id,
    bodyOrganizationId,
  ];
  if (candidates.some((value) => value !== undefined && value !== null && typeof value !== 'string')) {
    throw new AppError('Organization ID must be a string.', 400);
  }
  const requestedOrganizationIds = candidates
    .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
    .map((value) => value.trim());
  if (new Set(requestedOrganizationIds).size > 1) {
    throw new AppError('Organization access is not allowed.', 403);
  }
  const requestedOrganizationId = requestedOrganizationIds[0];

  if (claims.isSuperAdmin) {
    if (!requestedOrganizationId) {
      throw new AppError('Organization ID is required.', 400);
    }
    return { claims, organizationId: requestedOrganizationId };
  }

  if (!claims.organizationId) {
    throw new AppError('Organization access is not allowed.', 403);
  }
  if (requestedOrganizationId && requestedOrganizationId !== claims.organizationId) {
    throw new AppError('Organization access is not allowed.', 403);
  }

  return { claims, organizationId: claims.organizationId };
}

export async function requireOrganizationScope(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    req.headers['x-organization-id'] = organizationId;

    const bindBodyOrganization = (value: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return;
      const body = value as Record<string, unknown>;
      for (const key of ['organizationId', 'organization_id', 'orgId', 'org_id']) {
        if (key in body) body[key] = organizationId;
      }
    };
    if (Array.isArray(req.body)) {
      req.body.forEach(bindBodyOrganization);
    } else {
      bindBodyOrganization(req.body);
    }

    next();
  } catch (error) {
    next(error);
  }
}
