-- =====================================================
-- INVOICE ALLOCATION SCREEN RESOURCES (menu_id = 1108)
-- MN01108 - Invoice Allocation
-- =====================================================
-- This file contains all i18n resources for the Invoice Allocation screen
-- Components: InvoiceAllocationPage.tsx
-- Pattern: Database-driven i18n loaded via menu_id 1108
-- =====================================================

-- CLEANUP: Delete old mismatched keys (Must run BEFORE insert)
DELETE FROM resources_meta WHERE menu_id = 1108;

-- =====================================================
-- ENGLISH RESOURCES (language_code = 'en')
-- =====================================================

-- Page Title & Description
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'pageTitle', 'Invoice Allocation', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'pageDescription', 'Open invoices versus apply sources (advances and posted purchase/sales returns, optional journals). Ledger credit-note lines are omitted from this apply grid.', 'Page Description');

-- Loading States
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'loading', 'Loading…', 'Loading State');

-- Form Labels
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'allocationBatchNo', 'Allocation Batch No', 'Allocation Batch No Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'businessUnit', 'Business Unit', 'Business Unit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'accountType', 'Account Type', 'Account Type Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'customer', 'Customer', 'Customer Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'supplier', 'Supplier', 'Supplier Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'customerName', 'Customer Name', 'Customer Name Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'supplierName', 'Supplier Name', 'Supplier Name Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'select', '-- Select --', 'Select Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'selectBusinessUnit', 'Select Business Unit', 'Select Business Unit Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'currency', 'Currency', 'Currency Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'allocationDate', 'Allocation Date', 'Allocation Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'status', 'Status', 'Status Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'draft', 'Draft', 'Draft Status');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'submitted', 'Submitted', 'Submitted Status');

-- Filters
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'filters', 'Filters', 'Filters Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'unpaidOnly', 'Unpaid Only', 'Unpaid Only Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'partiallyAllocated', 'Partially Allocated', 'Partially Allocated Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'overdueOnly', 'Overdue Only', 'Overdue Only Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'creditNotes', 'Credit Notes', 'Credit Notes Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'advances', 'Advances', 'Advances Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'journalAdjustments', 'Journal Adjustments', 'Journal Adjustments Filter');

-- Buttons
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'loadData', 'Load Data', 'Load Data Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'autoAllocateFifo', 'Auto Allocate (FIFO)', 'Auto Allocate Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'clearAllocation', 'Clear Allocation', 'Clear Allocation Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'saveAllocation', 'Save Allocation', 'Save Allocation Button');

-- Summary Cards
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'totalInvoiceAmount', 'Total invoice amount', 'Total Invoice Amount Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'allocated', 'Allocated', 'Allocated Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'pending', 'Pending', 'Pending Label');

-- Grid Headers & Labels
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'creditsJournalLines', 'Credits — journal lines', 'Credits Journal Lines Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'creditsOpenInvoices', 'Credits — open invoices', 'Credits Open Invoices Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'debitsJournalLines', 'Debits — journal lines', 'Debits Journal Lines Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'debitsOpenInvoices', 'Debits — open invoices', 'Debits Open Invoices Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'docType', 'Doc Type', 'Doc Type Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'docNo', 'Doc No', 'Doc No Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'date', 'Date', 'Date Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'openBalance', 'Open Balance', 'Open Balance Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'reference', 'Reference', 'Reference Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'openAmount', 'Open Amount', 'Open Amount Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'allocate', 'Allocate', 'Allocate Column');

