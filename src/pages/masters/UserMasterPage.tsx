import { useTranslation } from 'react-i18next'
/**
 * @file UserMasterPage.tsx
 * @description User Master maintenance screen (organization users).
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
import { formatDate } from '../../utils/format'
import {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  type OrgUser,
} from '../../services/usersservices/users.service'
import { getRoles, type Role } from '../../services/rolesservices/roles.service'
import { getStoredOrganizationId } from '../../services/organizationservices/organization.service'
import { usePermissions } from '../../hooks/usePermissions'

interface UserFormValues {
  username: string
  password: string
  fullName: string
  email: string
  mobileNo: string
  role: string
  status: 'ACTIVE' | 'INACTIVE'
}

const EXISTING_PASSWORD_MASK = '********'

const UserMasterPage: React.FC = () => {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const [records, setRecords] = useState<OrgUser[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<OrgUser | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<OrgUser | null>(null)
  const [modalKey, setModalKey] = useState(0)

  const loadData = async () => {
    try {
      setLoading(true)
      const [users, rolesList] = await Promise.all([
        getUsers(),
        getRoles(),
      ])
      setRecords(users)
      setRoles(rolesList)
    } catch (error) {
      console.error(error)
      toast.error(t('Failed to load users'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(
    () =>
      records.filter((u) => {
        const q = search.toLowerCase()
        return (
          !q ||
          u.username.toLowerCase().includes(q) ||
          (u.full_name ?? '').toLowerCase().includes(q) ||
          (u.email ?? '').toLowerCase().includes(q)
        )
      }),
    [records, search]
  )

  const fields: FormFieldConfig[] = [
    { name: 'username', label: t('Username (Email)'), type: 'text', required: true, readOnly: Boolean(editing) },
    { name: 'password', label: editing ? t('Password (leave blank to keep)') : t('Password'), type: 'password' },
    { name: 'fullName', label: t('Full Name'), type: 'text' },
    { name: 'email', label: t('Email'), type: 'text', required: true },
    { name: 'mobileNo', label: t('Mobile No'), type: 'text', numericOnly: true, maxLength: 10 },
    {
      name: 'role',
      label: t('Role'),
      type: 'select',
      required: true,
      options: roles.map((r) => ({ label: r.role_name, value: r.role_name })),
    },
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
  ]

  const handleSave = async (values: UserFormValues, resetAfter: boolean) => {
    const organizationId = getStoredOrganizationId()
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    try {
      if (editing) {
        await updateUser(editing.id, {
          full_name: values.fullName,
          email: values.email,
          mobile_no: values.mobileNo,
          role: values.role,
          status: values.status,
          password: values.password && values.password !== EXISTING_PASSWORD_MASK
            ? values.password
            : undefined,
        })
        toast.success(t('User updated successfully'))
      } else {
        const normalizedUsername = values.username.trim()

        if (!emailPattern.test(normalizedUsername)) {
          toast.error(t('Username must be a valid email address (example: name@example.com)'))
          return
        }

        if (!organizationId) {
          toast.error(t('Please select an organization first'))
          return
        }
        if (!values.password || values.password.length < 6) {
          toast.error(t('Password must be at least 6 characters'))
          return
        }
        await createUser({
          organization_id: organizationId,
          username: normalizedUsername,
          password: values.password,
          full_name: values.fullName,
          email: values.email,
          mobile_no: values.mobileNo,
          role: values.role,
          status: values.status,
        })
        toast.success(t('User created successfully'))
      }

      await loadData()

      if (!resetAfter) {
        setModalOpen(false)
        setEditing(null)
        return
      }

      setEditing(null)
      setModalKey((key) => key + 1)
      setModalOpen(true)
    } catch (error: any) {
      console.error(error)
      toast.error(error?.message || t('Failed to save user'))
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      await deleteUser(confirmDelete.id)
      toast.success(t('User deleted successfully'))
      setConfirmDelete(null)
      await loadData()
    } catch (error: any) {
      console.error(error)
      toast.error(error?.message || t('Failed to delete user'))
      setConfirmDelete(null)
    }
  }

  const columns = [
    { key: 'username', label: t('Username') },
    { key: 'full_name', label: t('Full Name') },
    { key: 'email', label: t('Email') },
    { key: 'role', label: t('Role') },
    {
      key: 'labour_name',
      label: t('Linked Labour'),
      render: (row: OrgUser) => row.labour_name ?? (row.labour_id ? t('Invalid mapping') : t('Not linked')),
    },
    {
      key: 'status',
      label: t('Status'),
      render: (row: OrgUser) => (
        <span className={`rounded-full px-2 py-0.5 text-[10px] ${String(row.status).toUpperCase() === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
          {t(row.status === 'ACTIVE' || row.status === 'Active' ? 'Active' : 'Inactive')}
        </span>
      ),
    },
    {
      key: 'created_at',
      label: t('Created Date'),
      render: (row: OrgUser) => formatDate(row.created_at),
    },
    {
      key: 'actions',
      label: t('Actions'),
      width: '180px',
      render: (row: OrgUser) => (
        <div className='flex items-center gap-2'>
          {can('users', 'edit') ? (
            <button
              type='button'
              onClick={() => { setEditing(row); setModalKey((key) => key + 1); setModalOpen(true) }}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Edit2 className="h-3 w-3" />
              Edit
            </button>
          ) : null}
          {can('users', 'delete') && String(row.role).toUpperCase() !== 'OWNER' ? (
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
      <PageHeader title={t('User Master')} breadcrumb={[t('Masters'), t('User Master')]} />
      <Toolbar title={t('User Master')} onAdd={can('users', 'create') ? () => { setEditing(null); setModalKey((key) => key + 1); setModalOpen(true) } : undefined} />
      <SearchFilterPanel onSearch={setSearch} onClear={() => setSearch('')} />
      <DataGrid columns={columns} data={filtered} rowKey={(u: OrgUser) => u.id} loading={loading} />
      <MasterFormModal<UserFormValues>
        key={`user-modal-${modalKey}`}
        open={modalOpen}
        title={editing ? t('Edit User') : t('Add User')}
        fields={fields}
        defaultValues={
          editing
            ? {
                username: editing.username,
                password: EXISTING_PASSWORD_MASK,
                fullName: editing.full_name ?? '',
                email: editing.email ?? '',
                mobileNo: editing.mobile_no ?? '',
                role: editing.role ?? '',
                status: String(editing.status).toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
              }
            : {
                username: '',
                password: '',
                fullName: '',
                email: '',
                mobileNo: '',
                role: roles[0]?.role_name ?? '',
                status: 'ACTIVE',
              }
        }
        onClose={() => { setModalOpen(false); setEditing(null); setModalKey((key) => key + 1) }}
        onSave={handleSave}
      />
      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete user?')}
        description={confirmDelete ? t('Are you sure you want to delete {{name}}?', { name: confirmDelete.username }) : ''}
        confirmLabel={t('Delete')}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default UserMasterPage
