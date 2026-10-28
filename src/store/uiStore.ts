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
  setLanguage: (lang: LanguageCode) => void
}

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
    return storedLanguage === 'te' ||
      storedLanguage === 'ta' ||
      storedLanguage === 'kn' ||
      storedLanguage === 'hi'
      ? storedLanguage
      : 'en'
  })(),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setLanguage: (language: LanguageCode) => {
    localStorage.setItem('cocoper_language', language)
    void i18n.changeLanguage(language)
    set({ language })
  },
}))