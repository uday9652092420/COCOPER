import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { usePermissions } from '../../hooks/usePermissions'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSpinner } from '../../components/common/LoadingSpinner'
import { PageHeader } from '../../components/common/PageHeader'
import { SearchFilterPanel } from '../../components/common/SearchFilterPanel'
import { Toolbar } from '../../components/common/Toolbar'
import { MasterFormModal, type FormFieldConfig } from './components/MasterFormModal'
import {
  createUom,
  createUomConversion,
  deleteUom,
  deleteUomConversion,
  getUomConversions,
  getUoms,
  updateUom,
  updateUomConversion,
  type Uom,
  type UomConversion,
  type UomConversionInput,
  type UomInput,
} from '../../services/uomservices/uom.service'

interface UomFormValues {
  name: string
  symbol: string
  isActive: string
}

interface ConversionFormValues {
  fromUomId: string
  toUomId: string
  factor: string
  isActive: string
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function toUomInput(values: UomFormValues): UomInput {
  return {
    name: values.name.trim(),
    symbol: values.symbol.trim().toUpperCase(),
    isActive: values.isActive === 'true',
  }
}

function toConversionInput(values: ConversionFormValues): UomConversionInput {
  return {
    fromUomId: values.fromUomId,
    toUomId: values.toUomId,
    factor: values.factor.trim(),
    isActive: values.isActive === 'true',
  }
}

function formatFactor(factor: string): string {
  return factor.includes('.') ? factor.replace(/0+$/, '').replace(/\.$/, '') : factor
}

export default function UomMasterPage() {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const canCreate = can('uom', 'create')
  const canEdit = can('uom', 'edit')
  const canDelete = can('uom', 'delete')

  const [uoms, setUoms] = useState<Uom[]>([])
  const [conversions, setConversions] = useState<UomConversion[]>([])
  const [unitSearch, setUnitSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [savingUnit, setSavingUnit] = useState(false)
  const [savingConversion, setSavingConversion] = useState(false)
  const [unitFormKey, setUnitFormKey] = useState(0)
  const [conversionFormKey, setConversionFormKey] = useState(0)
  const [unitModalOpen, setUnitModalOpen] = useState(false)
  const [conversionModalOpen, setConversionModalOpen] = useState(false)
  const [editingUnit, setEditingUnit] = useState<Uom | null>(null)
  const [editingConversion, setEditingConversion] = useState<UomConversion | null>(null)
  const [unitToDelete, setUnitToDelete] = useState<Uom | null>(null)
  const [conversionToDelete, setConversionToDelete] = useState<UomConversion | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [unitRows, conversionRows] = await Promise.all([
        getUoms(),
        getUomConversions(),
      ])
      setUoms(unitRows)
      setConversions(conversionRows)
      setHasLoaded(true)
    } catch (error) {
      const message = getErrorMessage(error, 'Failed to load units and conversions.')
      setLoadError(message)
      toast.error(t(message))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filteredUoms = useMemo(() => {
    const query = unitSearch.trim().toLocaleLowerCase()
    if (!query) return uoms
    return uoms.filter((uom) =>
      `${uom.name} ${uom.symbol}`.toLocaleLowerCase().includes(query),
    )
  }, [unitSearch, uoms])

  const unitById = useMemo(
    () => new Map(uoms.map((uom) => [uom.id, uom])),
    [uoms],
  )

  const unitColumns: ColumnDef<Uom>[] = [
    { key: 'name', label: t('Unit Name') },
    { key: 'symbol', label: t('Symbol') },
    {
      key: 'isActive',
      label: t('Status'),
      render: (uom) => (
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
          uom.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
        }`}>
          {t(uom.isActive ? 'Active' : 'Inactive')}
        </span>
      ),
    },
  ]

  const conversionColumns: ColumnDef<UomConversion>[] = [
    {
      key: 'rule',
      label: t('Conversion Rule'),
      render: (conversion) => {
        const from = unitById.get(conversion.fromUomId)
        const to = unitById.get(conversion.toUomId)
        return (
          <span>
            1 {from ? `${from.name} (${from.symbol})` : conversion.fromUomId}
            {' = '}
            {formatFactor(conversion.factor)} {to ? `${to.name} (${to.symbol})` : conversion.toUomId}
          </span>
        )
      },
    },
    {
      key: 'isActive',
      label: t('Status'),
      render: (conversion) => (
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
          conversion.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
        }`}>
          {t(conversion.isActive ? 'Active' : 'Inactive')}
        </span>
      ),
    },
  ]

