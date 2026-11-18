/**
 * Shared list + modal field styling aligned with SalesInvoicePage / SalesInvoiceModal.
 */

export const SI_PAGE = 'p-4 space-y-4'
export const SI_PAGE_TITLE = 'text-lg font-semibold'
export const SI_PAGE_DESC = 'text-sm text-slate-500'
export const SI_ICON = 'text-sky-600'

export const SI_TOOLBAR_SELECT =
  'border rounded px-2 py-1 text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 hover:border-gray-400 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
export const SI_SEARCH = 'flex-1 border rounded px-3 py-1'
export const SI_BTN_PRIMARY =
  'flex items-center gap-2 bg-emerald-600 text-white px-3 py-1 rounded hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed'

export const SI_TABLE_WRAP = 'bg-white border rounded-lg overflow-auto h-[calc(100vh-17rem)]'
export const SI_TABLE = 'min-w-full text-sm'
export const SI_TABLE_HEAD = 'bg-slate-50 text-slate-600 sticky top-0 z-10'
export const SI_TH = 'px-4 py-2 text-left'
export const SI_TR = 'border-t hover:bg-slate-50'
export const SI_TD = 'px-4 py-2'
export const SI_ACTION_BTN = 'p-1 rounded hover:bg-slate-100'
export const SI_NO_DATA = 'px-4 py-6 text-center text-slate-500'

export const SI_LABEL = 'text-xs text-slate-600'
/** Filter panel + labeled fields (E-Invoice Details, Sync Details, Import/Invoice filters) */
export const SI_FILTER_WRAP = 'bg-white border rounded-lg p-4'
export const SI_LABEL_BLOCK = 'block text-xs text-slate-600 mb-1'
export const SI_TH_RIGHT = 'px-4 py-2 text-right'
export const SI_BTN_SEARCH =
  'bg-sky-600 text-white px-3 py-1 rounded hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm'
export const SI_BTN_EXPORT = SI_BTN_PRIMARY + ' whitespace-nowrap min-w-[118px] justify-center'
export const SI_MODAL_TITLE = 'font-semibold text-slate-800'
export const SI_MODAL_SUBTITLE = 'text-xs text-slate-500'
export const SI_SECTION_TITLE = 'font-semibold text-sm text-slate-700'
export const SI_FORM_TABLE = 'w-full text-xs'
export const SI_FORM_TH = 'text-left p-3 font-semibold text-slate-600'
export const SI_FIELD =
  'w-full border rounded px-2 py-1 mt-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
/** Base modal field classes aligned with SalesInvoiceModal native controls */
export const MAIN_FIELD_CLASS =
  'w-full border rounded px-2 py-1 bg-white text-base md:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500'
export const MAIN_SELECT_CLASS = `${MAIN_FIELD_CLASS} cursor-pointer`
export const SI_FIELD_READONLY = 'w-full border rounded px-2 py-1 mt-1 text-sm bg-slate-50 cursor-not-allowed'
export const SI_FIELD_ERROR =
  'w-full border border-rose-300 bg-rose-50 rounded px-2 py-1 mt-1 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500'
export const SI_COMBO_TRIGGER =
  'w-full border rounded px-2 py-1 mt-1 text-sm bg-white text-left flex items-center justify-between hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-400'
export const SI_COMBO_PANEL =
  'absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded shadow-lg z-50 max-h-56 overflow-hidden flex flex-col'

export const SI_MODAL_OVERLAY = 'fixed inset-0 z-50 flex items-start justify-center p-2'
export const SI_MODAL_PANEL =
  'relative w-full bg-white rounded-lg shadow-lg border p-4 z-10 overflow-auto max-h-[95vh] mt-2'
export const SI_MODAL_FOOTER = 'flex justify-end gap-2 mt-4 pt-4 border-t'
export const SI_BTN_CANCEL =
  'px-3 py-2 rounded bg-slate-100 hover:bg-slate-200 text-sm disabled:opacity-50 disabled:cursor-not-allowed'
export const SI_BTN_SAVE =
  'px-3 py-2 rounded bg-emerald-600 text-white text-sm hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2'
