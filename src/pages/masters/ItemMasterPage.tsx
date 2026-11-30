import { useTranslation } from 'react-i18next'
/**
 * @file ItemMasterPage.tsx
 * @description Item master maintenance screen.
 */


import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from '../../components/common/PageHeader'
import { Toolbar } from '../../components/common/Toolbar'
import { SearchFilterPanel } from '../../components/common/SearchFilterPanel'
import DataGrid from '../../components/common/DataGrid'
import MasterFormModal, { type FormFieldConfig } from './components/MasterFormModal'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { formatDate } from '../../utils/format'
import { Edit2, Trash2 } from 'lucide-react'
import {
  getItems,
  getNextItemCode,
  createItem,
  updateItem,
  deleteItem,
  getItemBranchStock,
  saveItemBranchStock,
  type ItemResponse,
} from "../../services/itemservices/item.service";
import { getActiveUoms, type Uom } from "../../services/uomservices/uom.service";
import { getBranches, type Branch } from "../../services/branchesservices/branches.service";
import { onScopeChange } from "../../utils/scopeEvents";
import { usePermissions } from "../../hooks/usePermissions";


/**
 * @description Item form values.
 */
interface ItemFormValues {
  code: string
  name: string
  category: string
  uom: string
  purchase_uom: string
  status: string
  branchWiseStock: number
}

interface BranchStockRow {
  branchId: string
  stock: string
  pieces: string
  baseCost: string
  piecesChanged?: boolean
  baseCostChanged?: boolean
}

/**
 * @component ItemMasterPage
 * @description Item master maintenance screen.
 */
const ItemMasterPage: React.FC = () => {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const [records, setRecords] = useState<ItemResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
 const [editing, setEditing] = useState<ItemResponse | null>(null)
 const [confirmDelete, setConfirmDelete] = useState<ItemResponse | null>(null)
 const [branches, setBranches] = useState<Branch[]>([])
 const [baseUoms, setBaseUoms] = useState<Uom[]>([])
 const [loadingBaseUoms, setLoadingBaseUoms] = useState(false)
 const [branchStockRows, setBranchStockRows] = useState<BranchStockRow[]>([])
 const [branchWiseStockTotal, setBranchWiseStockTotal] = useState(0)

  const sortItemsByNewest = (items: ItemResponse[]) => {
    return [...items].sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();

      if (dateA !== dateB) return dateB - dateA;

      const idA = Number(String(a.id).split('-').pop() || '0');
      const idB = Number(String(b.id).split('-').pop() || '0');

      if (idA !== idB) return idB - idA;
      return String(b.code).localeCompare(String(a.code));
    });
  };

  const loadItems = async () => {
  try {
    setLoading(true);

    const data = await getItems();

    setRecords(sortItemsByNewest(data));
  } catch (error: any) {
    toast.error(error.message || t('Failed to load items'));
  } finally {
    setLoading(false);
  }
};

const loadBaseUoms = async () => {
  setLoadingBaseUoms(true);
  setBaseUoms([]);
  try {
    setBaseUoms(await getActiveUoms());
  } catch (error: unknown) {
    toast.error(
      error instanceof Error && error.message
        ? error.message
        : t('Operation failed'),
    );
  } finally {
    setLoadingBaseUoms(false);
  }
};