  const unitFormFields: FormFieldConfig[] = [
    { name: 'name', label: t('Unit Name'), type: 'text', required: true, maxLength: 50 },
    { name: 'symbol', label: t('Symbol'), type: 'text', required: true, maxLength: 10 },
    {
      name: 'isActive',
      label: t('Status'),
      type: 'select',
      required: true,
      options: [
        { value: 'true', label: t('Active') },
        { value: 'false', label: t('Inactive') },
      ],
    },
  ]

  const conversionFormFields: FormFieldConfig[] = [
    {
      name: 'fromUomId',
      label: t('Source Unit'),
      type: 'select',
      required: true,
      readOnly: uoms.length === 0,
      options: uoms.map((uom) => ({
        value: uom.id,
        label: `${uom.name} (${uom.symbol})`,
      })),
    },
    {
      name: 'toUomId',
      label: t('Target Unit'),
      type: 'select',
      required: true,
      readOnly: uoms.length === 0,
      options: uoms.map((uom) => ({
        value: uom.id,
        label: `${uom.name} (${uom.symbol})`,
      })),
    },
    {
      name: 'factor',
      label: t('Conversion Factor'),
      type: 'text',
      required: true,
      inputMode: 'decimal',
      maxLength: 19,
    },
    {
      name: 'isActive',
      label: t('Status'),
      type: 'select',
      required: true,
      options: [
        { value: 'true', label: t('Active') },
        { value: 'false', label: t('Inactive') },
      ],
    },
  ]

  const unitDefaults = useMemo<UomFormValues>(() => ({
    name: editingUnit?.name ?? '',
    symbol: editingUnit?.symbol ?? '',
    isActive: String(editingUnit?.isActive ?? true),
  }), [editingUnit])

  const conversionDefaults = useMemo<ConversionFormValues>(() => ({
    fromUomId: editingConversion?.fromUomId ?? '',
    toUomId: editingConversion?.toUomId ?? '',
    factor: editingConversion ? String(editingConversion.factor) : '1',
    isActive: String(editingConversion?.isActive ?? true),
  }), [editingConversion])

  function openNewUnit() {
    setEditingUnit(null)
    setUnitFormKey((key) => key + 1)
    setUnitModalOpen(true)
  }

  function openEditUnit(uom: Uom) {
    setEditingUnit(uom)
    setUnitModalOpen(true)
  }

  function openNewConversion() {
    setEditingConversion(null)
    setConversionFormKey((key) => key + 1)
    setConversionModalOpen(true)
  }

  function openEditConversion(conversion: UomConversion) {
    setEditingConversion(conversion)
    setConversionModalOpen(true)
  }

  async function handleSaveUnit(values: UomFormValues, resetAfter: boolean) {
    if (savingUnit) return
    const input = toUomInput(values)
    if (!input.name) {
      toast.error(t('Required'))
      return
    }
    if (!input.symbol) {
      toast.error(t('Required'))
      return
    }
    if (!/^[A-Z0-9_/-]{1,10}$/i.test(input.symbol)) {
      toast.error(t('Symbol must be 1-10 letters, numbers, underscores, hyphens, or slashes.'))
      return
    }

    setSavingUnit(true)
    try {
      if (editingUnit) {
        await updateUom(editingUnit.id, input)
        toast.success(t('Unit updated successfully.'))
      } else {
        await createUom(input)
        toast.success(t('Unit created successfully.'))
        setUnitFormKey((key) => key + 1)
      }
      if (resetAfter && !editingUnit) {
        setEditingUnit(null)
      } else {
        setUnitModalOpen(false)
        setEditingUnit(null)
      }
      await loadData()
    } catch (error) {
      toast.error(t(getErrorMessage(error, 'Failed to save unit.')))
    } finally {
      setSavingUnit(false)
    }
  }

  async function handleSaveConversion(values: ConversionFormValues, resetAfter: boolean) {
    if (savingConversion) return
    const input = toConversionInput(values)
    if (!input.fromUomId || !input.toUomId) {
      toast.error(t('Required'))
      return
    }
    if (input.fromUomId === input.toUomId) {
      toast.error(t('Source and target units must be different.'))
      return
    }
    const [integerPart = '', fraction = ''] = input.factor.split('.')
    const integer = (integerPart || '0').replace(/^0+(?=\d)/, '')
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(input.factor) || !/[1-9]/.test(`${integer}${fraction}`)) {
      toast.error(t('Conversion factor must be greater than zero.'))
      return
    }
    if (fraction.length > 8 || integer.length > 10) {
      toast.error(t('Conversion factor must fit NUMERIC(18,8).'))
      return
    }

