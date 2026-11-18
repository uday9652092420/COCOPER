import type { NextFunction, Request, Response } from 'express';
import * as service from './accountsPayablePayment.service.js';

function respond(
  handler: (req: Request) => Promise<unknown>,
  statusCode = 200,
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(statusCode).json({ success: true, data: await handler(req) });
    } catch (error) {
      next(error);
    }
  };
}

export const listPaymentsHandler = respond(service.listPayments);
export const listLookupsHandler = respond(service.listLookups);
export const listSupplierInvoicesHandler = respond(service.listSupplierInvoices);
export const getNextPaymentNumberHandler = respond(service.getNextPaymentNumber);
export const createPaymentHandler = respond(service.createPayment, 201);
