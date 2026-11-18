-- =====================================================
-- General Ledger Screen Resources (menu_id = 12408)
-- =====================================================
-- IMPORTANT: Verify menu_id by running:
--   SELECT menu_id, menu FROM menus WHERE menu ILIKE '%ledger%';
--   OR: SELECT * FROM menus WHERE registry_key = 'MN012408';
-- If the menu_id is different from 12408, do a find-replace before executing.
-- =====================================================
-- Components covered:
--   1. GeneralLedgerPage.tsx        (general ledger report)
-- =====================================================

-- =====================================================
-- SECTION 1: PAGE HEADER (GeneralLedgerPage.tsx)
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'pageTitle', 'General Ledger', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'pageTitle', 'دفتر الأستاذ العام', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'pageDescription', 'Complete transaction history and audit trail.', 'Page Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'pageDescription', 'سجل حركات كامل ومسار تدقيق شامل.', 'Page Description');

-- =====================================================
-- SECTION 2: HEADER BUTTONS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'datePicker', 'Select Date Range', 'Date Picker Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'datePicker', 'اختر نطاق التاريخ', 'Date Picker Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonExport', 'Export', 'Export Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonExport', 'تصدير', 'Export Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonPrint', 'Print', 'Print Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonPrint', 'طباعة', 'Print Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonOK', 'OK', 'OK Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonOK', 'موافق', 'OK Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonCancel', 'Cancel', 'Cancel Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonCancel', 'إلغاء', 'Cancel Button');

-- =====================================================
-- SECTION 3: ERROR MESSAGES & BUTTONS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'errorOrganizationNotFound', 'Organization information not available.', 'Organization Not Found Error');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'errorOrganizationNotFound', 'معلومات المنظمة غير متاحة.', 'Organization Not Found Error');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'errorFailedLoadData', 'Failed to load general ledger data', 'Failed Load Data Error');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'errorFailedLoadData', 'فشل في تحميل بيانات دفتر الأستاذ العام', 'Failed Load Data Error');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'validationNoDataExport', 'No data to export. Please select filters and load data first.', 'No Data For Export Validation');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'validationNoDataExport', 'لا توجد بيانات للتصدير. يرجى تحديد المرشحات وتحميل البيانات أولاً.', 'No Data For Export Validation');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'validationNoDataPrint', 'No data to print. Please select filters and load data first.', 'No Data For Print Validation');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'validationNoDataPrint', 'لا توجد بيانات للطباعة. يرجى تحديد المرشحات وتحميل البيانات أولاً.', 'No Data For Print Validation');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'errorExport', 'Error exporting data. Please try again.', 'Export Error');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'errorExport', 'خطأ في تصدير البيانات. يرجى المحاولة مرة أخرى.', 'Export Error');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'errorPdf', 'Error generating PDF. Please try again.', 'PDF Generation Error');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'errorPdf', 'خطأ في إنشاء ملف PDF. يرجى المحاولة مرة أخرى.', 'PDF Generation Error');

-- =====================================================
-- SECTION 4: FILTERS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'filterBusinessUnit', 'Business Unit', 'Business Unit Filter Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'filterBusinessUnit', 'وحدة الأعمال', 'Business Unit Filter Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'placeholderBusinessUnit', '-- Select Business Unit --', 'Business Unit Dropdown Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'placeholderBusinessUnit', '-- اختر وحدة الأعمال --', 'Business Unit Dropdown Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'filterAccountFilter', 'Account Filter', 'Account Filter Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'filterAccountFilter', 'تصفية الحسابات', 'Account Filter Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'placeholderAccountSearch', 'Search by code or name...', 'Account Search Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'placeholderAccountSearch', 'البحث حسب الكود أو الاسم...', 'Account Search Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'optionAllAccounts', 'All Accounts', 'All Accounts Dropdown Option');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'optionAllAccounts', 'جميع الحسابات', 'All Accounts Dropdown Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'messageNoAccountsFound', 'No accounts found', 'No Accounts Found Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'messageNoAccountsFound', 'لم يتم العثور على حسابات', 'No Accounts Found Message');

-- =====================================================
-- SECTION 5: DATE PICKER MODAL
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'datePickerTitle', 'Select Date Range', 'Date Picker Modal Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'datePickerTitle', 'اختر نطاق التاريخ', 'Date Picker Modal Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'labelFromDate', 'From Date', 'From Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'labelFromDate', 'من التاريخ', 'From Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'labelToDate', 'To Date', 'To Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'labelToDate', 'إلى التاريخ', 'To Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonApply', 'Apply', 'Apply Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonApply', 'تطبيق', 'Apply Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonClear', 'Clear', 'Clear Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonClear', 'مسح', 'Clear Button');

-- =====================================================
-- SECTION 6: KPI CARDS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'kpiNetChange', 'Net Change', 'Net Change KPI Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'kpiNetChange', 'صافي التغيير', 'Net Change KPI Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'kpiBasedOnFilters', 'Based on selected filters', 'Net Change Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'kpiBasedOnFilters', 'بناءً على المرشحات المحددة', 'Net Change Description');

-- =====================================================
-- SECTION 7: TABLE HEADERS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerDate', 'Date', 'Date Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerDate', 'التاريخ', 'Date Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerAccount', 'Account', 'Account Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerAccount', 'الحساب', 'Account Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerAccountCode', 'Account Code', 'Account Code Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerAccountCode', 'كود الحساب', 'Account Code Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerAccountName', 'Account Name', 'Account Name Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerAccountName', 'اسم الحساب', 'Account Name Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerDescription', 'Description', 'Description Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerDescription', 'الوصف', 'Description Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerDebit', 'Debit', 'Debit Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerDebit', 'مدين', 'Debit Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerCredit', 'Credit', 'Credit Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerCredit', 'دائن', 'Credit Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'headerBalance', 'Balance', 'Balance Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'headerBalance', 'الرصيد', 'Balance Column Header');