-- Messages & Descriptions
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'selectTargetJournalLines', 'Select target journal lines. Click a row to set the primary line receiving the allocation.', 'Select Target Journal Lines Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'purchaseInvoicesOmitted', 'Purchase invoices are omitted when only Advances or only Credit Notes is checked (supplier). Use both filters together or Journal adjustments to include PINVs here.', 'Purchase Invoices Omitted Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'useCheckboxesSelectInvoices', 'Use checkboxes to select one or more invoices. Click a row to set the target invoice that receives the allocation.', 'Use Checkboxes Select Invoices Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'searchPlaceholder', 'Doc No / PO / Ref / Amount', 'Search Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noDataFound', 'No data found', 'No Data Found Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noSuppliers', 'No suppliers found in your business unit.', 'No Suppliers');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noJournalEntryLines', 'No journal entry lines', 'No Journal Entry Lines Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noPurchaseInvoicesShown', 'No purchase invoices shown', 'No Purchase Invoices Shown Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noSalesInvoicesShown', 'No sales invoices shown', 'No Sales Invoices Shown Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noOpenInvoices', 'No open invoices', 'No Open Invoices Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'advancesCreditNotesInfo', 'With only Advances or only Credit Notes checked, open purchase invoices are hidden here. Turn on both together, add Journal adjustments, or clear those filters if you need PINVs on this side.', 'Advances Credit Notes Info');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'creditNotesInfo', 'With Credit Notes checked (customer), sales invoices are hidden here and only Sales Returns are listed on the right. Clear Credit Notes to show invoices.', 'Credit Notes Info');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'advancesInfo', 'With Advances checked (customer), sales invoices and Sales Returns are hidden here. Only Advance Payments are listed on the right. Clear Advances to show invoices/returns.', 'Advances Info');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'includeInSelection', 'Include', 'Include In Selection');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'inSelection', 'in selection', 'In Selection');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'purchaseInvoice', 'Purchase Invoice', 'Purchase Invoice Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'salesInvoice', 'Sales Invoice', 'Sales Invoice Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'targetInvoice', 'Target invoice', 'Target Invoice Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'credit', 'credit', 'Credit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'debit', 'debit', 'Debit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'invoiceAmount', 'Invoice Amount', 'Invoice Amount Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'journalEntryLinesApplyFrom', 'Journal entry lines — apply from', 'Journal Entry Lines Apply From Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'debitsAdvancesPurchaseReturns', 'Debits — advances & purchase returns', 'Debits Advances Purchase Returns Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'creditsAdvancePayments', 'Credits — advance payments', 'Credits Advance Payments Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'postedDirectJournals', 'Posted direct journals (allocation voucher) split by line direction — allocate open amounts toward the selected target.', 'Posted Direct Journals Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'postedSupplierAdvances', 'Posted supplier payment advances and posted purchase returns linked to open invoices (apply to target invoice).', 'Posted Supplier Advances Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'customerReceiptAdvances', 'Customer receipt advances and posted sales returns with open balance (apply to target invoice).', 'Customer Receipt Advances Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noJournalEntryLinesSide', 'No journal entry lines on this side', 'No Journal Entry Lines Side Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noAdvancesPurchaseReturns', 'No advances or purchase returns found', 'No Advances Purchase Returns Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noAdvancesSalesReturns', 'No advances or sales returns found', 'No Advances Sales Returns Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'settlementTree', 'Settlement Tree', 'Settlement Tree Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'selectTargetInvoice', 'Select a target invoice from the debit list.', 'Select Target Invoice Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noAllocationYet', 'No allocation yet — apply amounts using the grid above.', 'No Allocation Yet Message');

-- Error Messages
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorSelectCustomerSupplier', 'Please select a customer/supplier', 'Error Select Customer Supplier');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorSelectBusinessUnit', 'Please select a business unit', 'Error Select Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorOrgContextRequired', 'Organization context is required to load advances and journals', 'Error Org Context Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'noOpenDebitsCredits', 'No open debits or credits found', 'No Open Debits Credits Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorAllocateExceedsBalance', 'Allocate cannot exceed open credit amount', 'Error Allocate Exceeds Balance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorAllocateNegative', 'Allocate cannot be negative', 'Error Allocate Negative');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorTotalAppliedExceeds', 'Total applied exceeds selected open balance', 'Error Total Applied Exceeds');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorBatchNumberUnavailable', 'Allocation batch number is unavailable. Reload the page after signing in.', 'Error Batch Number Unavailable');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorFixValidationErrors', 'Please fix allocation validation errors', 'Error Fix Validation Errors');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorSelectTargetInvoice', 'Select a target invoice (debit)', 'Error Select Target Invoice');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'allocationSaved', 'Allocation saved', 'Allocation Saved Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'en', 'errorFailedToSave', 'Failed to save allocation', 'Error Failed To Save');

-- =====================================================
-- ARABIC RESOURCES (language_code = 'ar')
-- =====================================================

-- Page Title & Description
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'pageTitle', 'تخصيص الفواتير', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'pageDescription', 'الفواتير المفتوحة مقابل مصادر التطبيق (المدفوعات المقدمة وإرجاع الشراء/المبيعات المنشورة، دفاتر اليومية الاختيارية). يتم استبعاد بنود دفتر الأستاذ لإشعارات الدائن من شبكة التطبيق هذه.', 'Page Description');

-- Loading States
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'loading', 'جاري التحميل…', 'Loading State');

-- Form Labels
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'allocationBatchNo', 'رقم دفعة التخصيص', 'Allocation Batch No Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'businessUnit', 'الوحدة التجارية', 'Business Unit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'accountType', 'نوع الحساب', 'Account Type Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'customer', 'العميل', 'Customer Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'supplier', 'المورد', 'Supplier Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'customerName', 'اسم العميل', 'Customer Name Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'supplierName', 'اسم المورد', 'Supplier Name Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'select', '-- اختر --', 'Select Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'selectBusinessUnit', 'اختر الوحدة التجارية', 'Select Business Unit Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'currency', 'العملة', 'Currency Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'allocationDate', 'تاريخ التخصيص', 'Allocation Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'status', 'الحالة', 'Status Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'draft', 'مسودة', 'Draft Status');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'submitted', 'مقدم', 'Submitted Status');

