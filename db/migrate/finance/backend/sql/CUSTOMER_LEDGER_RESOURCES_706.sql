-- ===================================================
-- Customer Ledger (Customer Outstanding Report) — resources_meta
-- menu_id = 905 | registry_key = ar-customer-ledger | ar-outstanding
-- ===================================================
-- Verify before running:
--   SELECT menu_id, menu_code, menu, registry_key FROM menus
--   WHERE menu_id = 905 OR registry_key IN ('ar-customer-ledger', 'ar-outstanding');
-- Expected: menu_id = 905 (NOT 705 — Supplier Ledger, NOT 706)
-- Components: CustomerOutstandingReportPage.tsx
-- Do NOT execute from IDE — run manually in PostgreSQL.

-- PAGE HEADER
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'pageTitle', 'Customer Ledger', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'pageTitle', 'دفتر العملاء', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'pageDescription', 'Transaction history and outstanding balances by customer.', 'Page Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'pageDescription', 'سجل المعاملات والأرصدة المستحقة حسب العميل.', 'Page Description');

-- FILTERS
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'filterBusinessUnit', 'Business Unit', 'Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'filterBusinessUnit', 'وحدة العمل', 'Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'filterCustomerSelection', 'Customer Selection', 'Customer Selection');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'filterCustomerSelection', 'اختيار العميل', 'Customer Selection');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'businessUnitPlaceholder', '-- Select Business Unit --', 'BU Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'businessUnitPlaceholder', '-- اختر وحدة العمل --', 'BU Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'customerDefaultLabel', 'Select Customer', 'Select Customer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'customerDefaultLabel', 'اختر العميل', 'Select Customer');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'customerSearchPlaceholder', 'Search by code, name, or ID...', 'Customer Search');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'customerSearchPlaceholder', 'ابحث بالكود أو الاسم أو الرقم...', 'Customer Search');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'customerLoadingText', 'Loading customers...', 'Loading Customers');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'customerLoadingText', 'جاري تحميل العملاء...', 'Loading Customers');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'customerNotFoundText', 'No customers found', 'No Customers');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'customerNotFoundText', 'لم يتم العثور على عملاء', 'No Customers');

-- DATE RANGE
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'dateRangeButtonText', 'Select Date Range', 'Date Range Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'dateRangeButtonText', 'تحديد نطاق التاريخ', 'Date Range Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'dateRangeLabelText', 'Select Date Range', 'Date Range Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'dateRangeLabelText', 'تحديد نطاق التاريخ', 'Date Range Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'dateRangeFromLabel', 'From Date', 'From Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'dateRangeFromLabel', 'من التاريخ', 'From Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'dateRangeToLabel', 'To Date', 'To Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'dateRangeToLabel', 'إلى التاريخ', 'To Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'dateRangeApplyButton', 'Apply', 'Apply');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'dateRangeApplyButton', 'تطبيق', 'Apply');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'dateRangeClearButton', 'Clear', 'Clear');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'dateRangeClearButton', 'مسح', 'Clear');

-- BUTTONS
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportButtonLabel', 'Export', 'Export');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportButtonLabel', 'تصدير', 'Export');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'printButtonLabel', 'Print', 'Print');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'printButtonLabel', 'طباعة', 'Print');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'buttonOK', 'OK', 'OK');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'buttonOK', 'موافق', 'OK');

-- SUMMARY CARD
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'summaryCardTitle', 'Outstanding Balance', 'Outstanding Balance');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'summaryCardTitle', 'الرصيد المستحق', 'Outstanding Balance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'invoiceCountSingular', 'invoice outstanding', 'Invoice Singular');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'invoiceCountSingular', 'فاتورة مستحقة', 'Invoice Singular');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'invoiceCountPlural', 'invoices outstanding', 'Invoice Plural');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'invoiceCountPlural', 'فواتير مستحقة', 'Invoice Plural');

-- TABLE
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableHeaderVoucherNo', 'Voucher No', 'Voucher No');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableHeaderVoucherNo', 'رقم القسيمة', 'Voucher No');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableHeaderDate', 'Date', 'Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableHeaderDate', 'التاريخ', 'Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableHeaderDescription', 'Description', 'Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableHeaderDescription', 'الوصف', 'Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableHeaderDebit', 'Debit', 'Debit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableHeaderDebit', 'مدين', 'Debit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableHeaderCredit', 'Credit', 'Credit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableHeaderCredit', 'دائن', 'Credit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableHeaderBalance', 'Balance', 'Balance');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableHeaderBalance', 'الرصيد', 'Balance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableOpeningBalance', '--- OPENING BALANCE ---', 'Opening Balance');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableOpeningBalance', '--- الرصيد الافتتاحي ---', 'Opening Balance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableRowLabelTotal', 'TOTAL', 'Total Row');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableRowLabelTotal', 'الإجمالي', 'Total Row');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableEmptyMessageSelectCustomer', 'Please select a customer to view journal entries', 'Select Customer Empty');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableEmptyMessageSelectCustomer', 'يرجى اختيار عميل لعرض قيود دفتر اليومية', 'Select Customer Empty');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'tableEmptyMessageNoEntries', 'No journal entries found for this customer', 'No Entries');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'tableEmptyMessageNoEntries', 'لم يتم العثور على قيود لهذا العميل', 'No Entries');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'loadingCustomerInvoices', 'Loading customer invoices...', 'Loading');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'loadingCustomerInvoices', 'جاري تحميل فواتير العميل...', 'Loading');

