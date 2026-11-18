-- =====================================================
-- MONTHLY PROFIT COMPARISON REPORT RESOURCES
-- menu_id = 13034 | menu_code = MN013034 | registry_key = analytics-finance-monthly-profit
-- =====================================================
-- Verify before running:
--   SELECT m.menu_id, m.menu_code, m.menu, mrm.registry_key
--   FROM menus m
--   LEFT JOIN menu_registry_mapping mrm ON mrm.menu_code = m.menu_code
--   WHERE m.menu_code = 'MN013034'
--      OR mrm.registry_key = 'analytics-finance-monthly-profit'
--      OR m.menu ILIKE '%Monthly Profit%';
-- Expected: menu_id = 13034 (matches MonthlyProfitComparisonReport.tsx)
--
-- Component: MonthlyProfitComparisonReport.tsx
-- Pattern: getResourcesAsArray(orgId, language, 13034)
-- Do NOT execute from IDE — run manually in PostgreSQL.

-- ========================
-- PAGE TITLE & DESCRIPTION
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'pageTitle', 'Monthly Profit Comparison', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'pageTitle', 'مقارنة الأرباح الشهرية', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelPeriodFor', 'For the period', 'Period Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelPeriodFor', 'للفترة', 'Period Label');

-- ========================
-- HEADER BUTTONS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'buttonSave', 'Save', 'Save Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'buttonSave', 'حفظ', 'Save Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'buttonSaving', 'Saving…', 'Saving Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'buttonSaving', 'جاري الحفظ…', 'Saving Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'buttonPrint', 'Print', 'Print Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'buttonPrint', 'طباعة', 'Print Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'buttonExportXl', 'Export xl', 'Export Excel Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'buttonExportXl', 'تصدير Excel', 'Export Excel Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'buttonClose', 'Close', 'Close Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'buttonClose', 'إغلاق', 'Close Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'buttonDownloadPdf', 'Download PDF', 'Download PDF Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'buttonDownloadPdf', 'تنزيل PDF', 'Download PDF Button');

-- ========================
-- FILTERS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelBusinessUnit', 'Business Unit', 'Business Unit Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelBusinessUnit', 'وحدة العمل', 'Business Unit Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'optionSelectBusinessUnit', 'Select Business Unit', 'Select Business Unit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'optionSelectBusinessUnit', 'اختر وحدة العمل', 'Select Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelFromDate', 'From Date', 'From Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelFromDate', 'من تاريخ', 'From Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelToDate', 'To Date', 'To Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelToDate', 'إلى تاريخ', 'To Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'titleFiscalYearReadOnly', 'Fiscal year start date (read-only)', 'Fiscal Year Tooltip');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'titleFiscalYearReadOnly', 'تاريخ بداية السنة المالية (للقراءة فقط)', 'Fiscal Year Tooltip');

-- ========================
-- SECTIONS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'sectionRevenue', 'REVENUE DATA', 'Revenue Section');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'sectionRevenue', 'بيانات الإيرادات', 'Revenue Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'sectionCogs', 'COGS', 'COGS Section');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'sectionCogs', 'تكلفة البضاعة المباعة', 'COGS Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'sectionOperatingExpenses', 'OPERATING EXPENSES', 'Operating Expenses Section');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'sectionOperatingExpenses', 'المصروفات التشغيلية', 'Operating Expenses Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelSubtotal', 'Subtotal:', 'Subtotal Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelSubtotal', 'المجموع الفرعي:', 'Subtotal Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'sectionMonthWiseSummary', 'Month-wise Summary', 'Month Summary Section');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'sectionMonthWiseSummary', 'ملخص شهري', 'Month Summary Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'sectionMonthWiseSummaryLower', 'Month-wise summary', 'Month Summary Section Lower');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'sectionMonthWiseSummaryLower', 'ملخص شهري', 'Month Summary Section Lower');

