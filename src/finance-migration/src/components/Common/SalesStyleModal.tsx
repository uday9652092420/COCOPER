/**
 * Sales-style modal shell (fixed overlay + panel).
 * Matches SalesInvoiceModal / shared salesInvoiceUiStyles — not shadcn Dialog.
 */

import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { SI_MODAL_OVERLAY, SI_MODAL_TITLE, SI_MODAL_SUBTITLE } from '../../styles/salesInvoiceUiStyles'

export interface SalesStyleModalProps {
  isOpen: boolean
  onClose: () => void
  /** Backdrop / X button; omit to use onClose */
  onRequestClose?: () => void
  maxWidthClass?: string
  panelClassName?: string
  bodyClassName?: string
  /** Full header replacement (title row + close) */
  header?: React.ReactNode
  title?: React.ReactNode
  subtitle?: React.ReactNode
  headerActions?: React.ReactNode
  icon?: React.ReactNode
  children: React.ReactNode
  ariaLabel?: string
  zIndexClass?: string
  renderInPortal?: boolean
  backdropClassName?: string
  backdropStyle?: React.CSSProperties
}

export function SalesStyleModal({
  isOpen,
  onClose,
  onRequestClose,
  maxWidthClass = 'max-w-6xl',
  panelClassName = '',
  bodyClassName = '',
  header,
  title,
  subtitle,
  headerActions,
  icon,
  children,
  ariaLabel,
  zIndexClass = 'z-50',
  renderInPortal = false,
  backdropClassName = 'bg-black/40',
  backdropStyle,
}: SalesStyleModalProps) {

  useEffect(() => {
  if (!isOpen) return

  const previousBody = document.body.style.overflow
  const previousHtml = document.documentElement.style.overflow

  document.body.style.overflow = 'hidden'
  document.documentElement.style.overflow = 'hidden'

  return () => {
    document.body.style.overflow = previousBody
    document.documentElement.style.overflow = previousHtml
  }
}, [isOpen])


  if (!isOpen) return null

  const requestClose = () => {
    if (onRequestClose) {
      onRequestClose()
      return
    }
    onClose()
  }

  

  const defaultHeader =
    title != null || subtitle != null ? (
      <div className="flex items-center justify-between p-4 border-b bg-white flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {icon}
          <div className="min-w-0">
            {title != null && (
              <div className="font-semibold text-slate-800">{title}</div>
            )}
            {subtitle != null && <div className={SI_MODAL_SUBTITLE}>{subtitle}</div>}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {headerActions}
          <button
            type="button"
            onClick={requestClose}
            className="p-2 rounded hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    ) : null

  const modal = (
    <div
      className={`${SI_MODAL_OVERLAY} ${renderInPortal ? 'items-center finance-theme-portal' : ''} ${zIndexClass}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        className={`absolute inset-0 ${backdropClassName}`}
        style={backdropStyle}
        onClick={requestClose}
        aria-hidden="true"
      />
      <div
        className={`relative w-full ${maxWidthClass} bg-white rounded-lg shadow-lg border z-10 flex flex-col max-h-[95vh] ${renderInPortal ? '' : 'mt-2'} overflow-hidden ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        {header ?? defaultHeader}
        <div className={`flex flex-col flex-1 min-h-0 ${bodyClassName}`}>{children}</div>
      </div>
    </div>
  )

  return renderInPortal ? createPortal(modal, document.body) : modal
}