-- Filters
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'filters', 'المرشحات', 'Filters Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'unpaidOnly', 'غير المدفوعة فقط', 'Unpaid Only Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'partiallyAllocated', 'مخصصة جزئياً', 'Partially Allocated Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'overdueOnly', 'المتأخرة فقط', 'Overdue Only Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'creditNotes', 'إشعارات الدائن', 'Credit Notes Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'advances', 'المدفوعات المقدمة', 'Advances Filter');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'journalAdjustments', 'تعديلات دفتر اليومية', 'Journal Adjustments Filter');

-- Buttons
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'loadData', 'تحميل البيانات', 'Load Data Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'autoAllocateFifo', 'تخصيص تلقائي (FIFO)', 'Auto Allocate Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'clearAllocation', 'مسح التخصيص', 'Clear Allocation Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'saveAllocation', 'حفظ التخصيص', 'Save Allocation Button');

-- Summary Cards
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'totalInvoiceAmount', 'إجمالي مبلغ الفاتورة', 'Total Invoice Amount Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'allocated', 'مخصص', 'Allocated Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'pending', 'معلق', 'Pending Label');

-- Grid Headers & Labels
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'creditsJournalLines', 'الدائنون — بنود دفتر اليومية', 'Credits Journal Lines Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'creditsOpenInvoices', 'الدائنون — الفواتير المفتوحة', 'Credits Open Invoices Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'debitsJournalLines', 'المدينون — بنود دفتر اليومية', 'Debits Journal Lines Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'debitsOpenInvoices', 'المدينون — الفواتير المفتوحة', 'Debits Open Invoices Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'docType', 'نوع المستند', 'Doc Type Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'docNo', 'رقم المستند', 'Doc No Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'date', 'التاريخ', 'Date Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'openBalance', 'الرصيد المفتوح', 'Open Balance Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'reference', 'المرجع', 'Reference Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'openAmount', 'المبلغ المفتوح', 'Open Amount Column');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'allocate', 'تخصيص', 'Allocate Column');

