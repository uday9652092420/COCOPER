import { useTranslation } from 'react-i18next'

/**
 * @file BagPurchaseModal.tsx
 * @description Modal used to create / edit a Bag Purchase.
 */

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useForm,
  useFieldArray,
} from "react-hook-form";

import ResponsiveModal from "../../../components/common/ResponsiveModal";

import {
  getGunnyBags,
  getGunnyBag,
  type GunnyBagResponse,
  type GunnyBagBharthiType,
} from "../../../services/gunnybagservices/gunnybag.service";

import {
  getSuppliers,
  type SupplierResponse,
} from "../../../services/supplierservices/supplier.service";

import { toast } from "sonner";

import {
  createBagPurchase,
  updateBagPurchase,
  type BagPurchaseResponse,
  type BagPurchaseLineResponse,
  type BagPurchaseSavePayload,
} from "../../../services/bagpurchaseservices/bagpurchase.service";

import {
  getBranches,
  type Branch,
} from "../../../services/branchesservices/branches.service";

/**
 * ============================================================
 * Single detail line displayed by the modal.
 * ============================================================
 */
export interface BagPurchaseLine {
  id: string;

  /**
   * Gunny Bag ID stored internally.
   */
  bagId: string;

  /**
   * Gunny Bag name used for display/reference.
   */
  bagName?: string;

  /**
   * Selected Bharthi numeric value.
   *
   * Example:
   * 120
   * 150
   * 180
   */
  bharthi?: number;

  /**
   * Bharthi code returned by backend.
   */
  bharthiCode?: string;

  quantity: number;

  rate?: number;

  amount: number;
}

/**
 * ============================================================
 * Props
 * ============================================================
 */
export interface BagPurchaseModalProps {
  open: boolean;

  onClose: () => void;

  onSave: (
    resetAfter: boolean
  ) => Promise<void>;

  purchase?: BagPurchaseResponse | null;
}

/**
 * ============================================================
 * Form values
 * ============================================================
 */
interface BagPurchaseFormValues {
  date: string;

  supplierId: string;

  remarks: string;

  branchId: string;

  lines: BagPurchaseLine[];
}

const formatDateForDisplay = (value: string): string => {
  const displayDateMatch = value.match(/^\d{2}\/\d{2}\/\d{4}$/);
  if (displayDateMatch) {
    return value;
  }

  const apiDateMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return apiDateMatch
    ? `${apiDateMatch[3]}/${apiDateMatch[2]}/${apiDateMatch[1]}`
    : value;
};

const formatDateForApi = (value: string): string => {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
};

const todayAsDisplayDate = (): string =>
  formatDateForDisplay(new Date().toISOString().slice(0, 10));

const formatDatePickerValue = (value: string): string =>
  formatDateForApi(value).match(/^\d{4}-\d{2}-\d{2}$/)
    ? formatDateForApi(value)
    : "";

const formatAmount = (value: number): string =>
  `₹ ${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}/-`;

/**
 * ============================================================
 * Create empty purchase line.
 * ============================================================
 */
