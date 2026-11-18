/**
 * File: src/components/Finance/BudgetPage.tsx
 * Purpose: Budget module — list budgets and create/edit via full-page form.
 */

import React, { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Loader, ChevronRight } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog'
import { useAuth } from '../../context/AuthContext'
import { loadBusinessUnitsForUser, type BusinessUnitData } from '../../services/userScopedUnitsLoader'
import {
  getBudgets,
  getBudgetById,
  deleteBudget,
  type BudgetListItem,
  type BudgetPayload,
} from '../../services/budgetsApi'
import BudgetForm from './BudgetForm'

import { getOrgSettings } from '../../services/orgSettingsApi'
import dayjs from 'dayjs'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
import { AqPagination } from '../ui/AqPagination'

type ViewMode = 'list' | 'form'

export default function BudgetPage() {
  const { organization, language } = useAuth()
  const orgId = organization?.id?.toString() || ''

  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [budgets, setBudgets] = useState<BudgetListItem[]>([])
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editingBudget, setEditingBudget] = useState<BudgetPayload | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; id?: string; name?: string }>({
    open: false,
  })
  const [deleting, setDeleting] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const recordsPerPage = 10

  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')

  const loadList = useCallback(async () => {
    if (!orgId) return
    setLoading(true)
    setError(null)
    try {
      const [list, bus] = await Promise.all([
        getBudgets(orgId),
        loadBusinessUnitsForUser(),
      ])
      setBudgets(list)
      setBusinessUnits(bus)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load budgets')
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    if (viewMode === 'list') {
      loadList()
    }
  }, [viewMode, loadList])

  const handleNew = () => {
    setEditingBudget(null)
    setViewMode('form')
  }

  const handleEdit = async (budgetId: string) => {
    setLoading(true)
    setError(null)
    try {
      const budget = await getBudgetById(budgetId)
      if (!budget) {
        setError('Budget not found')
        return
      }
      setEditingBudget(budget)
      setViewMode('form')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load budget')
    } finally {
      setLoading(false)
    }
  }

  const handleSaved = () => {
    setViewMode('list')
    setEditingBudget(null)
  }

  const handleDelete = async () => {
    if (!deleteConfirm.id) return
    setDeleting(true)
    try {
      await deleteBudget(deleteConfirm.id)
      setDeleteConfirm({ open: false })
      await loadList()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete budget')
    } finally {
      setDeleting(false)
    }
  }

  const getBuName = (buId: string) => {
    const bu = businessUnits.find((b) => String(b.id) === buId)
    return bu?.name || buId
  }

  // Pagination logic
  const totalPages = Math.max(1, Math.ceil(budgets.length / recordsPerPage))
  const paginatedBudgets = budgets.slice(
    (currentPage - 1) * recordsPerPage,
    currentPage * recordsPerPage,
  )

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(1)
  }, [budgets, totalPages])

  //

  useEffect(() => {
  const loadOrganizationSettings = async () => {
    try {
      if (!organization?.id) return

      const settings = await getOrgSettings(organization.id.toString())

      if (settings?.dateFormat) {
        setDateFormat('DD-MM-YYYY')
      }
    } catch (err) {
      console.error('[BudgetPage] Failed loading org settings', err)
    }
  }

  loadOrganizationSettings()
}, [organization])


