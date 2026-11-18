-- ===================================================
-- Receipt Voucher (Payments Received) — resources_meta
-- menu_id = 902 | menu_code = MN00902 | registry_key = ar-payments
-- ===================================================
-- Verify before running:
--   SELECT menu_id, menu_code, menu, registry_key FROM menus
--   WHERE menu_code = 'MN00902' OR registry_key = 'ar-payments'
--     OR menu ILIKE '%Receipt%' OR menu ILIKE '%Payments Received%';
-- Expected: menu_id = 902 (matches document sequencing in PaymentsReceivedPage.tsx)
--
-- Components: PaymentsReceivedPage.tsx, PaymentsReceivedModal.tsx
-- Pattern: getResourcesAsArray(orgId, language, 902) — same as PurchaseOrderPage (603)
-- Do NOT execute from IDE — run manually in PostgreSQL.
--
-- If old E-Invoice keys exist on menu_id 902 with conflicting resource_key, resolve in DB first.

-- ========================
-- PAGE: TITLE & DESCRIPTION
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'pageTitle', 'Receipt Voucher', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'pageTitle', 'سند قبض', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'pageDescription', 'Record and manage customer payments. Allocate to invoices and post to finance.', 'Page Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'pageDescription', 'تسجيل وإدارة مدفوعات العملاء. التخصيص على الفواتير والترحيل للمالية.', 'Page Description');

-- ========================
-- PAGE: FILTERS & SEARCH
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'filters.selectBusinessUnit', '-- Select Business Unit --', 'Select Business Unit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'filters.selectBusinessUnit', '-- اختر وحدة العمل --', 'Select Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'filters.allBranches', 'All Branches', 'All Branches');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'filters.allBranches', 'جميع الفروع', 'All Branches');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'filters.loading', 'Loading...', 'Loading');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'filters.loading', 'جاري التحميل...', 'Loading');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'searchPlaceholder', 'Search by Payment / Customer / TRN / Reference', 'Search Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'searchPlaceholder', 'بحث برقم الدفع / العميل / الرقم الضريبي / المرجع', 'Search Placeholder');

-- ========================
-- PAGE: BUTTONS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'buttons.newReceipt', 'New Receipt', 'New Receipt Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'buttons.newReceipt', 'سند قبض جديد', 'New Receipt Button');

-- ========================
-- PAGE: GRID HEADERS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.paymentNo', 'Payment No', 'Payment No');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.paymentNo', 'رقم الدفع', 'Payment No');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.date', 'Date', 'Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.date', 'التاريخ', 'Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.customer', 'Customer', 'Customer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.customer', 'العميل', 'Customer');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.trn', 'TRN', 'TRN');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.trn', 'الرقم الضريبي', 'TRN');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.currency', 'Currency', 'Currency');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.currency', 'العملة', 'Currency');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.amount', 'Amount', 'Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.amount', 'المبلغ', 'Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.status', 'Status', 'Status');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.status', 'الحالة', 'Status');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'columnActions', 'Actions', 'Actions');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'columnActions', 'إجراءات', 'Actions');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.invoiceNo', 'Invoice No', 'Invoice No');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.invoiceNo', 'رقم الفاتورة', 'Invoice No');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.returnAmount', 'Return Amount', 'Return Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.returnAmount', 'مبلغ المرتجع', 'Return Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.balance', 'Balance', 'Balance');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.balance', 'الرصيد', 'Balance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'grid.applyAmount', 'Apply Amount', 'Apply Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'grid.applyAmount', 'المبلغ المطبق', 'Apply Amount');

-- ========================
-- STATUS LABELS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'status.posted', 'Posted', 'Status Posted');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'status.posted', 'مرحّل', 'Status Posted');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'status.draft', 'Draft', 'Status Draft');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'status.draft', 'مسودة', 'Status Draft');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'status.submitted', 'Submitted', 'Status Submitted');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'status.submitted', 'مُرسل', 'Status Submitted');

-- ========================
-- PAGE: EMPTY & TOOLTIPS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.noPaymentsFound', 'No payments found.', 'No Payments Found');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.noPaymentsFound', 'لا توجد مدفوعات.', 'No Payments Found');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'tooltips.edit', 'Edit', 'Tooltip Edit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'tooltips.edit', 'تعديل', 'Tooltip Edit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'tooltips.delete', 'Delete', 'Tooltip Delete');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'tooltips.delete', 'حذف', 'Tooltip Delete');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'tooltips.cannotDeletePosted', 'Cannot delete posted receipts', 'Cannot Delete Posted');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'tooltips.cannotDeletePosted', 'لا يمكن حذف سندات القبض المرحّلة', 'Cannot Delete Posted');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'tooltips.autoDistribute', 'Auto-distribute payment amount to invoices', 'Auto Distribute');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'tooltips.autoDistribute', 'توزيع مبلغ الدفع تلقائياً على الفواتير', 'Auto Distribute');

