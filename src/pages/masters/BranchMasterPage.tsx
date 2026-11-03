import { useTranslation } from 'react-i18next'
/**
 * @file BranchMasterPage.tsx
 * @description Branch Master maintenance screen (branch CRUD).
 */

import React, { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Edit2, Trash2 } from 'lucide-react'
import { PageHeader } from '../../components/common/PageHeader'
import { Toolbar } from '../../components/common/Toolbar'
import { SearchFilterPanel } from '../../components/common/SearchFilterPanel'
import DataGrid from '../../components/common/DataGrid'
import MasterFormModal, { type FormFieldConfig } from './components/MasterFormModal'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import {
  getBranches,
  getNextBranchCode,
  createBranch,
  updateBranch,
  deleteBranch,
  type Branch,
} from '../../services/branchesservices/branches.service'
import { usePermissions } from '../../hooks/usePermissions'

interface BranchFormValues {
  branchCode: string
  branchName: string
  address: string
  contactNo: string
  status: 'ACTIVE' | 'INACTIVE'
  latitude: string
  longitude: string
  attendanceRadiusMeters: string
  attendanceGeofenceEnabled: 'true' | 'false'
}

const MAX_ATTENDANCE_RADIUS_METERS = 5000

const BranchMasterPage: React.FC = () => {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const [records, setRecords] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Branch | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Branch | null>(null)
  const [nextCode, setNextCode] = useState('')

  const loadBranches = async () => {
    try {
      setLoading(true)
      setRecords(await getBranches())
    } catch (error) {
      console.error(error)
      toast.error(t('Failed to load branches'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadBranches()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(
    () =>
      records.filter((b) => {
        const q = search.toLowerCase()
        return (
          !q ||
          b.branch_name.toLowerCase().includes(q) ||
          (b.branch_code ?? '').toLowerCase().includes(q)
        )
      }),
    [records, search]
  )

  const fields: FormFieldConfig[] = [
    { name: 'branchCode', label: t('Branch Code'), type: 'text', readOnly: true },
    { name: 'branchName', label: t('Branch Name'), type: 'text', required: true },
    { name: 'address', label: t('Address'), type: 'textarea' },
    { name: 'contactNo', label: t('Contact No'), type: 'text' },
    {
      name: 'status',
      label: t('Status'),
      type: 'select',
      required: true,
      options: [
        { label: t('Active'), value: 'ACTIVE' },
        { label: t('Inactive'), value: 'INACTIVE' },
      ],
    },
    {
      name: 'latitude',
      label: t('Latitude'),
      type: 'number',
      section: t('Attendance Geofence'),
      min: -90,
      max: 90,
      step: 'any',
    },
    {
      name: 'longitude',
      label: t('Longitude'),
      type: 'number',
      section: t('Attendance Geofence'),
      min: -180,
      max: 180,
      step: 'any',
    },
    {
      name: 'attendanceRadiusMeters',
      label: t('Attendance Radius (meters)'),
      type: 'number',
      section: t('Attendance Geofence'),
      min: 1,
      max: MAX_ATTENDANCE_RADIUS_METERS,
      step: 1,
      required: true,
    },
    {
      name: 'attendanceGeofenceEnabled',
      label: t('Attendance Geofence'),
      type: 'select',
      section: t('Attendance Geofence'),
      required: true,
      options: [
        { label: t('Enabled'), value: 'true' },
        { label: t('Disabled'), value: 'false' },
      ],
    },
  ]

  const handleAdd = async () => {
    setEditing(null)

    try {
      setNextCode(await getNextBranchCode())
    } catch {
      setNextCode('')
    }

    setModalOpen(true)
  }

  const handleSave = async (values: BranchFormValues) => {
    const latitude = values.latitude.trim() === '' ? null : Number(values.latitude)
    const longitude = values.longitude.trim() === '' ? null : Number(values.longitude)
    const radius = Number(values.attendanceRadiusMeters)
    const geofenceEnabled = values.attendanceGeofenceEnabled === 'true'

    if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
      toast.error(t('Latitude must be between -90 and 90'))
      return
    }
    if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
      toast.error(t('Longitude must be between -180 and 180'))
      return
    }
    if (!Number.isInteger(radius) || radius < 1 || radius > MAX_ATTENDANCE_RADIUS_METERS) {
      toast.error(`Attendance radius must be between 1 and ${MAX_ATTENDANCE_RADIUS_METERS} meters`)
      return
    }
    if (geofenceEnabled && (latitude === null || longitude === null)) {
      toast.error(t('Latitude and longitude are required when attendance geofencing is enabled'))
      return
    }

    try {
      const geofence = {
        latitude,
        longitude,
        attendance_radius_meters: radius,
        attendance_geofence_enabled: geofenceEnabled,
      }
      if (editing) {
        await updateBranch(editing.id, {
          branch_code: values.branchCode,
          branch_name: values.branchName,
          address: values.address,
          contact_no: values.contactNo,
          status: values.status,
          ...geofence,
        })
        toast.success(t('Branch updated successfully'))
      } else {
        await createBranch({
          branch_code: values.branchCode,
          branch_name: values.branchName,
          address: values.address,
          contact_no: values.contactNo,
          status: values.status,
          ...geofence,
        })
        toast.success(t('Branch created successfully'))
      }

      setModalOpen(false)
      setEditing(null)
      await loadBranches()
    } catch (error: any) {
      console.error(error)
      toast.error(error?.message || t('Failed to save branch'))
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      await deleteBranch(confirmDelete.id)
      toast.success(t('Branch deleted successfully'))
      setConfirmDelete(null)
      await loadBranches()
    } catch (error: any) {
      console.error(error)
      toast.error(error?.message || t('Failed to delete branch'))
      setConfirmDelete(null)
    }
  }

  const columns = [
    { key: 'branch_code', label: t('Branch Code') },
    { key: 'branch_name', label: t('Branch Name') },
    { key: 'address', label: t('Address') },
    { key: 'contact_no', label: t('Contact No.') },
    {
      key: 'attendance_geofence',
      label: t('Attendance Geofence'),
      render: (row: Branch) => row.attendance_geofence_enabled && row.latitude !== null && row.longitude !== null
        ? <span>{row.attendance_radius_meters} m · {row.latitude}, {row.longitude}</span>
        : <span className='text-amber-700'>{row.latitude === null || row.longitude === null ? t('Needs configuration') : t('Disabled')}</span>,
    },
    {
      key: 'status',
      label: t('Status'),
      render: (row: Branch) => (
        <span className={`rounded-full px-2 py-0.5 text-[10px] ${String(row.status).toUpperCase() === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
          {t(row.status === 'ACTIVE' || row.status === 'Active' ? 'Active' : 'Inactive')}
        </span>
      ),
    },
    {
      key: 'actions',
      label: t('Actions'),
      width: '180px',
      render: (row: Branch) => (
        <div className='flex items-center gap-2'>
          {can('branch-master', 'edit') ? (
            <button
              type='button'
              onClick={() => { setEditing(row); setModalOpen(true) }}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Edit2 className="h-3 w-3" />
              Edit
            </button>
          ) : null}
          {can('branch-master', 'delete') ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(row)}
              className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3 w-3" />
              Delete
            </button>
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader title={t('Branch Master')} breadcrumb={[t('Masters'), t('Branch Master')]} />
      <Toolbar title={t('Branch Master')} onAdd={can('branch-master', 'create') ? handleAdd : undefined} />
      <SearchFilterPanel onSearch={setSearch} onClear={() => setSearch('')} />
      <DataGrid columns={columns} data={filtered} rowKey={(b: Branch) => b.id} loading={loading} />
      <MasterFormModal<BranchFormValues>
        open={modalOpen}
        title={editing ? t('Edit Branch') : t('Add Branch')}
        fields={fields}
        defaultValues={
          editing
            ? {
                branchCode: editing.branch_code ?? '',
                branchName: editing.branch_name,
                address: editing.address ?? '',
                contactNo: editing.contact_no ?? '',
                status: String(editing.status).toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
                latitude: editing.latitude == null ? '' : String(editing.latitude),
                longitude: editing.longitude == null ? '' : String(editing.longitude),
                attendanceRadiusMeters: String(editing.attendance_radius_meters || 100),
                attendanceGeofenceEnabled: editing.attendance_geofence_enabled ? 'true' : 'false',
              }
            : {
                branchCode: nextCode,
                branchName: '',
                address: '',
                contactNo: '',
                status: 'ACTIVE',
                latitude: '',
                longitude: '',
                attendanceRadiusMeters: '100',
                attendanceGeofenceEnabled: 'true',
              }
        }
        customSection={({ setValue }) => (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
            <button
              type="button"
              onClick={() => {
                if (!window.isSecureContext) {
                  toast.error(
                    t('Live location is blocked because this page is not secure. Open http://localhost:8000 on this computer or access Cocoper over HTTPS.'),
                  )
                  return
                }
                if (!navigator.geolocation) {
                  toast.error(t('This browser does not support location capture'))
                  return
                }
                navigator.geolocation.getCurrentPosition(
                  ({ coords }) => {
                    setValue('latitude', coords.latitude.toFixed(6))
                    setValue('longitude', coords.longitude.toFixed(6))
                    toast.success(t('Branch coordinates captured'))
                  },
                  (error) => {
                    const message = error.code === error.PERMISSION_DENIED
                      ? t('Location permission was denied. Allow location access for this site or enter coordinates manually.')
                      : error.code === error.POSITION_UNAVAILABLE
                        ? t('This device could not determine its location. Check location services or enter coordinates manually.')
                        : t('Location request timed out. Try again or enter coordinates manually.')
                    toast.error(message)
                  },
                  { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
                )
              }}
              className='rounded-full border border-emerald-200 bg-white px-3 py-1.5 font-medium text-emerald-700 hover:bg-emerald-50'
            >
              Capture current location
            </button>
            <span>
              {window.isSecureContext
                ? t('Location access is requested only after clicking; you may also enter coordinates manually.')
                : t('This HTTP network address cannot access live location. On this computer, open the secure localhost version; other devices need HTTPS. You can also enter coordinates manually.')}
            </span>
            {!window.isSecureContext && window.location.protocol === 'http:' && window.location.hostname !== 'localhost' && (
              <a
                href={`http://localhost:${window.location.port}${window.location.pathname}${window.location.search}${window.location.hash}`}
                target='_blank'
                rel='noopener noreferrer'
                className='font-semibold text-emerald-700 underline'
              >
                Open localhost version
              </a>
            )}
          </div>
        )}
        onClose={() => { setModalOpen(false); setEditing(null) }}
        onSave={handleSave}
      />
      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete branch?')}
        description={confirmDelete ? t('Are you sure you want to delete {{name}}?', { name: confirmDelete.branch_name }) : ''}
        confirmLabel={t('Delete')}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default BranchMasterPage