const createEmptyLine =
  (): BagPurchaseLine => ({
    id:
      `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,

    bagId: "",

    bagName: "",

    bharthi: undefined,

    bharthiCode: "",

    quantity: 0,

    rate: undefined,

    amount: 0,
  });

/**
 * ============================================================
 * Normalize Bharthi value.
 *
 * Supports:
 *
 * 120
 * "120"
 * "120-Bharthi"
 * "150-Bharthi"
 *
 * Returns numeric value for API/form.
 * ============================================================
 */
const normalizeBharthiValue = (
  value: string | number | null | undefined
): number | undefined => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return undefined;
  }

  if (typeof value === "number") {
    return Number.isFinite(value)
      ? value
      : undefined;
  }

  const match =
    String(value).match(/\d+/);

  if (!match) {
    return undefined;
  }

  const numericValue =
    Number(match[0]);

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : undefined;
};

/**
 * ============================================================
 * Component
 * ============================================================
 */
const BagPurchaseModal: React.FC<
  BagPurchaseModalProps
> = ({
  open,
  onClose,
  onSave,
  purchase,
}) => {
  const { t } = useTranslation()
  /**
   * ==========================================================
   * Bharthi options grouped by Gunny Bag ID.
   * ==========================================================
   */
  const [
    bharthiOptions,
    setBharthiOptions,
  ] = useState<
    Record<
      string,
      GunnyBagBharthiType[]
    >
  >({});

  /**
   * ==========================================================
   * Supplier options.
   * ==========================================================
   */
  const [
    supplierOptions,
    setSupplierOptions,
  ] = useState<SupplierResponse[]>(
    []
  );

  /**
   * ==========================================================
   * Gunny Bag options.
   * ==========================================================
   */
  const [
    bagOptions,
    setBagOptions,
  ] = useState<GunnyBagResponse[]>(
    []
  );

  const [branches, setBranches] = useState<Branch[]>([]);
  const datePickerRef = useRef<HTMLInputElement>(null);

  /**
   * ==========================================================
   * Loading states.
   * ==========================================================
   */
  const [
    bagLoading,
    setBagLoading,
  ] = useState(false);

  const [
    supplierLoading,
    setSupplierLoading,
  ] = useState(false);

  const [
    bharthiLoading,
    setBharthiLoading,
  ] = useState<
    Record<string, boolean>
  >({});

  /**
   * ==========================================================
   * React Hook Form
   * ==========================================================
   */
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
  } = useForm<BagPurchaseFormValues>({
    defaultValues: {
      date: todayAsDisplayDate(),

      supplierId: "",

      remarks: "",

      branchId: "",

      lines: [
        createEmptyLine(),
      ],
    },
  });

  /**
   * ==========================================================
   * Field Array
   * ==========================================================
   */
  const {
    fields,
    append,
    remove,
    replace,
  } = useFieldArray({
    control,

    name: "lines",
  });

  /**
   * ==========================================================
   * Load Suppliers
   * ==========================================================
   */
  const loadSuppliers = async () => {
    try {
      setSupplierLoading(true);

      const data =
        await getSuppliers();

      setSupplierOptions(
        Array.isArray(data)
          ? data
          : []
      );
    } catch (error: unknown) {
      console.error(
        "Load Suppliers error:",
        error
      );

      toast.error(
        t('Failed to load suppliers.')
      );
    } finally {
      setSupplierLoading(false);
    }
  };

  const loadBranches = async () => {
    try {
      const data = await getBranches();
      setBranches(Array.isArray(data) ? data : []);
    } catch {
      toast.error(t('Failed to load branches.'));
      setBranches([]);
    }
  };

  /**
   * ==========================================================
   * Load Gunny Bags
   *
   * GET /gunny-bags
   *
   * Expected response:
   *
   * [
   *   {
   *     id: "...",
   *     code: "GB-001",
   *     name: "Gunny Bag Name",
   *     rate_per_bag: 25,
   *     bharthi_types: [...]
   *   }
   * ]
   * ==========================================================
   */
  const loadGunnyBags = async () => {
    try {
      setBagLoading(true);

      const data =
        await getGunnyBags(undefined, false);

      const bags =
        Array.isArray(data)
          ? data
          : [];

      setBagOptions(bags);

      /**
       * Prepare Bharthi options
       * grouped by Gunny Bag ID.
       */
      const optionsByBagId: Record<
        string,
        GunnyBagBharthiType[]
      > = {};

      bags.forEach(
        (bag) => {
          optionsByBagId[bag.id] =
            bag.bharthi_types ?? [];
        }
      );

      setBharthiOptions(
        optionsByBagId
      );
    } catch (error: unknown) {
      console.error(
        "Load Gunny Bags error:",
        error
      );

      toast.error(
        t('Failed to load Gunny Bags.')
      );
    } finally {
      setBagLoading(false);
    }
  };

  /**
   * ==========================================================
   * Load Bharthi Types
   *
   * First uses Bharthi types already returned by
   * GET /gunny-bags.
   *
   * If unavailable, falls back to:
   *
   * GET /gunny-bags/:id
   * ==========================================================
   */
  const loadBharthiTypes = async (
    bagId: string
  ): Promise<
    GunnyBagBharthiType[]
  > => {
    if (!bagId) {
      return [];
    }

    /**
     * Check cached options first.
     */
    const cached =
      bharthiOptions[bagId];

    if (
      cached &&
      cached.length > 0
    ) {
      return cached;
    }

    /**
     * Find selected Gunny Bag.
     */
    const bag =
      bagOptions.find(
        (item) =>
          item.id === bagId
      );

    /**
     * Use Bharthi types already
     * returned by Gunny Bag list.
     */
    if (
      bag?.bharthi_types &&
      bag.bharthi_types.length > 0
    ) {
      const types =
        bag.bharthi_types;

      setBharthiOptions(
        (previous) => ({
          ...previous,

          [bagId]: types,
        })
      );

      return types;
    }

    /**
     * Fallback to Gunny Bag details API.
     */
    try {
      setBharthiLoading(
        (previous) => ({
          ...previous,

          [bagId]: true,
        })
      );

      const details =
        await getGunnyBag(
          bagId
        );

      const types =
        details.bharthi_types ?? [];

      setBharthiOptions(
        (previous) => ({
          ...previous,

          [bagId]: types,
        })
      );

      return types;
    } catch (error: unknown) {
      console.error(
        "Load Bharthi Types error:",
        error
      );

      toast.error(
        t('Failed to load Bharthi Types.')
      );

      return [];
    } finally {
      setBharthiLoading(
        (previous) => ({
          ...previous,

          [bagId]: false,
        })
      );
    }
  };

  /**
   * ==========================================================
   * Initialize form when modal opens.
   * ==========================================================
   */
  useEffect(() => {
    if (!open) {
      return;
    }

    /**
     * Load dropdown master data.
     */
    void loadSuppliers();

    void loadBranches();

    const branchId = purchase?.branch_id ?? localStorage.getItem("cocoper_branch_id") ?? "";
    void loadGunnyBags();

    /**
     * Edit existing purchase.
     */
    if (purchase) {
      const initialLines:
        BagPurchaseLine[] =
        (
          purchase.lines ?? []
        ).map(
          (
            line: BagPurchaseLineResponse
          ) => {
            const bharthiValue =
              normalizeBharthiValue(
                line.bharthi
              );

            return {
              id: line.id,

              bagId:
                line.gunny_bag_id ??
                line.bag_type_id ??
                "",

              bagName:
                line.gunny_bag_name ??
                line.gunny_bag_code ??
                line.bag_name ??
                line.bag_code ??
                "",

              bharthi:
                bharthiValue,

              bharthiCode:
                line.bharthi_code ??
                (
                  bharthiValue !==
                  undefined
                    ? `B${bharthiValue}`
                    : ""
                ),

              quantity:
                Number(
                  line.quantity ?? 0
                ),

              rate:
                Number(
                  line.rate ?? 0
                ),

              amount:
                Number(
                  line.amount ?? 0
                ),
            };
          }
        );

      const lines =
        initialLines.length > 0
          ? initialLines
          : [
              createEmptyLine(),
            ];

      replace(lines);

      reset({
        date: formatDateForDisplay(purchase.purchase_date ?? new Date().toISOString().slice(0, 10)),

        supplierId:
          purchase.supplier_id ??
          "",

        remarks:
          purchase.remarks ??
          "",

        branchId,

        lines,
      });

      /**
       * Load Bharthi options for
       * existing purchase lines.
       */
      lines.forEach(
        (line) => {
          if (line.bagId) {
            void loadBharthiTypes(
              line.bagId
            );
          }
        }
      );
    } else {
      /**
       * New purchase.
       */
      const lines = [
        createEmptyLine(),
      ];

      replace(lines);

      reset({
        date: todayAsDisplayDate(),

        supplierId: "",

        remarks: "",

        branchId,

        lines,
      });
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    purchase,
    reset,
    replace,
  ]);

  /**
   * ==========================================================
   * Watched Lines
   * ==========================================================
   */
  const watchedLines =
    watch("lines") ?? [];

  /**
   * ==========================================================
   * Compute Line Amount
   * ==========================================================
   */
  const computeLineAmount = (
    index: number
  ) => {
    const line =
      watchedLines[index];

    if (!line) {
      return;
    }

    const rawQuantity = Number(line.quantity ?? 0);
    const rawRate = Number(line.rate ?? 0);
    const quantity = Number.isFinite(rawQuantity) ? rawQuantity : 0;
    const rate = Number.isFinite(rawRate) ? rawRate : 0;

    const amount =
      quantity * rate;

    setValue(
      `lines.${index}.amount`,
      amount,
      {
        shouldDirty: true,
      }
    );
  };

  /**
   * ==========================================================
   * Total Amount
   * ==========================================================
   */
  const modalTotal = watchedLines.reduce(
    (
      total: number,
      line: BagPurchaseLine
    ) =>
      total +
      Number(
        line.amount ?? 0
      ),
    0
  );

  const totalLineQuantity = watchedLines.reduce(
    (total: number, line: BagPurchaseLine) =>
      total + Number(line.quantity ?? 0),
    0
  );

  /**
   * ==========================================================
   * Add Line
   * ==========================================================
   */
  const addLine = () => {
    append(
      createEmptyLine()
    );
  };

  /**
   * ==========================================================
   * Select Gunny Bag
   *
   * IMPORTANT:
   *
   * Dropdown value = Gunny Bag ID
   *
   * Dropdown label = Gunny Bag NAME
   *
   * Example:
   *
   * <option value="GB1">
   {t('* HD Gunny Bag *')} </option>
   *
   * Internally:
   *
   * bagId = "GB1"
   *
   * UI:
   *
   * HD Gunny Bag
   *
   * After selection, Bharthi types are loaded. Rate is entered by the user.
   * ==========================================================
   */
  const handleBagSelect = async (
  index: number,
  bagId: string
) => {
  const selectedBagId =
    String(bagId ?? "").trim();

  console.log(
    `Selected Gunny Bag [line ${index + 1}]:`,
    selectedBagId
  );

  /**
   * Store Gunny Bag ID.
   */
  setValue(
    `lines.${index}.bagId`,
    selectedBagId,
    {
      shouldDirty: true,
      shouldValidate: true,
    }
  );

  /**
   * Clear old Bharthi.
   */
  setValue(
    `lines.${index}.bharthi`,
    undefined,
    {
      shouldDirty: true,
    }
  );

  setValue(
    `lines.${index}.bharthiCode`,
    "",
    {
      shouldDirty: true,
    }
  );

  /**
   * No bag selected.
   */
  if (!selectedBagId) {
    setValue(
      `lines.${index}.bagName`,
      "",
      {
        shouldDirty: true,
      }
    );

    setValue(
      `lines.${index}.rate`,
      undefined,
      {
        shouldDirty: true,
      }
    );

    setValue(
      `lines.${index}.amount`,
      0,
      {
        shouldDirty: true,
      }
    );

    return;
  }

  /**
   * Find selected Gunny Bag.
   */
  const bag = bagOptions.find(
    (item) =>
      String(item.id) ===
      selectedBagId
  );

  if (!bag) {
    console.error(
      "Selected Gunny Bag not found:",
      selectedBagId
    );

    return;
  }

  /**
   * Store Gunny Bag name.
   */
  setValue(
    `lines.${index}.bagName`,
    bag.name,
    {
      shouldDirty: true,
    }
  );

  /**
   * Load Bharthi types.
   */
  const types =
    await loadBharthiTypes(
      selectedBagId
    );

  /**
   * Get latest quantity from form.
   */
  const rawQuantity = Number(watch(`lines.${index}.quantity`) ?? 0);
  const rawRate = Number(watch(`lines.${index}.rate`) ?? 0);
  const quantity = Number.isFinite(rawQuantity) ? rawQuantity : 0;
  const rate = Number.isFinite(rawRate) ? rawRate : 0;

  setValue(
    `lines.${index}.amount`,
    quantity * rate,
    {
      shouldDirty: true,
    }
  );

  /**
   * No Bharthi types.
   */
  if (types.length === 0) {
    setValue(
      `lines.${index}.bharthi`,
      undefined,
      {
        shouldDirty: true,
      }
    );

    setValue(
      `lines.${index}.bharthiCode`,
      "",
      {
        shouldDirty: true,
      }
    );
  }
};

  /**
   * ==========================================================
   * Select Bharthi
   *
   * UI examples:
   *
   * 120-Bharthi
   * 150-Bharthi
   * 180-Bharthi
   * 200-Bharthi
   *
   * Internally stored:
   *
   * 120
   * 150
   * 180
   * 200
   * ==========================================================
   */
  const handleBharthiSelect = (
    index: number,
    value: string
  ) => {
    /**
     * Clear selection.
     */
    if (!value) {
      setValue(
        `lines.${index}.bharthi`,
        undefined,
        {
          shouldDirty: true,
        }
      );

      setValue(
        `lines.${index}.bharthiCode`,
        "",
        {
          shouldDirty: true,
        }
      );

      return;
    }

    /**
     * Convert:
     *
     * "120-Bharthi"
     *
     * to:
     *
     * 120
     */
    const bharthi =
      normalizeBharthiValue(
        value
      );

    if (
      bharthi === undefined
    ) {
      return;
    }

    /**
     * Current Gunny Bag ID.
     */
    const bagId =
      watchedLines[index]
        ?.bagId ?? "";

    /**
     * Bharthi options for
     * selected Gunny Bag.
     */
    const options =
      bharthiOptions[
        bagId
      ] ?? [];

    /**
     * Find selected Bharthi row.
     */
    const selected =
      options.find(
        (item) =>
          normalizeBharthiValue(
            item.bharthi
          ) === bharthi
      );

    /**
     * Store numeric Bharthi.
     */
    setValue(
      `lines.${index}.bharthi`,
      bharthi,
      {
        shouldDirty: true,
      }
    );

    /**
     * Store Bharthi code.
     */
    setValue(
      `lines.${index}.bharthiCode`,
      selected?.bharthi_code ??
        `B${bharthi}`,
      {
        shouldDirty: true,
      }
    );
  };

  /**
   * ==========================================================
   * Submit
   * ==========================================================
   */
  /**
 * ==========================================================
 * Submit
 * ==========================================================
 */
const submit = async (
  values: BagPurchaseFormValues,
  resetAfter = false
) => {
  try {
    /**
     * ==========================================================
     * Supplier validation
     * ==========================================================
     */
    if (!values.supplierId) {
      toast.error(
        t('Please choose a supplier.')
      );

      return;
    }

    if (!values.branchId) {
      toast.error(t('Please choose a branch.'));
      return;
    }

    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(values.date)) {
      toast.error(t('Purchase date must be in DD/MM/YYYY format.'));
      return;
    }

    /**
     * ==========================================================
     * Validate form lines first.
     * ==========================================================
     */
    if (
      !values.lines ||
      values.lines.length === 0
    ) {
      toast.error(
        t('Add at least one purchase line.')
      );

      return;
    }

    /**
     * Validate every line.
     */
    for (
      let index = 0;
      index < values.lines.length;
      index++
    ) {
      const line =
        values.lines[index];

      const gunnyBagId =
        String(
          line.bagId ?? ""
        ).trim();

      const quantity =
        Number(
          line.quantity ?? 0
        );
      const rate = Number(line.rate);

      /**
       * Gunny Bag required.
       */
      if (!gunnyBagId) {
        toast.error(
          `Gunny Bag is required for line ${index + 1}.`
        );

        return;
      }

      /**
       * Quantity required.
       */
      if (
        !Number.isFinite(quantity) ||
        quantity <= 0
      ) {
        toast.error(
          `Quantity must be greater than 0 for line ${index + 1}.`
        );

        return;
      }

      if (!Number.isFinite(rate) || rate < 0) {
        toast.error(
          `Enter a valid rate for line ${index + 1}.`
        );

        return;
      }

    }

    /**
     * ==========================================================
     * Build API lines AFTER validation.
     * ==========================================================
     */
    const lines: BagPurchaseSavePayload["lines"] =
      values.lines.map(
        (
          line: BagPurchaseLine
        ) => {
          const gunnyBagId =
            String(
              line.bagId ?? ""
            ).trim();

          const quantity =
            Number(
              line.quantity ?? 0
            );

          const rate =
            Number(
              line.rate ?? 0
            );

          return {
            id: line.id,

            gunny_bag_id:
              gunnyBagId,

            quantity,

            rate,
          };
        }
      );

    /**
     * ==========================================================
     * Final payload
     * ==========================================================
     */
    const payload:
      BagPurchaseSavePayload = {
        purchase_date:
          formatDateForApi(values.date),

        supplier_id:
          values.supplierId,

        remarks:
          values.remarks?.trim()
            ? values.remarks.trim()
            : undefined,

        organization_id: localStorage.getItem("cocoper_org_id"),
        branch_id: values.branchId,

        lines,
      };

    /**
     * IMPORTANT DEBUG
     */
    console.log(
      "======================================"
    );

    console.log(
      "FINAL BAG PURCHASE PAYLOAD:"
    );

    console.log(
      JSON.stringify(
        payload,
        null,
        2
      )
    );

    console.log(
      "LINE 1 GUNNY BAG ID:",
      payload.lines[0]
        ?.gunny_bag_id
    );

    console.log(
      "======================================"
    );

    /**
     * ==========================================================
     * API call
     * ==========================================================
     */
    if (purchase?.id) {
      await updateBagPurchase(
        purchase.id,
        payload
      );
    } else {
      await createBagPurchase(
        payload
      );
    }

    /**
     * ==========================================================
     * Parent reload
     * ==========================================================
     */
    await onSave(
      resetAfter
    );

    /**
     * ==========================================================
     * Save & New
     * ==========================================================
     */
    if (resetAfter) {
      const newLine =
        createEmptyLine();

      reset({
        date: todayAsDisplayDate(),

        supplierId: "",

        remarks: "",

        branchId: values.branchId,

        lines: [
          newLine,
        ],
      });

      replace([
        newLine,
      ]);

      setBharthiOptions({});

      setBharthiLoading({});
    }
  } catch (error: unknown) {
    console.error(
      "Save Bag Purchase error:",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Failed to save Bag Purchase";

    toast.error(message);
  }
};

  const handleSaveAndNew = handleSubmit(
    (values: BagPurchaseFormValues) =>
      void submit(values, true)
  );

  /**
   * ==========================================================
   * Do not render when closed.
   * ==========================================================
   */
  if (!open) {
    return null;
  }

  /**
   * ==========================================================
   * Render
   * ==========================================================
   */
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      maxWidth="max-w-4xl"
      maxHeight="96vh"
      contentMaxHeight="84vh"
      title={
        purchase
          ? "Edit Bag Purchase"
          : "New Bag Purchase"
      }
    >
      <form
        onSubmit={handleSubmit(
          (
            values: BagPurchaseFormValues
          ) =>
            void submit(
              values,
              false
            )
        )}
        className="space-y-3 text-xs"
      >
        {/* HEADER */}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {/* PURCHASE DATE */}

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-700">
              Purchase Date <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <input
                type="text"
                placeholder={t('DD/MM/YYYY')}
                maxLength={10}
                className="w-full rounded-full border border-slate-200 px-3 py-1.5 pr-10"
                {...register("date", { required: true })}
              />
              <button
                type="button"
                aria-label={t('Select purchase date')}
                onClick={() => datePickerRef.current?.showPicker()}
                className="absolute right-3 top-1.5 text-slate-500"
              >
                &#128197;
              </button>
              <input
                ref={datePickerRef}
                type="date"
                value={formatDatePickerValue(watch("date"))}
                onChange={(event) => setValue("date", formatDateForDisplay(event.target.value), { shouldDirty: true })}
                className="pointer-events-none absolute right-3 top-1.5 h-5 w-5 opacity-0"
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
          </div>

          {/* SUPPLIER */}

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-700">
              {t('Supplier')}
            </label>

            <select
              className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-[13px]"
              {...register(
                "supplierId",
                {
                  required: true,
                }
              )}
              disabled={
                supplierLoading
              }
            >
              <option value="">
                {supplierLoading
                  ? "Loading suppliers..."
                  : t('Select supplier')}
              </option>

              {supplierOptions.map(
                (
                  supplier: SupplierResponse
                ) => (
                  <option
                    key={
                      supplier.id
                    }
                    value={
                      supplier.id
                    }
                  >
                    {supplier.name} (
                    {
                      supplier.code
                    }
                    )
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-700">
              Branch <span className="text-rose-500">*</span>
            </label>
            <select
              className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-[13px]"
              {...register("branchId", { required: true })}
              onChange={async (event) => {
                const branchId = event.target.value;
                setValue("branchId", branchId, { shouldDirty: true });
                setBharthiOptions({});
              }}
            >
              <option value="">{t('Select branch')}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.branch_name}{branch.branch_code ? ` (${branch.branch_code})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* REMARKS */}

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-700">
            {t('Remarks')}
          </label>

          <input
            type="text"
            className="w-full rounded-full border border-slate-200 px-3 py-1.5"
            {...register(
              "remarks"
            )}
          />
        </div>

        {/* DETAILS */}

        <div className="overflow-x-auto rounded-2xl border border-slate-100">
          <table className="min-w-full text-[12px]">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="min-w-[180px] px-3 py-2 text-left">
                  {t('Bag')}
                </th>

                <th className="w-28 px-3 py-2 text-left">
                  {t('Qty')}
                </th>

                <th className="w-28 px-3 py-2 text-left">
                  {t('Rate')}
                </th>

                <th className="w-36 px-3 py-2 text-left">
                  {t('Amount')}
                </th>

                <th className="w-28 px-3 py-2 text-right">
                  {t('Actions')}
                </th>
              </tr>
            </thead>

            <tbody>
              {fields.map(
                (
                  field,
                  index
                ) => {
                  /**
                   * Current form line.
                   */
                  const currentLine:
                    BagPurchaseLine =
                    watchedLines[
                      index
                    ] ??
                    createEmptyLine();

                  return (
                    <tr
                      key={
                        field.id
                      }
                      className="border-t border-slate-100"
                    >
                      {/* BAG */}
<td className="px-3 py-2">
  <select
    className="w-full rounded-full border border-slate-200 px-2 py-1 text-[13px]"
    {...register(`lines.${index}.bagId`, {
      required: true,
      onChange: (
        event: React.ChangeEvent<HTMLSelectElement>
      ) => {
        void handleBagSelect(
          index,
          event.target.value
        );
      },
    })}
    value={currentLine.bagId ?? ""}
    disabled={bagLoading}
  >
    <option value="">
      {bagLoading
        ? "Loading bags..."
        : "Select bag"}
    </option>

    {bagOptions.map(
      (bag: GunnyBagResponse) => (
        <option
          key={bag.id}
          value={bag.id}
        >
          {bag.name}
        </option>
      )
    )}
  </select>
</td>

                      {/* QUANTITY */}

                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="w-20 rounded-full border border-slate-200 px-2 py-1"
                          {...register(
                            `lines.${index}.quantity`,
                            {
                              valueAsNumber:
                                true,
                            }
                          )}
                          onBlur={() =>
                            computeLineAmount(
                              index
                            )
                          }
                        />
                      </td>

                      {/* RATE */}

                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="w-24 rounded-full border border-slate-200 px-2 py-1"
                          {...register(
                            `lines.${index}.rate`,
                            {
                              valueAsNumber:
                                true,
                              required: true,
                            }
                          )}
                          placeholder={t('Enter rate')}
                          onBlur={() =>
                            computeLineAmount(
                              index
                            )
                          }
                        />
                      </td>

                      {/* AMOUNT */}

                      <td className="px-3 py-2">
                        <div className="w-28 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-right">
                          {formatAmount(currentLine.amount)}
                        </div>
                      </td>

                      {/* ACTIONS */}

                      <td className="px-3 py-2 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              remove(
                                index
                              )
                            }
                            disabled={
                              fields.length ===
                              1
                            }
                            className="rounded-full border border-rose-100 bg-rose-50 px-3 py-1 text-[11px] text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER */}

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <div className="text-[12px] text-slate-600">
            <div>
              Lines:{" "}
              {
                watchedLines.length
              }
            </div>

            <div className="mt-1 font-medium">
              Total Quantity:{" "}
              {totalLineQuantity.toLocaleString("en-IN", {
                maximumFractionDigits: 2,
              })}
            </div>

            <div className="mt-1 font-medium">
              Lines Total: {formatAmount(modalTotal)}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* ADD LINE */}

            <button
              type="button"
              onClick={addLine}
              className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              {t('Add Line')}
            </button>

            {/* SAVE & NEW */}

            {!purchase && (
              <button
                type="button"
                onClick={handleSaveAndNew}
                className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                {t('Save & New')}
              </button>
            )}

            {/* SAVE / UPDATE */}

            <button
              type="submit"
              className="rounded-full bg-[#2E7D32] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#256427]"
            >
              {purchase
                ? "Update"
                : "Save"}
            </button>

            {/* CLOSE */}

            <button
              type="button"
              onClick={
                onClose
              }
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('Close')}
            </button>
          </div>
        </div>
      </form>
    </ResponsiveModal>
  );
};

export default BagPurchaseModal;
