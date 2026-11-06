/**
 * @file PermissionGuard.tsx
 * @description Route guard that redirects users without "read" access
 *              to a module away from that module's pages.
 */

import type React from 'react'
import { ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { usePermissions } from '../../hooks/usePermissions'

export interface PermissionGuardProps {
  module: string
  children: React.ReactNode
}

/**
 * @component PermissionGuard
 * @description Blocks access when the user lacks `<module>.read`.
 */
export const PermissionGuard: React.FC<PermissionGuardProps> = ({ module, children }) => {
  const { can } = usePermissions()
  const { t } = useTranslation()

  if (!can(module, 'read')) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4 py-10">
        <div className="max-w-md text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-amber-600" aria-hidden="true" />
          <h1 className="mt-3 text-base font-semibold text-slate-900">{t('Access denied')}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {t('You do not have permission to view this module.')}
          </p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}

export default PermissionGuard
