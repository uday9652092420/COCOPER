/**
 * File: src/components/Masters/CostCenterModal.tsx
 * Purpose: Modal form to create or edit a Cost Center entity.
 */

import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { CostCenter } from '../../stores/costCentersStore'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'
import { saveCostCenter, getNextCostCenterCode } from '../../services/costCentersApi'
import { getDocumentSequencing, saveDocumentSequencing, type DocumentSequencingRow } from '../../services/documentSequencingApi'
import { useAuth } from '../../context/AuthContext'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { toast } from 'sonner'

/**
 * Props for CostCenterModal
 */
interface Props {
  open: boolean
  initial?: CostCenter | null
  onClose: () => void
  onSave: (payload: Omit<CostCenter, 'id'> | CostCenter) => void
  simplified?: boolean // If true, only show Name and Description fields (for PR modal)
  businessUnitId?: string // For simplified mode - auto-associate with business unit
  businessUnitName?: string // For simplified mode - business unit name to save
  orgId?: string // Organization ID for creating cost center with organization context
}

function buildCodeFromSequencingRow(row: DocumentSequencingRow): { code: string; seedNum: number; width: number; increment: number } {
  const prefix = (row.prefix || '').trim()
  const seedStr = (row.seed_value || '').trim()
  const seedNum = parseInt(seedStr, 10) || 0
  const increment = parseInt(String(row.increment_value), 10) || 1
  const width = seedStr.length || 1
  const seedPadded = String(seedNum).padStart(width, '0')
  const code = prefix && seedStr ? `${prefix}-${seedPadded}` : prefix || seedPadded || ''
  return { code, seedNum, width, increment }
}

/**
 * CostCenterModal - modal UI to add / edit cost centers.
 * - Fields: code, name, businessUnitId (optional), description
 * - Validates name required.
 * - Simplified mode uses document sequencing (same as CostCentersPage).
 */
