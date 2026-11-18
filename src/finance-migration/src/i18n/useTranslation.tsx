/**
 * File: src/i18n/useTranslation.ts
 * Purpose: Provide a small translation hook backed by AuthContext language setting.
 */

import { useMemo } from 'react'
import translations from './translations'
import { useAuth } from '../context/AuthContext'

/**
 * useTranslation - returns the translations object for the current language.
 * Components should use this hook to obtain UI labels that change with language.
 */
export function useTranslation() {
  const { language } = useAuth()
  const t = useMemo(() => {
    return translations[language] ?? translations['en']
  }, [language])
  return t
}

export default useTranslation