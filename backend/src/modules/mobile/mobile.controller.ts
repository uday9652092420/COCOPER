import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { verifyAuthToken } from '../auth/auth.token.js';
import { hashDiagnosticUserId } from '../auth/auth.repository.js';
import { AppError } from '../../utils/AppError.js';
import { getMobileBootstrap as getMobileBootstrapService } from './mobile.service.js';
import type { MobileAttendanceBranchScope } from './mobileAttendance.types.js';
import {
  checkoutMobileAttendanceRepo,
  createMobileAttendanceRepo,
  getTodayMobileAttendanceRepo,
  getOpenMobileAttendanceContextRepo,
  listAssignedAttendanceBranchesRepo,
  listMyMobileAttendanceRepo,
  resolveAssignedBranchRepo,
} from './mobileAttendance.repository.js';
import {
  assertAttendanceGeofenceConfigured,
  isWithinAttendanceGeofence,
  parseCoordinates,
} from './geofence.js';

function getBearerToken(req: Request): string {
  const authorization = req.header('authorization') ?? '';
  return authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
}

export async function getMobileBootstrapHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const requestId = randomUUID();
  res.setHeader('x-request-id', requestId);
  let diagnosticUserIdHash: string | null = null;
  let diagnosticOrganizationId: string | null = null;

  try {
    const token = getBearerToken(req);
    const claims = token ? await verifyAuthToken(token) : null;

    if (!claims) {
      console.info('mobile.permission_response', {
        requestId,
        clientType: 'mobile',
        endpoint: 'GET /api/mobile/bootstrap',
        httpStatus: 401,
        userIdHash: diagnosticUserIdHash,
        userFieldsPresent: false,
      });
      return next(new AppError('A valid bearer token is required', 401));
    }
    diagnosticUserIdHash = hashDiagnosticUserId(claims.sub);

    const bootstrap = await getMobileBootstrapService(claims.sub, requestId);

    if (!bootstrap) {
      console.info('mobile.permission_response', {
        requestId,
        clientType: 'mobile',
        endpoint: 'GET /api/mobile/bootstrap',
        httpStatus: 401,
        userIdHash: diagnosticUserIdHash,
        userFieldsPresent: false,
      });
      return next(new AppError('Authenticated organization user not found', 401));
    }
    diagnosticOrganizationId = bootstrap.organization.id;

    if (
      !bootstrap.user.mobile_app_login &&
      !bootstrap.user.mobile_app_labour_attendance
    ) {
      console.info('mobile.permission_response', {
        requestId,
        clientType: 'mobile',
        endpoint: 'GET /api/mobile/bootstrap',
        httpStatus: 403,
        userIdHash: diagnosticUserIdHash,
        organizationId: diagnosticOrganizationId,
        userFieldsPresent: true,
        mobile_app_login_type: typeof bootstrap.user.mobile_app_login,
        mobile_app_labour_attendance_type: typeof bootstrap.user.mobile_app_labour_attendance,
        mobile_app_login: bootstrap.user.mobile_app_login,
        mobile_app_labour_attendance: bootstrap.user.mobile_app_labour_attendance,
      });
      return next(new AppError('Mobile app access is not enabled for this user.', 403));
    }

    console.info('mobile.permission_response', {
      requestId,
      clientType: 'mobile',
      userIdHash: hashDiagnosticUserId(bootstrap.user.id),
      organizationId: diagnosticOrganizationId,
      endpoint: 'GET /api/mobile/bootstrap',
      httpStatus: 200,
      mobile_app_login_present: typeof bootstrap.user.mobile_app_login === 'boolean',
      mobile_app_login_type: typeof bootstrap.user.mobile_app_login,
      mobile_app_labour_attendance_present:
        typeof bootstrap.user.mobile_app_labour_attendance === 'boolean',
      mobile_app_labour_attendance_type: typeof bootstrap.user.mobile_app_labour_attendance,
      mobile_app_login: bootstrap.user.mobile_app_login,
      mobile_app_labour_attendance: bootstrap.user.mobile_app_labour_attendance,
    });

    return res.status(200).json(bootstrap);
  } catch (error) {
    console.info('mobile.permission_response', {
      requestId,
      clientType: 'mobile',
      endpoint: 'GET /api/mobile/bootstrap',
      httpStatus: error instanceof AppError ? error.statusCode : 500,
      userIdHash: diagnosticUserIdHash,
      organizationId: diagnosticOrganizationId,
      userFieldsPresent: false,
    });
    if (error instanceof AppError) return next(error);
    return next(new AppError('Failed to load mobile bootstrap data', 500, { cause: error }));
  }
}

