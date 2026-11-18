// ============================================================================
// WORKFLOW API SERVICE
// ============================================================================

import { apiFetch } from './api'

/** 404 / missing workflow setup — must not break Opening Balance edit. */
function isWorkflowNotFoundError(error: unknown): boolean {
  const err = error as { status?: number; message?: string }
  if (err?.status === 404) return true
  const msg = String(err?.message || '').toLowerCase()
  return (
    msg.includes('workflow not found') ||
    msg.includes('not found') ||
    msg.includes('"message":"workflow not found"') ||
    msg.includes('404')
  )
}

export interface WorkflowStep {
  stepNumber: number;
  userId: string;
  userName: string;
  conditionLabel: string;
  minAmount: number | null;
  maxAmount: number | null;
  allowedActions?: string | string[];
  nextStepUserId: string | null;
  nextStepUserName: string;
}

export interface CreateWorkflowRequest {
  businessUnitId: string;
  moduleId: number;
  documentId: number;
  moduleName: string;
  documentName: string;
  steps: WorkflowStep[];
}

export interface WorkflowResponse {
  data: {
    id: string;
    businessUnitId: string;
    moduleId: number;
    documentId: number;
    moduleName: string;
    documentName: string;
    steps: WorkflowStep[];
    status: string;
    createdBy: string;
    createdAt: string;
    updatedAt: string;
  };
  status: string;
  message?: string;
}

export interface WorkflowGetResponse {
  steps: WorkflowStep[];
  status: string;
  createdBy: string;
}

export const workflowAPI = {
  /**
   * Create a new workflow
   */
  async create(payload: CreateWorkflowRequest): Promise<WorkflowResponse> {
    return apiFetch('/workflows', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  /**
   * Get workflow by Business Unit + Module + Document
   */
  async get(businessUnitId: string, moduleId: number, documentId: number): Promise<WorkflowGetResponse | null> {
    try {
      return await apiFetch(`/workflows/${businessUnitId}/${moduleId}/${documentId}`, {
        method: 'GET'
      });
    } catch (error: unknown) {
      if (isWorkflowNotFoundError(error)) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Workflow setup by business unit + document only (ignores moduleId 8 vs 11 mismatch).
   */
  async getSetupForDocument(
    businessUnitId: string,
    documentId: number,
  ): Promise<(WorkflowGetResponse & { moduleId: number; documentId: number }) | null> {
    try {
      return await apiFetch(`/workflows/setup/${businessUnitId}/${documentId}`, {
        method: 'GET',
      });
    } catch (error: unknown) {
      if (isWorkflowNotFoundError(error)) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Update existing workflow
   */
  async update(
    businessUnitId: string,
    moduleId: number,
    documentId: number,
    payload: { moduleName?: string; documentName?: string; steps: WorkflowStep[] }
  ): Promise<WorkflowResponse> {
    return apiFetch('/workflows', {
      method: 'PUT',
      body: JSON.stringify({
        businessUnitId,
        moduleId,
        documentId,
        ...payload,
      }),
    });
  },

  /**
   * List workflow definitions configured for a business unit
   */
  async getByBusinessUnit(businessUnitId: string): Promise<
    Array<{ moduleId: number; documentId: number; steps: WorkflowStep[] }>
  > {
    try {
      const res = await apiFetch(`/workflows/business-unit/${businessUnitId}`, { method: 'GET' });
      return Array.isArray(res) ? res : res?.data ?? [];
    } catch {
      return [];
    }
  },

  /**
   * Delete workflow
   */
  async delete(businessUnitId: string, moduleId: number, documentId: number): Promise<void> {
    await apiFetch(`/workflows/${businessUnitId}/${moduleId}/${documentId}`, {
      method: 'DELETE'
    });
  },

  /**
   * Check if workflow exists
   */
  async getMyAssignments(businessUnitId?: string): Promise<
    Array<{
      business_unit_id: string
      module_id: number
      document_id: number
      module_name: string
      document_name: string
    }>
  > {
    try {
      const q = businessUnitId ? `?businessUnitId=${encodeURIComponent(businessUnitId)}` : ''
      const res = await apiFetch(`/workflows/assignments/me${q}`, { method: 'GET' })
      return res?.assignments ?? []
    } catch {
      return []
    }
  },

  async checkExists(businessUnitId: string, moduleId: number, documentId: number): Promise<boolean> {
    try {
      const response = await apiFetch('/workflows/check-exists', {
        method: 'POST',
        body: JSON.stringify({ businessUnitId, moduleId, documentId })
      });
      return Boolean(response?.exists ?? response?.data?.exists);
    } catch (error) {
      return false;
    }
  },

  /**
   * ✅ NEW: Get user's role for a document type ('maker'|'approver'|null)
   */
  async getNotificationRole(documentId: string | number, userId: string): Promise<'maker' | 'approver' | null> {
    try {
      const response = await apiFetch(`/workflows/documents/notification-role?documentId=${documentId}`, {
        method: 'GET',
        headers: { 'X-User-Id': userId }
      });
      return response?.role ?? null;
    } catch (error) {
      console.error('Error getting notification role:', error);
      return null;
    }
  },

  /**
   * ✅ NEW: Get documents awaiting this approver's action
   */
  async getApproverInbox(documentId: string | number, userId: string): Promise<any[]> {
    try {
      const response = await apiFetch(`/workflows/documents/approver-inbox?documentId=${documentId}`, {
        method: 'GET',
        headers: { 'X-User-Id': userId }
      });
      return response?.inbox ?? [];
    } catch (error) {
      console.error('Error getting approver inbox:', error);
      return [];
    }
  }
}