-- Messages & Descriptions
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'selectTargetJournalLines', 'حدد بنود دفتر اليومية المستهدفة. انقر على صف لتعيين البند الأساسي الذي يستقبل التخصيص.', 'Select Target Journal Lines Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'purchaseInvoicesOmitted', 'يتم استبعاد فواتير الشراء عند تحديد المدفوعات المقدمة فقط أو إشعارات الدائن فقط (المورد). استخدم كلا المرشحين معاً أو تعديلات دفتر اليومية لتضمين فواتير الشراء هنا.', 'Purchase Invoices Omitted Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'useCheckboxesSelectInvoices', 'استخدم مربعات الاختيار لتحديد فاتورة واحدة أو أكثر. انقر على صف لتعيين الفاتورة المستهدفة التي تستقبل التخصيص.', 'Use Checkboxes Select Invoices Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'searchPlaceholder', 'رقم المستند / طلب الشراء / المرجع / المبلغ', 'Search Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noDataFound', 'لم يتم العثور على بيانات', 'No Data Found Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noSuppliers', 'لم يتم العثور على موردين في وحدة العمل.', 'No Suppliers');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noJournalEntryLines', 'لا توجد بنود دفتر يومية', 'No Journal Entry Lines Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noPurchaseInvoicesShown', 'لا تظهر فواتير الشراء', 'No Purchase Invoices Shown Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noSalesInvoicesShown', 'لا تظهر فواتير المبيعات', 'No Sales Invoices Shown Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noOpenInvoices', 'لا توجد فواتير مفتوحة', 'No Open Invoices Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'advancesCreditNotesInfo', 'عند تحديد المدفوعات المقدمة فقط أو إشعارات الدائن فقط، يتم إخفاء فواتير الشراء المفتوحة هنا. قم بتشغيل كليهما معاً، أو أضف تعديلات دفتر اليومية، أو امسح تلك المرشحات إذا كنت بحاجة إلى فواتير الشراء على هذه الجانب.', 'Advances Credit Notes Info');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'creditNotesInfo', 'عند تحديد إشعارات الدائن (العميل)، يتم إخفاء فواتير المبيعات هنا ويتم سرد إرجاع المبيعات فقط على اليمين. امسح إشعارات الدائن لإظهار الفواتير.', 'Credit Notes Info');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'advancesInfo', 'عند تحديد المدفوعات المقدمة (العميل)، يتم إخفاء فواتير المبيعات وإرجاع المبيعات هنا. يتم سرد المدفوعات المقدمة للعملاء فقط على اليمين. امسح المدفوعات المقدمة لإظهار الفواتير/الإرجاعات.', 'Advances Info');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'includeInSelection', 'تضمين', 'Include In Selection');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'inSelection', 'في الاختيار', 'In Selection');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'purchaseInvoice', 'فاتورة الشراء', 'Purchase Invoice Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'salesInvoice', 'فاتورة المبيعات', 'Sales Invoice Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'targetInvoice', 'الفاتورة المستهدفة', 'Target Invoice Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'credit', 'دائن', 'Credit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'debit', 'مدين', 'Debit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'invoiceAmount', 'مبلغ الفاتورة', 'Invoice Amount Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'journalEntryLinesApplyFrom', 'بنود دفتر اليومية — تطبيق من', 'Journal Entry Lines Apply From Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'debitsAdvancesPurchaseReturns', 'المدينون — المدفوعات المقدمة وإرجاع الشراء', 'Debits Advances Purchase Returns Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'creditsAdvancePayments', 'الدائنون — المدفوعات المقدمة', 'Credits Advance Payments Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'postedDirectJournals', 'دفاتر اليومية المباشرة المنشورة (قسيمة التخصيص) مقسمة حسب اتجاه البند — تخصيص المبالغ المفتوحة نحو الهدف المحدد.', 'Posted Direct Journals Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'postedSupplierAdvances', 'المدفوعات المقدمة للمورد المنشورة وإرجاع الشراء المنشور المرتبط بالفواتير المفتوحة (تطبيق على الفاتورة المستهدفة).', 'Posted Supplier Advances Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'customerReceiptAdvances', 'المدفوعات المقدمة للعميل وإرجاع المبيعات المنشور مع رصيد مفتوح (تطبيق على الفاتورة المستهدفة).', 'Customer Receipt Advances Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noJournalEntryLinesSide', 'لا توجد بنود دفتر يومية على هذا الجانب', 'No Journal Entry Lines Side Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noAdvancesPurchaseReturns', 'لم يتم العثور على مدفوعات مقدمة أو إرجاع شراء', 'No Advances Purchase Returns Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noAdvancesSalesReturns', 'لم يتم العثور على مدفوعات مقدمة أو إرجاع مبيعات', 'No Advances Sales Returns Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'settlementTree', 'شجرة التسوية', 'Settlement Tree Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'selectTargetInvoice', 'حدد فاتورة مستهدفة من قائمة المدينين.', 'Select Target Invoice Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noAllocationYet', 'لا يوجد تخصيص بعد — طبق المبالغ باستخدام الشبكة أعلاه.', 'No Allocation Yet Message');

-- Error Messages
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorSelectCustomerSupplier', 'الرجاء تحديد عميل/مورد', 'Error Select Customer Supplier');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorSelectBusinessUnit', 'الرجاء تحديد وحدة تجارية', 'Error Select Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorOrgContextRequired', 'مطلوب سياق المؤسسة لتحميل المدفوعات المقدمة ودفاتر اليومية', 'Error Org Context Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'noOpenDebitsCredits', 'لم يتم العثور على مدينين أو دائنين مفتوحين', 'No Open Debits Credits Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorAllocateExceedsBalance', 'لا يمكن أن يتجاوز التخصيص مبلغ الائتمان المفتوح', 'Error Allocate Exceeds Balance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorAllocateNegative', 'لا يمكن أن يكون التخصيص سالباً', 'Error Allocate Negative');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorTotalAppliedExceeds', 'يتجاوز الإجمالي المطبق الرصيد المفتوح المحدد', 'Error Total Applied Exceeds');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorBatchNumberUnavailable', 'رقم دفعة التخصيص غير متاح. أعد تحميل الصفحة بعد تسجيل الدخول.', 'Error Batch Number Unavailable');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorFixValidationErrors', 'الرجاء إصلاح أخطاء التحقق من صحة التخصيص', 'Error Fix Validation Errors');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorSelectTargetInvoice', 'حدد فاتورة مستهدفة (مدين)', 'Error Select Target Invoice');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'allocationSaved', 'تم حفظ التخصيص', 'Allocation Saved Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (1108, 'ar', 'errorFailedToSave', 'فشل في حفظ التخصيص', 'Error Failed To Save');

-- =====================================================
-- VERIFICATION SECTION
-- =====================================================
-- After running these inserts, verify with:
-- SELECT COUNT(*) as total_resources FROM resources_meta WHERE menu_id = 1108;
-- Expected: 118 records (59 unique keys × 2 languages)

-- To verify specific sections:
-- SELECT resource_key, COUNT(*) FROM resources_meta WHERE menu_id = 1108 GROUP BY resource_key ORDER BY resource_key;
