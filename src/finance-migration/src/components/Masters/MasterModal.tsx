/**
 * File: src/components/Masters/MasterModal.tsx
 * Purpose: Generic modal wrapper used by Masters pages for create/edit forms.
 */

import React from 'react'
import { X } from 'lucide-react'
import {
  SI_MODAL_OVERLAY,
  SI_MODAL_PANEL,
  SI_MODAL_FOOTER,
  SI_BTN_CANCEL,
  SI_BTN_SAVE,
} from '../../styles/salesInvoiceUiStyles'

/**
 * MasterModalProps - props for MasterModal component.
 */
interface MasterModalProps {
  isOpen: boolean
  title: string
  onClose: () => void
  onSubmit: () => void
  children?: React.ReactNode
  isSubmitting?: boolean
  submitLabel?: string
  cancelLabel?: string
  submittingLabel?: string
  maxWidthClass?: string
}

/**
 * MasterModal - accessible modal overlay aligned with SalesInvoiceModal styling.
 */
export const MasterModal: React.FC<MasterModalProps> = ({
  isOpen,
  title,
  onClose,
  onSubmit,
  children,
  isSubmitting = false,
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
  submittingLabel = 'Saving...',
  maxWidthClass = 'max-w-4xl',
}) => {
  if (!isOpen) return null

  return (
    <div className={SI_MODAL_OVERLAY}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="master-modal-title"
        className={`${SI_MODAL_PANEL} ${maxWidthClass} flex flex-col`}
      >
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <h3 id="master-modal-title" className="font-semibold text-slate-800">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 rounded hover:bg-slate-100 disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 min-h-0">{children}</div>

        <footer className={`${SI_MODAL_FOOTER} flex-shrink-0`}>
          <button type="button" onClick={onClose} disabled={isSubmitting} className={SI_BTN_CANCEL}>
            {cancelLabel}
          </button>
          <button type="button" onClick={onSubmit} disabled={isSubmitting} className={SI_BTN_SAVE}>
            {isSubmitting ? submittingLabel : submitLabel}
          </button>
        </footer>
      </div>
    </div>
  )
}

export default MasterModal