    setSavingConversion(true)
    try {
      if (editingConversion) {
        await updateUomConversion(editingConversion.id, input)
        toast.success(t('Conversion rule updated successfully.'))
      } else {
        await createUomConversion(input)
        toast.success(t('Conversion rule created successfully.'))
        setConversionFormKey((key) => key + 1)
      }
      if (resetAfter && !editingConversion) {
        setEditingConversion(null)
      } else {
        setConversionModalOpen(false)
        setEditingConversion(null)
      }
      await loadData()
    } catch (error) {
      toast.error(t(getErrorMessage(error, 'Failed to save conversion rule.')))
    } finally {
      setSavingConversion(false)
    }
  }

  async function handleDeleteUnit() {
    if (!unitToDelete) return
    try {
      await deleteUom(unitToDelete.id)
      toast.success(t('Unit deleted successfully.'))
      setUnitToDelete(null)
      await loadData()
    } catch (error) {
      toast.error(t(getErrorMessage(error, 'Failed to delete unit.')))
    }
  }

  async function handleDeleteConversion() {
    if (!conversionToDelete) return
    try {
      await deleteUomConversion(conversionToDelete.id)
      toast.success(t('Conversion rule deleted successfully.'))
      setConversionToDelete(null)
      await loadData()
    } catch (error) {
      toast.error(t(getErrorMessage(error, 'Failed to delete conversion rule.')))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('Units of Measurements')}
        breadcrumb={[t('Masters'), t('Units of Measurements')]}
        extra={<span className="text-sm text-slate-500">{t('Manage units of measure and conversion rules')}</span>}
      />

      {loadError ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {t(loadError)}
        </div>
      ) : null}

      {loading && !hasLoaded ? (
        <LoadingSpinner label="Loading..." />
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <Toolbar title={t('Base Units')} onRefresh={() => void loadData()}>
              {canCreate ? (
                <button
                  type="button"
                  onClick={openNewUnit}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  {t('Add Unit')}
                </button>
              ) : null}
            </Toolbar>
            <SearchFilterPanel
              searchPlaceholder={t('Search by name or symbol...')}
              onSearchChange={setUnitSearch}
            />
            {hasLoaded && filteredUoms.length > 0 ? (
              <DataGrid
                data={filteredUoms}
                columns={unitColumns}
                getRowId={(uom) => uom.id}
                loading={loading}
                onEdit={canEdit ? openEditUnit : undefined}
                onDelete={canDelete ? setUnitToDelete : undefined}
              />
            ) : hasLoaded ? (
              <EmptyState
                title={t('No units found')}
              />
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <Toolbar title={t('Conversion Rules')} onRefresh={() => void loadData()}>
              {canCreate ? (
                <button
                  type="button"
                  onClick={openNewConversion}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  {t('Add Conversion Rule')}
                </button>
              ) : null}
            </Toolbar>
            {hasLoaded && conversions.length > 0 ? (
              <DataGrid
                data={conversions}
                columns={conversionColumns}
                getRowId={(conversion) => conversion.id}
                loading={loading}
                onEdit={canEdit ? openEditConversion : undefined}
                onDelete={canDelete ? setConversionToDelete : undefined}
              />
            ) : hasLoaded ? (
              <EmptyState title={t('No conversion rules found')} />
            ) : null}
          </section>
        </>
      )}

      <MasterFormModal<UomFormValues>
        key={unitFormKey}
        open={unitModalOpen}
        title={editingUnit ? t('Edit Unit') : t('Add Unit')}
        fields={unitFormFields}
        defaultValues={unitDefaults}
        onClose={() => {
          setUnitModalOpen(false)
          setEditingUnit(null)
        }}
        onSave={handleSaveUnit}
      />

      <MasterFormModal<ConversionFormValues>
        key={conversionFormKey}
        open={conversionModalOpen}
        title={editingConversion ? t('Edit Conversion Rule') : t('Add Conversion Rule')}
        fields={conversionFormFields}
        defaultValues={conversionDefaults}
        onClose={() => {
          setConversionModalOpen(false)
          setEditingConversion(null)
        }}
        onSave={handleSaveConversion}
      />

      <ConfirmDialog
        open={Boolean(unitToDelete)}
        title={t('Delete Unit?')}
        description={
          unitToDelete && conversions.some(
            (conversion) =>
              conversion.fromUomId === unitToDelete.id ||
              conversion.toUomId === unitToDelete.id,
          )
            ? t('This unit is referenced by conversion rules. Delete those rules first.')
            : t('Are you sure you want to delete this unit?')
        }
        confirmLabel="Delete"
        onConfirm={() => void handleDeleteUnit()}
        onCancel={() => setUnitToDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(conversionToDelete)}
        title={t('Delete Conversion Rule?')}
        description={t('This action cannot be undone.')}
        confirmLabel="Delete"
        onConfirm={() => void handleDeleteConversion()}
        onCancel={() => setConversionToDelete(null)}
      />
    </div>
  )
}
