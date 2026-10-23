import { Request, Response } from "express";
import {
  createLabourAttendanceRepository,
  deleteLabourAttendanceRepository,
  listLabourAttendanceRepository,
  updateLabourAttendanceRepository,
  updateLabourAttendanceGroupStatusRepository,
  deleteLabourAttendanceGroupRepository,
} from "./labourAttendance.repository.js";
import type { LabourAttendancePayload } from "./labourAttendance.types.js";
import { listMobileAttendanceRepo } from "../mobile/mobileAttendance.repository.js";

function requireOrganizationId(req: Pick<Request, "query" | "header">): string {
  const organizationId =
    (req.query.organizationId as string | undefined) || req.header("x-organization-id");
  if (!organizationId) throw { status: 400, message: "Organization ID is required" };
  return organizationId;
}

export async function listLabourAttendanceDetailsHandler(req: Request, res: Response) {
  try {
    const organizationId = requireOrganizationId(req);
    const branchId = req.header("x-branch-id") || undefined;
    const rows = await listMobileAttendanceRepo(organizationId, branchId ? [branchId] : undefined);
    const details = rows.map((row) => ({
      id: row.id,
      labour_id: row.labour_id,
      labour_name: row.labour_name,
      user_id: row.user_id,
      attendance_date: row.attendance_date,
      in_time: row.in_time,
      out_time: row.out_time,
      total_working_hours: Number(row.total_working_hours ?? 0),
      is_working: row.is_working,
      organization_id: row.organization_id,
      branch_id: row.branch_id,
      source: 'mobile' as const,
    }));
    res.json({ success: true, data: details });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message || "Failed to fetch labour attendance details" });
  }
}

export async function listLabourAttendanceHandler(req: Request, res: Response) {
  try {
    res.json({ success: true, data: await listLabourAttendanceRepository(requireOrganizationId(req)) });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message || "Failed to fetch labour payments" });
  }
}

export async function createLabourAttendanceHandler(req: Request, res: Response) {
  try {
    const organizationId = requireOrganizationId(req);
    const rows = Array.isArray(req.body?.records) ? req.body.records : [req.body];
    const created = [];
    for (const row of rows as LabourAttendancePayload[]) {
      if (!row.labour_name || !row.attendance_date) {
        throw { status: 400, message: "Labour name and attendance date are required" };
      }
      created.push(await createLabourAttendanceRepository(row, organizationId));
    }
    res.status(201).json({ success: true, data: created });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message || "Failed to save labour payments" });
  }
}

export async function updateLabourAttendanceHandler(req: Request<{ id: string }>, res: Response) {
  try {
    const row = await updateLabourAttendanceRepository(req.params.id, req.body, requireOrganizationId(req));
    if (!row) {
      res.status(404).json({ success: false, message: "Labour payment not found" });
      return;
    }
    res.json({ success: true, data: row });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message || "Failed to update labour payment" });
  }
}

export async function updateLabourAttendanceGroupStatusHandler(req: Request<{ groupId: string }>, res: Response) {
  try {
    const status = req.body?.status === "Approved" ? "Approved" : "Draft";
    const rows = await updateLabourAttendanceGroupStatusRepository(req.params.groupId, requireOrganizationId(req), status);
    res.json({ success: true, data: rows });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message || "Failed to update labour payment status" });
  }
}

export async function deleteLabourAttendanceGroupHandler(req: Request<{ groupId: string }>, res: Response) {
  try {
    const deleted = await deleteLabourAttendanceGroupRepository(req.params.groupId, requireOrganizationId(req));
    res.json({ success: true, data: deleted });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message || "Failed to delete labour payment" });
  }
}

export async function deleteLabourAttendanceHandler(req: Request<{ id: string }>, res: Response) {
  try {
    const deleted = await deleteLabourAttendanceRepository(req.params.id, requireOrganizationId(req));
    if (!deleted) {
      res.status(404).json({ success: false, message: "Labour payment not found" });
      return;
    }
    res.json({ success: true });
  } catch (error: any) {
    res.status(error.status || 500).json({ success: false, message: error.message || "Failed to delete labour payment" });
  }
}