-- ========================
-- MODAL: TITLES
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'modal.titleNew', 'New Receipt Voucher', 'Modal Title New');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'modal.titleNew', 'سند قبض جديد', 'Modal Title New');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'modal.titleEdit', 'Edit Receipt Voucher: {{receiptNo}}', 'Modal Title Edit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'modal.titleEdit', 'تعديل سند القبض: {{receiptNo}}', 'Modal Title Edit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'modal.descriptionNew', 'Record customer payment received', 'Modal Description New');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'modal.descriptionNew', 'تسجيل دفعة مستلمة من العميل', 'Modal Description New');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'modal.descriptionEdit', 'Edit details of the receipt voucher', 'Modal Description Edit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'modal.descriptionEdit', 'تعديل تفاصيل سند القبض', 'Modal Description Edit');

-- ========================
-- MODAL: FORM LABELS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.businessUnit', 'Business Unit', 'Business Unit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.businessUnit', 'وحدة العمل', 'Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.branch', 'Branch', 'Branch');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.branch', 'الفرع', 'Branch');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.customer', 'Customer', 'Customer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.customer', 'العميل', 'Customer');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.receiptNo', 'Receipt No', 'Receipt No');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.receiptNo', 'رقم السند', 'Receipt No');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.date', 'Date', 'Form Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.date', 'التاريخ', 'Form Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.paymentMode', 'Payment Mode', 'Payment Mode');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.paymentMode', 'طريقة الدفع', 'Payment Mode');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.customerTRN', 'Customer TRN', 'Customer TRN');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.customerTRN', 'الرقم الضريبي للعميل', 'Customer TRN');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.customerContact', 'Customer Contact', 'Customer Contact');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.customerContact', 'جهة اتصال العميل', 'Customer Contact');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.currency', 'Currency', 'Currency');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.currency', 'العملة', 'Currency');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.amount', 'Amount', 'Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.amount', 'المبلغ', 'Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.advanceAmount', 'Advance Amount', 'Advance Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.advanceAmount', 'مبلغ السلفة', 'Advance Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.markAdvancePayment', 'Mark as Advance Payment', 'Mark Advance');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.markAdvancePayment', 'تحديد كدفعة مقدّمة', 'Mark Advance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.bankAccount', 'Bank Account', 'Bank Account');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.bankAccount', 'حساب البنك', 'Bank Account');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.cashAccount', 'Cash Account', 'Cash Account');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.cashAccount', 'حساب النقد', 'Cash Account');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.reference', 'Reference', 'Reference');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.reference', 'المرجع', 'Reference');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.status', 'Status', 'Form Status');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.status', 'الحالة', 'Form Status');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'form.chequeDate', 'Cheque Date', 'Cheque Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'form.chequeDate', 'تاريخ الشيك', 'Cheque Date');

-- ========================
-- MODAL: PLACEHOLDERS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.selectBusinessUnit', 'Select Business Unit', 'Select BU');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.selectBusinessUnit', 'اختر وحدة العمل', 'Select BU');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.selectBranch', 'Select Branch', 'Select Branch');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.selectBranch', 'اختر الفرع', 'Select Branch');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.selectCustomer', 'Select customer', 'Select Customer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.selectCustomer', 'اختر العميل', 'Select Customer');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.customerTRN', 'e.g., 100123456789', 'TRN Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.customerTRN', 'مثال: 100123456789', 'TRN Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.customerContact', 'Phone number', 'Contact Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.customerContact', 'رقم الهاتف', 'Contact Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.reference', 'e.g., Receipt No, Check No', 'Reference Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.reference', 'مثال: رقم السند، رقم الشيك', 'Reference Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.selectBankAccount', 'Select Bank Account', 'Select Bank Account');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.selectBankAccount', 'اختر حساب البنك', 'Select Bank Account');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.selectCashAccount', 'Select Cash Account', 'Select Cash Account');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.selectCashAccount', 'اختر حساب النقد', 'Select Cash Account');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.invoiceNo', 'Invoice No', 'Invoice No Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.invoiceNo', 'رقم الفاتورة', 'Invoice No Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'placeholders.memo', 'Add any additional details or notes about this receipt...', 'Memo Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'placeholders.memo', 'أضف أي تفاصيل أو ملاحظات إضافية حول هذا السند...', 'Memo Placeholder');

-- ========================
-- PAYMENT MODES
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'paymentMode.bank', 'Bank', 'Payment Mode Bank');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'paymentMode.bank', 'بنك', 'Payment Mode Bank');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'paymentMode.cash', 'Cash', 'Payment Mode Cash');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'paymentMode.cash', 'نقد', 'Payment Mode Cash');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'paymentMode.cheque', 'Cheque', 'Payment Mode Cheque');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'paymentMode.cheque', 'شيك', 'Payment Mode Cheque');