-- ========================
-- TABLE COLUMNS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colAccount', 'Account', 'Column Account');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colAccount', 'الحساب', 'Column Account');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colPeriodTotal', 'Period Total', 'Column Period Total');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colPeriodTotal', 'إجمالي الفترة', 'Column Period Total');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colByMonth', 'By Month', 'Column By Month');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colByMonth', 'حسب الشهر', 'Column By Month');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colMonth', 'Month', 'Column Month');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colMonth', 'الشهر', 'Column Month');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colRevenue', 'Revenue', 'Column Revenue');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colRevenue', 'الإيرادات', 'Column Revenue');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colCogs', 'COGS', 'Column COGS');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colCogs', 'تكلفة البضاعة المباعة', 'Column COGS');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colOperatingExpenses', 'Operating Expenses', 'Column Operating Expenses');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colOperatingExpenses', 'المصروفات التشغيلية', 'Column Operating Expenses');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colNetProfit', 'Net Profit', 'Column Net Profit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colNetProfit', 'صافي الربح', 'Column Net Profit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'colProfitMargin', 'Profit Margin', 'Column Profit Margin');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'colProfitMargin', 'هامش الربح', 'Column Profit Margin');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelTotal', 'Total', 'Total Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelTotal', 'الإجمالي', 'Total Label');

-- ========================
-- ACCOUNT DROPDOWN
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'placeholderSelectAccount', '-- Select Account --', 'Account Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'placeholderSelectAccount', '-- اختر الحساب --', 'Account Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'placeholderSearchAccount', 'Search account...', 'Account Search Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'placeholderSearchAccount', 'بحث عن حساب...', 'Account Search Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageNoAccountsFound', 'No accounts found', 'No Accounts Found');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageNoAccountsFound', 'لم يتم العثور على حسابات', 'No Accounts Found');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'titleAddAccount', 'Add account', 'Add Account Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'titleAddAccount', 'إضافة حساب', 'Add Account Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelLoadingAmount', '...', 'Loading Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelLoadingAmount', '...', 'Loading Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'labelEmDash', '—', 'Em Dash');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'labelEmDash', '—', 'Em Dash');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageNoAccountsSelected', 'No accounts selected', 'No Accounts Selected');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageNoAccountsSelected', 'لم يتم اختيار حسابات', 'No Accounts Selected');

-- ========================
-- MESSAGES & STATUS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageLoadingSummary', 'Loading monthly summary…', 'Loading Summary');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageLoadingSummary', 'جاري تحميل الملخص الشهري…', 'Loading Summary');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageNoDataForPeriod', 'No data for selected period', 'No Data For Period');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageNoDataForPeriod', 'لا توجد بيانات للفترة المحددة', 'No Data For Period');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageSelectDateAndAccounts', 'Select a date range and add accounts in the sections above.', 'Select Date And Accounts');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageSelectDateAndAccounts', 'اختر نطاق التاريخ وأضف الحسابات في الأقسام أعلاه.', 'Select Date And Accounts');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageNetProfitFormula', 'Net Profit = Revenue − (COGS + Operating Expenses + Taxes). Profit Margin % = (Net Profit ÷ Revenue) × 100.', 'Net Profit Formula');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageNetProfitFormula', 'صافي الربح = الإيرادات − (تكلفة البضاعة المباعة + المصروفات التشغيلية + الضرائب). هامش الربح % = (صافي الربح ÷ الإيرادات) × 100.', 'Net Profit Formula');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageConfidentialFooter', 'Confidential Financial Data • Maipro ERP Financial Engine', 'Confidential Footer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageConfidentialFooter', 'بيانات مالية سرية • محرك مالي Maipro ERP', 'Confidential Footer');

