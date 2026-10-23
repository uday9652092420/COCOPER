import type { ErrorRequestHandler, Response } from 'express';
import { AppError } from '../../utils/AppError.js';

function errorCode(error: unknown, status: number): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'details' in error &&
    typeof error.details === 'object' &&
    error.details !== null &&
    'code' in error.details &&
    typeof error.details.code === 'string'
  ) {
    return error.details.code;
  }

  const message = error instanceof Error ? error.message.toLowerCase() : '';
  if (message.includes('geofence')) return 'GEOFENCE_VIOLATION';
  if (message.includes('branch is not assigned')) return 'BRANCH_NOT_ASSIGNED';
  if (message.includes('labour master')) return 'LABOUR_LINK_REQUIRED';
  if (message.includes('attendance') && message.includes('not found')) return 'ATTENDANCE_NOT_FOUND';
  if (message.includes('already been checked out')) return 'ATTENDANCE_ALREADY_CHECKED_OUT';
  if (message.includes('already been recorded')) return 'ATTENDANCE_ALREADY_RECORDED';

  switch (status) {
    case 400: return 'INVALID_REQUEST';
    case 401: return 'AUTHENTICATION_REQUIRED';
    case 403: return 'PERMISSION_DENIED';
    case 404: return 'NOT_FOUND';
    case 409: return 'ATTENDANCE_CONFLICT';
    case 422: return 'VALIDATION_ERROR';
    default: return 'INTERNAL_SERVER_ERROR';
  }
}

export function sendMobileApiError(
  res: Response,
  error: unknown,
): void {
  const status = error instanceof AppError ? error.statusCode : 500;
  const message = status >= 500
    ? 'The attendance request could not be completed'
    : error instanceof Error
      ? error.message
      : 'Invalid attendance request';
  res.status(status).json({
    success: false,
    error: {
      code: errorCode(error, status),
      message,
    },
  });
}

export const mobileApiErrorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  sendMobileApiError(res, error);
};