-- ========================
-- MODAL: SECTIONS & FOOTER
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'allocateToInvoices', 'Allocate to Invoices', 'Allocate Section');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'allocateToInvoices', 'تخصيص على الفواتير', 'Allocate Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'total', 'Total:', 'Total Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'total', 'الإجمالي:', 'Total Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'internalNotesMemo', 'Internal Notes / Memo', 'Internal Notes');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'internalNotesMemo', 'ملاحظات داخلية / مذكرة', 'Internal Notes');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'postedSuccessfully', 'Posted Successfully', 'Posted Successfully');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'postedSuccessfully', 'تم الترحيل بنجاح', 'Posted Successfully');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'buttons.cancel', 'Cancel', 'Cancel');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'buttons.cancel', 'إلغاء', 'Cancel');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'buttons.saveReceipt', 'Save Receipt', 'Save Receipt');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'buttons.saveReceipt', 'حفظ السند', 'Save Receipt');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'buttons.saveChanges', 'Save Changes', 'Save Changes');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'buttons.saveChanges', 'حفظ التغييرات', 'Save Changes');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'buttons.postReceipt', 'Post Receipt', 'Post Receipt');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'buttons.postReceipt', 'ترحيل السند', 'Post Receipt');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'buttons.saving', 'Saving...', 'Saving');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'buttons.saving', 'جاري الحفظ...', 'Saving');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'buttons.processing', 'Processing...', 'Processing');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'buttons.processing', 'جاري المعالجة...', 'Processing');

-- ========================
-- VALIDATION MESSAGES
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.customerNameRequired', 'Customer name is required.', 'Customer Name Required');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.customerNameRequired', 'اسم العميل مطلوب.', 'Customer Name Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.amountGreaterThanZero', 'Payment amount must be greater than zero.', 'Amount Greater Than Zero');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.amountGreaterThanZero', 'يجب أن يكون مبلغ الدفع أكبر من صفر.', 'Amount Greater Than Zero');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.bankAccountRequired', 'Bank account is required.', 'Bank Account Required');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.bankAccountRequired', 'حساب البنك مطلوب.', 'Bank Account Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.cashAccountRequired', 'Cash account is required.', 'Cash Account Required');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.cashAccountRequired', 'حساب النقد مطلوب.', 'Cash Account Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.appliedExceedsPayment', 'Applied amount cannot exceed payment amount.', 'Applied Exceeds Payment');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.appliedExceedsPayment', 'لا يمكن أن يتجاوز المبلغ المطبق مبلغ الدفع.', 'Applied Exceeds Payment');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.chequeDateRequired', 'Cheque date is required for cheque payments.', 'Cheque Date Required');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.chequeDateRequired', 'تاريخ الشيك مطلوب لمدفوعات الشيك.', 'Cheque Date Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.chequeReferenceRequired', 'Reference number is required for cheque payments.', 'Cheque Reference Required');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.chequeReferenceRequired', 'رقم المرجع مطلوب لمدفوعات الشيك.', 'Cheque Reference Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.enterAmountFirst', 'Please enter a payment amount first', 'Enter Amount First');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.enterAmountFirst', 'يرجى إدخال مبلغ الدفع أولاً', 'Enter Amount First');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'validation.noInvoicesToAllocate', 'No invoices to allocate', 'No Invoices To Allocate');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'validation.noInvoicesToAllocate', 'لا توجد فواتير للتخصيص', 'No Invoices To Allocate');

-- ========================
-- NOTIFICATIONS (TOASTS)
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.paymentSavedSuccess', 'Payment saved successfully', 'Payment Saved');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.paymentSavedSuccess', 'تم حفظ الدفعة بنجاح', 'Payment Saved');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.paymentSaveFailed', 'Failed to save payment', 'Payment Save Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.paymentSaveFailed', 'فشل حفظ الدفعة', 'Payment Save Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.paymentPostedSuccess', 'Payment posted successfully', 'Payment Posted');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.paymentPostedSuccess', 'تم ترحيل الدفعة بنجاح', 'Payment Posted');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.invoicesAllocatedSuccess', 'Invoices allocated successfully', 'Invoices Allocated');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.invoicesAllocatedSuccess', 'تم تخصيص الفواتير بنجاح', 'Invoices Allocated');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.loadBusinessUnitsFailed', 'Failed to load business units', 'Load BU Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.loadBusinessUnitsFailed', 'فشل تحميل وحدات العمل', 'Load BU Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.loadBranchesFailed', 'Failed to load branches for selected business unit', 'Load Branches Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.loadBranchesFailed', 'فشل تحميل الفروع لوحدة العمل المحددة', 'Load Branches Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.loadCustomersFailed', 'Failed to load customers for selected business unit', 'Load Customers Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.loadCustomersFailed', 'فشل تحميل العملاء لوحدة العمل المحددة', 'Load Customers Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.loadAccountsFailed', 'Failed to load accounts for selected payment mode', 'Load Accounts Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.loadAccountsFailed', 'فشل تحميل الحسابات لطريقة الدفع المحددة', 'Load Accounts Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'en', 'notifications.loadInvoicesFailed', 'Failed to load customer invoices', 'Load Invoices Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (902, 'ar', 'notifications.loadInvoicesFailed', 'فشل تحميل فواتير العميل', 'Load Invoices Failed');