useEffect(() => {
  loadItems();
  void loadBaseUoms();
  getBranches().then(setBranches).catch(() => setBranches([]));

  // Re-fetch when the organization or branch changes in the header.
  return onScopeChange(() => {
    void loadItems();
    void loadBaseUoms();
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

useEffect(() => {
  if (!modalOpen || !editing) return;
  if (!editing.id) {
    return;
  }

  getItemBranchStock(editing.id)
    .then((rows) => {
      setBranchStockRows(rows.map((row) => ({
        branchId: row.branch_id,
        stock: String(row.stock),
        pieces: String(row.pieces ?? 0),
        baseCost: String(row.base_cost ?? 0),
      })));
      setBranchWiseStockTotal(rows.reduce((sum, row) => sum + Number(row.stock || 0), 0));
    })
    .catch(() => {
      setBranchStockRows([]);
      setBranchWiseStockTotal(0);
    });
}, [editing, modalOpen]);

// Recalculate total branch stock whenever rows change
useEffect(() => {
  const total = branchStockRows.reduce((sum, row) => sum + (Number(row.stock) || 0), 0);
  setBranchWiseStockTotal(total);
}, [branchStockRows]);

  const filtered = useMemo(
    () =>
      sortItemsByNewest(
        records.filter((it) => {
          const q = search.toLowerCase()
          const matchesSearch = !q || it.code.toLowerCase().includes(q) || it.name.toLowerCase().includes(q) || it.category.toLowerCase().includes(q)
          const matchesStatus = !statusFilter || it.status === statusFilter
          return matchesSearch && matchesStatus
        })
      ),
    [records, search, statusFilter]
  )

  const columns = [
    { key: 'code', label: t('Code') },
    { key: 'name', label: t('Name') },
    { key: 'category', label: t('Category') },
    { key: 'uom', label: t('Base UOM') },
    { key: 'purchase_uom', label: t('Purchase UOM') },
    {
      key: 'status',
      label: t('Status'),
      render: (row: ItemResponse) => (
        <span className={`rounded-full px-2 py-0.5 text-[10px] ${row.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
          {t(row.status.toUpperCase() === 'ACTIVE' ? 'Active' : 'Inactive')}
        </span>
      ),
    },
    {
      key: 'createdAt',
      label: t('Created Date'),
      render: (row: ItemResponse) => formatDate(row.created_at)
    },
    {
      key: 'actions',
      label: t('Actions'),
      width: '180px',
      render: (row: ItemResponse) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={`Edit ${row.name}`}
            onClick={() => openEdit(row)}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Edit2 className="h-3 w-3" />
            Edit
          </button>

          <button
            type="button"
            aria-label={`Delete ${row.name}`}
            onClick={() => setConfirmDelete(row)}
            className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3 w-3" />
            Delete
          </button>
        </div>
      ),
    },
  ]

  const fields: FormFieldConfig[] = [
    { name: 'code', label: t('Item Code'), type: 'text', required: true },
    { name: 'name', label: t('Item Name'), type: 'text', required: true },
    { name: 'category', label: t('Category'), type: 'text', required: true },
    {
      name: 'uom',
      label: t('Base UOM'),
      type: 'select',
      required: true,
      readOnly: loadingBaseUoms || baseUoms.length === 0,
      options: baseUoms.map((uom) => ({
        label: `${uom.name} (${uom.symbol})`,
        value: uom.name,
      })),
    },
    {
      name: 'purchase_uom',
      label: t('Purchase UOM'),
      type: 'select',
      readOnly: loadingBaseUoms || baseUoms.length === 0,
      options: baseUoms.map((uom) => ({
        label: `${uom.name} (${uom.symbol})`,
        value: uom.name,
      })),
    },
    { name: 'branchWiseStock', label: t('Opening Stock'), type: 'number', required: true, readOnly: true },
    {
      name: 'status',
      label: t('Status'),
      type: 'select',
      required: true,
      options: [
        { label: t('Active'), value: 'Active' },
        { label: t('Inactive'), value: 'Inactive' },
      ],
    },
  ]

const buildDefaultBranchRows = async () => {
  try {
    const availableBranches = await getBranches();
    const orgBranchRows = (Array.isArray(availableBranches) ? availableBranches : [])
      .filter((branch) => branch.status?.toUpperCase() !== 'INACTIVE')
      .map((branch) => ({ branchId: branch.id, stock: '0', pieces: '0', baseCost: '0' }));

    setBranchStockRows(orgBranchRows);
    setBranchWiseStockTotal(0);
    return orgBranchRows;
  } catch {
    setBranchStockRows([]);
    setBranchWiseStockTotal(0);
    return [];
  }
};

const openAdd = async () => {
  setEditing(null);
  await buildDefaultBranchRows();

  const code = await getNextItemCode();

  setEditing({
    id: "",
    code,
    name: "",
    category: "",
    uom: "",
    purchase_uom: "",
    status: "Active",
    created_at: "",
  });

  setModalOpen(true);
};

const openEdit = (row: ItemResponse) => {
  setBranchStockRows([]);
  setBranchWiseStockTotal(Number(row.branch_wise_stock) || 0);
  setEditing(row);
  setModalOpen(true);
};

  const handleSave = async (
  values: ItemFormValues,
  resetAfter: boolean
) => {
  try {
    const invalidPieceStock = branchStockRows.some((row) =>
      (row.piecesChanged && (row.pieces.trim() === '' || !Number.isFinite(Number(row.pieces)) || Number(row.pieces) < 0)) ||
      (row.baseCostChanged && (row.baseCost.trim() === '' || !Number.isFinite(Number(row.baseCost)) || Number(row.baseCost) < 0))
    );
    if (invalidPieceStock) {
      toast.error(t('Pieces and base cost must be valid non-negative numbers.'));
      return;
    }

    const stockTotal = branchStockRows.reduce((sum, row) => sum + (Number(row.stock) || 0), 0);
    const declaredStock = stockTotal;

    let savedItem: ItemResponse;
    if (editing?.id) {
      savedItem = await updateItem(editing.id, {
        code: values.code,
        name: values.name,
        category: values.category,
        uom: values.uom,
        purchase_uom: values.purchase_uom,
        status: values.status as "Active" | "Inactive",
          branchWiseStock: declaredStock,
      });

    } else {
      savedItem = await createItem({
        code: values.code,
        name: values.name,
        category: values.category,
        uom: values.uom,
        purchase_uom: values.purchase_uom,
        status: values.status as "Active" | "Inactive",
          branchWiseStock: declaredStock,
      });

    }

    await saveItemBranchStock(
      savedItem.id,
      branchStockRows
        .filter((row) => row.branchId)
        .map((row) => ({
          branch_id: row.branchId,
          stock: Number(row.stock) || 0,
          ...(row.piecesChanged ? { pieces: Number(row.pieces) } : {}),
          ...(row.baseCostChanged ? { base_cost: Number(row.baseCost) } : {}),
        }))
    );

    toast.success(editing?.id ? t('Item updated successfully') : t('Item created successfully'));

    await loadItems();

    if (!resetAfter) {
      setModalOpen(false);
      setEditing(null);
    } else {
      const code = await getNextItemCode();
      await buildDefaultBranchRows();

      setEditing({
        id: "",
        code,
        name: "",
        category: "",
        uom: "",
        purchase_uom: "",
        status: "Active",
        created_at: "",
      });
      setBranchWiseStockTotal(0);
    }
  } catch (error: any) {
    toast.error(error.message || t('Operation failed'));
  }
};

 const handleDelete = async () => {
  if (!confirmDelete) return;

  try {
    await deleteItem(confirmDelete.id);

    toast.success(t('Item deleted successfully'));

    await loadItems();

    setConfirmDelete(null);
  } catch (error: any) {
    toast.error(error.message || t('Delete failed'));
  }
};
  return (
    <div>
      <PageHeader title={t('Item Master')} breadcrumb={[t('Masters'), t('Item Master')]} />
      <Toolbar title={t('Item Master')} onAdd={can('item', 'create') ? openAdd : undefined} />
      <SearchFilterPanel onSearch={setSearch} onClear={() => setSearch('')} />
      <DataGrid columns={columns} data={filtered} rowKey={(r: ItemResponse)=>r.id}
      
    />
      <MasterFormModal<ItemFormValues>
        open={modalOpen}
        title={editing?.id ? t('Edit Item') : t('New Item')}
        widthClassName="max-w-3xl"
        fields={fields}
        defaultValues={
          editing
            ? {
                code: editing.code,
                name: editing.name,
                category: editing.category,
                uom: editing.uom,
                purchase_uom: editing.purchase_uom ?? '',
                status: editing.status,
              }
                  : { code: '', name: '', category: '', uom: '', purchase_uom: '', status: 'Active' }
        }
        syncedValues={{ branchWiseStock: branchWiseStockTotal }}
                customSection={
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <div className="mb-2">
                      <label className="block text-[11px] font-semibold text-slate-700">Stock <span className="text-rose-500">*</span></label>
                      <p className="mt-1 text-[10px] text-slate-500">{t('Enter stock for each branch. The row total must match this value.')}</p>
                      <p className="mt-1 text-[10px] text-slate-500">{t('Pieces are separate from stock. Enter opening pieces and their per-piece base cost when needed.')}</p>
                    </div>
                    <div className={`rounded-lg border border-slate-200 bg-white ${branchStockRows.length > 2 ? 'max-h-28 overflow-y-auto' : ''}`}>
                      <table className="min-w-full text-left text-[11px]">
                        <thead className="sticky top-0 bg-slate-100 text-slate-600">
                          <tr>
                            <th className="px-3 py-2">{t('Branch')}</th>
                            <th className="px-3 py-2">{t('Stock')}</th>
                            <th className="px-3 py-2">{t('Pieces')}</th>
                            <th className="px-3 py-2">{t('Base Cost')}</th>
                            <th className="px-3 py-2 text-right">{t('Action')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {branchStockRows.map((row, index) => {
                            const branch = branches.find((item) => item.id === row.branchId);

                            return (
                              <tr key={`${row.branchId}-${index}`} className="border-t border-slate-100">
                                <td className="px-3 py-2 font-medium text-slate-700">
                                  {branch?.branch_name || row.branchId || t('Branch')}
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="number"
                                    min="0"
                                    value={row.stock}
                                    onChange={(event) => setBranchStockRows((rows) => rows.map((current, rowIndex) => rowIndex === index ? { ...current, stock: event.target.value } : current))}
                                    onBlur={() => {
                                      setBranchStockRows((rows) => rows.map((current, rowIndex) => (
                                        rowIndex === index && current.stock.trim() === ''
                                          ? { ...current, stock: '0' }
                                          : current
                                      )))
                                    }}
                                    className="w-full rounded-full border border-slate-200 px-2 py-1 text-[11px]"
                                    placeholder={'0'}
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={row.pieces}
                                    onChange={(event) => setBranchStockRows((rows) => rows.map((current, rowIndex) => rowIndex === index ? { ...current, pieces: event.target.value, piecesChanged: true } : current))}
                                    className="w-full rounded-full border border-slate-200 px-2 py-1 text-[11px]"
                                    aria-label={`${branch?.branch_name || t('Branch')} ${t('Pieces')}`}
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={row.baseCost}
                                    onChange={(event) => setBranchStockRows((rows) => rows.map((current, rowIndex) => rowIndex === index ? { ...current, baseCost: event.target.value, baseCostChanged: true } : current))}
                                    className="w-full rounded-full border border-slate-200 px-2 py-1 text-[11px]"
                                    aria-label={`${branch?.branch_name || t('Branch')} ${t('Base Cost')}`}
                                  />
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {!editing?.id ? (
                                    <span className="text-[10px] text-slate-400">-</span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (Number(row.pieces) > 0) {
                                          toast.warning(t('This branch still has pieces in stock and cannot be removed.'));
                                          return;
                                        }
                                        setBranchStockRows((rows) => rows.filter((_, rowIndex) => rowIndex !== index));
                                      }}
                                      className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-medium text-rose-700 hover:bg-rose-100"
                                    >
                                      Remove
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                          {!branchStockRows.length && <tr><td colSpan={5} className="px-3 py-3 text-center text-slate-400">{t('No branch stock rows')}</td></tr>}
                        </tbody>
                        <tfoot className="border-t border-slate-200 bg-slate-50">
                          <tr>
                            <td className="px-3 py-2 font-semibold text-slate-700">{t('Totals')}</td>
                            <td className="px-3 py-2 font-semibold text-slate-700">{branchStockRows.reduce((sum, row) => sum + (Number(row.stock) || 0), 0)}</td>
                            <td className="px-3 py-2 font-semibold text-slate-700">{branchStockRows.reduce((sum, row) => sum + (Number(row.pieces) || 0), 0)}</td>
                            <td />
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                }
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
          setBranchStockRows([])
          setBranchWiseStockTotal(0)
        }}
        onSave={handleSave}
      />
      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete item?')}
        description={confirmDelete ? t('Are you sure you want to delete {{name}}? This cannot be undone.', { name: confirmDelete.name }) : ''}
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default ItemMasterPage;