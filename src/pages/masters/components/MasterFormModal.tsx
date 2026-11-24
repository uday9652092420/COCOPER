import { useTranslation } from 'react-i18next'

/**
 * @file MasterFormModal.tsx
 * @description
 * Generic modal form used by master screens (Add / Edit).
 *
 * Supports:
 * - Standard master fields
 * - Optional custom section inside the form
 * - Existing Save / Save & New / Reset / Close behavior
 *
 * IMPORTANT:
 * Existing UI styles and component appearance are preserved.
 *
 * IMPORTANT FIX:
 * The form is reset only when the actual default values change,
 * not whenever the parent component re-renders.
 *
 * This prevents custom sections such as the Gunny Bag Bharthi
 * grid from causing the standard form fields to be cleared.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  useForm,
  type FieldValues,
  type Path,
  type DefaultValues,
  type UseFormSetValue,
} from "react-hook-form";
import { Eye, EyeOff, X } from "lucide-react";

/**
 * @description
 * Configuration for a single form field.
 */
export interface FormFieldConfig {
  name: string;
  label: string;
  type: "text" | "password" | "textarea" | "number" | "select" | "time";
  section?: string;
  required?: boolean;
  readOnly?: boolean;
  numericOnly?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  emptyOptionLabel?: string;
  options?: {
    label: string;
    value: string | number;
  }[];
  min?: number;
  max?: number;
  step?: number | "any";
}

/**
 * @description
 * Props for the MasterFormModal generic component.
 */
export interface MasterFormModalProps<
  TValues extends FieldValues = FieldValues
> {
  open: boolean;
  title: string;
  fields: FormFieldConfig[];

  /**
   * Default values used when:
   * - Opening Add
   * - Opening Edit
   * - Switching to another record
   * - Save & New creates a new record
   */
  defaultValues?: Partial<TValues>;

  /** Values that should be synchronized into registered form fields. */
  syncedValues?: Partial<TValues>;

  /** Optional maximum width class for forms with wider custom sections. */
  widthClassName?: string;

  /**
   * Optional custom content rendered after the standard fields
   * and before the footer buttons.
   *
   * Used by Gunny Bag Master for the Bharthi Details grid.
   */
  customSection?:
    | React.ReactNode
    | ((helpers: { setValue: UseFormSetValue<TValues> }) => React.ReactNode);

  onClose: () => void;

  onSave: (
    values: TValues,
    resetAfter: boolean
  ) => void | Promise<void>;
}

/**
 * @component MasterFormModal
 * @description
 * Reusable modal form used by master pages to create/edit records.
 *
 * The existing UI has intentionally not been redesigned.
 */
export const MasterFormModal = <
  TValues extends FieldValues = FieldValues