export const SI_BTN_PRINT =
  'px-3 py-2 rounded bg-indigo-600 text-white text-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2'
export const SI_BTN_ZATCA =
  'px-3 py-2 rounded bg-blue-600 text-white text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2'
export const SI_BTN_POST = SI_BTN_ZATCA
export const SI_TEXTAREA =
  'w-full border rounded px-2 py-1 mt-1 min-h-24 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:cursor-not-allowed'
export const SI_CELL_INPUT = 'w-full border rounded px-1 py-0.5 text-sm'
export const SI_CELL_INPUT_RIGHT = 'w-full border rounded px-1 py-0.5 text-sm text-right'
export const SI_ADD_LINE_BTN =
  'flex items-center gap-2 px-2 py-1 rounded border bg-sky-50 text-sky-600 hover:bg-sky-100 text-sm disabled:opacity-50 disabled:cursor-not-allowed'
export const SI_ERROR_BANNER = 'bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm'
export const SI_TOTAL_ROW = 'bg-slate-50 font-semibold border-t'
export const SI_TOTAL_ROW_BLUE = 'bg-blue-900 text-white p-4 rounded-xl shadow-lg'

/** Report / finance screen chrome (aligned with APAgingReport + SalesInvoicePage) */
export const SI_PAGE_HEADER_BAR =
  'flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white border rounded-lg p-4'
export const SI_PAGE_HEADER_INNER = 'flex items-center gap-3 min-w-0'
export const SI_FILTER_CARD = 'bg-white border rounded-lg p-4 space-y-4'

/** react-select: portal menu to body so it layers above sticky table headers */
export const SI_REACT_SELECT_PORTAL_PROPS = {
  menuPortalTarget: typeof document !== 'undefined' ? document.body : undefined,
  menuPosition: 'fixed' as const,
  styles: {
    menuPortal: (base: Record<string, unknown>) => ({ ...base, zIndex: 9999 }),
  },
}
export const SI_FILTER_SECTION_TITLE = 'font-semibold text-slate-800 flex items-center gap-2 text-sm'
export const SI_SIDEBAR_CARD = 'bg-white border rounded-lg p-4'
export const SI_ALERT_ACTION = 'bg-blue-600 hover:bg-blue-700 text-white'
export const SI_DATE_POPOVER =
  'absolute top-full left-0 mt-2 bg-white border border-slate-200 rounded-lg shadow-lg p-4 z-50 w-80'
export const SI_SPINNER_SM = 'animate-spin w-5 h-5 border-2 border-slate-300 border-t-slate-600 rounded-full'
export const SI_SPINNER_MD =
  'inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-slate-600'

/** Print preview shell (JournalEntryForm / SalesInvoiceModal pattern) */
export const SI_PRINT_OVERLAY =
  'fixed inset-0 z-[99999] bg-black/75 flex items-start justify-center overflow-y-auto p-4'
export const SI_PRINT_PANEL =
  'relative bg-white w-full max-w-4xl rounded-lg shadow-lg border my-8 flex flex-col max-h-[95vh]'
export const SI_PRINT_PANEL_LG =
  'relative bg-white w-full max-w-5xl rounded-lg shadow-lg border my-8 flex flex-col max-h-[95vh]'
export const SI_PRINT_PANEL_XL =
  'relative bg-white w-full max-w-6xl rounded-lg shadow-lg border my-8 flex flex-col max-h-[95vh]'
export const SI_PRINT_HEADER =
  'bg-slate-50 border-b p-4 flex items-center justify-between flex-shrink-0 sticky top-0 z-10'
export const SI_PRINT_TITLE = 'text-lg font-semibold text-slate-800'
export const SI_PRINT_FOOTER =
  'bg-slate-50 border-t p-4 flex items-center justify-end gap-2 flex-shrink-0'
export const SI_PRINT_CLOSE_ICON = 'text-slate-500 hover:text-slate-700'
export const SI_PRINT_BODY_SCROLL = 'flex-1 overflow-y-auto p-8 bg-white'