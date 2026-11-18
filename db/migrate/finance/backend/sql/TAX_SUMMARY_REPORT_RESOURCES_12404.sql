-- =====================================================
-- TAX SUMMARY REPORT RESOURCES
-- menu_id = 12404 | menu_code = MN012404 | registry_key = report-tax-summary
-- =====================================================
-- Verify before running:
--   SELECT menu_id, menu_code, menu, registry_key FROM menus
--   WHERE menu_code = 'MN012404' OR registry_key = 'report-tax-summary'
--     OR menu ILIKE '%Tax Summary%';
-- Expected: menu_id = 12404 (matches TaxSummaryReport.tsx)
--
-- Component: src/components/Reports/TaxSummaryReport.tsx
-- Pattern: getResourcesAsArray(orgId, language, 12404) — same as InventoryValuationReport (12101)
-- Do NOT execute from IDE — run manually in PostgreSQL.

-- ========================
-- PAGE TITLE & DESCRIPTION
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'pageTitle', 'Tax Summary Report', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'pageTitle', 'تقرير ملخص الضرائب', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'pageDescription', 'Sales tax summary for the current fiscal period.', 'Page Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'pageDescription', 'ملخص ضريبة المبيعات للفترة المالية الحالية.', 'Page Description');

-- ========================
-- TOOLBAR: TRANSACTION TYPE & ACTIONS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'optionB2B', 'B2B', 'Transaction Type B2B');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'optionB2B', 'B2B', 'Transaction Type B2B');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'optionB2C', 'B2C', 'Transaction Type B2C');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'optionB2C', 'B2C', 'Transaction Type B2C');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'buttonFilterPeriod', 'Filter Period', 'Filter Period Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'buttonFilterPeriod', 'تصفية الفترة', 'Filter Period Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'buttonExportCSV', 'Export CSV', 'Export CSV Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'buttonExportCSV', 'تصدير CSV', 'Export CSV Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'buttonPrint', 'Print', 'Print Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'buttonPrint', 'طباعة', 'Print Button');

-- ========================
-- DATE FILTER POPOVER
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelFromDate', 'From Date', 'From Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelFromDate', 'من تاريخ', 'From Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelToDate', 'To Date', 'To Date Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelToDate', 'إلى تاريخ', 'To Date Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'buttonApply', 'Apply', 'Apply Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'buttonApply', 'تطبيق', 'Apply Button');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'buttonClear', 'Clear', 'Clear Button');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'buttonClear', 'مسح', 'Clear Button');

-- ========================
-- BUSINESS UNIT FILTER
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelFilterByBusinessUnit', 'Filter by Business Unit', 'BU Filter Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelFilterByBusinessUnit', 'تصفية حسب وحدة العمل', 'BU Filter Label');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'optionAllBusinessUnits', 'All Business Units', 'All Business Units');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'optionAllBusinessUnits', 'جميع وحدات العمل', 'All Business Units');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'messageLoadingBusinessUnits', 'Loading business units...', 'Loading BU');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'messageLoadingBusinessUnits', 'جاري تحميل وحدات العمل...', 'Loading BU');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'messageNoBusinessUnits', 'No business units available', 'No BU');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'messageNoBusinessUnits', 'لا توجد وحدات عمل متاحة', 'No BU');

-- ========================
-- KPI CARDS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelTotalSalesAmount', 'Total Sales Amount', 'KPI Total Sales');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelTotalSalesAmount', 'إجمالي مبلغ المبيعات', 'KPI Total Sales');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelTaxableAmount', 'Taxable amount', 'KPI Taxable Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelTaxableAmount', 'المبلغ الخاضع للضريبة', 'KPI Taxable Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelSalesTaxLiability', 'Sales Tax Liability', 'KPI Tax Liability');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelSalesTaxLiability', 'التزام ضريبة المبيعات', 'KPI Tax Liability');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelTotalTaxOnSales', 'Total tax on sales transactions', 'KPI Tax Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelTotalTaxOnSales', 'إجمالي الضريبة على معاملات المبيعات', 'KPI Tax Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelNumberOfTaxRates', 'Number of Tax Rates', 'KPI Tax Rates Count');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelNumberOfTaxRates', 'عدد معدلات الضريبة', 'KPI Tax Rates Count');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelDistinctTaxRates', 'Distinct tax rates applied', 'KPI Distinct Rates');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelDistinctTaxRates', 'معدلات ضريبة مميزة مطبقة', 'KPI Distinct Rates');

