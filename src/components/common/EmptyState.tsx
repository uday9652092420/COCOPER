/**
 * @file EmptyState.tsx
 * @description Generic empty data illustration and message.
 */

import type React from 'react'
import { useTranslation } from 'react-i18next'

/**
 * @description Shows illustration and helper text when there is no data.
 */
export const EmptyState: React.FC<{ title: string; description?: string }> = ({
  title,
  description,
}) => {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center text-slate-500">
      <div className="h-32 w-32 overflow-hidden rounded-full bg-slate-50">
        <img
          src="https://pub-cdn.sider.ai/u/U0VEH8VKN6G/web-coder/6a61c625388e2f3cd0e01060/resource/92b948a7-dc95-41ec-a0af-f233aed657c7.jpg"
          alt={t('Empty data')}
          className="h-full w-full object-cover"
        />
      </div>
      <p className="text-sm font-medium">{t(title)}</p>
      {description ? <p className="max-w-md text-xs text-slate-400">{t(description)}</p> : null}
    </div>
  )
}
