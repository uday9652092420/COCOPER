import { AppError } from '../../utils/AppError.js';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Geofence {
  latitude: number | null;
  longitude: number | null;
  attendance_radius_meters: number;
  attendance_geofence_enabled: boolean;
}

export function assertAttendanceGeofenceConfigured(
  geofence: Geofence,
): asserts geofence is Geofence & { latitude: number; longitude: number } {
  if (
    !geofence.attendance_geofence_enabled ||
    geofence.latitude === null ||
    geofence.longitude === null ||
    !Number.isInteger(geofence.attendance_radius_meters) ||
    geofence.attendance_radius_meters < 1 ||
    geofence.attendance_radius_meters > 5000
  ) {
    throw new AppError(
      'Attendance geofence is not configured for the assigned branch',
      409,
      { code: 'BRANCH_GEOFENCE_NOT_CONFIGURED' },
    );
  }
}

export function parseCoordinates(latitude: unknown, longitude: unknown): Coordinates {
  const latitudeMissing =
    latitude === undefined || latitude === null || (typeof latitude === 'string' && latitude.trim() === '');
  const longitudeMissing =
    longitude === undefined || longitude === null || (typeof longitude === 'string' && longitude.trim() === '');
  if (
    (typeof latitude !== 'number' && typeof latitude !== 'string') ||
    (typeof longitude !== 'number' && typeof longitude !== 'string')
  ) {
    throw new AppError('Valid latitude and longitude are required for this attendance action', 422);
  }
  const parsedLatitude = typeof latitude === 'number' ? latitude : Number(latitude);
  const parsedLongitude = typeof longitude === 'number' ? longitude : Number(longitude);

  if (
    latitudeMissing || longitudeMissing ||
    !Number.isFinite(parsedLatitude) || parsedLatitude < -90 || parsedLatitude > 90 ||
    !Number.isFinite(parsedLongitude) || parsedLongitude < -180 || parsedLongitude > 180
  ) {
    throw new AppError('Valid latitude and longitude are required for this attendance action', 422);
  }

  return { latitude: parsedLatitude, longitude: parsedLongitude };
}

export function isWithinAttendanceGeofence(point: Coordinates, geofence: Geofence): boolean {
  assertAttendanceGeofenceConfigured(geofence);

  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusMeters = 6_371_000;
  const latitudeDelta = radians(geofence.latitude - point.latitude);
  const longitudeDelta = radians(geofence.longitude - point.longitude);
  const haversine = Math.min(1, Math.max(0,
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(point.latitude)) *
      Math.cos(radians(geofence.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2));
  const distanceMeters = 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));

  return distanceMeters <= geofence.attendance_radius_meters;
}
