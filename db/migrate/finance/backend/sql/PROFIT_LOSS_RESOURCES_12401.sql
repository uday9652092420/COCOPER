-- ============================================================================
-- Profit & Loss Report Screen Resources
-- Menu ID: 12401
-- Total: 108 INSERT statements (54 keys × 2 languages = EN + AR)
-- ============================================================================

-- ============================================================================
-- 1. PAGE HEADERS & DESCRIPTIONS (2 keys × 2 languages = 4 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'pageTitle', 'Profit & Loss Statement', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'pageTitle', 'بيان الدخل', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'pageSubtitle', 'Financial performance analysis across the organization', 'Page Subtitle');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'pageSubtitle', 'تحليل الأداء المالي عبر المنظمة', 'Page Subtitle');

-- ============================================================================
-- 2. FILTER LABELS & PLACEHOLDERS (3 keys × 2 languages = 6 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'businessUnitLabel', 'Business Unit', 'Business Unit Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'businessUnitLabel', 'وحدة الأعمال', 'Business Unit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'selectBusinessUnit', '-- Select Business Unit --', 'Select Business Unit Option');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'selectBusinessUnit', '-- اختر وحدة الأعمال --', 'Select Business Unit Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'dateRangeLabel', 'Date Range', 'Date Range Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'dateRangeLabel', 'نطاق التاريخ', 'Date Range Label');

-- ============================================================================
-- 3. DATE FILTER LABELS (4 keys × 2 languages = 8 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'fromLabel', 'From:', 'From Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'fromLabel', 'من:', 'From Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'toLabel', 'To:', 'To Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'toLabel', 'إلى:', 'To Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'dateFromPlaceholder', 'mm/dd/yyyy', 'From Date Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'dateFromPlaceholder', 'mm/dd/yyyy', 'From Date Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'datePlaceholder', 'mm/dd/yyyy', 'Date Placeholder Format');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'datePlaceholder', 'mm/dd/yyyy', 'Date Placeholder Format');

-- ============================================================================
-- 4. ACTION BUTTONS (2 keys × 2 languages = 4 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'buttonExport', 'Export PDF', 'Export PDF Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'buttonExport', 'تصدير PDF', 'Export PDF Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'buttonReset', 'Reset Filters', 'Reset Filters Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'buttonReset', 'إعادة تعيين المرشحات', 'Reset Filters Button');

-- ============================================================================
-- 5. TABLE HEADERS & COLUMN LABELS (3 keys × 2 languages = 6 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'columnAccountName', 'Account Name', 'Account Name Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'columnAccountName', 'اسم الحساب', 'Account Name Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'columnDebit', 'Debit', 'Debit Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'columnDebit', 'مدين', 'Debit Column Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'columnCredit', 'Credit', 'Credit Column Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'columnCredit', 'دائن', 'Credit Column Header');

-- ============================================================================
-- 6. P&L SECTION TITLES (5 keys × 2 languages = 10 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'sectionIncome', 'INCOME', 'Income Section Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'sectionIncome', 'الدخل', 'Income Section Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'totalIncomeLabel', 'Total Income', 'Total Income Row Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'totalIncomeLabel', 'إجمالي الدخل', 'Total Income Row Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'sectionExpenses', 'EXPENSES', 'Expenses Section Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'sectionExpenses', 'المصروفات', 'Expenses Section Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'totalExpensesLabel', 'Total Expenses', 'Total Expenses Row Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'totalExpensesLabel', 'إجمالي المصروفات', 'Total Expenses Row Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'netProfitLossLabel', 'NET PROFIT / (LOSS)', 'Net Profit Loss Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'netProfitLossLabel', 'صافي الربح / (الخسارة)', 'Net Profit Loss Label');

-- ============================================================================
-- 7. PROFIT/LOSS SPECIFIC LABELS (3 keys × 2 languages = 6 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'netProfitLabel', 'NET PROFIT', 'Net Profit Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'netProfitLabel', 'صافي الربح', 'Net Profit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'netLossLabel', 'NET LOSS', 'Net Loss Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'netLossLabel', 'صافي الخسارة', 'Net Loss Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'basisLabel', 'Basis:', 'Basis Account Basis Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'basisLabel', 'الأساس:', 'Basis Account Basis Label');

-- ============================================================================
-- 8. REPORT SCOPE & PERFORMANCE (3 keys × 2 languages = 6 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'performanceScope', 'PERFORMANCE SCOPE', 'Performance Scope Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'performanceScope', 'نطاق الأداء', 'Performance Scope Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'businessUnitLevelScope', 'Business Unit Level', 'Business Unit Level Scope');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'businessUnitLevelScope', 'مستوى وحدة الأعمال', 'Business Unit Level Scope');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'consolidatedOrganizationScope', 'Consolidated Organization', 'Consolidated Organization Scope');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'consolidatedOrganizationScope', 'المنظمة الموحدة', 'Consolidated Organization Scope');

-- ============================================================================
-- 9. BASIS ACCOUNTING METHOD (2 keys × 2 languages = 4 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'accrualBasis', 'Accrual', 'Accrual Basis Method');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'accrualBasis', 'الأساس المحاسبي', 'Accrual Basis Method');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'cashBasis', 'Cash', 'Cash Basis Method');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'cashBasis', 'النقدية', 'Cash Basis Method');

