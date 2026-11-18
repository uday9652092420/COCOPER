/**
 * File: src/components/FinanceSettings/TaxModal.tsx
 * Purpose: Modal for creating and editing Tax/VAT rules.
 */

import React, { useEffect, useState } from 'react'
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogFooter 
} from '../ui/dialog'
import { Button } from '../ui/button'
import { Label } from '../ui/label'
import { Input } from '../ui/input'
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '../ui/select'
import { Checkbox } from '../ui/checkbox'
import { useTaxStore, TaxRule } from '../../stores/taxStore'
import { toast } from 'sonner'
import { Percent, Info } from 'lucide-react'

interface TaxModalProps {
  open: boolean
  onClose: () => void
  tax?: TaxRule | null
}

/**
 * TaxModal - Standardized form for tax management.
 */
export default function TaxModal({ open, onClose, tax }: TaxModalProps) {
  const { addTax, updateTax } = useTaxStore()
  
  const [formData, setFormData] = useState<Omit<TaxRule, 'id'>>({
    name: '',
    rate: 0,
    type: 'VAT',
    isDefault: false
  })

  // Sync form data when editing
  useEffect(() => {
    if (tax) {
      setFormData({
        name: tax.name,
        rate: tax.rate,
        type: tax.type,
        isDefault: tax.isDefault
      })
    } else {
      setFormData({
        name: '',
        rate: 0,
        type: 'VAT',
        isDefault: false
      })
    }
  }, [tax, open])

  /**
   * handleSubmit - processes add or update based on props.
   */
  const handleSubmit = () => {
    if (!formData.name) {
      toast.error("Tax name is required")
      return
    }

    if (tax) {
      updateTax(tax.id, formData)
      toast.success("Tax rule updated successfully")
    } else {
      addTax(formData)
      toast.success("New tax rule created")
    }
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <div className="p-1.5 bg-emerald-100 rounded-lg text-emerald-600">
              <Percent size={18} />
            </div>
            {tax ? 'Edit Tax Rule' : 'New Tax Rule'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-4">
          <div className="space-y-2">
            <Label htmlFor="name">Tax Name</Label>
            <Input 
              id="name" 
              placeholder="e.g. Standard VAT 15%" 
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="type">Tax Type</Label>
              <Select 
                value={formData.type} 
                onValueChange={(val) => setFormData(prev => ({ ...prev, type: val }))}
              >
                <SelectTrigger id="type" className="bg-transparent">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="VAT">VAT</SelectItem>
                  <SelectItem value="GST">GST</SelectItem>
                  <SelectItem value="Sales Tax">Sales Tax</SelectItem>
                  <SelectItem value="Withholding">Withholding</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="rate">Rate (%)</Label>
              <div className="relative">
                <Input 
                  id="rate" 
                  type="number"
                  step="0.01"
                  className="pr-8"
                  value={formData.rate}
                  onChange={(e) => setFormData(prev => ({ ...prev, rate: parseFloat(e.target.value) || 0 }))}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2 pt-2">
            <Checkbox 
              id="isDefault" 
              checked={formData.isDefault}
              onCheckedChange={(checked) => setFormData(prev => ({ ...prev, isDefault: !!checked }))}
            />
            <div className="grid gap-1.5 leading-none">
              <label
                htmlFor="isDefault"
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
              >
                Set as Default Tax
              </label>
              <p className="text-xs text-slate-500">
                This rate will be automatically applied to new transactions.
              </p>
            </div>
          </div>

          <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg flex gap-3">
            <Info size={16} className="text-blue-500 shrink-0 mt-0.5" />
            <p className="text-[11px] text-blue-700 leading-relaxed">
              Ensure this tax rate complies with your regional financial regulations. Tax rules are audited upon transaction submission.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} className="bg-transparent border-slate-200">
            Cancel
          </Button>
          <Button onClick={handleSubmit} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            {tax ? 'Save Changes' : 'Create Tax Rule'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
