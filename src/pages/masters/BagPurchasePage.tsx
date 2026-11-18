import { useTranslation } from 'react-i18next'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
/**
 * @file BagPurchasePage.tsx
 * @description Master screen to manage Bag Purchases.
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { toast } from "sonner";

import { PageHeader } from "../../components/common/PageHeader";
import Toolbar from "../../components/common/Toolbar";

import DataGrid, {
  type ColumnDef,
} from "../../components/common/DataGrid";

import { ConfirmDialog } from "../../components/common/ConfirmDialog";

import { SearchFilterPanel } from "../../components/common/SearchFilterPanel";

import BagPurchaseModal from "./components/BagPurchaseModal";

import {
  getBagPurchases,
  deleteBagPurchase,
  type BagPurchaseResponse,
} from "../../services/bagpurchaseservices/bagpurchase.service";

import { onScopeChange } from "../../utils/scopeEvents";
import { usePermissions } from "../../hooks/usePermissions";
const BagPurchasePage: React.FC = () => {
  const { t } = useTranslation()
  const { can } = usePermissions();

  const [purchases, setPurchases] = useState<
    BagPurchaseResponse[]
  >([]);

  const [modalOpen, setModalOpen] =
    useState(false);

  const [editingPurchase, setEditingPurchase] =
    useState<BagPurchaseResponse | null>(null);

  const [confirmDelete, setConfirmDelete] =
    useState<BagPurchaseResponse | null>(null);

  const [loading, setLoading] =
    useState(false);

  const [search, setSearch] =
    useState("");

  /**
   * Load purchases from backend.
   */
  const loadPurchases = useCallback(
    async () => {
      try {
        setLoading(true);

        const data = await getBagPurchases();

        setPurchases(data);
      } catch (error: unknown) {
        console.error(
          "Load Bag Purchases error:",
          error
        );

        const message =
          error instanceof Error
            ? error.message
            : "Failed to load Bag Purchases";

        toast.error(message);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  /**
   * Initial load + re-fetch when organization/branch changes.
   */
  useEffect(() => {
    void loadPurchases();

    return onScopeChange(() => void loadPurchases());
  }, [loadPurchases]);

  /**
   * Open Add.
   */
  const handleAdd = () => {
    setEditingPurchase(null);
    setModalOpen(true);
  };

  /**
   * Open Edit.
   */
  const handleEdit = (
    purchase: BagPurchaseResponse
  ) => {
    setEditingPurchase(purchase);
    setModalOpen(true);
  };

  /**
   * Called after modal successfully saves.
   */
  const handleSave = async (
    resetAfter: boolean
  ) => {
    await loadPurchases();

    toast.success(
      editingPurchase
        ? t('Bag purchase updated.')
        : t('Bag purchase saved.')
    );

    if (!resetAfter) {
      setModalOpen(false);
      setEditingPurchase(null);
    }
  };

  /**
   * Delete purchase.
   */
  const handleDelete = async () => {
    if (!confirmDelete) {
      return;
    }

    try {
      await deleteBagPurchase(
        confirmDelete.id
      );

      toast.success(
        t('Purchase deleted.')
      );

      setConfirmDelete(null);

      await loadPurchases();
    } catch (error: unknown) {
      console.error(
        "Delete Bag Purchase error:",
        error
      );

      const message =
        error instanceof Error
          ? error.message
          : "Failed to delete purchase";

      toast.error(message);
    }
  };

  /**
   * Filtered purchases based on the search query.
   */
  const filteredPurchases = useMemo(() => {
    const q = search.toLowerCase();

    if (!q) {
      return purchases;
    }

    return purchases.filter((p) => {
      const supplier =
        p.supplier_name ??
        p.supplier_code ??
        p.supplier_id ??
        "";

      return (
        String(p.purchase_no ?? "")
          .toLowerCase()
          .includes(q) ||
        String(supplier)
          .toLowerCase()
          .includes(q) ||
        String(p.remarks ?? "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [purchases, search]);

  /**
   * DataGrid columns.
   *
   * IMPORTANT:
   * ColumnDef is generic, so it must receive
   * BagPurchaseResponse as its type argument.
   */
  const columns: ColumnDef<BagPurchaseResponse>[] = [
    {
      key: "purchase_no",
      label: t('Purchase No'),
      render: (
        r: BagPurchaseResponse
      ) => r.purchase_no,
    },

    {
  key: "purchase_date",
  label: t('Date'),
  render: (
    r: BagPurchaseResponse
  ) =>
    r.purchase_date
      ? formatDateDDMMYYYY(r.purchase_date)
      : "",
},

    {
      key: "supplier",
      label: t('Supplier'),
      render: (
        r: BagPurchaseResponse
      ) =>
        r.supplier_name ??
        r.supplier_code ??
        r.supplier_id,
    },

    {
      key: "remarks",
      label: t('Remarks'),
      render: (
        r: BagPurchaseResponse
      ) =>
        r.remarks
          ? String(r.remarks).slice(
              0,
              80
            )
          : "",
    },

    {
      key: "lines",
      label: t('Lines'),
      render: (
        r: BagPurchaseResponse
      ) =>
        String(
          r.lines?.length ?? 0
        ),
    },

    {
      key: "total_amount",
      label: t('Total Amount'),
      render: (
        r: BagPurchaseResponse
      ) =>
        `₹ ${Number(
          r.total_amount ?? 0
        ).toLocaleString("en-IN", {
          maximumFractionDigits: 2,
        })}`,
    },

    {
      key: "actions",
      label: t('Actions'),
      render: (
        r: BagPurchaseResponse
      ) => (
        <div className="flex items-center gap-2">
          {can("bagpurchase", "edit") ? (
            <button
              type="button"
              onClick={() =>
                handleEdit(r)
              }
              className="rounded-full border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
            >
              Edit
            </button>
          ) : null}

          {can("bagpurchase", "delete") ? (
            <button
              type="button"
              onClick={() =>
                setConfirmDelete(r)
              }
              className="rounded-full bg-rose-600 px-2 py-1 text-xs font-medium text-white hover:bg-rose-700"
            >
              Delete
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('Bag Purchase')}
        breadcrumb={[
          t('Masters'),
          t('Bag Purchase'),
        ]}
      />

      <Toolbar
        title={t('Bag Purchase')}
        onAdd={can("bagpurchase", "create") ? handleAdd : undefined}
      />

      <SearchFilterPanel
        onSearch={setSearch}
        onClear={() => setSearch("")}
      />

      <DataGrid<BagPurchaseResponse>
        data={filteredPurchases}
        columns={columns}
        rowKey={(
          r: BagPurchaseResponse
        ) => r.id}
        loading={loading}
      />

      <BagPurchaseModal 
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingPurchase(null);
        }}
        onSave={handleSave}
        purchase={editingPurchase}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete purchase?')}
        description={
          confirmDelete
            ? t('Delete purchase {{purchaseNo}}? This cannot be undone.', { purchaseNo: confirmDelete.purchase_no })
            : ""
        }
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        onConfirm={handleDelete}
        onCancel={() =>
          setConfirmDelete(null)
        }
      />
    </div>
  );
};

export default BagPurchasePage;