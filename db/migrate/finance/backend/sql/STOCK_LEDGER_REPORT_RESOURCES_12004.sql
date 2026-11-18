-- NOTE: This file contains ONLY INSERT statements for Stock Ledger Report resources
-- Pattern: Database-driven i18n loaded via menu_id 12004
-- Total: 32+ keys × 2 languages (English + Arabic) = 64+ INSERT statements
-- Components: StockLedgerReport.tsx

-- NOTE: DO NOT EXECUTE - Only create the file when ready
-- This allows for review and modification before database insertion

-- =====================================================
-- SECTION 1: PAGE TITLE AND DESCRIPTION
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'pageTitle', 'Stock Ledger Report', 'Page Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'pageTitle', 'تقرير دفتر المخزون', 'Page Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'pageDescription', 'Track all stock movements and transactions', 'Page Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'pageDescription', 'تتبع جميع حركات المخزون والمعاملات', 'Page Description');

-- =====================================================
-- SECTION 2: SEARCH AND FILTERS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'searchPlaceholder', 'Search by item code, name, or invoice number...', 'Search Placeholder');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'searchPlaceholder', 'ابحث برمز العنصر أو الاسم أو رقم الفاتورة...', 'Search Placeholder');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'labelBusinessUnit', 'Business Unit', 'Filter Label - Business Unit');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'labelBusinessUnit', 'وحدة العمل', 'Filter Label - Business Unit');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'labelWarehouse', 'Warehouse', 'Filter Label - Warehouse');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'labelWarehouse', 'المستودع', 'Filter Label - Warehouse');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'optionAllBusinessUnits', 'All Business Units', 'Dropdown Option - All Business Units');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'optionAllBusinessUnits', 'جميع وحدات العمل', 'Dropdown Option - All Business Units');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'optionAllWarehouses', 'All Warehouses', 'Dropdown Option - All Warehouses');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'optionAllWarehouses', 'جميع المستودعات', 'Dropdown Option - All Warehouses');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'labelRecords', 'Records', 'Records Count Label');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'labelRecords', 'السجلات', 'Records Count Label');

-- =====================================================
-- SECTION 3: ACTION BUTTONS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'buttonRefresh', 'Refresh', 'Button - Refresh Data');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'buttonRefresh', 'تحديث', 'Button - Refresh Data');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'buttonPrintReport', 'Print', 'Button - Print Report');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'buttonPrintReport', 'طباعة', 'Button - Print Report');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'buttonExport', 'Export', 'Button - Export to CSV');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'buttonExport', 'تصدير', 'Button - Export to CSV');

-- =====================================================
-- SECTION 4: TABLE COLUMN HEADERS
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colDate', 'Date', 'Column Header - Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colDate', 'التاريخ', 'Column Header - Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colInvoiceNo', 'Invoice No', 'Column Header - Invoice Number');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colInvoiceNo', 'رقم الفاتورة', 'Column Header - Invoice Number');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colTransType', 'Transaction Type', 'Column Header - Transaction Type');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colTransType', 'نوع المعاملة', 'Column Header - Transaction Type');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colItemCode', 'Item Code', 'Column Header - Item Code');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colItemCode', 'رمز العنصر', 'Column Header - Item Code');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colItemName', 'Item Name', 'Column Header - Item Name');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colItemName', 'اسم العنصر', 'Column Header - Item Name');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colItemDesc', 'Item Description', 'Column Header - Item Description');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colItemDesc', 'وصف العنصر', 'Column Header - Item Description');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colOpeningQty', 'Opening Qty', 'Column Header - Opening Quantity');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colOpeningQty', 'كمية الفتح', 'Column Header - Opening Quantity');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colInQty', 'In Qty', 'Column Header - Inbound Quantity');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colInQty', 'كمية الوارد', 'Column Header - Inbound Quantity');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colOutQty', 'Out Qty', 'Column Header - Outbound Quantity');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colOutQty', 'كمية الصادر', 'Column Header - Outbound Quantity');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colClosingQty', 'Closing Qty', 'Column Header - Closing Quantity');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colClosingQty', 'كمية الإغلاق', 'Column Header - Closing Quantity');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colActualUnitCost', 'Actual Unit Cost', 'Column Header - Actual Unit Cost');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colActualUnitCost', 'تكلفة الوحدة الفعلية', 'Column Header - Actual Unit Cost');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colActualTotalValue', 'Actual Total Value', 'Column Header - Actual Total Value');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colActualTotalValue', 'القيمة الإجمالية الفعلية', 'Column Header - Actual Total Value');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colAvgUnitCost', 'Average Unit Cost', 'Column Header - Average Unit Cost');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colAvgUnitCost', 'متوسط تكلفة الوحدة', 'Column Header - Average Unit Cost');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colAvgTotalValue', 'Average Total Value', 'Column Header - Average Total Value');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colAvgTotalValue', 'متوسط القيمة الإجمالية', 'Column Header - Average Total Value');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colBatchSerial', 'Batch/Serial No', 'Column Header - Batch or Serial Number');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colBatchSerial', 'رقم الدفعة/المسلسل', 'Column Header - Batch or Serial Number');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colExpiryDate', 'Expiry Date', 'Column Header - Expiry Date');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colExpiryDate', 'تاريخ الانتهاء', 'Column Header - Expiry Date');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colWarehouse', 'Warehouse', 'Column Header - Warehouse');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colWarehouse', 'المستودع', 'Column Header - Warehouse');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'colRemarks', 'Remarks', 'Column Header - Remarks');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'colRemarks', 'ملاحظات', 'Column Header - Remarks');

-- =====================================================
-- SECTION 5: MESSAGES AND STATES
-- =====================================================

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'loadingMessage', 'Loading stock ledger...', 'Loading State Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'loadingMessage', 'جاري تحميل دفتر المخزون...', 'Loading State Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'errorTitle', 'Error', 'Error Title');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'errorTitle', 'خطأ', 'Error Title');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'noDataMessage', 'No stock ledger data available', 'Empty State Message');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'noDataMessage', 'لا توجد بيانات دفتر مخزون متاحة', 'Empty State Message');

INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'en', 'labelTotal', 'Total', 'Total Label in Footer');
INSERT INTO resources_meta (menu_id, language_code, resource_key, resource_value, display_name)
VALUES (12004, 'ar', 'labelTotal', 'الإجمالي', 'Total Label in Footer');
