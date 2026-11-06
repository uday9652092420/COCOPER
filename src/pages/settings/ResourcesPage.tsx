import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FileDown, FileUp, Languages, Plus, Save, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '../../components/common/PageHeader'
import { useAuthStore } from '../../store/authStore'
import { useUIStore } from '../../store/uiStore'
import { usePermissions } from '../../hooks/usePermissions'
import i18n from '../../i18n'
import { screenResourceKeys } from '../../i18n/screenResourceKeys.generated'
import {
  getCurrentOrganization,
  getOrganizations,
  type OrganizationSummary,
} from '../../services/organizationservices/organization.service'
import {
  getResourceLabels,
  getResourceLanguages,
  getResourceScreens,
  importResourceLabels,
  saveResourceLabels,
  type ResourceLabel,
  type ResourceLanguage,
  type ResourceScreen,
} from '../../services/resourceservices/resources.service'

const defaultLanguages: ResourceLanguage[] = [
  { code: 'en', name: 'English' },
  { code: 'te', name: 'Telugu' },
  { code: 'ta', name: 'Tamil' },
  { code: 'kn', name: 'Kannada' },
  { code: 'hi', name: 'Hindi' },
]

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (character === '"' && quoted && text[index + 1] === '"') {
      cell += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === ',' && !quoted) {
      row.push(cell)
      cell = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell)
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += character
    }
  }

  row.push(cell)
  if (row.some((value) => value.trim())) rows.push(row)
  if (quoted) throw new Error('The CSV file contains an unmatched quote.')
  return rows
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

