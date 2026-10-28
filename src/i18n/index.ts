import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { commonCatalog } from './catalogs/common'
import { mastersCatalog } from './catalogs/masters'
import { transactionsCatalog } from './catalogs/transactions'
import { reportsCatalog } from './catalogs/reports'

const catalogs = [
  commonCatalog,
  mastersCatalog,
  transactionsCatalog,
  reportsCatalog,
]

export const supportedLanguages = ['en', 'te', 'ta', 'kn', 'hi'] as const

export type AppLanguage = (typeof supportedLanguages)[number]

const isSupportedLanguage = (value: string | null): value is AppLanguage =>
  Boolean(value && supportedLanguages.includes(value as AppLanguage))

const storedLanguage =
  typeof localStorage === 'undefined'
    ? null
    : localStorage.getItem('cocoper_language')

const resources = Object.fromEntries(
  supportedLanguages.map((language) => [
    language,
    {
      translation: Object.assign(
        {},
        ...catalogs.map((catalog) => catalog[language]),
      ),
    },
  ]),
)

const initialization = i18n.use(initReactI18next).init({
  resources,
  lng: isSupportedLanguage(storedLanguage) ? storedLanguage : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnEmptyString: false,
})

if (typeof document !== 'undefined') {
  i18n.on('languageChanged', (language) => {
    document.documentElement.lang = language
  })
  void initialization.then(() => {
    document.documentElement.lang = i18n.language
  })
}

export default i18n
