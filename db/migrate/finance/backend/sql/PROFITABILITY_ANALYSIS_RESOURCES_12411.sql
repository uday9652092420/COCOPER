-- =====================================================
-- PROFITABILITY ANALYSIS REPORT RESOURCES
-- menu_id = 12411 | menu_code = MN012411 | registry_key = report-profitability-analysis
-- =====================================================
-- Verify before running:
--   SELECT m.menu_id, m.menu_code, m.menu, mrm.registry_key
--   FROM menus m
--   LEFT JOIN menu_registry_mapping mrm ON mrm.menu_code = m.menu_code
--   WHERE m.menu_code = 'MN012411'
--      OR mrm.registry_key = 'report-profitability-analysis'
--      OR m.menu ILIKE '%Profitability Analysis%';
-- Expected: menu_id = 12411 (matches ProfitabilityAnalysisReport.tsx)
--
-- Component: ProfitabilityAnalysisReport.tsx
-- Pattern: getResourcesAsArray(orgId, language, 12411)
-- Do NOT execute from IDE — run manually in PostgreSQL.

-- ========================
-- PAGE TITLE & DESCRIPTION
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'pageTitle', 'Profitability Analysis', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'pageTitle', 'تحليل الربحية', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'pageDescription', 'Analyze sales and profitability by item for the selected filters.', 'Page Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'pageDescription', 'تحليل المبيعات والربحية حسب الصنف للفلاتر المحددة.', 'Page Description');

-- ========================
-- HEADER BUTTONS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonPrint', 'Print', 'Print Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonPrint', 'طباعة', 'Print Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonExport', 'Export', 'Export Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonExport', 'تصدير', 'Export Button');

-- ========================
-- FILTERS SECTION
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'sectionFilters', 'Filters', 'Filters Section');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'sectionFilters', 'الفلاتر', 'Filters Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelBranch', 'Branch', 'Branch Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelBranch', 'الفرع', 'Branch Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'optionAllBranches', 'All Branches', 'All Branches Option');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'optionAllBranches', 'جميع الفروع', 'All Branches Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelDateFrom', 'Date From', 'Date From Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelDateFrom', 'من تاريخ', 'Date From Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelDateTo', 'Date To', 'Date To Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelDateTo', 'إلى تاريخ', 'Date To Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelProductCategory', 'Product Category', 'Product Category Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelProductCategory', 'فئة المنتج', 'Product Category Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'optionAllCategories', 'All Categories', 'All Categories Option');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'optionAllCategories', 'جميع الفئات', 'All Categories Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelProduct', 'Product', 'Product Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelProduct', 'المنتج', 'Product Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'placeholderSearchProduct', 'Search product...', 'Product Search Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'placeholderSearchProduct', 'بحث عن منتج...', 'Product Search Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelCustomer', 'Customer', 'Customer Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelCustomer', 'العميل', 'Customer Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'placeholderSearchCustomer', 'Search customer by name or code...', 'Customer Search Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'placeholderSearchCustomer', 'بحث عن عميل بالاسم أو الرمز...', 'Customer Search Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'messageNoCustomersFound', 'No customers found', 'No Customers Found');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'messageNoCustomersFound', 'لم يتم العثور على عملاء', 'No Customers Found');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelCustomerCode', 'Code:', 'Customer Code Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelCustomerCode', 'الرمز:', 'Customer Code Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelCustomerContact', 'Contact:', 'Customer Contact Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelCustomerContact', 'جهة الاتصال:', 'Customer Contact Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonReset', 'Reset', 'Reset Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonReset', 'إعادة تعيين', 'Reset Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonApply', 'Apply', 'Apply Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonApply', 'تطبيق', 'Apply Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonLoading', 'Loading…', 'Loading Button Text');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonLoading', 'جاري التحميل…', 'Loading Button Text');

-- ========================
-- FILTER VALUE LABELS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelSelectedProduct', 'Selected product', 'Selected Product Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelSelectedProduct', 'منتج محدد', 'Selected Product Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'optionAllProducts', 'All products', 'All Products Option');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'optionAllProducts', 'جميع المنتجات', 'All Products Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'optionAllCustomers', 'All customers', 'All Customers Option');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'optionAllCustomers', 'جميع العملاء', 'All Customers Option');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelEmDash', '—', 'Em Dash Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelEmDash', '—', 'Em Dash Placeholder');

-- ========================
-- RESULTS TABLE
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'sectionResults', 'Results', 'Results Section');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'sectionResults', 'النتائج', 'Results Section');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'sectionResultsUpper', 'RESULTS', 'Results Section Uppercase');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'sectionResultsUpper', 'النتائج', 'Results Section Uppercase');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colItemCode', 'Item Code', 'Column Item Code');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colItemCode', 'رمز الصنف', 'Column Item Code');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colItemName', 'Item Name', 'Column Item Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colItemName', 'اسم الصنف', 'Column Item Name');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colSales', 'Sales', 'Column Sales');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colSales', 'المبيعات', 'Column Sales');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colCogs', 'COGS', 'Column COGS');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colCogs', 'تكلفة البضاعة المباعة', 'Column COGS');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colGrossProfit', 'Gross Profit', 'Column Gross Profit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colGrossProfit', 'إجمالي الربح', 'Column Gross Profit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colTransport', 'Transport', 'Column Transport');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colTransport', 'النقل', 'Column Transport');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colMarketing', 'Marketing', 'Column Marketing');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colMarketing', 'التسويق', 'Column Marketing');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colNetProfit', 'Net Profit', 'Column Net Profit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colNetProfit', 'صافي الربح', 'Column Net Profit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colProfitMarginPct', 'Profit Margin%', 'Column Profit Margin Pct');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colProfitMarginPct', 'هامش الربح%', 'Column Profit Margin Pct');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'colProfitMarginPctPrint', 'Profit Margin %', 'Column Profit Margin Pct Print');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'colProfitMarginPctPrint', 'هامش الربح %', 'Column Profit Margin Pct Print');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelTotal', 'Total', 'Total Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelTotal', 'الإجمالي', 'Total Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelLines', 'lines', 'Lines Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelLines', 'سطر', 'Lines Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'labelLinesCount', 'line(s)', 'Lines Count Suffix');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'labelLinesCount', 'سطر/أسطر', 'Lines Count Suffix');