-- ========================
-- CHART
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'chartTitle', 'Profit Margin by Month', 'Chart Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'chartTitle', 'هامش الربح حسب الشهر', 'Chart Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'chartDescription', 'Profit margin % = (Net Profit ÷ Revenue) × 100 for each month. Slice size reflects relative margin; labels show the actual margin percentage.', 'Chart Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'chartDescription', 'هامش الربح % = (صافي الربح ÷ الإيرادات) × 100 لكل شهر. حجم الشريحة يعكس الهامش النسبي؛ التسميات تعرض نسبة الهامش الفعلية.', 'Chart Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'chartNoData', 'No months with revenue in the selected range to chart.', 'Chart No Data');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'chartNoData', 'لا توجد أشهر بإيرادات في النطاق المحدد للرسم.', 'Chart No Data');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'tooltipProfitMargin', 'Profit margin:', 'Tooltip Profit Margin');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'tooltipProfitMargin', 'هامش الربح:', 'Tooltip Profit Margin');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'tooltipNetProfit', 'Net profit:', 'Tooltip Net Profit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'tooltipNetProfit', 'صافي الربح:', 'Tooltip Net Profit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'tooltipRevenue', 'Revenue:', 'Tooltip Revenue');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'tooltipRevenue', 'الإيرادات:', 'Tooltip Revenue');

-- ========================
-- PRINT PREVIEW
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'printPreviewTitle', 'Monthly Profit Comparison — Print Preview', 'Print Preview Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'printPreviewTitle', 'مقارنة الأرباح الشهرية — معاينة الطباعة', 'Print Preview Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'printLabelBusinessUnit', 'Business Unit:', 'Print BU Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'printLabelBusinessUnit', 'وحدة العمل:', 'Print BU Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'printLabelFromDate', 'From Date:', 'Print From Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'printLabelFromDate', 'من تاريخ:', 'Print From Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'printLabelToDate', 'To Date:', 'Print To Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'printLabelToDate', 'إلى تاريخ:', 'Print To Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'printLabelGenerated', 'Generated:', 'Print Generated Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'printLabelGenerated', 'تاريخ الإنشاء:', 'Print Generated Label');

-- ========================
-- EXPORT LABELS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportSheetName', 'Monthly Profit', 'Export Sheet Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportSheetName', 'الربح الشهري', 'Export Sheet Name');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportColMonth', 'Month', 'Export Column Month');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportColMonth', 'الشهر', 'Export Column Month');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportColRevenue', 'Revenue', 'Export Column Revenue');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportColRevenue', 'الإيرادات', 'Export Column Revenue');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportColCogs', 'COGS', 'Export Column COGS');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportColCogs', 'تكلفة البضاعة المباعة', 'Export Column COGS');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportColOperatingExpenses', 'Operating Expenses', 'Export Column Operating Expenses');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportColOperatingExpenses', 'المصروفات التشغيلية', 'Export Column Operating Expenses');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportColTaxes', 'Taxes', 'Export Column Taxes');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportColTaxes', 'الضرائب', 'Export Column Taxes');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportColNetProfit', 'Net Profit', 'Export Column Net Profit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportColNetProfit', 'صافي الربح', 'Export Column Net Profit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'exportColProfitMarginPct', 'Profit Margin %', 'Export Column Profit Margin');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'exportColProfitMarginPct', 'هامش الربح %', 'Export Column Profit Margin');

-- ========================
-- VALIDATION & SUCCESS MESSAGES
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'alertSelectOrgBu', 'Select organization and business unit.', 'Validation Select Required');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'alertSelectOrgBu', 'يرجى اختيار المؤسسة ووحدة العمل.', 'Validation Select Required');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'messageSaveSuccess', 'Monthly profit comparison saved.', 'Save Success');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'messageSaveSuccess', 'تم حفظ مقارنة الأرباح الشهرية.', 'Save Success');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'errorSaveFailed', 'Save failed', 'Save Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'errorSaveFailed', 'فشل الحفظ', 'Save Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'en', 'errorLoadFailed', 'Failed to load monthly profit comparison', 'Load Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (13034, 'ar', 'errorLoadFailed', 'فشل تحميل مقارنة الأرباح الشهرية', 'Load Failed');
