import { useCallback, useEffect, useRef, useState } from 'react'

export interface GlobalSearchTarget {
	moduleId: string
	recordId: string | number
	businessUnitId: string
	branchId?: string
	fiscalYearId?: string
	contextId?: string
	recordName?: string
	sequenceCode?: string
}

const TARGET_KEY = 'erp:global-search-target'

function parseTarget(value: unknown): GlobalSearchTarget | null {
	if (!value || typeof value !== 'object') return null
	const target = value as Partial<GlobalSearchTarget>
	if (!target.moduleId || target.recordId == null) return null
	return {
		moduleId: String(target.moduleId),
		recordId: target.recordId,
		businessUnitId: String(target.businessUnitId ?? ''),
		branchId: target.branchId == null ? undefined : String(target.branchId),
		fiscalYearId: target.fiscalYearId == null ? undefined : String(target.fiscalYearId),
		contextId: target.contextId == null ? undefined : String(target.contextId),
		recordName: target.recordName == null ? undefined : String(target.recordName),
		sequenceCode: target.sequenceCode == null ? undefined : String(target.sequenceCode),
	}
}

export function useGlobalSearchTarget(moduleId: string) {
	const readStoredTarget = () => {
		try {
			const stored = sessionStorage.getItem(TARGET_KEY)
			const parsed = stored ? parseTarget(JSON.parse(stored)) : null
			return parsed?.moduleId === moduleId ? parsed : null
		} catch {
			return null
		}
	}
	const [target, setTarget] = useState<GlobalSearchTarget | null>(readStoredTarget)
	const [focusTarget, setFocusTarget] = useState<GlobalSearchTarget | null>(readStoredTarget)

	useEffect(() => {
		function handleGlobalSearchRecord(event: Event) {
			const next = parseTarget((event as CustomEvent<unknown>).detail)
			if (next?.moduleId === moduleId) {
				setTarget(next)
				setFocusTarget(next)
			}
		}

		window.addEventListener('erp:global-search-record', handleGlobalSearchRecord)
		return () => window.removeEventListener('erp:global-search-record', handleGlobalSearchRecord)
	}, [moduleId])

	useEffect(() => {
		if (!focusTarget) return

		const sequenceCode = focusTarget.sequenceCode?.trim().toLocaleLowerCase() || ''
		const recordName = focusTarget.recordName?.trim().toLocaleLowerCase() || ''
		const root = document.querySelector('main') || document.body
		let completed = false
		let highlightedRow: HTMLElement | null = null
		let highlightTimeout: ReturnType<typeof setTimeout> | null = null

		root.querySelectorAll<HTMLElement>('[data-erp-global-search-highlight="true"]').forEach((element) => {
			element.classList.remove('bg-amber-50', 'ring-2', 'ring-inset', 'ring-amber-400')
			delete element.dataset.erpGlobalSearchHighlight
		})

		const focusRecord = () => {
			if (completed) return
			const rows = Array.from(root.querySelectorAll<HTMLElement>('tr, [role="row"]'))
			const row = rows.find((element) => {
				const rowId = element.dataset.globalSearchRecord || element.dataset.recordId
				return rowId === String(focusTarget.recordId)
			}) || (sequenceCode ? rows.find((element) => (element.innerText || '').toLocaleLowerCase().includes(sequenceCode)) : undefined) ||
				(recordName ? rows.find((element) => (element.innerText || '').toLocaleLowerCase().includes(recordName)) : undefined)
			if (!row) return

			completed = true
			highlightedRow = row
			row.dataset.erpGlobalSearchHighlight = 'true'
			row.classList.add('bg-amber-50', 'ring-2', 'ring-inset', 'ring-amber-400')
			row.scrollIntoView({ behavior: 'smooth', block: 'center' })
			observer.disconnect()
			clearTimeout(timeout)
			highlightTimeout = setTimeout(() => {
				row.classList.remove('bg-amber-50', 'ring-2', 'ring-inset', 'ring-amber-400')
				delete row.dataset.erpGlobalSearchHighlight
			}, 3000)
		}

		const observer = new MutationObserver(focusRecord)
		observer.observe(root, { childList: true, subtree: true, characterData: true })
		const timeout = setTimeout(() => observer.disconnect(), 8000)
		focusRecord()

		return () => {
			observer.disconnect()
			clearTimeout(timeout)
			if (highlightTimeout) clearTimeout(highlightTimeout)
			if (highlightedRow) {
				highlightedRow.classList.remove('bg-amber-50', 'ring-2', 'ring-inset', 'ring-amber-400')
				delete highlightedRow.dataset.erpGlobalSearchHighlight
			}
		}
	}, [focusTarget])

	const clearTarget = useCallback(() => {
		setTarget(null)
		try {
			const stored = sessionStorage.getItem(TARGET_KEY)
			const parsed = stored ? parseTarget(JSON.parse(stored)) : null
			if (parsed?.moduleId === moduleId) sessionStorage.removeItem(TARGET_KEY)
		} catch {
			sessionStorage.removeItem(TARGET_KEY)
		}
	}, [moduleId])

	return { target, clearTarget }
}