-- ========================
-- MESSAGES
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'messageNoData', 'No data found. Apply filters to load results.', 'Empty State');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'messageNoData', 'لا توجد بيانات. طبّق الفلاتر لتحميل النتائج.', 'Empty State');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'messageLoading', 'Loading…', 'Loading Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'messageLoading', 'جاري التحميل…', 'Loading Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'errorNoDataToPrint', 'No data to print. Apply filters and load the report first.', 'Error No Data Print');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'errorNoDataToPrint', 'لا توجد بيانات للطباعة. طبّق الفلاتر وحمّل التقرير أولاً.', 'Error No Data Print');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'errorNoDataToExport', 'No data to export. Apply filters and load the report first.', 'Error No Data Export');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'errorNoDataToExport', 'لا توجد بيانات للتصدير. طبّق الفلاتر وحمّل التقرير أولاً.', 'Error No Data Export');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'errorExportFailed', 'Error exporting file', 'Error Export Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'errorExportFailed', 'خطأ في تصدير الملف', 'Error Export Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'errorFetchFailed', 'Failed to load report', 'Error Fetch Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'errorFetchFailed', 'فشل تحميل التقرير', 'Error Fetch Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'errorDateRangeInvalid', 'To Date must be on or after From Date.', 'Validation Date Range');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'errorDateRangeInvalid', 'يجب أن يكون تاريخ النهاية في أو بعد تاريخ البداية.', 'Validation Date Range');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'messageExportSuccess', 'Report exported successfully.', 'Export Success');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'messageExportSuccess', 'تم تصدير التقرير بنجاح.', 'Export Success');

-- ========================
-- PRINT PREVIEW
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printPreviewTitle', 'Profitability Analysis — Print Preview', 'Print Preview Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printPreviewTitle', 'تحليل الربحية — معاينة الطباعة', 'Print Preview Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonClose', 'Close', 'Close Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonClose', 'إغلاق', 'Close Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonDownloadPdf', 'Download PDF', 'Download PDF Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonDownloadPdf', 'تنزيل PDF', 'Download PDF Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'buttonClosePreview', 'Close Preview', 'Close Preview Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'buttonClosePreview', 'إغلاق المعاينة', 'Close Preview Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printPageDescription', 'Sales and profitability by invoice line for the selected filters.', 'Print Page Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printPageDescription', 'المبيعات والربحية حسب بند الفاتورة للفلاتر المحددة.', 'Print Page Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelBranch', 'Branch:', 'Print Branch Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelBranch', 'الفرع:', 'Print Branch Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelDateFrom', 'Date from:', 'Print Date From Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelDateFrom', 'من تاريخ:', 'Print Date From Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelDateTo', 'Date to:', 'Print Date To Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelDateTo', 'إلى تاريخ:', 'Print Date To Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelCategory', 'Category:', 'Print Category Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelCategory', 'الفئة:', 'Print Category Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelProduct', 'Product:', 'Print Product Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelProduct', 'المنتج:', 'Print Product Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelCustomer', 'Customer:', 'Print Customer Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelCustomer', 'العميل:', 'Print Customer Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelGenerated', 'Generated:', 'Print Generated Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelGenerated', 'تاريخ الإنشاء:', 'Print Generated Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'printLabelCurrency', 'Currency:', 'Print Currency Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'printLabelCurrency', 'العملة:', 'Print Currency Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'messagePrintFooterPart1', 'This is a computer-generated report. Printed from ', 'Print Footer Part 1');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'messagePrintFooterPart1', 'هذا تقرير مُنشأ آلياً. طُبع من ', 'Print Footer Part 1');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'messagePrintFooterPart2', ' on ', 'Print Footer Part 2');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'messagePrintFooterPart2', ' في ', 'Print Footer Part 2');

-- ========================
-- EXCEL / CSV EXPORT HEADERS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvReport', 'Report', 'CSV Report Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvReport', 'التقرير', 'CSV Report Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvBranch', 'Branch', 'CSV Branch');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvBranch', 'الفرع', 'CSV Branch');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvDateFrom', 'Date from', 'CSV Date From');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvDateFrom', 'من تاريخ', 'CSV Date From');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvDateTo', 'Date to', 'CSV Date To');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvDateTo', 'إلى تاريخ', 'CSV Date To');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvProductCategory', 'Product category', 'CSV Product Category');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvProductCategory', 'فئة المنتج', 'CSV Product Category');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvProduct', 'Product', 'CSV Product');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvProduct', 'المنتج', 'CSV Product');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvCustomer', 'Customer', 'CSV Customer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvCustomer', 'العميل', 'CSV Customer');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvCurrency', 'Currency', 'CSV Currency');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvCurrency', 'العملة', 'CSV Currency');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'csvTotal', 'TOTAL', 'CSV Total Row');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'csvTotal', 'الإجمالي', 'CSV Total Row');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'en', 'sheetName', 'Profitability Analysis', 'Excel Sheet Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12411, 'ar', 'sheetName', 'تحليل الربحية', 'Excel Sheet Name');
