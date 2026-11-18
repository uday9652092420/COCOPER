import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'

export function createCrmPortal(children: ReactNode, container?: Element | DocumentFragment | null) {
  return createPortal(<div className="finance-theme-portal">{children}</div>, container ?? document.body)
}
