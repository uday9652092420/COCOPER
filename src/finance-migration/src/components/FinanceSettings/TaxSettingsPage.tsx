/**
 * File: src/components/FinanceSettings/TaxSettingsPage.tsx
 * Purpose: UI for managing Regional Tax and VAT rates.
 */

import React, { useState } from 'react'
import { Plus, Percent, Info, ShieldCheck, Trash2, Edit } from 'lucide-react'
import { Button } from '../ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { Badge } from '../ui/badge'
import { useTaxStore, TaxRule } from '../../stores/taxStore'
import TaxModal from './TaxModal'
import { toast } from 'sonner'

/**
 * TaxSettingsPage - Main management view for taxes.
 */
export default function TaxSettingsPage() {
  const { taxes, deleteTax } = useTaxStore()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedTax, setSelectedTax] = useState<TaxRule | null>(null)

  /**
   * handleAdd - Opens modal for new entry.
   */
  const handleAdd = () => {
    setSelectedTax(null)
    setIsModalOpen(true)
  }

  /**
   * handleEdit - Opens modal for existing entry.
   */
  const handleEdit = (tax: TaxRule) => {
    setSelectedTax(tax)
    setIsModalOpen(true)
  }

  /**
   * handleDelete - Removes a tax rule.
   */
  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this tax rule?")) {
      deleteTax(id)
      toast.success("Tax rule removed")
    }
  }

  return (
    <div className="p-6 space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">Tax & VAT Management</h1>
          <p className="text-slate-500">Configure regional tax compliance and default rates.</p>
        </div>
        <Button onClick={handleAdd} className="bg-emerald-600 hover:bg-emerald-700 text-white">
          <Plus size={16} className="mr-2" /> New Tax Rule
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center gap-4">
          <div className="p-3 bg-white rounded-lg text-emerald-600 shadow-sm"><Percent size={20} /></div>
          <div>
            <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Active Rules</p>
            <p className="text-xl font-bold text-emerald-900">{taxes.length} Configurations</p>
          </div>
        </div>
        <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl flex items-center gap-4">
          <div className="p-3 bg-white rounded-lg text-blue-600 shadow-sm"><ShieldCheck size={20} /></div>
          <div>
            <p className="text-xs font-bold text-blue-800 uppercase tracking-wider">Compliance Status</p>
            <p className="text-xl font-bold text-blue-900">Valid & Verified</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="w-[250px]">Tax Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Rate</TableHead>
              <TableHead>Default</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {taxes.length > 0 ? taxes.map((tax) => (
              <TableRow key={tax.id} className="hover:bg-slate-50/50 group">
                <TableCell className="font-medium">{tax.name}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="bg-transparent text-slate-600">{tax.type}</Badge>
                </TableCell>
                <TableCell className="font-mono font-bold text-emerald-600">
                  {tax.rate.toFixed(2)}%
                </TableCell>
                <TableCell>
                  {tax.isDefault ? (
                    <Badge className="bg-emerald-100 text-emerald-700 border-none">Primary</Badge>
                  ) : (
                    <span className="text-slate-300">-</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => handleEdit(tax)}
                      className="bg-transparent h-8 w-8 hover:text-emerald-600"
                    >
                      <Edit size={14} />
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => handleDelete(tax.id)}
                      className="bg-transparent h-8 w-8 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            )) : (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-12 text-slate-400 italic">
                  No tax rules defined yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="p-4 bg-slate-50 rounded-lg border border-dashed flex items-start gap-3">
        <Info size={18} className="text-slate-400 mt-0.5" />
        <p className="text-sm text-slate-500">
          Tax rates defined here are used globally across Sales, Procurement, and POS modules. Changes will not retroactively affect historical transactions.
        </p>
      </div>

      <TaxModal 
        open={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        tax={selectedTax}
      />
    </div>
  )
}