export default function CostCenterModal({ open, initial = null, onClose, onSave, simplified = false, businessUnitId: propBusinessUnitId = undefined, businessUnitName: propBusinessUnitName = undefined, orgId: propOrgId = undefined }: Props) {
  const businessUnits = useBusinessUnitsStore((s) => s.businessUnits)
  const { organization, language } = useAuth()
  const [resources, setResources] = useState<Record<string, string>>({})

  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  useEffect(() => {
    const loadResources = async () => {
      if (!organization) return
      try {
        const userOrgId = organization.id?.toString()
        if (!userOrgId) {
          console.warn('[CostCenterModal] No organization ID available')
          return
        }
        const resourcesArray = await getResourcesAsArray(userOrgId, language || 'en', 601)
        const resourcesMap: Record<string, string> = {}
        resourcesArray.forEach((r: { resource_key: string; resource_value: string }) => {
          resourcesMap[r.resource_key] = r.resource_value
        })
        setResources(resourcesMap)
      } catch (err) {
        console.error('[CostCenterModal] Error loading resources:', err)
      }
    }
    loadResources()
  }, [language, organization])

  const [code, setCode] = useState(initial?.code ?? '')
  const [name, setName] = useState(initial?.name ?? '')
  const [businessUnitId, setBusinessUnitId] = useState<string | undefined>(initial?.businessUnitId)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [loadingCode, setLoadingCode] = useState(false)
  const [seqRow, setSeqRow] = useState<DocumentSequencingRow | null>(null)
  const [seqSeed, setSeqSeed] = useState(0)
  const [seqIncrement, setSeqIncrement] = useState(1)
  const [seqSeedWidth, setSeqSeedWidth] = useState(1)

  useEffect(() => {
    if (!open) return
    setCode(initial?.code ?? '')
    setName(initial?.name ?? '')
    setBusinessUnitId(propBusinessUnitId ?? initial?.businessUnitId)
    setDescription(initial?.description ?? '')
    if (!initial?.id) {
      setSeqRow(null)
      setSeqSeed(0)
      setSeqIncrement(1)
      setSeqSeedWidth(1)
    }
  }, [open, initial, propBusinessUnitId])

  // Load document sequencing for simplified create (same pattern as CostCentersPage)
  useEffect(() => {
    if (!open || !simplified || initial?.id) return

    const orgId = propOrgId || organization?.id?.toString()
    const buId = propBusinessUnitId
    if (!orgId || !buId) return

    let cancelled = false
    const loadSequencing = async () => {
      setLoadingCode(true)
      try {
        const seqRows = await getDocumentSequencing(orgId, buId)
        const costCenterRow = seqRows.find(
          (r) => r.document_type.trim().toLowerCase() === 'cost centers'
        )
        if (cancelled) return

        if (costCenterRow) {
          const { code: newCode, seedNum, width, increment } = buildCodeFromSequencingRow(costCenterRow)
          setSeqRow(costCenterRow)
          setSeqSeed(seedNum)
          setSeqIncrement(increment)
          setSeqSeedWidth(width)
          setCode(newCode)
        } else {
          setSeqRow(null)
          setCode('')
        }
      } catch (err) {
        console.error('[CostCenterModal] Error loading document sequencing:', err)
        if (!cancelled) setCode('')
      } finally {
        if (!cancelled) setLoadingCode(false)
      }
    }

    loadSequencing()
    return () => {
      cancelled = true
    }
  }, [open, simplified, initial?.id, propOrgId, propBusinessUnitId, organization?.id])

  function validate() {
    if (!name || name.trim() === '') {
      toast.error(getResource('validation.costCenterNameRequired', 'Name is required'))
      return false
    }
    return true
  }

  async function handleSave() {
    if (!validate()) return
    setIsSaving(true)

    const finalBusinessUnitId = simplified ? propBusinessUnitId : businessUnitId
    let finalBusinessUnitName: string | undefined = propBusinessUnitName
    if (!finalBusinessUnitName && finalBusinessUnitId && businessUnits?.length) {
      const selectedBU = businessUnits.find((bu) => bu.id === finalBusinessUnitId)
      finalBusinessUnitName = selectedBU?.name || undefined
    }

    const orgId = propOrgId || organization?.id?.toString()
    let finalCode = code?.trim()

    if (!initial?.id && !finalCode) {
      if (seqRow) {
        const { code: seqCode } = buildCodeFromSequencingRow(seqRow)
        finalCode = seqCode
      }
      if (!finalCode) {
        const fallbackCode = await getNextCostCenterCode()
        if (!fallbackCode) {
          toast.error(getResource('validation.failedToGenerateCode', 'Failed to generate cost center code'))
          setIsSaving(false)
          return
        }
        finalCode = fallbackCode
      }
    }

    if (!orgId && !initial?.id) {
      toast.error(getResource('validation.failedToSaveCostCenter', 'Organization is required'))
      setIsSaving(false)
      return
    }

    const payload = initial?.id
      ? {
          id: initial.id,
          name: name.trim(),
          description: description?.trim() || undefined,
          business_unit_id: finalBusinessUnitId || undefined,
          ...(finalBusinessUnitName ? { business_unit_name: finalBusinessUnitName } : {}),
        }
      : {
          org_id: orgId,
          code: finalCode,
          name: name.trim(),
          business_unit_id: finalBusinessUnitId || undefined,
          business_unit_name: finalBusinessUnitName,
          description: description?.trim() || undefined,
          is_active: true,
        }

    try {
      const savedCC = await saveCostCenter(payload as Parameters<typeof saveCostCenter>[0])

      const isUpdate = Boolean(initial?.id)
      const successMessage = isUpdate
        ? getResource('notifications.costCenterUpdateSuccess', 'Cost Center updated successfully')
        : getResource('notifications.costCenterCreateSuccess', 'Cost Center created successfully')

      const responseData = (savedCC as { data?: Record<string, unknown> }).data || savedCC

      const enrichedCC: CostCenter = {
        id:
          (responseData as { id?: string }).id ||
          (savedCC as { id?: string }).id ||
          initial?.id ||
          '',
        code: (responseData as { code?: string }).code || (savedCC as { code?: string }).code || finalCode || '',
        name: (responseData as { name?: string }).name || (savedCC as { name?: string }).name || name.trim(),
        description:
          (responseData as { description?: string }).description ||
          (savedCC as { description?: string }).description ||
          description?.trim(),
        businessUnitId:
          (responseData as { business_unit_id?: string }).business_unit_id ||
          (savedCC as { business_unit_id?: string }).business_unit_id ||
          finalBusinessUnitId,
      }

      const enrichedWithBackendProps = {
        ...enrichedCC,
        ...((responseData as { org_id?: string }).org_id && { org_id: (responseData as { org_id: string }).org_id }),
        ...((responseData as { business_unit_id?: string }).business_unit_id && {
          business_unit_id: (responseData as { business_unit_id: string }).business_unit_id,
        }),
        ...((responseData as { is_active?: boolean }).is_active !== undefined && {
          is_active: (responseData as { is_active: boolean }).is_active,
        }),
      }

      // Advance document sequence after create — same as CostCentersPage
      if (!isUpdate && seqRow && orgId && finalBusinessUnitId) {
        const nextSeed = Number(seqSeed) + Number(seqIncrement)
        const nextSeedPadded = String(nextSeed).padStart(seqSeedWidth, '0')
        setSeqSeed(nextSeed)
        saveDocumentSequencing({
          orgId,
          businessUnitId: finalBusinessUnitId,
          rows: [{ ...seqRow, seed_value: nextSeedPadded }],
        }).catch(() => {
          /* non-critical */
        })
      }

      toast.success(successMessage)
      onSave(enrichedWithBackendProps)
      onClose()
    } catch (error) {
      console.error('[CostCenterModal] Save error:', error)
      const errMsg =
        error instanceof Error ? error.message : getResource('validation.failedToSaveCostCenter', 'Failed to save cost center')
      toast.error(getResource('validation.errorSavingCostCenter', 'Error saving cost center: ') + errMsg)
    } finally {
      setIsSaving(false)
    }
  }

  if (!open) return null

  return (
    <div role="dialog" aria-modal className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-lg shadow-lg border">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">
              {initial ? getResource('dialog.costCenter.titleEdit', 'Edit Cost Center') : getResource('dialog.costCenter.title', 'New Cost Center')}
            </h3>
            <p className="text-sm text-slate-500">
              {getResource('dialog.costCenter.description', 'Cost centers can be global or attached to a Business Unit')}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100" aria-label={getResource('dialog.closeButton', 'Close')}>
            <X className="w-4 h-4 text-slate-700" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {!simplified && (
            <div>
              <label className="text-xs text-slate-600">{getResource('dialog.costCenter.codeLabel', 'Code (short)')}</label>
              <input
                value={code ?? ''}
                onChange={(e) => setCode(e.target.value)}
                className="w-full mt-1 px-3 py-2 border rounded"
                placeholder={getResource('dialog.costCenter.codePlaceholder', 'e.g. OPS')}
              />
            </div>
          )}

          {simplified && !initial?.id && (
            <div>
              <label className="text-xs text-slate-600">{getResource('dialog.costCenter.codeLabel', 'Code')}</label>
              <input
                value={loadingCode ? getResource('buttons.loading', 'Loading...') : (code ?? '')}
                readOnly
                disabled
                className="w-full mt-1 px-3 py-2 border rounded bg-slate-50 text-slate-700"
              />
              <p className="text-xs text-slate-500 mt-0.5">
                {getResource('dialog.costCenter.codeAutoGenerated', 'Auto-generated from document sequencing')}
              </p>
            </div>
          )}

          <div>
            <label className="text-xs text-slate-600">{getResource('dialog.costCenter.nameLabel', 'Name')}</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full mt-1 px-3 py-2 border rounded"
              placeholder={getResource('dialog.costCenter.namePlaceholder', 'Cost center name')}
            />
          </div>

          {!simplified && (
            <div>
              <label className="text-xs text-slate-600">{getResource('dialog.costCenter.buLabel', 'Business Unit (optional)')}</label>
              <select
                value={businessUnitId ?? ''}
                onChange={(e) => setBusinessUnitId(e.target.value || undefined)}
                className="w-full mt-1 px-3 py-2 border rounded bg-white"
              >
                <option value="">{getResource('dialog.costCenter.buPlaceholder', 'Select Business Unit')}</option>
                {businessUnits?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="text-xs text-slate-600">{getResource('dialog.costCenter.descriptionLabel', 'Description')}</label>
            <textarea value={description ?? ''} onChange={(e) => setDescription(e.target.value)} className="w-full mt-1 px-3 py-2 border rounded" rows={3} />
          </div>
        </div>

        <div className="px-4 py-3 border-t flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-md border text-sm bg-white" disabled={isSaving}>
            {getResource('dialog.buttons.cancel', 'Cancel')}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || (simplified && !initial?.id && loadingCode)}
            className="px-4 py-2 rounded-md bg-emerald-600 text-white text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? getResource('buttons.saving', 'Saving...') : getResource('dialog.costCenter.saveButton', 'Save')}
          </button>
        </div>
      </div>
    </div>
  )
}
