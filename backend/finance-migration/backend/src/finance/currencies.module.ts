/**
 * File: backend/src/finance/currencies.module.ts
 * Purpose: Module for Currency management (Express-based handlers)
 */

import { CurrenciesService } from './currencies.service'
import { CurrenciesRepository } from './currencies.repository'

export { CurrenciesService, CurrenciesRepository }
export { default as currenciesController } from './currencies.controller'
