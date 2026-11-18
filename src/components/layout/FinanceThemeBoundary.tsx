import type { ReactNode } from 'react'
import { useLocation } from 'react-router'

const AGING_ROUTES = new Set(['/reports/ap-aging', '/reports/ar-aging'])

export function FinanceThemeBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const isFinanceRoute = pathname.startsWith('/finance/') || AGING_ROUTES.has(pathname)

  return isFinanceRoute ? <div className="finance-theme">{children}</div> : children
}
