import { apiFetch } from './api'

export interface WorkflowDocumentStatus {
  documentReferenceId: string
  currentStepNumber: number
  currentUserId: string | null
  currentUserName: string | null
  actionByUserId: string | null
  actionByUserName: string | null
  status: string
  /** Last workflow action (Approve, Reject, Send Back, Submit, …). */
  action?: string | null
  rejectionReason?: string | null
  actionReason?: string | null
  canApprove: boolean
}

export interface WorkflowDocumentStatusMap {
  [documentReferenceId: string]: WorkflowDocumentStatus
}

export const workflowDocumentAPI = {
  async start(params: {
    businessUnitId: string
    moduleId: number
    documentId: number
    documentReferenceId: string
    documentAmount?: number
  }): Promise<{ started: boolean; status?: string }> {
    return apiFetch('/workflows/documents/start', {
      method: 'POST',
      body: JSON.stringify(params),
    })
  },

  async getStatusMap(params: {
    businessUnitId: string
    moduleId: number
    documentId: number
    documentReferenceIds: string[]
  }): Promise<WorkflowDocumentStatusMap> {
    if (!params.documentReferenceIds.length) return {}
    const refs = params.documentReferenceIds.join(',')
    const q = new URLSearchParams({
      businessUnitId: params.businessUnitId,
      moduleId: String(params.moduleId),
      documentId: String(params.documentId),
      references: refs,
    })
    const res = await apiFetch(`/workflows/documents/status?${q.toString()}`, { method: 'GET' })
    return res?.statuses ?? res?.data?.statuses ?? {}
  },

  /** Tries module ids (e.g. Finance 11 vs legacy 8) until a status row is found. */
  async getStatusMapFlexible(params: {
    businessUnitId: string
    moduleIds: number[]
    documentId: number
    documentReferenceIds: string[]
  }): Promise<{ map: WorkflowDocumentStatusMap; moduleId: number }> {
    const ids = params.moduleIds.filter((id, i, arr) => arr.indexOf(id) === i)
    let lastModuleId = ids[0] ?? 11
    let lastMap: WorkflowDocumentStatusMap = {}
    for (const moduleId of ids) {
      lastModuleId = moduleId
      const map = await this.getStatusMap({
        businessUnitId: params.businessUnitId,
        moduleId,
        documentId: params.documentId,
        documentReferenceIds: params.documentReferenceIds,
      })
      lastMap = map
      const hit = params.documentReferenceIds.some((ref) => map[ref])
      if (hit) return { map, moduleId }
    }
    return { map: lastMap, moduleId: lastModuleId }
  },

  async getPending(params: {
    businessUnitId: string
    moduleId: number
    documentId: number
  }): Promise<
    Array<{
      document_reference_id: string
      document_name?: string
      status?: string
      current_user_name?: string
    }>
  > {
    const q = new URLSearchParams({
      businessUnitId: params.businessUnitId,
      moduleId: String(params.moduleId),
      documentId: String(params.documentId),
    })
    const res = await apiFetch(`/workflows/documents/pending?${q.toString()}`, { method: 'GET' })
    return res?.pending ?? []
  },

  /** Pending approvals for logged-in user on a screen (matches Work Flow assignee). */
  async getPendingForUser(
    documentId: number,
    businessUnitId?: string,
  ): Promise<
    Array<{
      business_unit_id?: string
      module_id?: number
      document_id?: number
      document_reference_id: string
      document_name?: string
      status?: string
      current_user_name?: string
      document_amount?: number
    }>
  > {
    const q = new URLSearchParams({ documentId: String(documentId) })
    if (businessUnitId) q.set('businessUnitId', businessUnitId)
    const res = await apiFetch(`/workflows/documents/pending-for-user?${q.toString()}`, {
      method: 'GET',
    })
    return res?.pending ?? []
  },

  /** Opening balances (etc.) sent back to maker — workflow action "Send Back", current assignee. */
  async getSentBackForUser(
    documentId: number,
    businessUnitId?: string,
  ): Promise<
    Array<{
      business_unit_id?: string
      module_id?: number
      document_id?: number
      document_reference_id: string
      document_name?: string
      status?: string
      current_user_name?: string
      document_amount?: number
    }>
  > {
    const q = new URLSearchParams({ documentId: String(documentId) })
    if (businessUnitId) q.set('businessUnitId', businessUnitId)
    const res = await apiFetch(`/workflows/documents/sent-back-for-user?${q.toString()}`, {
      method: 'GET',
    })
    return res?.pending ?? []
  },

  /** Inbox built from Work Flow setup module_id + runtime rows for this approver. */
  async getApproverInbox(
    documentId: number,
    businessUnitId?: string,
  ): Promise<{
    inbox: Array<{
      business_unit_id?: string
      module_id?: number
      document_id?: number
      document_reference_id: string
      document_name?: string
      status?: string
      current_user_name?: string
      user_name?: string
      document_amount?: number
    }>
    assignments: Array<{
      business_unit_id: string
      module_id: number
      document_id: number
      module_name?: string
      document_name?: string
      user_name?: string
    }>
  }> {
    const q = new URLSearchParams({ documentId: String(documentId) })
    if (businessUnitId) q.set('businessUnitId', businessUnitId)
    const res = await apiFetch(`/workflows/documents/approver-inbox?${q.toString()}`, {
      method: 'GET',
    })
    return {
      inbox: res?.inbox ?? [],
      assignments: res?.assignments ?? [],
    }
  },

  async approve(params: {
    businessUnitId: string
    moduleId: number
    documentId: number
    documentReferenceId: string
    action?: string
    rejectionReason?: string
    actionReason?: string
  }): Promise<{ success: boolean; status: string; message?: string }> {
    return apiFetch('/workflows/documents/approve', {
      method: 'POST',
      body: JSON.stringify({ ...params, action: params.action || 'Approve' }),
    })
  },

  /** Gmail to approver (users.email) with Opening Balance approval link. */
  async notifyApprover(params: {
    businessUnitId: string
    moduleId: number
    documentId: number
    documentReferenceId: string
  }): Promise<WorkflowNotifyEmailResult> {
    return apiFetch('/workflows/documents/notify-approver', {
      method: 'POST',
      body: JSON.stringify(params),
    })
  },
}

export type WorkflowNotifyEmailResult = {
  sent: boolean
  skipped?: boolean
  reason?: string
  to?: string
  error?: string
  resolvedBy?: string
}