-- =====================================================
-- SECTION 8: TABLE STATES & MESSAGES
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'messageLoading', 'Loading general ledger data...', 'Loading Data Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'messageLoading', 'جاري تحميل بيانات دفتر الأستاذ العام...', 'Loading Data Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'messageSelectBusinessUnit', 'Please select a business unit to view data', 'Select Business Unit Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'messageSelectBusinessUnit', 'يرجى اختيار وحدة أعمال لعرض البيانات', 'Select Business Unit Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'messageNoTransactions', 'No transactions found for this selection', 'No Transactions Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'messageNoTransactions', 'لم يتم العثور على معاملات لهذا التحديد', 'No Transactions Message');

-- =====================================================
-- SECTION 9: TABLE FOOTER & PAGINATION
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'footerShowing', 'Showing', 'Table Footer Showing Text');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'footerShowing', 'عرض', 'Table Footer Showing Text');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'footerTransactions', 'transactions', 'Table Footer Transactions Text');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'footerTransactions', 'معاملات', 'Table Footer Transactions Text');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonPrevious', 'Previous', 'Previous Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonPrevious', 'السابق', 'Previous Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonNext', 'Next', 'Next Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonNext', 'التالي', 'Next Button');

-- =====================================================
-- SECTION 10: PRINT PREVIEW MODAL
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printModalTitle', 'Print General Ledger Preview', 'Print Preview Modal Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printModalTitle', 'معاينة طباعة دفتر الأستاذ العام', 'Print Preview Modal Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonClose', 'Close', 'Close Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonClose', 'إغلاق', 'Close Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonDownloadPdf', 'Download PDF', 'Download PDF Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonDownloadPdf', 'تنزيل PDF', 'Download PDF Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'buttonClosePreview', 'Close Preview', 'Close Preview Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'buttonClosePreview', 'إغلاق المعاينة', 'Close Preview Button');

-- =====================================================
-- SECTION 11: PRINT REPORT CONTENT
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printTitle', 'GENERAL LEDGER', 'Print Report Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printTitle', 'دفتر الأستاذ العام', 'Print Report Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printSubtitle', 'FINANCIAL REPORT', 'Print Report Subtitle');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printSubtitle', 'التقرير المالي', 'Print Report Subtitle');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printBusinessUnit', 'Business Unit:', 'Print Business Unit Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printBusinessUnit', 'وحدة الأعمال:', 'Print Business Unit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printAccountFilter', 'Account Filter:', 'Print Account Filter Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printAccountFilter', 'تصفية الحسابات:', 'Print Account Filter Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printCurrency', 'Currency:', 'Print Currency Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printCurrency', 'العملة:', 'Print Currency Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printGenerated', 'Generated:', 'Print Generated Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printGenerated', 'تم إنشاؤه:', 'Print Generated Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printDateRange', 'Date Range:', 'Print Date Range Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printDateRange', 'نطاق التاريخ:', 'Print Date Range Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printTotal', 'TOTAL', 'Print Total Row Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printTotal', 'الإجمالي', 'Print Total Row Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'printFooter', 'This is a computer-generated report. Page printed from General Ledger', 'Print Footer Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'printFooter', 'هذا تقرير تم إنشاؤه بواسطة الكمبيوتر. الصفحة المطبوعة من دفتر الأستاذ العام', 'Print Footer Message');

-- =====================================================
-- SECTION 12: EXPORT METADATA & COLUMNS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportReportTitle', 'General Ledger Export Report', 'Export Report Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportReportTitle', 'تقرير تصدير دفتر الأستاذ العام', 'Export Report Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportDate', 'Export Date', 'Export Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportDate', 'تاريخ التصدير', 'Export Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportDateFrom', 'Date From', 'Export Date From Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportDateFrom', 'من التاريخ', 'Export Date From Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportDateTo', 'Date To', 'Export Date To Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportDateTo', 'إلى التاريخ', 'Export Date To Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportTotalRecords', 'Total Records', 'Export Total Records Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportTotalRecords', 'إجمالي السجلات', 'Export Total Records Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportGeneratedOn', 'Generated on', 'Export Generated On Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportGeneratedOn', 'تم الإنشاء على', 'Export Generated On Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportSheetName', 'General Ledger', 'Export Main Sheet Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportSheetName', 'دفتر الأستاذ العام', 'Export Main Sheet Name');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportInfoSheetName', 'Report Info', 'Export Info Sheet Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportInfoSheetName', 'معلومات التقرير', 'Export Info Sheet Name');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnDate', 'Date', 'Export Column Header - Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnDate', 'التاريخ', 'Export Column Header - Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnCode', 'Account Code', 'Export Column Header - Account Code');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnCode', 'كود الحساب', 'Export Column Header - Account Code');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnName', 'Account Name', 'Export Column Header - Account Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnName', 'اسم الحساب', 'Export Column Header - Account Name');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnDescription', 'Description', 'Export Column Header - Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnDescription', 'الوصف', 'Export Column Header - Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnDebit', 'Debit', 'Export Column Header - Debit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnDebit', 'مدين', 'Export Column Header - Debit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnCredit', 'Credit', 'Export Column Header - Credit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnCredit', 'دائن', 'Export Column Header - Credit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnBalance', 'Balance', 'Export Column Header - Balance');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnBalance', 'الرصيد', 'Export Column Header - Balance');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'en', 'exportColumnCurrency', 'Currency', 'Export Column Header - Currency');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12408, 'ar', 'exportColumnCurrency', 'العملة', 'Export Column Header - Currency');