-- ========================
-- TABLE
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'sectionSalesTaxSummary', 'Sales Tax Summary', 'Table Section Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'sectionSalesTaxSummary', 'ملخص ضريبة المبيعات', 'Table Section Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'colTaxName', 'Tax Name', 'Column Tax Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'colTaxName', 'اسم الضريبة', 'Column Tax Name');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'colType', 'Type', 'Column Type');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'colType', 'النوع', 'Column Type');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'colTaxRate', 'Tax Rate', 'Column Tax Rate');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'colTaxRate', 'معدل الضريبة', 'Column Tax Rate');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'colTaxableAmount', 'Taxable Amount', 'Column Taxable Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'colTaxableAmount', 'المبلغ الخاضع للضريبة', 'Column Taxable Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'colTaxAmount', 'Tax Amount', 'Column Tax Amount');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'colTaxAmount', 'مبلغ الضريبة', 'Column Tax Amount');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'rowTotalSalesTax', 'Total Sales Tax', 'Table Total Row');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'rowTotalSalesTax', 'إجمالي ضريبة المبيعات', 'Table Total Row');

-- ========================
-- MESSAGES: ERROR, EMPTY, LOADING, SUCCESS
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'errorLoadingTitle', 'Error loading tax summary:', 'Error Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'errorLoadingTitle', 'خطأ في تحميل ملخص الضرائب:', 'Error Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'errorFetchFailed', 'Failed to fetch tax summary', 'Error Fetch Failed');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'errorFetchFailed', 'فشل جلب ملخص الضرائب', 'Error Fetch Failed');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'messageNoData', 'No sales tax data available for the selected period.', 'Empty State');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'messageNoData', 'لا توجد بيانات ضريبة مبيعات للفترة المحددة.', 'Empty State');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'messageLoading', 'Loading tax summary...', 'Loading Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'messageLoading', 'جاري تحميل ملخص الضرائب...', 'Loading Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'messageExportSuccess', 'Tax summary exported successfully.', 'Export Success');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'messageExportSuccess', 'تم تصدير ملخص الضرائب بنجاح.', 'Export Success');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'errorDateRangeInvalid', 'To Date must be on or after From Date.', 'Validation Date Range');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'errorDateRangeInvalid', 'يجب أن يكون تاريخ النهاية في أو بعد تاريخ البداية.', 'Validation Date Range');

-- ========================
-- FOOTER INFO
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'messageAuditInfoPart1', 'This report displays tax collected on sales transactions for internal auditing. For official tax filings, please use the ', 'Footer Info Part 1');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'messageAuditInfoPart1', 'يعرض هذا التقرير الضرائب المحصلة على معاملات المبيعات للتدقيق الداخلي. للإيداعات الضريبية الرسمية، يرجى استخدام ', 'Footer Info Part 1');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'messageAuditInfoPart2', ' tool.', 'Footer Info Part 2');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'messageAuditInfoPart2', '.', 'Footer Info Part 2');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'labelTaxJurisdictionExport', 'Tax Jurisdiction Export', 'Tax Jurisdiction Export Link');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'labelTaxJurisdictionExport', 'تصدير الاختصاص الضريبي', 'Tax Jurisdiction Export Link');

-- ========================
-- CSV EXPORT HEADERS (optional — used if export labels localized)
-- ========================
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'csvBusinessUnit', 'Business Unit', 'CSV Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'csvBusinessUnit', 'وحدة العمل', 'CSV Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'csvTransactionType', 'Transaction Type', 'CSV Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'csvTransactionType', 'نوع المعاملة', 'CSV Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'csvTotalSalesAmount', 'Total Sales Amount', 'CSV Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'csvTotalSalesAmount', 'إجمالي مبلغ المبيعات', 'CSV Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'csvSalesTaxLiability', 'Sales Tax Liability', 'CSV Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'csvSalesTaxLiability', 'التزام ضريبة المبيعات', 'CSV Header');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'en', 'csvNumberOfTaxRates', 'Number of Tax Rates', 'CSV Header');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12404, 'ar', 'csvNumberOfTaxRates', 'عدد معدلات الضريبة', 'CSV Header');
