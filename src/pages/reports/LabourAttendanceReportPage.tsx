import { useTranslation } from 'react-i18next'
/**
 * @file LabourAttendanceReportPage.tsx
 * @description Labour attendance report with monthly attendance and OT summary.
 */

import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/common/PageHeader'
import { Toolbar } from '../../components/common/Toolbar'
import { LoadingSpinner } from '../../components/common/LoadingSpinner'
import {
  getMobileAttendanceDetails,
  type MobileAttendanceDetails,
} from '../../services/mobileattendance.service'

/**
 * @component LabourAttendanceReportPage
 * @description Mobile labour attendance details report page component.
 */
const LabourAttendanceReportPage: React.FC = () => {
  const { t } = useTranslation()
  const [rows, setRows] = useState<MobileAttendanceDetails[]>([])
  const [loading, setLoading] = useState(true)

  const loadRows = useCallback(async () => {
    try {
      setLoading(true)
      setRows(await getMobileAttendanceDetails())
    } catch (error: any) {
      toast.error(error?.message || t('Failed to load labour attendance details'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadRows()
  }, [loadRows])

  const formatDate = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    if (!match) return '-'

    const [, year, month, day] = match
    const date = new Date(Number(year), Number(month) - 1, Number(day))
    if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) {
      return '-'
    }
    return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`
  }
  const formatTime = (value: string | null) => {
    if (!value) return '-'

    let time = new Date(value)
    if (Number.isNaN(time.getTime())) {
      const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value)
      if (!match) return '-'
      const hours = Number(match[1])
      const minutes = Number(match[2])
      if (hours > 23 || minutes > 59) return '-'
      time = new Date(2000, 0, 1, hours, minutes)
    }

    return time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
  }

  return (
    <div>
      <PageHeader title={t('Labour Attendance Details')} breadcrumb={[t('Reports'), t('Labour Attendance Details')]} />
      <Toolbar
        onExportExcel={() => toast.info(t('Export is not available for this report yet.'))}
        onExportPdf={() => toast.info(t('Export is not available for this report yet.'))}
        onPrint={() => window.print()}
        onRefresh={() => void loadRows()}
      />

      {loading ? <LoadingSpinner label={t('Loading attendance details...')} /> : (
        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white/90 shadow-sm">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">{t('Attendance Date')}</th>
                <th className="px-4 py-3">{t('Labour Name')}</th>
                <th className="px-4 py-3">{t('In Time')}</th>
                <th className="px-4 py-3">{t('Out Time')}</th>
                <th className="px-4 py-3">{t('Total Working Hours')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.id} className="text-slate-700">
                  <td className="px-4 py-3">{formatDate(row.attendance_date)}</td>
                  <td className="px-4 py-3 font-medium">{row.labour_name}</td>
                  <td className="px-4 py-3">{formatTime(row.in_time)}</td>
                  <td className="px-4 py-3">{formatTime(row.out_time)}</td>
                  <td className="px-4 py-3">{row.total_working_hours.toFixed(2)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    {t('No mobile labour attendance records found.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default LabourAttendanceReportPage
