import type { Request } from 'express';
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

  const requestedOrganizationIds = [
    req.query.organizationId as string | undefined,
    req.header('x-organization-id'),
    typeof bodyOrganizationId === 'string' ? bodyOrganizationId : undefined,
  ].filter((value): value is string => Boolean(value));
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
