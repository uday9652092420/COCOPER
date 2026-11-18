/**
 * File: src/components/Finance/AccountsTreeModal.tsx
 * Purpose: Modal component that shows a tree-view of Chart of Accounts grouped by Business Unit.
 */

import React, { useMemo, useState, useEffect } from 'react'
import { X, ChevronDown, Folder } from 'lucide-react'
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
import { useChartOfAccountsStore, ChartAccount, ACCOUNT_RANGES, AccountType } from '../../stores/chartOfAccountsStore'
import { useAuth } from '../../context/AuthContext'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import {
  getChartOfAccounts,
  updateAccount as updateAccountAPI,
} from '../../services/chartOfAccountsApi'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { isSystemFinanceAccount } from '@/utils/financeAccounts'

import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'

/**
 * AccountsTreeModalProps - props for AccountsTreeModal component.
 */
interface AccountsTreeModalProps {
  open: boolean
  onClose: () => void
  onCreateAccount?: (initial: Partial<ChartAccount>) => void
  createdAccount?: {
    businessUnitId: string
    type: AccountType
    parentAccountId?: string
  } | null
}

/**
 * buildTreeByBU - helper to group accounts by business unit then by type, respecting parent relationships.
 * Organizes accounts in the hierarchy: Group > SubGroup > Account
 * @param accounts all accounts
 * @returns Map of buId -> { buName, types: Map<type, { rootAccounts: ChartAccount[], hierarchy: Map<string, ChartAccount[]> }> }
 */
function buildTreeByBU(accounts: ChartAccount[]) {
  const map = new Map<
    string,
    {
      businessUnitName: string
      types: Map<string, {
        rootAccounts: ChartAccount[]
        hierarchy: Map<string, ChartAccount[]>
      }>
    }
  >()

  for (const a of accounts) {
    const bu = a.businessUnitId || '_unknown'
    if (!map.has(bu)) {
      map.set(bu, { 
        businessUnitName: a.businessUnitName ?? 'Unknown BU', 
        types: new Map() 
      })
    }
    const entry = map.get(bu)!
    if (!entry.types.has(a.type)) {
      entry.types.set(a.type, {
        rootAccounts: [],
        hierarchy: new Map()
      })
    }
  }

  // Build hierarchy for each business unit and type combination
  for (const [buId, entry] of map) {
    for (const [type, typeData] of entry.types) {
      // Get all accounts for this business unit and type
      const typeAccounts = accounts.filter(
        a => a.type === type && (a.businessUnitId || '_unknown') === buId
      )
      
      // Find root accounts (those without parents) - these should be Groups
      typeData.rootAccounts = typeAccounts
        .filter(a => !a.parentAccountId)
        .sort((x, y) => x.number - y.number)
      
      // Build complete hierarchy map for all accounts with parents
      for (const account of typeAccounts) {
        if (account.parentAccountId) {
          if (!typeData.hierarchy.has(account.parentAccountId)) {
            typeData.hierarchy.set(account.parentAccountId, [])
          }
          typeData.hierarchy.get(account.parentAccountId)!.push(account)
        }
      }
      
      // Sort children at each level
      for (const [, children] of typeData.hierarchy) {
        children.sort((x, y) => x.number - y.number)
      }
    }
  }

  return map
}

/** Map API rows to ChartAccount (same shape as chartOfAccountsStore.fetchAccounts). */
function mapApiRowsToChartAccounts(data: any[], businessUnitId: string, businessUnitName: string): ChartAccount[] {
  const accounts: ChartAccount[] = data.map((acc: any) => ({
    id: acc.id || `acc_${acc.code}`,
    orgId: acc.orgId,
    businessUnitId: acc.businessUnitId || businessUnitId || '',
    businessUnitName: acc.businessUnitName || businessUnitName || '',
    type: (acc.accountType as AccountType) || 'Other Accounts',
    subType: acc.subType || acc.sub_account_type,
    parentAccountId: acc.parentId || acc.parent_id,
    number: parseInt(acc.code?.replace(/[^0-9]/g, '') || '0', 10),
    code: acc.code,
    name: acc.nameEn || acc.name,
    description: acc.description,
    createdAt: acc.createdAt || new Date().toISOString(),
    isClonedFromTemplate: acc.isClonedFromTemplate || false,
    isGroup: acc.isGroup || false,
    isActive: (acc.isActive ?? acc.is_active ?? true) !== false,
  }))

  return accounts.map((account) => {
    if (account.subType && String(account.subType).trim()) {
      return account
    }
    let derivedSubType = 'Account'
    if (account.isGroup) {
      derivedSubType = account.parentAccountId ? 'Sub Group' : 'Group'
    } else {
      const hasParent = !!account.parentAccountId
      const hasChildren = accounts.some((a) => a.parentAccountId === account.id)
      if (!hasParent) derivedSubType = 'Group'
      else if (hasParent && hasChildren) derivedSubType = 'Sub Group'
    }
    return { ...account, subType: derivedSubType }
  })
}

