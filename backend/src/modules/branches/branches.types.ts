/**
 * @file branches.types.ts
 * @description Types for the User Branches module.
 */

export interface Branch {
  id: string;
  organization_id: string | null;
  branch_code: string | null;
  branch_name: string;
  address: string | null;
  contact_no: string | null;
  status: string;
  latitude: number | null;
  longitude: number | null;
  attendance_radius_meters: number;
  attendance_geofence_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface BranchCreateDTO {
  organization_id?: string | null;
  branch_code?: string | null;
  branch_name: string;
  address?: string | null;
  contact_no?: string | null;
  status?: string;
  latitude?: number | null;
  longitude?: number | null;
  attendance_radius_meters?: number;
  attendance_geofence_enabled?: boolean;
}

export interface BranchUpdateDTO {
  branch_code?: string | null;
  branch_name: string;
  address?: string | null;
  contact_no?: string | null;
  status?: string;
  latitude?: number | null;
  longitude?: number | null;
  attendance_radius_meters?: number;
  attendance_geofence_enabled?: boolean;
}

export interface UserBranchAssignment {
  branch_ids: string[];
  default_branch_id: string | null;
}