const ResourcesPage: React.FC = () => {
  const { t } = useTranslation()
  const { user, selectedOrganizationId, setSelectedOrganization } = useAuthStore()
  const { language, setLanguage } = useUIStore()
  const { can } = usePermissions()
  const fileInput = useRef<HTMLInputElement>(null)
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([])
  const [organizationName, setOrganizationName] = useState('')
  const [screens, setScreens] = useState<ResourceScreen[]>([])
  const [languages, setLanguages] = useState<ResourceLanguage[]>(defaultLanguages)
  const [screenCode, setScreenCode] = useState('')
  const [languageCode, setLanguageCode] = useState(language)
  const [labels, setLabels] = useState<ResourceLabel[]>([])
  const [baselineLabels, setBaselineLabels] = useState<ResourceLabel[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const canEdit = can('resources', 'edit')

  useEffect(() => {
    if (!user) return
    getResourceScreens()
      .then((result) => {
        setScreens(result)
        setScreenCode((current) => current || result[0]?.code || '')
      })
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : t('Failed to load resources')))

    if (user.isSuperAdmin) {
      getOrganizations()
        .then((result) => {
          setOrganizations(result)
          const currentExists = result.some((organization) => organization.id === selectedOrganizationId)
          if (!currentExists && result[0]) setSelectedOrganization(result[0].id)
        })
        .catch((error: unknown) => toast.error(error instanceof Error ? error.message : t('Failed to load organizations')))
    } else {
      getCurrentOrganization()
        .then((organization) => {
          setOrganizationName(organization.organization_name)
          if (!selectedOrganizationId) setSelectedOrganization(organization.id)
        })
        .catch((error: unknown) => toast.error(error instanceof Error ? error.message : t('Failed to load organization')))
    }
  }, [user?.id])

  useEffect(() => {
    if (!user || !selectedOrganizationId) return
    let active = true
    setLoading(true)
    Promise.all([
      getResourceLanguages(),
      screenCode ? getResourceLabels(screenCode, languageCode) : Promise.resolve([]),
    ])
      .then(async ([languageOptions, loadedLabels]) => {
        if (!active) return
        let resourceLabels = loadedLabels
        const screenKeys = screenResourceKeys[screenCode] ?? []
        const savedKeys = new Set(resourceLabels.map((label) => label.resourceKey))
        const missingKeys = screenKeys.filter((key) => !savedKeys.has(key))

        if (canEdit && missingKeys.length > 0) {
          const languageBundle = i18n.getResourceBundle(languageCode, 'translation') as Record<string, unknown> | undefined
          const englishBundle = i18n.getResourceBundle('en', 'translation') as Record<string, unknown> | undefined
          await saveResourceLabels(missingKeys.map((resourceKey) => {
            const translatedValue = languageBundle?.[resourceKey] ?? englishBundle?.[resourceKey]
            return {
              screenCode,
              languageCode,
              resourceKey,
              displayName: resourceKey,
              resourceValue: typeof translatedValue === 'string' ? translatedValue : resourceKey,
            }
          }))
          resourceLabels = await getResourceLabels(screenCode, languageCode)
        }

        if (!active) return
        setLanguages(languageOptions)
        setLabels(resourceLabels)
        setBaselineLabels(resourceLabels)
      })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : t('Failed to load resources'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [user?.id, selectedOrganizationId, screenCode, languageCode, canEdit])

  const visibleLabels = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return labels
    return labels.filter((label) =>
      `${label.resourceKey} ${label.displayName} ${label.resourceValue}`.toLocaleLowerCase().includes(query),
    )
  }, [labels, search])

  const updateLabel = (index: number, patch: Partial<ResourceLabel>) => {
    setLabels((current) => current.map((label, labelIndex) =>
      labelIndex === index ? { ...label, ...patch } : label,
    ))
  }

  const addLabel = () => {
    setLabels((current) => [...current, {
      screenCode,
      languageCode,
      resourceKey: '',
      displayName: '',
      resourceValue: '',
    }])
  }

  const refreshActiveTranslations = async () => {
    if (languageCode !== language) return
    await setLanguage(languageCode)
  }

  const handleSave = async () => {
    const changes = labels.filter((label, index) => {
      const original = baselineLabels[index]
      return !original || label.resourceKey !== original.resourceKey ||
        label.displayName !== original.displayName || label.resourceValue !== original.resourceValue
    })
    if (!changes.length) {
      toast.info(t('No changes to save'))
      return
    }
    if (changes.some((label) => !label.resourceKey.trim() || !label.displayName.trim())) {
      toast.error(t('Resource key and display name are required.'))
      return
    }
    try {
      setSaving(true)
      await saveResourceLabels(changes)
      setBaselineLabels(labels)
      await refreshActiveTranslations()
      toast.success(t('Resources saved successfully'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Failed to save resources'))
    } finally {
      setSaving(false)
    }
  }

  const handleImport = async (file?: File) => {
    if (!file) return
    try {
      const rows = parseCsv(await file.text())
      if (rows.length < 2) throw new Error('The CSV file has no resource rows.')
      const headers = rows[0].map((header) => header.trim().toLowerCase())
      const column = (name: string) => headers.indexOf(name.toLowerCase())
      const keyIndex = column('resourcekey') >= 0 ? column('resourcekey') : column('resource_key')
      const valueIndex = column('resourcevalue') >= 0 ? column('resourcevalue') : column('resource_value')
      const screenIndex = column('screencode') >= 0 ? column('screencode') : column('screen_code')
      const languageIndex = column('languagecode') >= 0 ? column('languagecode') : column('language_code')
      const nameIndex = column('displayname') >= 0 ? column('displayname') : column('display_name')
      if (keyIndex < 0 || valueIndex < 0) {
        throw new Error('CSV headers must include resourceKey and resourceValue.')
      }

      const imported = rows.slice(1).map((row) => ({
        screenCode: (screenIndex >= 0 ? row[screenIndex] : '')?.trim() || screenCode,
        languageCode: (languageIndex >= 0 ? row[languageIndex] : '')?.trim().toLowerCase() || languageCode,
        resourceKey: row[keyIndex]?.trim() ?? '',
        displayName: (nameIndex >= 0 ? row[nameIndex] : '')?.trim() || row[keyIndex]?.trim() || '',
        resourceValue: row[valueIndex] ?? '',
      })).filter((label) => label.resourceKey)

      if (!imported.length) throw new Error('The CSV file contains no valid resource keys.')
      setSaving(true)
      const result = await importResourceLabels(imported)
      const languageOptions = await getResourceLanguages()
      setLanguages(languageOptions)
      setScreenCode(imported[0].screenCode)
      setLanguageCode(imported[0].languageCode)
      if (imported.some((label) => label.screenCode === screenCode && label.languageCode === languageCode)) {
        const resourceLabels = await getResourceLabels(screenCode, languageCode)
        setLabels(resourceLabels)
        setBaselineLabels(resourceLabels)
      }
      if (imported.some((label) => label.languageCode === language)) await setLanguage(language)
      window.dispatchEvent(new Event('cocoper-resource-languages-changed'))
      toast.success(t('{{count}} resource labels imported', { count: result.saved }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Failed to import resources'))
    } finally {
      setSaving(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const handleExport = () => {
    const header = ['screenCode', 'languageCode', 'resourceKey', 'displayName', 'resourceValue']
    const body = labels.map((label) => [
      label.screenCode,
      label.languageCode,
      label.resourceKey,
      label.displayName,
      label.resourceValue,
    ].map(csvCell).join(','))
    const blob = new Blob([[header.join(','), ...body].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `resources-${screenCode}-${languageCode}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t('Resources')} breadcrumb={[t('Settings'), t('Resources')]} />

      <section className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
        <div className="grid gap-3 border-b border-slate-200 bg-slate-50/70 p-4 md:grid-cols-3">
          <label className="block text-xs font-medium text-slate-600">
            {t('Organization')}
            {user?.isSuperAdmin ? (
              <select
                value={selectedOrganizationId ?? ''}
                onChange={(event) => setSelectedOrganization(event.target.value || null)}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
              >
                <option value="">{t('Select organization')}</option>
                {organizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>{organization.organization_name}</option>
                ))}
              </select>
            ) : (
              <span className="mt-1.5 block rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600">
                {organizationName || t('Current organization')}
              </span>
            )}
          </label>

          <label className="block text-xs font-medium text-slate-600">
            {t('Screen (Menu)')}
            <select
              value={screenCode}
              onChange={(event) => setScreenCode(event.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            >
              {screens.map((screen) => <option key={screen.code} value={screen.code}>{screen.name}</option>)}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-600">
            {t('Language')}
            <select
              value={languageCode}
              onChange={(event) => setLanguageCode(event.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            >
              {languages.map((option) => <option key={option.code} value={option.code}>{option.name}</option>)}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('Search by key, display name or changeable label...')}
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(event) => void handleImport(event.target.files?.[0])}
            />
            <button type="button" onClick={handleExport} disabled={!labels.length} className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              <FileDown className="h-4 w-4" />{t('Export CSV')}
            </button>
            {canEdit && (
              <>
                <button type="button" onClick={() => fileInput.current?.click()} disabled={saving} className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                  <FileUp className="h-4 w-4" />{t('Import CSV')}
                </button>
                <button type="button" onClick={addLabel} className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Plus className="h-4 w-4" />{t('Add label')}
                </button>
                <button type="button" onClick={() => void handleSave()} disabled={saving || !labels.length} className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
                  <Save className="h-4 w-4" />{saving ? t('Saving...') : t('Save changes')}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead className="bg-slate-100 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="w-16 px-4 py-3">{t('S.No')}</th>
                <th className="px-4 py-3">{t('Key')}</th>
                <th className="px-4 py-3">{t('Display Name')}</th>
                <th className="px-4 py-3">{t('Changeable Label Name')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">{t('Loading resources...')}</td></tr>
              ) : visibleLabels.length ? visibleLabels.map((label) => {
                const index = labels.indexOf(label)
                return (
                  <tr key={label.id ?? `draft-${index}`} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-xs text-slate-500">{index + 1}</td>
                    <td className="px-4 py-2.5">
                      <input value={label.resourceKey} onChange={(event) => updateLabel(index, { resourceKey: event.target.value })} readOnly={!canEdit} className="w-full min-w-36 border-0 bg-transparent px-1 py-1 text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 read-only:cursor-default" />
                    </td>
                    <td className="px-4 py-2.5">
                      <input value={label.displayName} onChange={(event) => updateLabel(index, { displayName: event.target.value })} readOnly={!canEdit} className="w-full min-w-40 border-0 bg-transparent px-1 py-1 text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600 read-only:cursor-default" />
                    </td>
                    <td className="px-4 py-2.5">
                      <input value={label.resourceValue} onChange={(event) => updateLabel(index, { resourceValue: event.target.value })} readOnly={!canEdit} className="w-full min-w-52 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600 read-only:border-transparent read-only:bg-transparent" />
                    </td>
                  </tr>
                )
              }) : (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center">
                    <Languages className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-medium text-slate-700">{t('No resource labels found')}</p>
                    <p className="mt-1 text-xs text-slate-500">{t('Add a label or import a CSV file to customize this screen.')}</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default ResourcesPage