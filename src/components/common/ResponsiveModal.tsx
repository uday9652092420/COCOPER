/**
 * @file ResponsiveModal.tsx
 * @description Reusable responsive modal that behaves as a bottom-sheet on mobile and centered dialog on larger screens.
 */

import React, { useEffect } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * @interface ResponsiveModalProps
 * @description Props for ResponsiveModal component.
 */
export interface ResponsiveModalProps {
  open: boolean
  title?: string
  onClose: () => void
  children: React.ReactNode
  /** Optional max width tailwind class (e.g. \"max-w-3xl\") */
  maxWidth?: string
  maxHeight?: string
  contentMaxHeight?: string
  scrollable?: boolean
}

/**
 * @component ResponsiveModal
 * @description Modal that shows as bottom sheet on mobile and centered dialog on desktop.
 */
export const ResponsiveModal: React.FC<ResponsiveModalProps> = ({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-3xl',
  maxHeight = '92vh',
  contentMaxHeight = '70vh',
  scrollable = true,
}) => {
  const { t } = useTranslation()
  /**
   * @function handleKeyDown
   * @description Close modal on Escape key.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 p-3"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} transform rounded-t-2xl bg-white shadow-2xl md:rounded-3xl md:mx-4 md:my-8 md:overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
        style={{ maxHeight }}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">{title ? t(title) : null}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
            aria-label={t('Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable content area */}
        <div
          className={`${scrollable ? 'overflow-y-auto' : 'overflow-hidden'} px-4 py-3`}
          style={scrollable ? { maxHeight: contentMaxHeight } : undefined}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

export default ResponsiveModal