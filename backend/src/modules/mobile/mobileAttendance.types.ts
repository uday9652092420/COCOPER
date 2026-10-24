export interface MobileAttendanceRecord {
  id: string;
  labour_id: string | null;
  labour_name: string;
  user_id: string;
  attendance_date: string;
  in_time: string;
  out_time: string | null;
  total_working_hours: number;
  is_working: boolean;
  organization_id: string;
  branch_id: string;
}

export interface MobileAttendanceToday {
  business_date: string;
  attendance: MobileAttendanceRecord | null;
}

export interface MobileAttendanceBranchScope {
  organization_id: string;
  branch_id: string;
  branch_name: string;
  branch_status: string;
  latitude: number | null;
  longitude: number | null;
  attendance_radius_meters: number;
  attendance_geofence_enabled: boolean;
  labour_id: string | null;
  labour_name: string;
}

export interface MobileAttendanceBranchConfiguration {
  organization_id: string;
  branch_id: string;
  branch_name: string;
  latitude: number | null;
  longitude: number | null;
  attendance_radius_meters: number;
  attendance_geofence_enabled: boolean;
  is_default: boolean;
}

export interface OpenMobileAttendanceContext extends GeofenceConfigFields {
  id: string;
  branch_id: string;
  organization_id: string;
  user_id: string;
  out_time: string | null;
}

interface GeofenceConfigFields {
  latitude: number | null;
  longitude: number | null;
  attendance_radius_meters: number;
  attendance_geofence_enabled: boolean;
}