/**
 * @file auth.controller.ts
 * @description Controller for application authentication.
 */

import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../utils/AppError.js';
import { loginService } from './auth.service.js';
import { hashDiagnosticUserId } from './auth.repository.js';
import { readAuthToken } from './auth.token.js';
import { revokeAuthSession } from './auth.session.js';

export async function loginHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const requestedClient = req.body?.client;
  const clientType =
    requestedClient === 'web' || requestedClient === 'mobile'
      ? requestedClient
      : requestedClient === undefined
        ? 'unspecified'
        : 'other';
  const requestId = clientType === 'mobile' ? randomUUID() : undefined;
  if (requestId) res.setHeader('x-request-id', requestId);

  try {
    const result = await loginService(
      req.body,
      requestId ? { requestId, clientType: 'mobile' } : undefined,
    );
    if (requestId) {
      console.info('mobile.permission_response', {
        requestId,
        clientType,
        userIdHash: hashDiagnosticUserId(result.user.id),
        organizationId: result.user.organization_id,
        endpoint: 'POST /api/auth/login',
        httpStatus: 200,
        mobile_app_login_present: typeof result.user.mobile_app_login === 'boolean',
        mobile_app_login_type: typeof result.user.mobile_app_login,
        mobile_app_labour_attendance_present:
          typeof result.user.mobile_app_labour_attendance === 'boolean',
        mobile_app_labour_attendance_type: typeof result.user.mobile_app_labour_attendance,
        mobile_app_login: result.user.mobile_app_login,
        mobile_app_labour_attendance: result.user.mobile_app_labour_attendance,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      user: result.user,
      token: result.token,
      tokenId: result.tokenId,
      expiresAt: result.expiresAt,
    });
  } catch (error) {
    if (requestId) {
      console.info('mobile.permission_response', {
        requestId,
        clientType,
        endpoint: 'POST /api/auth/login',
        httpStatus: error instanceof AppError ? error.statusCode : 500,
        userFieldsPresent: false,
      });
    }
    return next(error);
  }
}

export async function logoutHandler(req: Request, res: Response, next: NextFunction) {
  const authorization = req.header('authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const claims = token ? readAuthToken(token) : null;
  try {
    if (claims) {
      await revokeAuthSession(claims.jti);
      console.info('auth.logout', { userId: claims.sub, username: claims.username, tokenId: claims.jti });
    }
    return res.status(200).json({ success: true, message: 'Logout successful' });
  } catch (error) {
    return next(error);
  }
}
