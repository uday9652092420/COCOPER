/**
 * @file SkeletonTable.tsx
 * @description Skeleton loader placeholder for table views.
 */

import type React from 'react'

/**
 * @description Grey pulsing skeleton rows mimicking a table.
 */
export const SkeletonTable: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="space-y-2 py-4">
    {Array.from({ length: rows }).map((_, idx) => (
      <div
        // eslint-disable-next-line react/no-array-index-key
        key={idx}
        className="h-9 w-full animate-pulse rounded-md bg-slate-100"
      />
    ))}
  </div>
)