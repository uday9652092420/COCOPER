/**
 * @file LoadingSpinner.tsx
 * @description Reusable loading spinner component for async and mock-loading states.
 */

import type React from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * @interface LoadingSpinnerProps
 * @description Props for LoadingSpinner component.
 */
export interface LoadingSpinnerProps {
  label?: string
}

/**
 * @component LoadingSpinner
 * @description Circular spinner with optional label.
 */
export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ label }) => {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin text-[#2E7D32]" />
      {label ? <span className="text-sm">{t(label)}</span> : null}
    </div>
  )
}