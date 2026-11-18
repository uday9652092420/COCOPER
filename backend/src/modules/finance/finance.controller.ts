import type { NextFunction, Request, Response } from 'express';
import * as finance from './finance.service.js';

type Handler = (req: Request) => Promise<unknown>;

function respond(handler: Handler, statusCode = 200) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await handler(req);
      res.status(statusCode).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };
}

export const listAccountsHandler = respond(finance.listAccounts);
export const listChartAccountParentOptionsHandler = respond(finance.listChartAccountParentOptions);
export const listTaxCategoriesHandler = respond(finance.listTaxCategories);
export const createAccountHandler = respond(finance.createAccount, 201);
export const createChartAccountHandler = respond(finance.createChartAccount, 201);
export const updateAccountHandler = respond(finance.updateAccount);
export const deleteAccountHandler = respond(finance.deleteAccount);
export const listJournalsHandler = respond(finance.listJournals);
export const createJournalHandler = respond(finance.createJournal, 201);
export const getJournalHandler = respond(finance.getJournal);
export const updateJournalHandler = respond(finance.updateJournal);
export const postJournalHandler = respond(finance.postJournal);
export const reverseJournalHandler = respond(finance.reverseJournal, 201);
export const getFinanceReportHandler = respond(finance.getFinanceReport);
export const getAgingReportHandler = respond(finance.getAgingReport);
export const listBudgetsHandler = respond(finance.listBudgets);
export const createBudgetHandler = respond(finance.createBudget, 201);
export const copyBudgetHandler = respond(finance.copyBudget, 201);
export const submitBudgetHandler = respond((req) => finance.setBudgetStatus(req, 'Pending'));
export const approveBudgetHandler = respond((req) => finance.setBudgetStatus(req, 'Approved'));
export const rejectBudgetHandler = respond((req) => finance.setBudgetStatus(req, 'Rejected'));
export const getBudgetVsActualHandler = respond(finance.getBudgetVsActual);
export const listFinanceMastersHandler = respond(finance.listFinanceMasters);
export const listFinanceCurrenciesHandler = respond(finance.listFinanceCurrencies);
export const listBankAccountsHandler = respond(finance.listBankAccounts);
export const saveCurrencyHandler = respond(finance.saveCurrency, 201);
export const saveTaxCategoryHandler = respond(finance.saveTaxCategory, 201);
export const saveBankAccountHandler = respond(finance.saveBankAccount, 201);
export const updateBankAccountHandler = respond(finance.updateBankAccount);
export const deleteBankAccountHandler = respond(finance.deleteBankAccount);
export const saveFinanceSettingsHandler = respond(finance.saveFinanceSettings);
export const listAccountMappingsHandler = respond(finance.listAccountMappings);
export const saveAccountMappingsHandler = respond(finance.saveAccountMappings);
export const listBusinessUnitAccountMappingsHandler = respond(finance.listBusinessUnitAccountMappings);
export const listBusinessUnitMappingAccountsHandler = respond(finance.listBusinessUnitMappingAccounts);
export const updateBusinessUnitAccountMappingHandler = respond(finance.updateBusinessUnitAccountMapping);
export const listPeriodsHandler = respond(finance.listPeriods);
export const createPeriodHandler = respond(finance.createPeriod, 201);
export const listFiscalYearsHandler = respond(finance.listFiscalYears);
export const createFiscalYearHandler = respond(finance.createFiscalYear, 201);
export const updateFiscalYearHandler = respond(finance.updateFiscalYear);
export const closePeriodHandler = respond(finance.closePeriod);
export const getAllocationDataHandler = respond(finance.getAllocationData);
export const createInvoiceAllocationHandler = respond(finance.createInvoiceAllocation, 201);