-- ============================================================================
-- 10. LOADING & STATE MESSAGES (4 keys × 2 languages = 8 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'messageLoading', 'Loading P&L data...', 'Loading Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'messageLoading', 'جاري تحميل بيانات الدخل...', 'Loading Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'messageNoData', 'No P&L data available. Please select filters and load data first.', 'No Data Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'messageNoData', 'لا توجد بيانات دخل متاحة. يرجى تحديد المرشحات وتحميل البيانات أولاً.', 'No Data Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'messageNoDataExport', 'No data to export. Please select filters and load data first.', 'No Data Export Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'messageNoDataExport', 'لا توجد بيانات للتصدير. يرجى تحديد المرشحات وتحميل البيانات أولاً.', 'No Data Export Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'messageError', 'Failed to load P&L data', 'Error Loading Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'messageError', 'فشل تحميل بيانات الدخل', 'Error Loading Message');

-- ============================================================================
-- 11. EXPORT & PRINT MESSAGES (3 keys × 2 languages = 6 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'messageExportError', 'Error exporting file', 'Export Error Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'messageExportError', 'خطأ في تصدير الملف', 'Export Error Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'messagePrintError', 'Error printing report', 'Print Error Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'messagePrintError', 'خطأ في طباعة التقرير', 'Print Error Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'messageSuccess', 'Operation completed successfully', 'Success Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'messageSuccess', 'اكتمل العملية بنجاح', 'Success Message');

-- ============================================================================
-- 12. PRINT PREVIEW MODAL (6 keys × 2 languages = 12 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'printPreviewTitle', 'Profit & Loss Preview', 'Print Preview Modal Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'printPreviewTitle', 'معاينة الدخل', 'Print Preview Modal Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'printPreview', 'Print Preview', 'Print Preview Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'printPreview', 'معاينة الطباعة', 'Print Preview Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'buttonDownloadPdf', 'Download PDF', 'Download PDF Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'buttonDownloadPdf', 'تحميل PDF', 'Download PDF Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'buttonClose', 'Close', 'Close Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'buttonClose', 'إغلاق', 'Close Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'buttonOK', 'OK', 'Button OK');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'buttonOK', 'موافق', 'Button OK');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'buttonCancel', 'Cancel', 'Button Cancel');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'buttonCancel', 'إلغاء', 'Button Cancel');

-- ============================================================================
-- 13. REPORT FOOTER & METADATA (6 keys × 2 languages = 12 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'reportGeneratedBy', 'Generated by MAIPRO ERP CORE - ACCOUNTING STANDARDS COMPLIANT', 'Footer Generated By');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'reportGeneratedBy', 'تم إنشاؤه بواسطة MAIPRO ERP CORE - متوافق مع معايير المحاسبة', 'Footer Generated By');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'reportFinancialAnalysis', 'Financial performance analysis', 'Report Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'reportFinancialAnalysis', 'تحليل الأداء المالي', 'Report Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'reportAsOf', 'As of:', 'Report As Of Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'reportAsOf', 'اعتبارا من:', 'Report As Of Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'reportGeneratedLabel', 'Generated:', 'Report Generated Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'reportGeneratedLabel', 'تم إنشاؤه:', 'Report Generated Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'reportDateRangeLabel', 'Date Range:', 'Report Date Range Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'reportDateRangeLabel', 'نطاق التاريخ:', 'Report Date Range Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'reportBusinessUnitLabel', 'Business Unit:', 'Report Business Unit Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'reportBusinessUnitLabel', 'وحدة الأعمال:', 'Report Business Unit Label');

-- ============================================================================
-- 14. VALIDATIONS & FIELD REQUIREMENTS (2 keys × 2 languages = 4 inserts)
-- ============================================================================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'validationSelectBU', 'Please select a business unit to view P&L', 'Validation: Select BU');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'validationSelectBU', 'يرجى تحديد وحدة أعمال لعرض الدخل', 'Validation: Select BU');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'en', 'validationInvalidDateRange', 'Date From must be before Date To', 'Validation: Invalid Date Range');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name) 
VALUES (12401, 'ar', 'validationInvalidDateRange', 'يجب أن يكون تاريخ البداية قبل تاريخ النهاية', 'Validation: Invalid Date Range');

-- ============================================================================
-- TOTAL: 114 INSERT statements (57 keys × 2 languages = EN + AR)
-- ============================================================================