const formatDate = (dateValue: string | Date | null | undefined) => {
  if (!dateValue) return '—'
  return dayjs(dateValue).format(dateFormat)
}
//

  if (viewMode === 'form') {
    return (
      <BudgetForm
        budgetId={editingBudget?.budgetId}
        initialBudget={editingBudget}
        onSaved={handleSaved}
        onCancel={() => {
          setViewMode('list')
          setEditingBudget(null)
        }}
      />
    )
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
            <span>Workspace</span>
            <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
            <span>Finance</span>
            <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
            <strong aria-current="page" className="font-normal">Budgets</strong>
          </nav>
          <h1 className="aq-heading !text-2xl">Budgets</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">
            Create and manage budgets scoped to a Business Unit and Financial Year.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNew}
          className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]"
        >
          <Plus size={15} strokeWidth={1.65} aria-hidden="true" /> New
        </button>
      </div>

      <div className="aq-surface flex min-h-[320px] min-w-0 flex-col overflow-hidden">
        {error && <div className="m-4 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-3 py-2 text-sm text-[var(--aq-color-danger)]">{error}</div>}
        <div className="min-w-0 flex-1 overflow-auto border-y border-[var(--aq-color-border)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--aq-color-muted)]">
            <Loader className="h-5 w-5 animate-spin text-[var(--aq-color-primary)]" /> Loading budgets...
          </div>
        ) : (
          <table className="aq-table w-full min-w-[760px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">Budget Name</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">Business Unit</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">Financial Year</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">Status</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">Created</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {budgets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-[17px] py-12 text-center text-sm text-[var(--aq-color-muted)]">
                    No budgets defined yet. Create one to get started.
                  </td>
                </tr>
              ) : (
                paginatedBudgets.map((b) => {
                  const isApproved = (b.status || 'Draft') === 'Approved'
                  return (
                  <tr key={b.budgetId}>
                    <td className="px-[17px] py-2 text-[13px] font-medium">{b.budgetName}</td>
                    <td className="px-[17px] py-2 text-[13px]">
                      {b.businessUnitName || getBuName(b.businessUnitId)}
                    </td>
                    <td className="px-[17px] py-2 text-[13px]">{b.financialYearLabel || b.financialYearId}</td>
                    <td className="px-[17px] py-2 text-[13px]">
                      <span className={`aq-badge ${(b.status || 'Draft') === 'Approved' ? 'aq-badge--success' : 'aq-badge--info'}`}>
                        {b.status || 'Draft'}
                      </span>
                    </td>
                    <td className="px-[17px] py-2 text-[13px] text-[var(--aq-color-muted)]">
                      {/* {b.createdDate
                        ? formatDateDDMMYYYY(b.createdDate)
                        : '—'} */}
                        {formatDate(b.createdDate)}
                    </td>
                    <td className="px-[17px] py-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(b.budgetId!)}
                          className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
                          title="Edit"
                          aria-label="Edit budget"
                        >
                          <Pencil size={16} strokeWidth={1.65} />
                        </button>
                        <button
                          type="button"
                          disabled={isApproved}
                          onClick={() => {
                            if (isApproved) return
                            setDeleteConfirm({
                              open: true,
                              id: b.budgetId,
                              name: b.budgetName,
                            })
                          }}
                          className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)] disabled:cursor-not-allowed disabled:opacity-50"
                          title={isApproved ? 'Approved budgets cannot be deleted' : 'Delete'}
                          aria-label="Delete budget"
                        >
                          <Trash2
                            size={16}
                            strokeWidth={1.65}
                            className={isApproved ? 'text-[var(--aq-color-disabled-text)]' : ''}
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })
              )}
            </tbody>
          </table>
        )}
        </div>
        {budgets.length > 0 && (
          <AqPagination
            currentPage={currentPage}
            pageSize={recordsPerPage}
            totalItems={budgets.length}
            onPageChange={setCurrentPage}
            onInvalidPage={() => {}}
            labels={{
              showing: 'Showing',
              of: 'of',
              itemLabel: 'Budgets',
              previous: 'Previous',
              next: 'Next',
              page: 'Page',
              goToPage: 'Go to page',
              goToPagePlaceholder: 'Go to page',
              go: 'Go',
              invalidPage: (total) => `Please enter a page between 1 and ${total}`,
            }}
          />
        )}
      </div>

      <AlertDialog
        open={deleteConfirm.open}
        onOpenChange={(open) => !open && setDeleteConfirm({ open: false })}
      >
        <AlertDialogContent className="aq-surface">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Budget</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{deleteConfirm.name}&quot;? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="aq-button aq-button--danger h-[38px] !min-h-[38px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
