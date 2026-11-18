/**
 * File: src/components/Finance/JournalEntryCostCenterAmountsModal.tsx
 * Purpose: Enter amounts per cost center hierarchy level on a journal line.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Loader, X } from 'lucide-react'
import { toast } from 'sonner'
import { getCostCenterById } from '../../services/costCenterCrudApi'
import { useLocalizationStore } from '../../stores/localizationStore'
import {
  type AmountFormatSettings,
  formatLocalizedAmount,
  parseLocalizedAmount,
} from '../../utils/amountFormat'
import {
  type CostCenterDisplayLevel,
  getMaxHierarchyLevel,
} from '../../types/costCenterDisplayLevel'

export interface CostCenterAllocationRow {
  hierarchyNodeId: string
  name: string
  level: number
  amount: number
}

interface HierarchyNodeApi {
  id: string
  parent_id?: string | null
  name: string
}

interface Props {
  open: boolean
  costCenterId: string
  costCenterLabel?: string
  costCenterType: CostCenterDisplayLevel
  debitAmount?: number
  creditAmount?: number
  initialAllocations?: Array<{ hierarchyNodeId: string; amount: number }>
  readOnly?: boolean
  onClose: () => void
  onSave: (rows: CostCenterAllocationRow[]) => void
}

function roundAmount(value: number, decimalPlaces: number): number {
  const factor = 10 ** decimalPlaces
  return Math.round(value * factor) / factor
}

export function isCostCenterAllocationWithinLimit(
  allocatedTotal: number,
  debitAmount: number,
  creditAmount: number,
  decimalPlaces: number,
): boolean {
  const total = roundAmount(allocatedTotal, decimalPlaces)
  if (total <= 0) return true
  const debit = roundAmount(debitAmount || 0, decimalPlaces)
  const credit = roundAmount(creditAmount || 0, decimalPlaces)
  const limit = debit > 0 ? debit : credit > 0 ? credit : 0
  if (limit <= 0) return false
  return total <= limit
}

/** @deprecated Use isCostCenterAllocationWithinLimit */
export function isCostCenterAllocationTotalValid(
  allocatedTotal: number,
  debitAmount: number,
  creditAmount: number,
  decimalPlaces: number,
): boolean {
  return isCostCenterAllocationWithinLimit(allocatedTotal, debitAmount, creditAmount, decimalPlaces)
}

function getNodeLevel(nodeId: string, nodes: HierarchyNodeApi[]): number {
  let level = 1
  let current = nodes.find((n) => n.id === nodeId)
  while (current?.parent_id) {
    level += 1
    current = nodes.find((n) => n.id === current?.parent_id)
  }
  return level
}

function hasChildNodes(nodeId: string, nodes: HierarchyNodeApi[]): boolean {
  return nodes.some((n) => n.parent_id === nodeId)
}

type VisibleNode = {
  id: string
  name: string
  level: number
  parentId: string | null
  hasChildren: boolean
}

function buildVisibleNodes(nodes: HierarchyNodeApi[], costCenterType: CostCenterDisplayLevel): VisibleNode[] {
  const maxLevel = getMaxHierarchyLevel(costCenterType)
  const ordered: VisibleNode[] = []

  const walk = (parentId: string | null) => {
    const children = nodes.filter((n) => (n.parent_id || null) === parentId)
    for (const child of children) {
      const nodeLevel = getNodeLevel(child.id, nodes)
      if (nodeLevel <= maxLevel) {
        ordered.push({
          id: child.id,
          name: child.name,
          level: nodeLevel,
          parentId: child.parent_id || null,
          hasChildren: hasChildNodes(child.id, nodes),
        })
      }
      if (nodeLevel < maxLevel) {
        walk(child.id)
      }
    }
  }

  walk(null)
  return ordered
}

function getVisibleChildIds(nodeId: string, visibleNodes: VisibleNode[]): string[] {
  return visibleNodes.filter((n) => n.parentId === nodeId).map((n) => n.id)
}

function hasSubtreeAmount(
  nodeId: string,
  visibleNodes: VisibleNode[],
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
): boolean {
  if (parseLocalizedAmount(amounts[nodeId] || '', amountFormatSettings) > 0) return true
  return getVisibleChildIds(nodeId, visibleNodes).some((childId) =>
    hasSubtreeAmount(childId, visibleNodes, amounts, amountFormatSettings),
  )
}

function getDirectAmount(
  nodeId: string,
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
): number {
  return parseLocalizedAmount(amounts[nodeId] || '', amountFormatSettings)
}

function childrenHaveEnteredAmounts(
  nodeId: string,
  visibleNodes: VisibleNode[],
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
): boolean {
  return getVisibleChildIds(nodeId, visibleNodes).some((childId) =>
    hasSubtreeAmount(childId, visibleNodes, amounts, amountFormatSettings),
  )
}

