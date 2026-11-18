/**
 * File: src/stores/localizationStore.ts
 * Purpose: Zustand store for localization settings with server sync
 */

import { create } from 'zustand'
import { getLocalization } from '../services/localizationApi'

export interface LocalizationState {
  defaultLanguage: string
  rtl: boolean
  dateFormat: string
  timeFormat: '12' | '24'
  firstDayOfWeek: 'mon' | 'sun'
  decimalSeparator: '.' | ','
  thousandSeparator: ',' | ' ' | '.'
  currencyPosition: 'before' | 'after'
  currencySymbol: string
  decimalPlaces: 2 | 3 | 4

  // totalDecimalPlaces: 2 | 3 | 4
}

const DEFAULT_SETTINGS: LocalizationState = {
  defaultLanguage: 'en',
  rtl: false,
  dateFormat: 'DD-MM-YYYY',
  timeFormat: '24',
  firstDayOfWeek: 'mon',
  decimalSeparator: '.',
  thousandSeparator: ',',
  currencyPosition: 'before',
  currencySymbol: '$',
  decimalPlaces: 2

  // totalDecimalPlaces: 2
}

interface LocalizationStore extends LocalizationState {
  loading: boolean
  initialized: boolean
  initialize: () => Promise<void>
}

export const useLocalizationStore = create<LocalizationStore>((set) => ({
  ...DEFAULT_SETTINGS,
  loading: false,
  initialized: false,
  
  initialize: async () => {
    set({ loading: true })
    try {
      // Try to fetch from server
      console.log('[LocalizationStore] Initializing from server...')
      const serverSettings = await getLocalization()
      
      if (serverSettings) {
        console.log('[LocalizationStore] Server settings loaded:', serverSettings)
        set({
          ...serverSettings,
          dateFormat: 'DD-MM-YYYY',
          loading: false,
          initialized: true
        })
        return
      }
    } catch (err) {
      console.error('[LocalizationStore] Failed to fetch from server:', err)
    }

    // Try to get from sessionStorage
    try {
      const sessionKey = 'dev:localization'
      const raw = sessionStorage.getItem(sessionKey)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalizationState>
        console.log('[LocalizationStore] Session storage settings loaded:', parsed)
        set({
          ...DEFAULT_SETTINGS,
          ...parsed,
          dateFormat: 'DD-MM-YYYY',
          loading: false,
          initialized: true
        })
        return
      }
    } catch (err) {
      console.warn('[LocalizationStore] Failed to read from sessionStorage:', err)
    }

    // Use defaults
    console.log('[LocalizationStore] Using default settings')
    set({
      ...DEFAULT_SETTINGS,
      loading: false,
      initialized: true
    })
  }
}))

/**
 * Auto-initialize the store once on module load
 */
let initialized = false
if (!initialized) {
  initialized = true
  useLocalizationStore.getState().initialize()
}