async function getClaims(req: Request) {
  const token = getBearerToken(req);
  const claims = token ? await verifyAuthToken(token) : null;
  if (!claims) throw new AppError('A valid bearer token is required', 401);
  return claims;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function recordMobileCheckIn(req: Request) {
  const claims = await getClaims(req);
  const scope = await resolveAttendanceBranchScope(req, claims.sub, claims.organizationId, claims.isSuperAdmin);
  validateAttendanceLocation(req, scope);
  const attendance = await createMobileAttendanceRepo(
    claims.sub, scope.organization_id, scope.branch_id, scope.labour_id, scope.labour_name,
  );
  return { scope, attendance };
}

export async function createMobileAttendanceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { scope, attendance } = await recordMobileCheckIn(req);
    return res.status(201).json({
      success: true,
      data: {
        branch_id: scope.branch_id,
        business_date: attendance.attendance_date,
        status: 'CHECKED_IN',
        attendance,
      },
    });
  } catch (error) {
    return next(error instanceof AppError ? error : new AppError('Failed to record mobile attendance', 500, { cause: error }));
  }
}

function statusForAttendance(attendance: { out_time: string | null } | null): string {
  if (!attendance) return 'NOT_CHECKED_IN';
  return attendance.out_time === null ? 'CHECKED_IN' : 'CHECKED_OUT';
}

async function resolveAttendanceBranchScope(
  req: Request,
  userId: string,
  organizationId: string | null,
  isSuperAdmin: boolean,
) {
  if (isSuperAdmin || !organizationId) {
    throw new AppError('Only organization users can access mobile attendance', 403, { code: 'ORGANIZATION_USER_REQUIRED' });
  }
  const branchId = String(req.header('x-branch-id') ?? '').trim();
  if (!branchId || !isUuid(branchId)) {
    throw new AppError('A valid x-branch-id header is required', 422, { code: 'BRANCH_ID_REQUIRED' });
  }
  return resolveAttendanceBranchScopeForBranch(userId, organizationId, branchId);
}

export async function resolveAttendanceBranchScopeForBranch(
  userId: string,
  organizationId: string,
  branchId: string,
) {
  const scope = await resolveAssignedBranchRepo(userId, organizationId, branchId);
  if (!scope) {
    throw new AppError('Branch is not assigned to this user in the active organization', 403, { code: 'BRANCH_NOT_ASSIGNED' });
  }
  if (scope.branch_status.toUpperCase() !== 'ACTIVE') {
    throw new AppError('The assigned branch is inactive and cannot be used for attendance', 409, { code: 'BRANCH_INACTIVE' });
  }
  return scope;
}

export function validateAttendanceLocation(
  req: Request,
  scope: Pick<MobileAttendanceBranchScope, 'latitude' | 'longitude' | 'attendance_radius_meters' | 'attendance_geofence_enabled'>,
): void {
  assertAttendanceGeofenceConfigured(scope);
  const coordinates = parseCoordinates(req.body?.latitude, req.body?.longitude);
  if (!isWithinAttendanceGeofence(coordinates, scope)) {
    throw new AppError('Device location is outside the assigned branch attendance geofence', 403, { code: 'GEOFENCE_VIOLATION' });
  }
}

function mapTodayBranchGeofence(
  scope: Pick<MobileAttendanceBranchScope, 'latitude' | 'longitude' | 'attendance_radius_meters' | 'attendance_geofence_enabled'>,
) {
  if (scope.attendance_geofence_enabled) {
    assertAttendanceGeofenceConfigured(scope);
  }

  return {
    enabled: scope.attendance_geofence_enabled,
    latitude: scope.latitude,
    longitude: scope.longitude,
    radius_meters: scope.attendance_radius_meters,
  };
}

export async function getTodayMobileAttendanceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const claims = await getClaims(req);
    const scope = await resolveAttendanceBranchScope(req, claims.sub, claims.organizationId, claims.isSuperAdmin);
    const today = await getTodayMobileAttendanceRepo(
      claims.sub, scope.organization_id, scope.branch_id,
    );
    return res.status(200).json({
      success: true,
      data: {
        branch_id: scope.branch_id,
        branch_geofence: mapTodayBranchGeofence(scope),
        business_date: today.business_date,
        status: statusForAttendance(today.attendance),
        attendance: today.attendance,
      },
    });
  } catch (error) {
    return next(error instanceof AppError ? error : new AppError('Failed to load today attendance', 500, { cause: error }));
  }
}