/**
 * AccountHierarchyNode - recursive component to render account hierarchy with proper level visualization
 */
const AccountHierarchyNode: React.FC<{
  account: ChartAccount
  children: ChartAccount[]
  hierarchy: Map<string, ChartAccount[]>
  level: number
  accounts: ChartAccount[]
  onDragStart: (account: ChartAccount) => void
  onDrop: (draggedAccount: ChartAccount, targetAccount: ChartAccount) => void
  dragOverAccount: string | null
  setDragOverAccount: (id: string | null) => void
  setDraggedAccount: (account: ChartAccount | null) => void
  expandedGroup: Record<string, boolean>
  setExpandedGroup: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  typeKey: string
  getResource: (key: string, fallback: string) => string
  onCreateAccount?: (initial: Partial<ChartAccount>) => void
  accountType?: string
  businessUnitId?: string
}> = ({ 
  account, 
  children, 
  hierarchy, 
  level,
  accounts,
  onDragStart, 
  onDrop, 
  dragOverAccount, 
  setDragOverAccount,
  setDraggedAccount,
  expandedGroup,
  setExpandedGroup,
  typeKey,
  getResource,
  onCreateAccount,
  accountType,
  businessUnitId
}) => {
  const accountKey = `${typeKey}_acc_${account.id}`
  const isExpanded = !!expandedGroup[accountKey]
  const hasChildren = children.length > 0
  
  // Determine background and styling based on hierarchy level
  const getLevelStyles = () => {
    switch (account.subType) {
      case 'Group':
        return 'bg-slate-50 border-l-4 border-l-blue-500 font-semibold'
      case 'Sub Group':
        return 'bg-slate-25 border-l-4 border-l-blue-300'
      case 'Account':
        return 'bg-white border-l-4 border-l-slate-200'
      default:
        return 'bg-white'
    }
  }

  return (
    <div className="mb-0.5">
      <div 
        className={`flex items-center gap-2 px-3 py-2 cursor-pointer transition-colors ${getLevelStyles()} ${dragOverAccount === account.id ? 'bg-blue-100 border-blue-300' : ''}`}
        onClick={() => hasChildren && setExpandedGroup((p) => ({ ...p, [accountKey]: !p[accountKey] }))}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', account.id)
          e.dataTransfer.effectAllowed = 'move'
          onDragStart(account)
        }}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          setDragOverAccount(account.id)
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setDragOverAccount(null)
          setDraggedAccount(null)
          const draggedAccountId = e.dataTransfer.getData('text/plain')
          if (draggedAccountId && draggedAccountId !== account.id) {
            const draggedAccount = accounts.find(a => a.id === draggedAccountId)
            if (draggedAccount) {
              onDrop(draggedAccount, account)
            }
          }
        }}
        style={{ marginLeft: level * 16 }}
      >
        {hasChildren && (
          <button 
            onClick={(e) => { 
              e.stopPropagation()
              setExpandedGroup((p) => ({ ...p, [accountKey]: !p[accountKey] })) 
            }}
            className="flex-shrink-0 p-0.5 hover:bg-slate-200 rounded"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-0' : '-rotate-90'}`} />
          </button>
        )}
        {!hasChildren && <div className="w-5" />}
        
        <div className="min-w-[48px] font-mono text-xs font-medium text-sky-700">{account.code}</div>
        
        <div className="flex-1 min-w-0">
          <div className={`text-sm ${account.subType === 'Group' ? 'font-semibold' : ''}`}>{account.name}</div>
          {account.description && <div className="text-xs text-slate-400">{account.description}</div>}
        </div>
        
        <div className={`text-xs px-2 py-1 rounded-full font-medium flex-shrink-0 ${
          account.subType === 'Group' 
            ? 'bg-blue-100 text-blue-700' 
            : account.subType === 'Sub Group' 
            ? 'bg-purple-100 text-purple-700' 
            : 'bg-green-100 text-green-700'
        }`}>
          {account.subType === 'Group' ? getResource('subTypeLabelGroup', 'Group') : account.subType === 'Sub Group' ? getResource('subTypeLabelSubGroup', 'Sub Group') : getResource('subTypeLabelAccount', 'Account')}
        </div>

        {/* Add button for creating child accounts */}
        {onCreateAccount && (account.subType === 'Group' || account.subType === 'Sub Group') && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              const nextSubType = account.subType === 'Group' ? 'Sub Group' : 'Account'
              onCreateAccount({
                type: accountType as AccountType,
                subType: nextSubType,
                parentAccountId: account.id,
                businessUnitId: businessUnitId
              })
            }}
            className="px-2 py-1 text-xs rounded bg-green-100 text-green-700 hover:bg-green-200 font-medium transition-colors flex-shrink-0"
            title={`Create new ${account.subType === 'Group' ? 'Sub Group' : 'Account'}`}
          >
            +
          </button>
        )}
      </div>

      {isExpanded && hasChildren && (
        <div 
          className="ml-2 border-l border-slate-300"
          onDragOver={(e) => {
            // Allow drag to pass through to parent
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            setDragOverAccount(account.id)
          }}
          onDragLeave={(e) => {
            // Check if we're truly leaving the parent area
            const rect = (e.currentTarget.parentElement as HTMLElement)?.getBoundingClientRect()
            if (rect) {
              const x = e.clientX
              const y = e.clientY
              if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
                setDragOverAccount(null)
              }
            }
          }}
          onDrop={(e) => {
            // Allow drop on parent through children container
            e.preventDefault()
            e.stopPropagation()
            setDragOverAccount(null)
            setDraggedAccount(null)
            const draggedAccountId = e.dataTransfer.getData('text/plain')
            if (draggedAccountId && draggedAccountId !== account.id) {
              const draggedAccount = accounts.find(a => a.id === draggedAccountId)
              if (draggedAccount) {
                onDrop(draggedAccount, account)
              }
            }
          }}
        >
          {children.map((child) => (
            <AccountHierarchyNode
              key={child.id}
              account={child}
              children={hierarchy.get(child.id) || []}
              hierarchy={hierarchy}
              level={level + 1}
              accounts={accounts}
              onDragStart={onDragStart}
              onDrop={onDrop}
              dragOverAccount={dragOverAccount}
              setDragOverAccount={setDragOverAccount}
              setDraggedAccount={setDraggedAccount}
              expandedGroup={expandedGroup}
              setExpandedGroup={setExpandedGroup}
              typeKey={typeKey}
              getResource={getResource}
              onCreateAccount={onCreateAccount}
              accountType={accountType}
              businessUnitId={businessUnitId}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * AccountsTreeModal - shows nested tree of accounts grouped by Business Unit -> Type -> Group/SubGroup/Account.
 */
export default function AccountsTreeModal({ open, onClose, onCreateAccount, createdAccount }: AccountsTreeModalProps) {
  const { updateAccount } = useChartOfAccountsStore()
  const { organization, language, user } = useAuth()
  const scopeType = user?.scope_type || 'organization'
  const [resources, setResources] = useState<Record<string, string>>({})
  const [scopedBusinessUnits, setScopedBusinessUnits] = useState<BusinessUnitData[]>([])
  const [treeAccounts, setTreeAccounts] = useState<ChartAccount[]>([])
  const [loadingTree, setLoadingTree] = useState(false)

  // Helper function to get resource value with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Load translations from database
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = 1101 // Chart of Accounts menu ID
      
      if (!orgId) {
        console.warn('[AccountsTreeModal] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[AccountsTreeModal] Error loading resources:', err)
    }
  }

  // Load resources when organization or language changes
  useEffect(() => {
    loadResources()
  }, [language, organization])

  const visibleBusinessUnitIds = useMemo(
    () => new Set(scopedBusinessUnits.map((bu) => String(bu.id))),
    [scopedBusinessUnits]
  )

  const scopedAccounts = useMemo(
    () => {
      const systemAccountIds = new Set(
        treeAccounts.filter((account) => isSystemFinanceAccount(account.code)).map((account) => account.id)
      )
      return treeAccounts
        .filter((account) =>
          visibleBusinessUnitIds.has(String(account.businessUnitId || '')) &&
          !isSystemFinanceAccount(account.code)
        )
        .map((account) => systemAccountIds.has(account.parentAccountId ?? '')
          ? { ...account, parentAccountId: undefined }
          : account)
    },
    [treeAccounts, visibleBusinessUnitIds]
  )

  const tree = useMemo(() => buildTreeByBU(scopedAccounts), [scopedAccounts])

  /** Load BUs visible to the logged-in user (EInvoiceDetails / ChartOfAccountsPage pattern). */
  useEffect(() => {
    if (!open) return
    let cancelled = false
    ;(async () => {
      try {
        const buData = await loadBusinessUnitsForUser()
        if (!cancelled) {
          setScopedBusinessUnits(Array.isArray(buData) ? buData : [])
        }
      } catch (err) {
        console.error('[AccountsTreeModal] Failed to load scoped business units:', err)
        if (!cancelled) setScopedBusinessUnits([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, scopeType, organization?.id, user?.id, user?.business_unit_id, user?.scope_value])

  /** Fetch chart of accounts for each scoped BU when the hierarchy modal opens. */
  useEffect(() => {
    if (!open || scopedBusinessUnits.length === 0) {
      if (!open) {
        setTreeAccounts([])
      }
      return
    }

    let cancelled = false
    ;(async () => {
      setLoadingTree(true)
      try {
        const buNameById = new Map(
          scopedBusinessUnits.map((bu) => [String(bu.id), bu.name || bu.code || String(bu.id)])
        )
        const merged: ChartAccount[] = []
        for (const bu of scopedBusinessUnits) {
          if (!bu.id) continue
          const buId = String(bu.id)
          const buName = buNameById.get(buId) || buId
          try {
            const rows = await getChartOfAccounts(buId)
            if (Array.isArray(rows) && rows.length > 0) {
              merged.push(...mapApiRowsToChartAccounts(rows, buId, buName))
            }
          } catch (err) {
            console.warn('[AccountsTreeModal] Failed loading COA for BU', buId, err)
          }
        }
        if (!cancelled) {
          setTreeAccounts(merged)

          if (createdAccount) {
            const buKey = `bu_${createdAccount.businessUnitId}`
            const typeKey = `${buKey}_type_${createdAccount.type}`
            const accountsById = new Map(merged.map((account) => [account.id, account]))
            const expandedAccountKeys: Record<string, boolean> = {}
            const visited = new Set<string>()
            let parentId = createdAccount.parentAccountId

            while (parentId && !visited.has(parentId)) {
              visited.add(parentId)
              expandedAccountKeys[`${typeKey}_acc_${parentId}`] = true
              parentId = accountsById.get(parentId)?.parentAccountId
            }

            setExpandedBU((previous) => ({ ...previous, [buKey]: true }))
            setExpandedType((previous) => ({ ...previous, [typeKey]: true }))
            if (Object.keys(expandedAccountKeys).length > 0) {
              setExpandedGroup((previous) => ({ ...previous, ...expandedAccountKeys }))
            }
          }
        }
      } catch (err) {
        console.error('[AccountsTreeModal] Failed loading hierarchy accounts:', err)
        if (!cancelled) setTreeAccounts([])
      } finally {
        if (!cancelled) setLoadingTree(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, scopedBusinessUnits, createdAccount])

  async function reloadTreeAccounts() {
    if (scopedBusinessUnits.length === 0) return
    // Collapse all expanded sections to make the refresh visually obvious
    setExpandedBU({})
    setExpandedType({})
    setExpandedGroup({})
    setLoadingTree(true)

    const buNameById = new Map(
      scopedBusinessUnits.map((bu) => [String(bu.id), bu.name || bu.code || String(bu.id)])
    )
    const merged: ChartAccount[] = []
    for (const bu of scopedBusinessUnits) {
      if (!bu.id) continue
      const buId = String(bu.id)
      const buName = buNameById.get(buId) || buId
      try {
        const rows = await getChartOfAccounts(buId)
        if (Array.isArray(rows) && rows.length > 0) {
          merged.push(...mapApiRowsToChartAccounts(rows, buId, buName))
        }
      } catch {
        /* ignore per-BU */
      }
    }
    setTreeAccounts(merged)
    setLoadingTree(false)
  }

  const [expandedBU, setExpandedBU] = useState<Record<string, boolean>>(() => ({}))
  const [expandedType, setExpandedType] = useState<Record<string, boolean>>(() => ({}))
  const [expandedGroup, setExpandedGroup] = useState<Record<string, boolean>>(() => ({}))
  const [draggedAccount, setDraggedAccount] = useState<ChartAccount | null>(null)
  const [dragOverAccount, setDragOverAccount] = useState<string | null>(null)
  const [pendingDrop, setPendingDrop] = useState<{ draggedAccount: ChartAccount; targetAccount: ChartAccount } | null>(null)
  const [isUpdating, setIsUpdating] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)

  // Auto-expand tree on modal open
  React.useEffect(() => {
    if (open) {
      // Don't auto-expand - keep everything collapsed, just display business unit names
      setExpandedBU({})
      setExpandedType({})
      setExpandedGroup({})
    }
  }, [open])

  // Helper function to check if an account is a descendant of another
  const isDescendant = (potentialParent: ChartAccount, potentialChild: ChartAccount): boolean => {
    let current = potentialChild
    while (current.parentAccountId) {
      if (current.parentAccountId === potentialParent.id) {
        return true
      }
      current = scopedAccounts.find((a: ChartAccount) => a.id === current.parentAccountId)!
      if (!current) break
    }
    return false
  }

  const handleDragStart = (account: ChartAccount) => {
    setDraggedAccount(account)
  }

  // Lock background scroll while modal is open
   useLockBodyScroll(open)

  // Clear drag state when drag ends (user releases mouse)
  useEffect(() => {
    const handleDragEnd = () => {
      setDragOverAccount(null)
      setDraggedAccount(null)
    }

    if (draggedAccount) {
      document.addEventListener('dragend', handleDragEnd)
      return () => {
        document.removeEventListener('dragend', handleDragEnd)
      }
    }
  }, [draggedAccount])

  const handleDrop = (draggedAccount: ChartAccount, targetAccount: ChartAccount | null) => {
    console.log('handleDrop called:', { draggedAccount, targetAccount })

    // Target cannot be null - must drop on actual Groups or Sub Groups
    if (!targetAccount) {
      console.log('Prevented drop on null target')
      return
    }

    // Prevent dropping on itself
    if (draggedAccount.id === targetAccount.id) {
      console.log('Prevented self-drop')
      return
    }

    // Prevent moving accounts between different account types (e.g., Assets to Liabilities)
    if (draggedAccount.type !== targetAccount.type) {
      console.log('Prevented cross-type drag: cannot move', draggedAccount.type, 'to', targetAccount.type)
      return
    }

    // Only allow dropping on Groups or Sub Groups
    if (targetAccount.subType !== 'Group' && targetAccount.subType !== 'Sub Group') {
      console.log('Invalid drop target - not a Group or Sub Group:', targetAccount.subType)
      return
    }

    // Don't allow circular references (can't drop a parent onto its child)
    if (isDescendant(draggedAccount, targetAccount)) {
      console.log('Prevented circular reference')
      return
    }

    // Show confirmation dialog instead of immediately updating
    setPendingDrop({ draggedAccount, targetAccount })
  }

  const handleConfirmDrop = async () => {
    if (!pendingDrop) return

    const { draggedAccount, targetAccount } = pendingDrop
    const newParentId = targetAccount.id
    console.log('Updating account parent:', draggedAccount.id, 'to parent:', newParentId)
    
    setIsUpdating(true)
    setUpdateError(null)
    
    try {
      // Prepare API payload - MUST use snake_case for backend compatibility
      // Backend expects: org_id, business_unit_id, name_en, name_ar, account_type, parent_id, etc.
      const payload: any = {
        org_id: draggedAccount.orgId,
        business_unit_id: draggedAccount.businessUnitId,
        name_en: draggedAccount.name,
        name_ar: draggedAccount.name,
        account_type: draggedAccount.type,
        parent_id: newParentId,
        is_active: true
      }
      
      // Make API call to update backend
      console.log('[AccountsTreeModal] Calling API to update parent_id:', payload)
      const response = await updateAccountAPI(draggedAccount.id, payload)
      console.log('[AccountsTreeModal] API response:', response)
      
      if (!response || (response.error && response.error !== null)) {
        throw new Error(response?.message || 'Failed to update account on server')
      }
      
      // Update local store after successful API call
      const result = updateAccount(draggedAccount.id, { parentAccountId: newParentId })
      console.log('[AccountsTreeModal] Local store updated:', result)
      
      if (result) {
        console.log('[AccountsTreeModal] ✅ Account updated successfully in both UI and backend')
        await reloadTreeAccounts()
      } else {
        console.warn('[AccountsTreeModal] ⚠️ Account updated in backend but local store update returned undefined')
        await reloadTreeAccounts()
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error occurred'
      console.error('[AccountsTreeModal] ❌ Error updating account:', errorMsg)
      setUpdateError(errorMsg)
    } finally {
      setIsUpdating(false)
      // Close pending drop after a short delay if successful
      if (!updateError) {
        setTimeout(() => {
          setPendingDrop(null)
        }, 500)
      }
    }
  }

  const handleCancelDrop = () => {
    console.log('Drop operation cancelled')
    setPendingDrop(null)
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-40">
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full mx-4 max-h-[90vh] flex flex-col">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <div className="font-semibold text-lg">{getResource('treeModalTitle', 'Chart of Accounts Hierarchy')}</div>
            <div className="text-xs text-slate-500">{getResource('treeModalDescription', 'Organized by Business Unit, Account Type, and Hierarchy (Group > SubGroup > Account)')}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={reloadTreeAccounts}
              disabled={loadingTree}
              className="p-2 rounded hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed"
              title={getResource('buttonRefreshTitle', 'Refresh accounts tree')}
            >
              <svg className={`w-4 h-4 text-slate-700 ${loadingTree ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
            <button onClick={onClose} className="p-2 rounded hover:bg-slate-100">
              <X className="w-4 h-4 text-slate-700" />
            </button>
          </div>
        </div>

        <div className="px-4 py-4 max-h-[70vh] overflow-auto">
          {loadingTree && (
            <div className="text-center text-slate-500 py-8 text-sm">
              {getResource('treeLoadingMessage', 'Loading chart of accounts...')}
            </div>
          )}

          {!loadingTree && Array.from(tree.entries()).map(([buId, data]) => {
            const buKey = `bu_${buId}`
            const isBuExpanded = !!expandedBU[buKey]
            return (
              <div key={buId} className="mb-4 border rounded-lg overflow-hidden">
                <div
                  className="flex items-center justify-between px-4 py-3 bg-slate-100 cursor-pointer hover:bg-slate-200 transition-colors"
                  onClick={() => setExpandedBU((p) => ({ ...p, [buKey]: !p[buKey] }))}
                >
                  <div className="flex items-center gap-3">
                    <button className="p-0.5 hover:bg-slate-300 rounded">
                      <ChevronDown className={`w-4 h-4 transition-transform ${isBuExpanded ? 'rotate-0' : '-rotate-90'}`} />
                    </button>
                    <div className="font-bold text-slate-900">{data.businessUnitName}</div>
                  </div>
                  <div className="text-xs text-slate-600">{Array.from(data.types.values()).reduce((total, typeData) => total + (typeData ? typeData.rootAccounts.length + Array.from(typeData.hierarchy.values()).flat().length : 0), 0)} {getResource('treeModalTotalAccounts', 'total accounts')}</div>
                </div>

                {isBuExpanded && (
                  <div>
                    {Object.keys(ACCOUNT_RANGES).map((type) => {
                      const typeData = data.types.get(type)
                      const typeKey = `${buKey}_type_${type}`
                      const isTypeExpanded = !!expandedType[typeKey]
                      
                      if (!typeData || (typeData.rootAccounts.length === 0 && typeData.hierarchy.size === 0)) {
                        return null
                      }
                      
                      return (
                        <div key={type} className="border-t">
                          <div
                            className="flex items-center justify-between px-4 py-2.5 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors"
                            onClick={() => setExpandedType((p) => ({ ...p, [typeKey]: !p[typeKey] }))}
                          >
                            <div className="flex items-center gap-3">
                              <button className="p-0.5">
                                <ChevronDown className={`w-4 h-4 transition-transform ${isTypeExpanded ? 'rotate-0' : '-rotate-90'}`} />
                              </button>
                              <div className="font-semibold text-sm text-slate-800">{type}</div>
                              <div className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded">{ACCOUNT_RANGES[type as keyof typeof ACCOUNT_RANGES]?.prefix ?? ''}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="text-xs text-slate-600">{typeData.rootAccounts.length + Array.from(typeData.hierarchy.values()).flat().length} {getResource('accountsLabel', 'accounts')}</div>
                              {onCreateAccount && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onCreateAccount({
                                      type: type as AccountType,
                                      subType: 'Group',
                                      businessUnitId: buId
                                    })
                                  }}
                                  className="px-2 py-1 text-xs rounded bg-green-100 text-green-700 hover:bg-green-200 font-medium transition-colors flex-shrink-0"
                                  title="Create new Group"
                                >
                                  +
                                </button>
                              )}
                            </div>
                          </div>

                          {isTypeExpanded && typeData && (
                            <div className="px-3 py-2 bg-white">
                              {typeData.rootAccounts.length === 0 && typeData.hierarchy.size === 0 ? (
                                <div className="text-center text-slate-400 py-4 text-sm">{getResource('treeTypeEmptyMessage', 'No accounts in this type')}</div>
                              ) : (
                                <div>
                                  {/* Render root accounts (Groups) and their children recursively */}
                                  {typeData.rootAccounts.map((rootAccount) => (
                                    <AccountHierarchyNode 
                                      key={rootAccount.id}
                                      account={rootAccount}
                                      children={typeData.hierarchy.get(rootAccount.id) || []}
                                      hierarchy={typeData.hierarchy}
                                      level={0}
                                      accounts={scopedAccounts}
                                      onDragStart={handleDragStart}
                                      onDrop={handleDrop}
                                      dragOverAccount={dragOverAccount}
                                      setDragOverAccount={setDragOverAccount}
                                      setDraggedAccount={setDraggedAccount}
                                      expandedGroup={expandedGroup}
                                      setExpandedGroup={setExpandedGroup}
                                      typeKey={typeKey}
                                      getResource={getResource}
                                      onCreateAccount={onCreateAccount}
                                      accountType={type}
                                      businessUnitId={buId}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}

          {/* If there are known business units but none in tree (defensive) */}
          {!loadingTree && tree.size === 0 && (
            <div className="text-center text-slate-500 py-8">
              <div className="text-sm">{getResource('treeEmptyStateNoAccounts', 'No accounts available')}</div>
              <div className="text-xs text-slate-400 mt-2">{getResource('treeEmptyStateHelpText', 'Create your first chart of accounts to see the hierarchy')}</div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t flex justify-between items-center bg-slate-50">
          <div className="text-xs text-slate-500 flex gap-4">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-blue-100 border-l-4 border-l-blue-500 rounded"></div>
              <span>{getResource('treeLegendGroup', 'Group')}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-slate-25 border-l-4 border-l-blue-300 rounded"></div>
              <span>{getResource('treeLegendSubGroup', 'Sub Group')}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-white border-l-4 border-l-slate-200 rounded border"></div>
              <span>{getResource('treeLegendAccount', 'Account')}</span>
            </div>
          </div>
          <button onClick={onClose} className="px-4 py-2 rounded-md bg-slate-200 text-slate-700 text-sm hover:bg-slate-300 transition-colors font-medium">
            {getResource('buttonClose', 'Close')}
          </button>
        </div>
      </div>

      {/* Confirmation Dialog for Drag and Drop */}
      <AlertDialog open={!!pendingDrop}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle>{getResource('dragDropConfirmTitle', 'Update Account Hierarchy')}</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              {pendingDrop && (
                <>
                  {getResource('dragDropConfirmMessage', 'Are you sure you want to move {accountName} to {targetName}?')}
                  <br />
                  <span className="font-semibold text-slate-700 mt-2 inline-block">
                    {pendingDrop.draggedAccount.name} → {pendingDrop.targetAccount.name}
                  </span>
                  {updateError && (
                    <div className="mt-3 p-2 bg-red-100 border border-red-300 rounded text-red-700 text-sm">
                      {updateError}
                    </div>
                  )}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelDrop} disabled={isUpdating}>
              {getResource('buttonNo', 'No')}
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleConfirmDrop} 
              disabled={isUpdating}
              className="bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isUpdating ? getResource('buttonUpdating', 'Updating...') : getResource('buttonYes', 'Yes')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