function getChildrenEffectiveSum(
  nodeId: string,
  visibleNodes: VisibleNode[],
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
): number {
  return getVisibleChildIds(nodeId, visibleNodes).reduce(
    (sum, childId) =>
      sum + getEffectiveAmount(childId, visibleNodes, amounts, amountFormatSettings),
    0,
  )
}

/** Parent has a fixed budget; children must distribute that total. */
function hasParentBudget(
  nodeId: string,
  visibleNodes: VisibleNode[],
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
): boolean {
  const childIds = getVisibleChildIds(nodeId, visibleNodes)
  if (childIds.length === 0) return false
  return getDirectAmount(nodeId, amounts, amountFormatSettings) > 0
}

function getEffectiveAmount(
  nodeId: string,
  visibleNodes: VisibleNode[],
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
): number {
  const childIds = getVisibleChildIds(nodeId, visibleNodes)
  const direct = getDirectAmount(nodeId, amounts, amountFormatSettings)

  if (childIds.length === 0) return direct
  if (hasParentBudget(nodeId, visibleNodes, amounts, amountFormatSettings)) return direct

  if (childrenHaveEnteredAmounts(nodeId, visibleNodes, amounts, amountFormatSettings)) {
    return childIds.reduce(
      (sum, childId) => sum + getEffectiveAmount(childId, visibleNodes, amounts, amountFormatSettings),
      0,
    )
  }
  return direct
}

function isReadOnlyAmount(
  nodeId: string,
  visibleNodes: VisibleNode[],
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
  editingNodeId: string | null,
): boolean {
  if (editingNodeId === nodeId) return false

  const childIds = getVisibleChildIds(nodeId, visibleNodes)
  if (childIds.length === 0) return false
  if (hasParentBudget(nodeId, visibleNodes, amounts, amountFormatSettings)) return true
  return childrenHaveEnteredAmounts(nodeId, visibleNodes, amounts, amountFormatSettings)
}

function validateChildDistribution(
  visibleNodes: VisibleNode[],
  amounts: Record<string, string>,
  amountFormatSettings: AmountFormatSettings,
  decimalPlaces: number,
): string | null {
  for (const node of visibleNodes) {
    const childIds = getVisibleChildIds(node.id, visibleNodes)
    if (childIds.length === 0) continue

    const parentBudget = getDirectAmount(node.id, amounts, amountFormatSettings)
    if (parentBudget <= 0) continue

    const anyChildAmount = childrenHaveEnteredAmounts(
      node.id,
      visibleNodes,
      amounts,
      amountFormatSettings,
    )
    if (!anyChildAmount) continue

    const childrenSum = getChildrenEffectiveSum(node.id, visibleNodes, amounts, amountFormatSettings)
    if (roundAmount(childrenSum, decimalPlaces) !== roundAmount(parentBudget, decimalPlaces)) {
      return `"${node.name}" sub-level amounts must total ${formatLocalizedAmount(parentBudget, amountFormatSettings)}.`
    }
  }
  return null
}

const LEVEL_ROW_STYLES: Record<number, string> = {
  1: 'bg-indigo-100 border-l-[3px] border-indigo-400',
  2: 'bg-amber-100 border-l-[3px] border-amber-400',
  3: 'bg-white border-l-[3px] border-slate-200',
}

function getLevelRowStyle(level: number): string {
  return LEVEL_ROW_STYLES[level] ?? LEVEL_ROW_STYLES[3]
}

function getNodeRowStyles(level: number, hasChildren: boolean): string {
  if (level === 1) {
    return 'text-sm font-semibold text-slate-800'
  }
  if (hasChildren) {
    return 'text-sm font-medium text-slate-700'
  }
  return 'text-sm text-slate-600'
}

