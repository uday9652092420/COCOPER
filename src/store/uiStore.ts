/**
 * @file uiStore.ts
 * @description Global UI store for layout, language, and theme preferences.
 */

import { create } from 'zustand'
import i18n, { type AppLanguage } from '../i18n'

/**
 * @description Supported language codes.
 */
export type LanguageCode = AppLanguage

/**
 * @description UI store state and actions.
 */
interface UIState {
  sidebarCollapsed: boolean
  language: LanguageCode
  toggleSidebar: () => void
  setLanguage: (lang: LanguageCode) => Promise<void>
}

const isLanguageCode = (value: string): value is LanguageCode =>
  value === 'en' || value === 'te' || value === 'ta' || value === 'kn' || value === 'hi'

/**
 * @description Zustand store for layout and language preferences.
 */
export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  language: (() => {
    const storedLanguage =
      typeof localStorage === 'undefined'
        ? null
        : localStorage.getItem('cocoper_language')
    return storedLanguage && isLanguageCode(storedLanguage)
      ? storedLanguage
      : isLanguageCode(i18n.resolvedLanguage ?? i18n.language)
        ? i18n.resolvedLanguage ?? i18n.language
        : 'en'
  })(),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setLanguage: async (language: LanguageCode) => {
    await i18n.changeLanguage(language)
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('cocoper_language', language)
    }
    set({ language })
  },
}))

i18n.on('languageChanged', (language: string) => {
  if (!isLanguageCode(language)) return
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('cocoper_language', language)
  }
  useUIStore.setState({ language })
})