-- ALERTS & VALIDATION
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'alertTitleWarning', 'Warning', 'Warning');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'alertTitleWarning', 'تحذير', 'Warning');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'alertTitleError', 'Error', 'Error');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'alertTitleError', 'خطأ', 'Error');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'validation.customerRequired', 'Please select a customer.', 'Customer Required');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'validation.customerRequired', 'يرجى اختيار عميل.', 'Customer Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'warningExportNoData', 'No data to export. Please select a customer and load data.', 'Export No Data');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'warningExportNoData', 'لا توجد بيانات للتصدير. يرجى اختيار عميل وتحميل البيانات.', 'Export No Data');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'warningPrintNoData', 'No data to print. Please select a customer with outstanding invoices.', 'Print No Data');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'warningPrintNoData', 'لا توجد بيانات للطباعة. يرجى اختيار عميل لديه فواتير مستحقة.', 'Print No Data');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'warningPdfExportNoData', 'No data to export. Please select a customer with data to export.', 'PDF No Data');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'warningPdfExportNoData', 'لا توجد بيانات للتصدير. يرجى اختيار عميل يحتوي على بيانات.', 'PDF No Data');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'errorExportFailed', 'Error exporting data. Please try again.', 'Export Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'errorExportFailed', 'فشل التصدير. يرجى المحاولة مرة أخرى.', 'Export Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'errorPdfGenerationFailed', 'Error generating PDF. Please try again.', 'PDF Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'errorPdfGenerationFailed', 'فشل إنشاء PDF. يرجى المحاولة مرة أخرى.', 'PDF Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'errorOrgNotAvailable', 'Error: Organization information not available.', 'Org Error');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'errorOrgNotAvailable', 'خطأ: معلومات المنظمة غير متوفرة.', 'Org Error');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'errorFailedLoadJournalEntries', 'Failed to load customer journal entries', 'Load Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'errorFailedLoadJournalEntries', 'فشل تحميل قيود دفتر العميل', 'Load Failed');

-- PRINT PREVIEW
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'printPreviewTitle', 'Print Customer Ledger Report Preview', 'Print Preview Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'printPreviewTitle', 'معاينة طباعة تقرير دفتر العملاء', 'Print Preview Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'printPreviewCloseButton', 'Close', 'Close');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'printPreviewCloseButton', 'إغلاق', 'Close');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'printPreviewDownloadPdfButton', 'Download PDF', 'Download PDF');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'printPreviewDownloadPdfButton', 'تحميل PDF', 'Download PDF');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'printPreviewClosePreviewButton', 'Close Preview', 'Close Preview');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'printPreviewClosePreviewButton', 'إغلاق المعاينة', 'Close Preview');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'reportMainTitle', 'CUSTOMER LEDGER', 'Report Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'reportMainTitle', 'دفتر العملاء', 'Report Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'reportSubtitle', 'TRANSACTION REPORT', 'Report Subtitle');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'reportSubtitle', 'تقرير المعاملات', 'Report Subtitle');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'reportLabelCustomer', 'Customer:', 'Customer Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'reportLabelCustomer', 'العميل:', 'Customer Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'reportLabelCurrency', 'Currency:', 'Currency Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'reportLabelCurrency', 'العملة:', 'Currency Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'reportLabelGenerated', 'Generated:', 'Generated Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'reportLabelGenerated', 'تاريخ الإنشاء:', 'Generated Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'reportLabelDateRange', 'Date Range:', 'Date Range Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'reportLabelDateRange', 'نطاق التاريخ:', 'Date Range Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'reportFooterText', 'This is a computer-generated report. Page printed from Customer Ledger Report on', 'Footer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'reportFooterText', 'تقرير آلي. طُبعت الصفحة من تقرير دفتر العملاء في', 'Footer');

-- EXPORT LABELS
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportSheetName', 'Customer Ledger', 'Export Sheet');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportSheetName', 'دفتر العملاء', 'Export Sheet');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportInfoSheetName', 'Report Info', 'Info Sheet');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportInfoSheetName', 'معلومات التقرير', 'Info Sheet');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportLabelExportDate', 'Export Date', 'Export Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportLabelExportDate', 'تاريخ التصدير', 'Export Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportLabelCustomer', 'Customer', 'Export Customer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportLabelCustomer', 'العميل', 'Export Customer');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportLabelDateFrom', 'Date From', 'Date From');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportLabelDateFrom', 'من التاريخ', 'Date From');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportLabelDateTo', 'Date To', 'Date To');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportLabelDateTo', 'إلى التاريخ', 'Date To');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportLabelTotalRecords', 'Total Records', 'Total Records');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportLabelTotalRecords', 'إجمالي السجلات', 'Total Records');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportLabelGeneratedOn', 'Generated on', 'Generated On');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportLabelGeneratedOn', 'تاريخ الإنشاء', 'Generated On');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportDefaultValue', 'Any', 'Any');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportDefaultValue', 'أي', 'Any');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'exportLabelCurrency', 'Currency', 'Currency');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'exportLabelCurrency', 'العملة', 'Currency');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'en', 'dateFormatNA', 'N/A', 'N/A');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (905, 'ar', 'dateFormatNA', 'غير متاح', 'N/A');