export async function checkoutMobileAttendanceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const claims = await getClaims(req);
    const scope = await resolveAttendanceBranchScope(req, claims.sub, claims.organizationId, claims.isSuperAdmin);
    const today = await getTodayMobileAttendanceRepo(
      claims.sub, scope.organization_id, scope.branch_id,
    );
    if (!today.attendance) {
      return next(new AppError('No check-in exists for this branch and business date', 404, { code: 'CHECK_IN_NOT_FOUND' }));
    }
    if (today.attendance.out_time !== null) {
      return next(new AppError('Attendance has already been checked out', 409, { code: 'ATTENDANCE_ALREADY_CHECKED_OUT' }));
    }
    validateAttendanceLocation(req, scope);
    const attendance = await checkoutMobileAttendanceRepo(
      claims.sub, scope.organization_id, scope.branch_id,
    );
    if (!attendance) {
      return next(new AppError('Attendance has already been checked out', 409, { code: 'ATTENDANCE_ALREADY_CHECKED_OUT' }));
    }
    return res.status(200).json({
      success: true,
      data: {
        branch_id: scope.branch_id,
        business_date: attendance.attendance_date,
        status: 'CHECKED_OUT',
        attendance,
      },
    });
  } catch (error) {
    return next(error instanceof AppError ? error : new AppError('Failed to close mobile attendance', 500, { cause: error }));
  }
}

export async function legacyCheckoutMobileAttendanceHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  res.setHeader('Deprecation', 'true');
  res.setHeader('Link', '</api/mobile/labour-attendance/check-out>; rel="successor-version"');
  try {
    const claims = await getClaims(req);
    if (claims.isSuperAdmin || !claims.organizationId) {
      return next(new AppError('Only organization users can close mobile attendance', 403));
    }
    if (!isUuid(req.params.id)) {
      return next(new AppError('A valid attendance id is required', 422, { code: 'ATTENDANCE_ID_INVALID' }));
    }
    const openAttendance = await getOpenMobileAttendanceContextRepo(
      claims.sub, claims.organizationId, req.params.id,
    );
    if (!openAttendance) return next(new AppError('Open attendance record not found', 404, { code: 'ATTENDANCE_NOT_FOUND' }));
    const scope = await resolveAttendanceBranchScopeForBranch(
      claims.sub, claims.organizationId, openAttendance.branch_id,
    );
    validateAttendanceLocation(req, scope);
    const attendance = await checkoutMobileAttendanceRepo(
      claims.sub, claims.organizationId, scope.branch_id, req.params.id,
    );
    if (!attendance) return next(new AppError('Open attendance record not found', 404, { code: 'ATTENDANCE_NOT_FOUND' }));
    return res.status(200).json({ success: true, data: attendance });
  } catch (error) {
    return next(error instanceof AppError ? error : new AppError('Failed to close mobile attendance', 500, { cause: error }));
  }
}

export function legacyCreateMobileAttendanceHandler(req: Request, res: Response, next: NextFunction) {
  res.setHeader('Deprecation', 'true');
  res.setHeader('Link', '</api/mobile/labour-attendance/check-in>; rel="successor-version"');
  return recordMobileCheckIn(req)
    .then(({ attendance }) => res.status(201).json({ success: true, data: attendance }))
    .catch((error) => next(error instanceof AppError
      ? error
      : new AppError('Failed to record mobile attendance', 500, { cause: error })));
}

export async function listAssignedAttendanceBranchesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const claims = await getClaims(req);
    if (claims.isSuperAdmin || !claims.organizationId) {
      return next(new AppError('Only organization users can view attendance branch configuration', 403));
    }
    const branches = await listAssignedAttendanceBranchesRepo(claims.sub, claims.organizationId);
    return res.status(200).json({ success: true, data: branches });
  } catch (error) {
    return next(error instanceof AppError ? error : new AppError('Failed to load attendance branch configuration', 500, { cause: error }));
  }
}

export async function listMobileAttendanceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const claims = await getClaims(req);
    const scope = await resolveAttendanceBranchScope(req, claims.sub, claims.organizationId, claims.isSuperAdmin);
    const rows = await listMyMobileAttendanceRepo(
      claims.sub, scope.organization_id, scope.branch_id,
    );
    return res.status(200).json({ success: true, data: rows });
  } catch (error) {
    return next(error instanceof AppError ? error : new AppError('Failed to load mobile attendance', 500, { cause: error }));
  }
}