import { AppError } from '../../utils/AppError.js';

export const MAX_ATTENDANCE_RADIUS_METERS = 5000;

export interface BranchGeofenceInput {
  latitude?: unknown;
  longitude?: unknown;
  attendance_radius_meters?: unknown;
  attendance_geofence_enabled?: unknown;
}

export interface BranchGeofenceValues {
  latitude: number | null;
  longitude: number | null;
  attendance_radius_meters: number;
  attendance_geofence_enabled: boolean;
}

function optionalNumber(value: unknown, label: string): number | null {
  if (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  ) return null;
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new AppError(`${label} must be a valid number`, 422);
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new AppError(`${label} must be a valid number`, 422);
  }
  return parsed;
}

export function validateBranchGeofence(input: BranchGeofenceInput): BranchGeofenceValues {
  const latitude = optionalNumber(input.latitude, 'Latitude');
  const longitude = optionalNumber(input.longitude, 'Longitude');
  if (typeof input.attendance_radius_meters === 'string' && input.attendance_radius_meters.trim() === '') {
    throw new AppError('Attendance radius must be a valid number', 422);
  }
  const radiusValue = optionalNumber(input.attendance_radius_meters, 'Attendance radius');
  const radius = radiusValue ?? 100;
  const rawEnabled = input.attendance_geofence_enabled;
  if (
    rawEnabled !== undefined &&
    rawEnabled !== null &&
    rawEnabled !== true &&
    rawEnabled !== false &&
    rawEnabled !== 'true' &&
    rawEnabled !== 'false'
  ) {
    throw new AppError('Attendance geofence enabled must be true or false', 422);
  }
  const enabled = rawEnabled === true || rawEnabled === 'true';

  if (latitude !== null && (latitude < -90 || latitude > 90)) {
    throw new AppError('Latitude must be between -90 and 90', 422);
  }
  if (longitude !== null && (longitude < -180 || longitude > 180)) {
    throw new AppError('Longitude must be between -180 and 180', 422);
  }
  if (!Number.isInteger(radius) || radius < 1 || radius > MAX_ATTENDANCE_RADIUS_METERS) {
    throw new AppError(`Attendance radius must be an integer between 1 and ${MAX_ATTENDANCE_RADIUS_METERS} meters`, 422);
  }
  if (enabled && (latitude === null || longitude === null)) {
    throw new AppError('Latitude and longitude are required when attendance geofencing is enabled', 422);
  }

  return {
    latitude,
    longitude,
    attendance_radius_meters: radius,
    attendance_geofence_enabled: enabled,
  };
}