export default function JournalEntryCostCenterAmountsModal({
  open,
  costCenterId,
  costCenterLabel,
  costCenterType,
  debitAmount = 0,
  creditAmount = 0,
  initialAllocations = [],
  readOnly = false,
  onClose,
  onSave,
}: Props) {
  const decimalPlaces = useLocalizationStore((s) => s.decimalPlaces)
  const decimalSeparator = useLocalizationStore((s) => s.decimalSeparator)
  const thousandSeparator = useLocalizationStore((s) => s.thousandSeparator)
  const amountFormatSettings = useMemo(
    () => ({ decimalPlaces, decimalSeparator, thousandSeparator }),
    [decimalPlaces, decimalSeparator, thousandSeparator],
  )

  const lineTransactionLabel = useMemo(() => {
    const debit = roundAmount(debitAmount || 0, decimalPlaces)
    const credit = roundAmount(creditAmount || 0, decimalPlaces)
    if (debit > 0) {
      return {
        type: 'Debit' as const,
        formatted: formatLocalizedAmount(debit, amountFormatSettings),
      }
    }
    if (credit > 0) {
      return {
        type: 'Credit' as const,
        formatted: formatLocalizedAmount(credit, amountFormatSettings),
      }
    }
    return null
  }, [debitAmount, creditAmount, decimalPlaces, amountFormatSettings])

  const [loading, setLoading] = useState(false)
  const [nodes, setNodes] = useState<VisibleNode[]>([])
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const firstInputRef = useRef<HTMLInputElement>(null)
  const hasAutoFocusedRef = useRef(false)
  const initialAllocationsRef = useRef(initialAllocations)

  useEffect(() => {
    if (!open) {
      setNodes([])
      setAmounts({})
      setEditingNodeId(null)
      setLoading(false)
      hasAutoFocusedRef.current = false
      return
    }
    if (!costCenterId) return

    initialAllocationsRef.current = initialAllocations
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const record = await getCostCenterById(costCenterId)
        if (cancelled || !record) return
        const hierarchy = (record.hierarchy_nodes || []) as HierarchyNodeApi[]
        const visible = buildVisibleNodes(hierarchy, costCenterType)
        const initial: Record<string, string> = {}
        for (const row of visible) {
          const saved = (initialAllocationsRef.current ?? []).find(
            (a) => String(a.hierarchyNodeId) === String(row.id),
          )
          initial[row.id] = saved && saved.amount !== 0 ? String(saved.amount) : ''
        }
        setNodes(visible)
        setAmounts(initial)
        setEditingNodeId(null)
      } catch (err) {
        console.error('[JournalEntryCostCenterAmountsModal] Failed to load hierarchy:', err)
        if (!cancelled) setNodes([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [open, costCenterId, costCenterType])

  useEffect(() => {
    if (readOnly || !open || loading || nodes.length === 0 || hasAutoFocusedRef.current) return
    hasAutoFocusedRef.current = true
    const timer = window.setTimeout(() => firstInputRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [readOnly, open, loading, nodes.length, costCenterId])

  if (!open) return null

  const handleSave = () => {
    const distributionError = validateChildDistribution(
      nodes,
      amounts,
      amountFormatSettings,
      decimalPlaces,
    )
    if (distributionError) {
      toast.error(distributionError)
      return
    }

    const rows: CostCenterAllocationRow[] = nodes
      .filter((node) => {
        const amount = getEffectiveAmount(node.id, nodes, amounts, amountFormatSettings)
        if (amount <= 0) return false

        const childrenEntered = childrenHaveEnteredAmounts(
          node.id,
          nodes,
          amounts,
          amountFormatSettings,
        )
        const budget = hasParentBudget(node.id, nodes, amounts, amountFormatSettings)

        if (childrenEntered && !budget) return false
        if (budget && childrenEntered) return false

        return true
      })
      .map((node) => ({
        hierarchyNodeId: node.id,
        name: node.name,
        level: node.level,
        amount: getEffectiveAmount(node.id, nodes, amounts, amountFormatSettings),
      }))

    const rootNodes = nodes.filter((node) => node.level === 1)
    const allocatedTotal = rootNodes.reduce(
      (sum, node) => sum + getEffectiveAmount(node.id, nodes, amounts, amountFormatSettings),
      0,
    )
    const transactionAmount =
      roundAmount(debitAmount || 0, decimalPlaces) || roundAmount(creditAmount || 0, decimalPlaces)

    if (transactionAmount <= 0) {
      toast.error('Enter a debit or credit amount on the journal line before allocating cost center amounts.')
      return
    }
    if (!isCostCenterAllocationWithinLimit(allocatedTotal, debitAmount, creditAmount, decimalPlaces)) {
      toast.error('Allocation total cannot exceed the debit or credit amount on this line.')
      return
    }
    onSave(rows)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div className="relative bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div>
            <h3 className="font-semibold text-slate-800">
              {readOnly ? 'Cost centers (view)' : 'Cost centers'}
            </h3>
            {costCenterLabel && (
              <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span>{costCenterLabel}</span>
                {lineTransactionLabel && (
                  <span className="text-slate-700 font-medium">
                    <span className="text-slate-400 font-normal">·</span>{' '}
                    {lineTransactionLabel.type}: {lineTransactionLabel.formatted}
                  </span>
                )}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 py-6 justify-center">
              <Loader className="w-4 h-4 animate-spin" />
              Loading structure...
            </div>
          ) : nodes.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">
              No {costCenterType.replace('_', ' ')} values defined for this cost center.
            </p>
          ) : (
            <div className="rounded-md border border-slate-200 overflow-hidden">
              <div
                className="grid items-center gap-x-3 px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium uppercase tracking-wide text-slate-500"
                style={{ gridTemplateColumns: '1fr 8rem' }}
              >
                <span className="text-left">Cost Center</span>
                <span className="text-right">Amount</span>
              </div>

              <div>
                {nodes.map((node, index) => {
                  const isParentLevel = node.level === 1
                  const isChildLevel = node.level > 1
                  const startsNewGroup = isParentLevel && index > 0
                  const indent = (node.level - 1) * 28

                  return (
                    <div
                      key={node.id}
                      className={`grid items-center gap-x-3 py-2.5 pr-3 ${
                        startsNewGroup ? 'border-t-2 border-slate-200' : index > 0 ? 'border-t border-slate-100/80' : ''
                      } ${getLevelRowStyle(node.level)}`}
                      style={{ gridTemplateColumns: '1fr 8rem', paddingLeft: `${12 + indent}px` }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 text-left">
                        {isChildLevel ? (
                          <ChevronRight className="w-4 h-4 shrink-0 text-slate-500" aria-hidden />
                        ) : (
                          <span className="w-4 shrink-0" aria-hidden />
                        )}
                        <label
                          className={`truncate text-left ${getNodeRowStyles(node.level, node.hasChildren)}`}
                          title={node.name}
                        >
                          {node.name}
                        </label>
                      </div>
                      {(() => {
                        const readOnlyAmount = readOnly || isReadOnlyAmount(
                          node.id,
                          nodes,
                          amounts,
                          amountFormatSettings,
                          editingNodeId,
                        )
                        const displayAmount = getEffectiveAmount(
                          node.id,
                          nodes,
                          amounts,
                          amountFormatSettings,
                        )
                        const parentBudget = hasParentBudget(
                          node.id,
                          nodes,
                          amounts,
                          amountFormatSettings,
                        )
                        const childrenEntered = node.parentId
                          ? childrenHaveEnteredAmounts(
                              node.parentId,
                              nodes,
                              amounts,
                              amountFormatSettings,
                            )
                          : false
                        const parentBudgetAmount = node.parentId
                          ? getDirectAmount(node.parentId, amounts, amountFormatSettings)
                          : 0
                        const showDistributionHint =
                          node.parentId &&
                          parentBudgetAmount > 0 &&
                          childrenEntered &&
                          getVisibleChildIds(node.parentId, nodes).includes(node.id)

                        if (readOnlyAmount) {
                          return (
                            <input
                              type="text"
                              readOnly
                              value={
                                displayAmount > 0
                                  ? formatLocalizedAmount(displayAmount, amountFormatSettings)
                                  : ''
                              }
                              placeholder="0"
                              onClick={() => {
                                if (!readOnly && parentBudget) setEditingNodeId(node.id)
                              }}
                              title={
                                readOnly
                                  ? 'View only'
                                  : parentBudget
                                    ? 'Click to edit — distribute this total across sub-levels'
                                    : 'Total from sub-levels'
                              }
                              className={`w-full h-9 border border-slate-200 rounded-md px-2 text-sm text-right font-mono bg-slate-50 text-slate-700 ${
                                !readOnly && parentBudget ? 'cursor-pointer' : 'cursor-default'
                              }`}
                            />
                          )
                        }

                        return (
                          <input
                            ref={index === 0 ? firstInputRef : undefined}
                            type="text"
                            inputMode="decimal"
                            value={
                              editingNodeId === node.id
                                ? amounts[node.id] ?? ''
                                : amounts[node.id]
                                  ? formatLocalizedAmount(
                                      parseLocalizedAmount(amounts[node.id], amountFormatSettings),
                                      amountFormatSettings,
                                    )
                                  : ''
                            }
                            onFocus={() => {
                              setEditingNodeId(node.id)
                              if (!amounts[node.id]) setAmounts((prev) => ({ ...prev, [node.id]: '' }))
                            }}
                            onChange={(e) =>
                              setAmounts((prev) => ({ ...prev, [node.id]: e.target.value }))
                            }
                            onBlur={() => setEditingNodeId(null)}
                            placeholder="0"
                            title={
                              showDistributionHint
                                ? `Sub-level amounts under this group must total ${formatLocalizedAmount(parentBudgetAmount, amountFormatSettings)}`
                                : undefined
                            }
                            className="w-full h-9 border border-slate-300 rounded-md px-2 text-sm text-right font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        )
                      })()}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-4 py-3 border-t bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-md border border-slate-300 bg-white hover:bg-slate-50"
          >
            {readOnly ? 'Close' : 'Cancel'}
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={handleSave}
              disabled={loading || nodes.length === 0}
              className="px-4 py-2 text-sm rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              Save
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
