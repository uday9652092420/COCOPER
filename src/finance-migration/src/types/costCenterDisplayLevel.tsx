export type CostCenterDisplayLevel = 'first_level' | 'second_level' | 'third_level'

export function normalizeCostCenterDisplayLevel(value: unknown): CostCenterDisplayLevel {
  const raw = String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_')

  if (raw === 'second_level' || raw === 'second' || raw === 'level_2' || raw === 'l2') {
    return 'second_level'
  }
  if (raw === 'third_level' || raw === 'third' || raw === 'level_3' || raw === 'l3') {
    return 'third_level'
  }
  if (raw === 'first_level' || raw === 'first' || raw === 'level_1' || raw === 'l1') {
    return 'first_level'
  }
  // Legacy values from older org settings
  if (raw === 'single_level' || raw === 'single') return 'first_level'
  if (raw === 'multi_level' || raw === 'multi') return 'first_level'

  return 'first_level'
}

/** Maximum hierarchy depth to include (cumulative: L2 includes L1+L2, L3 includes all). */
export function getMaxHierarchyLevel(costCenterType: CostCenterDisplayLevel): number {
  if (costCenterType === 'second_level') return 2
  if (costCenterType === 'third_level') return 3
  return 1
}