>({
  open,
  title,
  fields,
  defaultValues,
  syncedValues,
  widthClassName = "max-w-lg",
  customSection,
  onClose,
  onSave,
}: MasterFormModalProps<TValues>) => {
  const { t } = useTranslation()
  /**
   * React Hook Form
   */
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<TValues>({
    defaultValues: defaultValues as DefaultValues<TValues>,
  });

  /**
   * Keep track of the previous default values.
   *
   * We intentionally do NOT depend directly on the
   * defaultValues object because parent components may
   * create a new object on every render.
   *
   * Example:
   *
   * Adding a Bharthi row causes GunnyBagMasterPage to render.
   *
   * Without this protection:
   *
   * render
   * -> new defaultValues object
   * -> useEffect runs
   * -> reset()
   * -> Name / Size / Rate / Opening Stock cleared
   *
   * With this protection:
   *
   * render
   * -> values are unchanged
   * -> no reset
   * -> Bharthi grid can update safely
   */
  const previousDefaultsRef = useRef<string | null>(null);

  /**
   * Create a stable representation of the actual values.
   *
   * This is only used for detecting changes.
   * It does not affect the rendered UI.
   */
  const defaultValuesKey = JSON.stringify(defaultValues ?? {});
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});

  /**
   * Reset only when the actual default values change.
   *
   * This preserves entered form values when the parent
   * re-renders because of customSection state changes.
   */
  useEffect(() => {
    if (previousDefaultsRef.current !== defaultValuesKey) {
      reset(defaultValues as DefaultValues<TValues>);

      previousDefaultsRef.current = defaultValuesKey;
    }
  }, [defaultValuesKey, reset, defaultValues]);

  const syncedValuesKey = JSON.stringify(syncedValues ?? {});
  const selectOptionsKey = JSON.stringify(
    fields
      .filter((field) => field.type === "select")
      .map((field) => [field.name, field.options ?? []])
  );
  const syncedSelectValues = useMemo(() => {
    const values: Record<string, unknown> = {};
    for (const field of fields) {
      if (
        field.type === "select" &&
        Object.prototype.hasOwnProperty.call(syncedValues ?? {}, field.name)
      ) {
        values[field.name] = syncedValues?.[field.name];
      }
    }
    return values;
  }, [selectOptionsKey, syncedValuesKey]);

  useEffect(() => {
    Object.entries(syncedValues ?? {}).forEach(([name, value]) => {
      setValue(name as Path<TValues>, value as TValues[Path<TValues>], {
        shouldDirty: false,
      });
    });
  }, [setValue, syncedValuesKey]);

  useEffect(() => {
    Object.entries(syncedSelectValues).forEach(([name, value]) => {
      const currentValue = getValues(name as Path<TValues>);
      if (
        currentValue !== "" &&
        String(currentValue ?? "") !== String(value ?? "")
      ) {
        return;
      }

      setValue(name as Path<TValues>, value as TValues[Path<TValues>], {
        shouldDirty: false,
      });
    });
  }, [getValues, setValue, syncedSelectValues]);

  /**
   * Save
   */
  const submit = async (values: TValues) => {
    await onSave(values, false);
  };

  /**
   * Save & New
   *
   * The parent remains responsible for creating the
   * next record/default values.
   */
  const submitAndNew = async (values: TValues) => {
    await onSave(values, true);
  };

  /**
   * Reset current form back to the active default values.
   *
   * This keeps the existing Reset behavior.
   */
  const handleReset = () => {
    reset(defaultValues as DefaultValues<TValues>);
  };

  /**
   * Modal is not rendered when closed.
   */
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className={`w-full ${widthClassName} overflow-hidden rounded-2xl bg-white shadow-xl`}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-2">
          <h2 className="text-xs font-semibold text-slate-900">
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit(submit)}
          className="grid grid-rows-[auto_1fr_auto] gap-1 px-2.5 py-1.5"
        >
          {/* Standard Fields */}
          <div className="space-y-2">
            {Object.entries(
              fields.reduce<Record<string, FormFieldConfig[]>>((groups, field) => {
                const group = field.section ?? "__default";
                (groups[group] ??= []).push(field);
                return groups;
              }, {})
            ).map(([section, sectionFields]) => (
              <div key={section} className={section === "__default" || section === "__status" ? "contents" : "space-y-1.5"}>
                {section !== "__default" && section !== "__status" ? <h3 className="text-xs font-semibold text-slate-800">{section}</h3> : null}
                <div className={section === "__default" || section === "__status" ? "w-full" : "rounded-lg border border-slate-200 p-1.5"}>
                <div className={section === "__status" ? "w-full" : "grid w-full gap-1.5 md:grid-cols-2"}>
                {sectionFields.map((field) => (
              <div
                key={field.name}
                className="text-xs"
              >
                <label className="mb-1 block text-[11px] font-medium text-slate-700">
                  {field.label}

                  {field.required && (
                    <span className="text-rose-500">
                      {" "}*
                    </span>
                  )}
                </label>

                {/* Textarea */}
                {field.type === "textarea" ? (
                  <textarea
                    rows={2}
                    readOnly={field.readOnly}
                    className={`w-full rounded-2xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800
                    focus:border-[#2E7D32] focus:outline-none focus:ring-1 focus:ring-[#2E7D32]
                    ${
                      field.readOnly
                        ? "cursor-not-allowed bg-slate-100"
                        : ""
                    }`}
                    {...register(
                      field.name as Path<TValues>,
                      {
                        required: field.required,
                      }
                    )}
                  />
                ) : field.type === "select" ? (
                  /* Select */
                  <select
                    disabled={field.readOnly}
                    className={`w-full rounded-full border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800
                    focus:border-[#2E7D32] focus:outline-none focus:ring-1 focus:ring-[#2E7D32]
                    ${
                      field.readOnly
                        ? "cursor-not-allowed bg-slate-100"
                        : ""
                    }`}
                    {...register(
                      field.name as Path<TValues>,
                      {
                        required: field.required,
                      }
                    )}
                  >
                    <option
                      value=""
                      disabled={Boolean(field.emptyOptionLabel) && !field.options?.length}
                    >
                      {!field.options?.length && field.emptyOptionLabel
                        ? field.emptyOptionLabel
                        : `${t('Select')} ${field.label}`}
                    </option>

                    {field.options?.map((opt) => (
                      <option
                        key={String(opt.value)}
                        value={String(opt.value)}
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === "password" ? (
                  <div className="relative">
                    <input
                      type={visiblePasswords[field.name] ? "text" : "password"}
                      readOnly={field.readOnly}
                      className={`w-full rounded-full border border-slate-200 px-2.5 py-1.5 pr-9 text-xs text-slate-800
                      focus:border-[#2E7D32] focus:outline-none focus:ring-1 focus:ring-[#2E7D32]
                      ${field.readOnly ? "cursor-not-allowed bg-slate-100" : ""}`}
                      {...register(field.name as Path<TValues>, { required: field.required })}
                    />
                    <button
                      type="button"
                      aria-label={visiblePasswords[field.name] ? t('Hide password') : t('Show password')}
                      onClick={() => setVisiblePasswords((current) => ({
                        ...current,
                        [field.name]: !current[field.name],
                      }))}
                      className="absolute right-3 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {visiblePasswords[field.name] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                ) : (
                  /* Text / Number */
                  <input
                    type={field.type}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    readOnly={field.readOnly}
                    className={`w-full rounded-full border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800
                    focus:border-[#2E7D32] focus:outline-none focus:ring-1 focus:ring-[#2E7D32]
                    ${
                      field.readOnly
                        ? "cursor-not-allowed bg-slate-100"
                        : ""
                    }`}
                    {...register(
                      field.name as Path<TValues>,
                      {
                        required: field.required,
                        validate: field.numericOnly
                          ? (value) => {
                              const normalized = String(value ?? "");
                              return (
                                (field.required
                                  ? /^\d{10}$/.test(normalized)
                                  : normalized === "" || /^\d{10}$/.test(normalized)) ||
                                t('Enter exactly 10 digits')
                              );
                            }
                          : undefined,
                      }
                    )}
                    maxLength={field.maxLength}
                    inputMode={field.numericOnly ? "numeric" : field.inputMode}
                    onInput={
                      field.numericOnly
                        ? (event) => {
                            event.currentTarget.value = event.currentTarget.value
                              .replace(/\D/g, "")
                              .slice(0, field.maxLength ?? 10);
                          }
                        : undefined
                    }
                  />
                )}

                {/* Validation */}
                {errors[
                  field.name as keyof TValues
                ] && (
                  <p className="mt-1 text-[10px] text-rose-500">
                    {String(errors[field.name as keyof TValues]?.message ?? t('Required'))}
                  </p>
                )}
              </div>
            ))}
                </div>
                </div>
              </div>
            ))}
          </div>

          {/*
            Optional Custom Section

            GunnyBagMasterPage will use this for:
            Bharthi Details grid.

            Existing master screens that don't provide
            customSection are completely unaffected.
          */}
          {customSection && (
            <div className="mt-0.5">
              {typeof customSection === "function"
                ? customSection({ setValue })
                : customSection}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
            {/* Reset */}
            <button
              type="button"
              onClick={handleReset}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('Reset')}
            </button>

            <div className="flex gap-2">
              {/* Save & New */}
              <button
                type="button"
                onClick={handleSubmit(
                  submitAndNew
                )}
                className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                {t('Save & New')}
              </button>

              {/* Save */}
              <button
                type="submit"
                className="rounded-full bg-[#2E7D32] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#256427]"
              >
                {title.toLowerCase().includes(t("Edit").toLowerCase()) ? t("Update") : t("Save")}
              </button>

              {/* Close */}
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('Close')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default MasterFormModal;
